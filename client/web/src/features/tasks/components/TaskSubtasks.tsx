import { IconPencil, IconPlus } from '@tabler/icons-react'
import { Link, useLocation, useNavigate, type To } from 'react-router'
import type { WorkTask } from '../../../api/task-api'
import { TaskIconAction } from './TaskIconAction'
import { TaskIdentity } from './TaskIdentity'
import { TaskAssigneeAvatars } from './TaskPerson'
import { TaskPriorityLabel } from './TaskPriority'

type TaskSubtasksProps = {
  tasks: WorkTask[] | undefined
  boardPath: string
  parent: WorkTask
  canManage: boolean
  disabled: boolean
  previewDestination?: (task: WorkTask) => To
  onCreate?: () => void
}

export function TaskSubtasks({
  tasks,
  boardPath,
  parent,
  canManage,
  disabled,
  previewDestination,
  onCreate,
}: TaskSubtasksProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const scope = new URLSearchParams(location.search).get('boardScope')
  const scopeQuery = scope ? `?boardScope=${encodeURIComponent(scope)}` : ''
  if (parent.parentTaskId) return null
  const children = tasks?.filter(
    ({ parentTaskId }) => parentTaskId === parent.id,
  )

  return (
    <section
      className="td-task-details__subtasks"
      aria-labelledby="task-subtasks-heading"
    >
      <div className="td-task-details__section-heading">
        <h3 id="task-subtasks-heading">Subtasks</h3>
        {canManage && (
          <TaskIconAction
            label="Add subtask"
            disabled={disabled}
            onClick={
              onCreate ??
              (() =>
                navigate(
                  `${boardPath}/new?parent=${encodeURIComponent(parent.id)}${scope ? `&boardScope=${encodeURIComponent(scope)}` : ''}`,
                ))
            }
          >
            <IconPlus />
          </TaskIconAction>
        )}
      </div>
      {!children && <p role="status">Subtasks are currently unavailable.</p>}
      {children?.length === 0 && <p>No subtasks</p>}
      {children && children.length > 0 && (
        <ul className="td-task-details__subtask-list">
          {children.map((child) => {
            const childPath = `${boardPath}/${encodeURIComponent(child.key)}`
            const destination = previewDestination?.(child)
            const editLabel = `Edit ${child.title}`
            return (
              <li key={child.id} className="td-task-details__subtask">
                <TaskIdentity task={child} />
                <Link
                  className="td-task-details__subtask-link"
                  to={destination ?? `${childPath}${scopeQuery}`}
                  replace={!!destination}
                  state={destination ? location.state : undefined}
                  preventScrollReset
                >
                  {child.title}
                </Link>
                <span
                  className="td-task-details__subtask-status"
                  data-status={child.status.category}
                >
                  {child.status.name}
                </span>
                <TaskPriorityLabel priority={child.priority} iconOnly />
                <TaskAssigneeAvatars assignees={child.assignees} />
                {canManage && !disabled && (
                  <Link
                    className="td-task-details__subtask-edit"
                    to={
                      destination && typeof destination !== 'string'
                        ? {
                            ...destination,
                            search: `${destination.search}&previewEdit=1`,
                          }
                        : `${childPath}/edit${scopeQuery}`
                    }
                    replace={!!destination}
                    state={destination ? location.state : undefined}
                    preventScrollReset
                    aria-label={editLabel}
                    title={editLabel}
                  >
                    <IconPencil aria-hidden="true" />
                  </Link>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
