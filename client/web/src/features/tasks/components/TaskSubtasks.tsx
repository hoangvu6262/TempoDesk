import { Link, useNavigate } from 'react-router'
import type { WorkTask } from '../../../api/task-api'
import { Button, Checkbox } from '../../../ui'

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
    <section aria-labelledby="task-subtasks-heading">
      <div className="td-task-details__section-heading">
        <h3 id="task-subtasks-heading">Subtasks</h3>
        {canManage && (
          <Button
            size="small"
            variant="secondary"
            disabled={disabled}
            onClick={() =>
              navigate(
                `${boardPath}/new?parent=${encodeURIComponent(parent.id)}`,
              )
            }
          >
            Add subtask
          </Button>
        )}
      </div>
      {!children && <p role="status">Subtasks are currently unavailable.</p>}
      {children?.length === 0 && <p>No subtasks</p>}
      {children && children.length > 0 && (
        <ul className="td-task-details__entries">
          {children.map((child) => (
            <li key={child.id} className="td-task-details__row">
              {canManage ? (
                <Checkbox
                  label={`Complete ${child.title}`}
                  checked={child.status === 'done'}
                  disabled={disabled}
                  onCheckedChange={(isDone) => onToggle(child, isDone)}
                />
              ) : (
                <span>{child.status === 'done' ? 'Done' : 'Open'}</span>
              )}
              <Link to={`${boardPath}/${encodeURIComponent(child.id)}`}>
                {child.title}
              </Link>
              {canManage && !disabled && (
                <Link to={`${boardPath}/${encodeURIComponent(child.id)}/edit`}>
                  Edit<span className="td-visually-hidden"> {child.title}</span>
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
