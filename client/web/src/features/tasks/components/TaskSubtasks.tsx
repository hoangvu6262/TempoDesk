import { IconChevronRight, IconPencil, IconPlus } from '@tabler/icons-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate, type To } from 'react-router'
import type { ProjectTaskStatus } from '../../../api/project-task-status-api'
import type { WorkTask } from '../../../api/task-api'
import { Select } from '../../../ui'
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
  statuses?: ProjectTaskStatus[]
  onStatusChange?: (task: WorkTask, statusId: string) => void
  previewDestination?: (task: WorkTask) => To
  onCreate?: () => void
}

export function TaskSubtasks({
  tasks,
  boardPath,
  parent,
  canManage,
  disabled,
  statuses,
  onStatusChange,
  previewDestination,
  onCreate,
}: TaskSubtasksProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const [expanded, setExpanded] = useState(true)
  const scope = new URLSearchParams(location.search).get('boardScope')
  const scopeQuery = scope ? `?boardScope=${encodeURIComponent(scope)}` : ''
  if (parent.parentTaskId) return null
  const children = tasks?.filter(
    ({ parentTaskId }) => parentTaskId === parent.id,
  )
  const completed =
    children?.filter(({ status }) => status.category === 'done').length ?? 0
  const progress = children?.length
    ? Math.round((completed / children.length) * 100)
    : 0

  return (
    <section
      className="td-task-details__subtasks"
      aria-labelledby="task-subtasks-heading"
    >
      <div className="td-task-details__section-heading">
        <h3 id="task-subtasks-heading">
          <button
            type="button"
            className="td-task-details__disclosure"
            aria-expanded={expanded}
            aria-controls="task-subtasks-content"
            onClick={() => setExpanded(!expanded)}
          >
            <IconChevronRight aria-hidden="true" /> Subtasks
          </button>
        </h3>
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
      <div id="task-subtasks-content" hidden={!expanded}>
        {!children && <p role="status">Subtasks are currently unavailable.</p>}
        {children?.length === 0 && <p>No subtasks</p>}
        {children && children.length > 0 && (
          <>
            <div className="td-task-details__subtask-progress">
              <progress
                aria-label={`${completed} of ${children.length} subtasks done`}
                value={completed}
                max={children.length}
              />
              <span>{progress}% Done</span>
            </div>
            <div className="td-task-details__subtask-table">
              <table aria-label="Subtasks">
                <thead>
                  <tr>
                    <th scope="col">Work</th>
                    <th scope="col">Priority</th>
                    <th scope="col">Assignees</th>
                    <th scope="col">Status</th>
                    {canManage && !disabled && (
                      <th scope="col">
                        <span className="td-visually-hidden">Actions</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {children.map((child) => {
                    const childPath = `${boardPath}/${encodeURIComponent(child.key)}`
                    const destination = previewDestination?.(child)
                    const editLabel = `Edit ${child.title}`
                    return (
                      <tr key={child.id} className="td-task-details__subtask">
                        <td>
                          <Link
                            className="td-task-details__subtask-link"
                            to={destination ?? `${childPath}${scopeQuery}`}
                            replace={!!destination}
                            state={destination ? location.state : undefined}
                            preventScrollReset
                          >
                            <TaskIdentity task={child} />
                            <span>{child.title}</span>
                          </Link>
                        </td>
                        <td>
                          <TaskPriorityLabel
                            priority={child.priority}
                            iconOnly
                          />
                        </td>
                        <td>
                          <div className="td-task-details__subtask-people">
                            <TaskAssigneeAvatars assignees={child.assignees} />
                          </div>
                        </td>
                        <td data-status={child.status.category}>
                          {canManage &&
                          onStatusChange &&
                          statuses?.some(({ id }) => id === child.status.id) ? (
                            <Select
                              className="td-task-details__subtask-status"
                              aria-label={`Status for ${child.title}`}
                              value={child.status.id}
                              options={statuses.map(({ id, name }) => ({
                                value: id,
                                label: name,
                              }))}
                              disabled={disabled}
                              onValueChange={(value) => {
                                if (
                                  value !== child.status.id &&
                                  statuses.some(({ id }) => id === value)
                                )
                                  onStatusChange(child, value)
                              }}
                            />
                          ) : (
                            <span className="td-task-details__subtask-status">
                              {child.status.name}
                            </span>
                          )}
                        </td>
                        {canManage && !disabled && (
                          <td>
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
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  )
}
