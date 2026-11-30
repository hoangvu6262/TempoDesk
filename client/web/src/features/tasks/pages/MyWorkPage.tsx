import { useEffect, useState } from 'react'
import { createTaskApi, type MyWork } from '../../../api/task-api'
import { useApiRuntime } from '../../../lib/api'
import { Alert, Button, Skeleton } from '../../../ui'
import { useWorkspaces } from '../../workspaces/state/WorkspaceContext'
import { TaskPreview } from '../components/TaskPreview'
import { TaskPreviewLink } from '../components/TaskPreviewLink'
import { formatTaskDate } from '../task-display'
import { taskActionError } from '../task-errors'
import './TaskPages.scss'

const WORK_GROUPS = [
  { key: 'overdue', label: 'Overdue' },
  { key: 'today', label: 'Today' },
  { key: 'upcoming', label: 'Upcoming seven days' },
  { key: 'later', label: 'Later' },
  { key: 'unscheduled', label: 'Unscheduled' },
  { key: 'recentlyCompleted', label: 'Recently completed' },
] as const satisfies readonly { key: keyof MyWork; label: string }[]

export function MyWorkPage() {
  const { client } = useApiRuntime()
  const { state } = useWorkspaces()
  const [work, setWork] = useState<MyWork>()
  const [error, setError] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

  useEffect(() => {
    let isCurrent = true
    void createTaskApi(client)
      .getMyWork(timeZone)
      .then(
        (items) => {
          if (isCurrent) setWork(items)
        },
        (reason: unknown) => {
          if (isCurrent)
            setError(
              taskActionError(
                reason,
                'Unable to load your work. Please try again.',
              ),
            )
        },
      )
    return () => {
      isCurrent = false
    }
  }, [attempt, client, timeZone])

  const workspaceNames = new Map(
    state.workspaces.map(({ id, name }) => [id, name]),
  )
  return (
    <section className="td-my-work" aria-labelledby="my-work-heading">
      <h1 id="my-work-heading">My Work</h1>
      {error && (
        <Alert variant="error" role="alert" title="My Work unavailable">
          <p>{error}</p>
          <Button
            size="small"
            variant="secondary"
            onClick={() => {
              setError(undefined)
              setAttempt((value) => value + 1)
            }}
          >
            Try again
          </Button>
        </Alert>
      )}
      {!work && !error && <Skeleton label="Loading your work" />}
      {work &&
        WORK_GROUPS.map(({ key, label }) => (
          <section
            key={key}
            className="td-my-work__group"
            aria-labelledby={`my-work-${key}`}
          >
            <h2 id={`my-work-${key}`}>
              {label} <span>{work[key].length}</span>
            </h2>
            {work[key].length === 0 ? (
              <p>No tasks</p>
            ) : (
              <ul className="td-my-work__items">
                {work[key].map((task) => {
                  return (
                    <li key={task.id}>
                      <TaskPreviewLink task={task}>
                        {task.title}
                      </TaskPreviewLink>
                      <span>
                        {[
                          workspaceNames.get(task.workspaceId),
                          task.status.name,
                          task.dueDate && formatTaskDate(task.dueDate),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        ))}
      <TaskPreview
        source="My Work"
        onSave={() => {
          setError(undefined)
          setAttempt((value) => value + 1)
          return true
        }}
      />
    </section>
  )
}
