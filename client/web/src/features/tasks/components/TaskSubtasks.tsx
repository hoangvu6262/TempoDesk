import { IconPencil, IconPlus } from '@tabler/icons-react'
import { Link, useNavigate } from 'react-router'
import type { WorkTask } from '../../../api/task-api'
import { Checkbox } from '../../../ui'
import { TaskIconAction } from './TaskIconAction'
import { TaskIdentity } from './TaskIdentity'

type TaskSubtasksProps = {
  tasks: WorkTask[] | undefined
  boardPath: string
  parent: WorkTask
  canManage: boolean
  disabled: boolean
  onToggle: (task: WorkTask, isDone: boolean) => void
}

export function TaskSubtasks({
  tasks,
  boardPath,
  parent,
  canManage,
  disabled,
  onToggle,
}: TaskSubtasksProps) {
  const navigate = useNavigate()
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
            onClick={() =>
              navigate(
                `${boardPath}/new?parent=${encodeURIComponent(parent.id)}`,
              )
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
            const childPath = `${boardPath}/${encodeURIComponent(child.id)}`
            const editLabel = `Edit ${child.title}`
            return (
              <li key={child.id} className="td-task-details__subtask">
                {canManage && (
                  <Checkbox
                    label={
                      <span className="td-visually-hidden">
                        Complete {child.title}
                      </span>
                    }
                    checked={child.status.category === 'done'}
                    disabled={disabled}
                    onCheckedChange={(isDone) => onToggle(child, isDone)}
                  />
                )}
                <TaskIdentity task={child} />
                <Link className="td-task-details__subtask-link" to={childPath}>
                  {child.title}
                </Link>
                <span
                  className="td-task-details__subtask-status"
                  data-status={child.status.category}
                >
                  {child.status.name}
                </span>
                {canManage && !disabled && (
                  <Link
                    className="td-task-details__subtask-edit"
                    to={`${childPath}/edit`}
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
