import { useEffect, useState, type FormEvent } from 'react'
import type {
  TaskActivity,
  TaskApi,
  TaskComment,
  WorkTask,
} from '../../../api/task-api'
import { Alert, Button, FormField, Spinner } from '../../../ui'
import { taskActionError } from '../task-errors'

const ACTIVITY_LABELS: Record<string, string> = {
  task_created: 'Created this task',
  task_updated: 'Updated this task',
  assignees_changed: 'Changed assignees',
  labels_changed: 'Changed labels',
  comment_added: 'Added a comment',
  task_deleted: 'Deleted this task',
  task_restored: 'Restored this task',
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
    if (await onAddComment(body)) setComment('')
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
      <section aria-labelledby="task-comments-heading">
        <h3 id="task-comments-heading">Comments</h3>
        {history?.comments.length === 0 && <p>No comments yet</p>}
        {!!history?.comments.length && (
          <ul className="td-task-details__entries">
            {history.comments.map(({ id, authorEmail, body, createdAt }) => (
              <li key={id}>
                <div className="td-task-details__row">
                  <strong>{authorEmail}</strong>
                  <time dateTime={createdAt}>
                    {historyDate.format(new Date(createdAt))}
                  </time>
                </div>
                <p className="td-task-details__description">{body}</p>
              </li>
            ))}
          </ul>
        )}
        {onAddComment && (
          <form
            className="td-task-details__editor"
            onSubmit={(event) => void submit(event)}
          >
            <FormField label="Add a comment">
              {(props) => (
                <textarea
                  {...props}
                  className="td-task-form__control td-task-form__textarea"
                  rows={3}
                  value={comment}
                  disabled={disabled}
                  onChange={(event) => setComment(event.target.value)}
                />
              )}
            </FormField>
            <Button
              size="small"
              type="submit"
              disabled={disabled || !comment.trim()}
            >
              Post comment
            </Button>
          </form>
        )}
      </section>
      <section aria-labelledby="task-activity-heading">
        <h3 id="task-activity-heading">Activity</h3>
        {history?.activity.length === 0 && <p>No activity yet</p>}
        {!!history?.activity.length && (
          <ul className="td-task-details__entries">
            {history.activity.map(
              ({ id, actorEmail, eventType, createdAt }) => (
                <li key={id} className="td-task-details__row">
                  <strong>{actorEmail}</strong>
                  <span>
                    {ACTIVITY_LABELS[eventType] ?? 'Updated this task'}
                  </span>
                  <time dateTime={createdAt}>
                    {historyDate.format(new Date(createdAt))}
                  </time>
                </li>
              ),
            )}
          </ul>
        )}
      </section>
    </>
  )
}
