import { IconUser } from '@tabler/icons-react'
import { useEffect, useState, type FormEvent } from 'react'
import { projectSprintApi } from '../../../api/project-sprint-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import type {
  TaskActivity,
  TaskApi,
  TaskComment,
  WorkTask,
} from '../../../api/task-api'
import { Alert, Button, FormField, Skeleton } from '../../../ui'
import { useAuth } from '../../auth/state/AuthContext'
import { taskActionError } from '../task-errors'
import { buildTaskTimeline, type TaskTimelineFilter } from '../task-preview'
import { TaskActivityEntry } from './TaskActivityEntry'
import { TaskCommentEntry } from './TaskCommentEntry'
import { useWorkspaces } from '../../workspaces/state/WorkspaceContext'
import { TaskRichTextEditor } from './TaskRichTextEditor'

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'comments', label: 'Comments' },
  { value: 'history', label: 'History' },
] as const

type TaskHistoryProps = {
  api: TaskApi
  task: WorkTask
  version: number
  disabled: boolean
  onAddComment?: (body: string, parentCommentId?: string) => Promise<boolean>
}

export function TaskHistory({
  api,
  task,
  version,
  disabled,
  onAddComment,
}: TaskHistoryProps) {
  const { client } = useApiRuntime()
  const { accountInitial } = useAuth()
  const { api: workspaceApi } = useWorkspaces()
  const [history, setHistory] = useState<{
    comments: TaskComment[]
    activity: TaskActivity[]
  }>()
  const [error, setError] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  const [comment, setComment] = useState('')
  const [filter, setFilter] = useState<TaskTimelineFilter>('comments')
  const [isComposing, setComposing] = useState(false)
  const [replyTo, setReplyTo] = useState<TaskComment>()
  const [editing, setEditing] = useState<{
    original: TaskComment
    body: string
  }>()
  const [savingEdit, setSavingEdit] = useState(false)
  const [editError, setEditError] = useState<string>()
  const [mentionOptions, setMentionOptions] = useState<string[]>()
  const [reactionPending, setReactionPending] = useState(false)
  const [reactionError, setReactionError] = useState<string>()
  const [sprintNames, setSprintNames] = useState<ReadonlyMap<string, string>>(
    () => new Map(),
  )
  const entries = history
    ? buildTaskTimeline(history.comments, history.activity, filter)
    : []

  const replies = new Map<string, TaskComment[]>()
  for (const item of history?.comments ?? []) {
    if (!item.parentCommentId) continue
    const thread = replies.get(item.parentCommentId) ?? []
    thread.push(item)
    replies.set(item.parentCommentId, thread)
  }

  const needsMembers = isComposing || !!editing
  useEffect(() => {
    if (!needsMembers || mentionOptions) return
    let current = true
    void workspaceApi.listMembers(task.workspaceId).then(
      (members) => {
        if (current) setMentionOptions(members.map(({ email }) => email))
      },
      () => {
        if (current) setMentionOptions([])
      },
    )
    return () => {
      current = false
    }
  }, [needsMembers, mentionOptions, task.workspaceId, workspaceApi])

  useEffect(() => {
    let isCurrent = true
    void Promise.all([api.listComments(task), api.listActivity(task)]).then(
      ([comments, activity]) => {
        if (!isCurrent) return
        setHistory({ comments, activity })
        setError(undefined)
      },
      (reason: unknown) => {
        if (isCurrent)
          setError(taskActionError(reason, 'Unable to load task history.'))
      },
    )
    return () => {
      isCurrent = false
    }
  }, [api, attempt, task, version])

  const needsSprintNames = entries.some((entry) => {
    if (entry.type !== 'activity') return false
    const changes = entry.item.details?.changes
    return (
      entry.item.eventType === 'sprint_changed' ||
      (!!changes && typeof changes === 'object' && 'sprintId' in changes)
    )
  })
  const { projectId, workspaceId } = task
  useEffect(() => {
    if (!needsSprintNames) return
    const controller = new AbortController()
    void projectSprintApi(client, workspaceId, projectId)
      .list(controller.signal)
      .then(
        (sprints) => {
          if (!controller.signal.aborted)
            setSprintNames(new Map(sprints.map(({ id, name }) => [id, name])))
        },
        () => {},
      )
    return () => controller.abort()
  }, [client, needsSprintNames, projectId, workspaceId, version])

  async function submit(event: FormEvent) {
    event.preventDefault()
    const body = comment.trim()
    if (!body || !onAddComment || disabled) return
    if (await onAddComment(body, replyTo?.id)) {
      setComment('')
      setComposing(false)
      setReplyTo(undefined)
    }
  }

  function startReply(item: TaskComment) {
    if (replyTo?.id !== item.id) setComment('')
    setReplyTo(item)
    setComposing(true)
  }

  function startEdit(item: TaskComment) {
    setEditError(undefined)
    setEditing({ original: item, body: item.body })
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault()
    if (!editing || !onAddComment || disabled || savingEdit) return
    const body = editing.body.trim()
    if (!body || body === editing.original.body) return

    setSavingEdit(true)
    setEditError(undefined)
    try {
      const saved = await api.editComment(task, editing.original, body)
      setHistory(
        (current) =>
          current && {
            ...current,
            comments: current.comments.map((item) =>
              item.id === saved.id ? saved : item,
            ),
          },
      )
      setEditing(undefined)
      setAttempt((value) => value + 1)
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) {
        setEditError(
          'This comment changed. Copy your draft, then reopen the latest comment to edit it.',
        )
        setAttempt((value) => value + 1)
      } else {
        setEditError(taskActionError(reason, 'Unable to save comment.'))
      }
    } finally {
      setSavingEdit(false)
    }
  }

  async function react(item: TaskComment, emoji: string) {
    if (!onAddComment || reactionPending || disabled) return
    setReactionPending(true)
    setReactionError(undefined)
    try {
      const reacted =
        item.reactions?.some(
          (reaction) => reaction.emoji === emoji && reaction.reacted,
        ) ?? false
      const reactions = await api.setCommentReaction(
        task,
        item.id,
        emoji,
        !reacted,
      )
      setHistory(
        (current) =>
          current && {
            ...current,
            comments: current.comments.map((entry) =>
              entry.id === item.id ? { ...entry, reactions } : entry,
            ),
          },
      )
    } catch (reason) {
      setReactionError(taskActionError(reason, 'Unable to save reaction.'))
    } finally {
      setReactionPending(false)
    }
  }

  const editEditor = editing && (
    <form
      className="td-task-details__composer"
      onSubmit={(event) => void saveEdit(event)}
    >
      <FormField label="Edit comment">
        {(props) => (
          <TaskRichTextEditor
            {...props}
            label="Edit comment"
            value={editing.body}
            autoFocus
            disabled={disabled || savingEdit}
            mentionOptions={mentionOptions}
            onChange={(body) => setEditing({ ...editing, body })}
          />
        )}
      </FormField>
      {editError && <Alert variant="error" role="alert" title={editError} />}
      <div className="td-task-form__actions">
        <Button
          size="small"
          type="submit"
          disabled={
            disabled ||
            savingEdit ||
            !editing.body.trim() ||
            editing.body.trim() === editing.original.body
          }
        >
          Save comment
        </Button>
        <Button
          size="small"
          variant="ghost"
          disabled={savingEdit}
          onClick={() => setEditing(undefined)}
        >
          Cancel
        </Button>
      </div>
    </form>
  )

  const composer = (
    <div className="td-task-details__compose-row">
      <span className="td-task-person__avatar" aria-hidden="true">
        {accountInitial || <IconUser size={16} />}
      </span>
      {isComposing ? (
        <form
          className="td-task-details__composer"
          onSubmit={(event) => void submit(event)}
        >
          <FormField label={replyTo ? 'Reply to comment' : 'Add a comment'}>
            {(props) => (
              <TaskRichTextEditor
                {...props}
                label={replyTo ? 'Reply to comment' : 'Add a comment'}
                autoFocus
                value={comment}
                disabled={disabled}
                placeholder="Write a comment"
                onChange={setComment}
                mentionOptions={mentionOptions}
              />
            )}
          </FormField>
          <div className="td-task-form__actions">
            <Button
              size="small"
              type="submit"
              disabled={disabled || !comment.trim()}
            >
              {replyTo ? 'Post reply' : 'Post comment'}
            </Button>
            <Button
              size="small"
              variant="ghost"
              disabled={disabled}
              onClick={() => {
                setComposing(false)
                setReplyTo(undefined)
                setComment('')
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button
          className="td-task-details__comment-trigger"
          variant="ghost"
          disabled={disabled}
          onClick={() => setComposing(true)}
        >
          Add a comment
        </Button>
      )}
    </div>
  )

  return (
    <>
      {error && (
        <Alert variant="error" role="alert" title="Task history unavailable">
          <p>{error}</p>
          <Button
            size="small"
            variant="secondary"
            onClick={() => {
              setError(undefined)
              setAttempt((value) => value + 1)
            }}
          >
            Retry history
          </Button>
        </Alert>
      )}
      {!error && !history && <Skeleton label="Loading history" />}
      <section
        className="td-task-details__activity"
        aria-labelledby="task-activity-heading"
      >
        <div className="td-task-details__section-heading">
          <h3 id="task-activity-heading">Activity</h3>
          <div
            className="td-task-details__activity-filters"
            role="group"
            aria-label="Activity filter"
          >
            {FILTERS.map(({ value, label }) => (
              <Button
                key={value}
                size="small"
                variant="ghost"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
        {onAddComment &&
          filter !== 'history' &&
          !replyTo &&
          !editing &&
          composer}
        {reactionError && (
          <Alert variant="error" role="alert" title={reactionError} />
        )}
        {history && entries.length === 0 && (
          <p className="td-task-details__empty" role="status">
            No {filter === 'comments' ? 'comments' : 'activity'} yet
          </p>
        )}
        {entries.length > 0 && (
          <ul className="td-task-details__entries">
            {entries.map((entry) =>
              entry.type === 'comment' ? (
                !entry.item.parentCommentId && (
                  <TaskCommentEntry
                    key={entry.item.id}
                    comment={entry.item}
                    replies={replies.get(entry.item.id)}
                    disabled={disabled || reactionPending || !!editing}
                    onReply={onAddComment ? startReply : undefined}
                    onEdit={onAddComment ? startEdit : undefined}
                    editing={
                      editing
                        ? { id: editing.original.id, editor: editEditor }
                        : undefined
                    }
                    onReact={
                      onAddComment
                        ? (item, emoji) => void react(item, emoji)
                        : undefined
                    }
                    replyToId={replyTo?.id}
                    replyEditor={replyTo && !editing ? composer : undefined}
                  />
                )
              ) : (
                <TaskActivityEntry
                  key={entry.item.id}
                  activity={entry.item}
                  sprintNames={sprintNames}
                />
              ),
            )}
          </ul>
        )}
      </section>
    </>
  )
}
