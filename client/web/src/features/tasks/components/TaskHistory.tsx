import { IconMessageCircle } from '@tabler/icons-react'
import { useEffect, useState, type FormEvent } from 'react'
import type {
  TaskActivity,
  TaskApi,
  TaskComment,
  WorkTask,
} from '../../../api/task-api'
import { Alert, Button, FormField, Spinner } from '../../../ui'
import { taskActionError } from '../task-errors'
import { buildTaskTimeline, type TaskTimelineFilter } from '../task-preview'
import { TaskPerson } from './TaskPerson'
import { TaskRichTextContent } from './TaskRichTextContent'
import { TaskRichTextEditor } from './TaskRichTextEditor'

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'comments', label: 'Comments' },
  { value: 'history', label: 'History' },
] as const

const ACTIVITY_LABELS: Record<string, string> = {
  task_created: 'Created this task',
  task_updated: 'Updated this task',
  assignees_changed: 'Changed assignees',
  labels_changed: 'Changed labels',
  comment_added: 'Added a comment',
  task_deleted: 'Deleted this task',
  task_restored: 'Restored this task',
  sprint_changed: 'Changed the sprint',
  sprint_completed: 'Recorded this task in the sprint completion',
}

const historyDate = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})

type TaskHistoryProps = {
  api: TaskApi
  task: WorkTask
  version: number
  disabled: boolean
  onAddComment?: (body: string) => Promise<boolean>
}

export function TaskHistory({
  api,
  task,
  version,
  disabled,
  onAddComment,
}: TaskHistoryProps) {
  const [history, setHistory] = useState<{
    comments: TaskComment[]
    activity: TaskActivity[]
  }>()
  const [error, setError] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  const [comment, setComment] = useState('')
  const [filter, setFilter] = useState<TaskTimelineFilter>('comments')
  const [isComposing, setComposing] = useState(false)
  const entries = history
    ? buildTaskTimeline(history.comments, history.activity, filter)
    : []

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

  async function submit(event: FormEvent) {
    event.preventDefault()
    const body = comment.trim()
    if (!body || !onAddComment || disabled) return
    if (await onAddComment(body)) {
      setComment('')
      setComposing(false)
    }
  }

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
      {!error && !history && (
        <p role="status">
          <Spinner size="small" /> Loading history…
        </p>
      )}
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
          (isComposing ? (
            <form
              className="td-task-details__composer"
              onSubmit={(event) => void submit(event)}
            >
              <FormField label="Add a comment">
                {(props) => (
                  <TaskRichTextEditor
                    {...props}
                    label="Add a comment"
                    autoFocus
                    value={comment}
                    disabled={disabled}
                    placeholder="Write a comment"
                    onChange={setComment}
                  />
                )}
              </FormField>
              <div className="td-task-form__actions">
                <Button
                  size="small"
                  type="submit"
                  disabled={disabled || !comment.trim()}
                >
                  Post comment
                </Button>
                <Button
                  size="small"
                  variant="ghost"
                  disabled={disabled}
                  onClick={() => setComposing(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <Button
              className="td-task-details__comment-trigger"
              variant="ghost"
              startIcon={<IconMessageCircle />}
              disabled={disabled}
              onClick={() => setComposing(true)}
            >
              Add a comment
            </Button>
          ))}
        {history && entries.length === 0 && (
          <p className="td-task-details__empty" role="status">
            No {filter === 'comments' ? 'comments' : 'activity'} yet
          </p>
        )}
        {entries.length > 0 && (
          <ul className="td-task-details__entries">
            {entries.map((entry) => (
              <li key={`${entry.type}-${entry.item.id}`}>
                <div className="td-task-details__row">
                  {entry.type === 'comment' ? (
                    <strong>
                      <TaskPerson email={entry.item.authorEmail} />
                    </strong>
                  ) : (
                    <>
                      <strong>
                        <TaskPerson email={entry.item.actorEmail} />
                      </strong>
                      <span>
                        {ACTIVITY_LABELS[entry.item.eventType] ??
                          'Updated this task'}
                      </span>
                    </>
                  )}
                  <time dateTime={entry.item.createdAt}>
                    {historyDate.format(new Date(entry.item.createdAt))}
                  </time>
                </div>
                {entry.type === 'comment' && (
                  <div className="td-task-details__comment-body">
                    <TaskRichTextContent value={entry.item.body} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
