import type { ReactNode } from 'react'
import type { WorkTask } from '../../../api/task-api'
import {
  formatTaskDate,
  formatTaskEstimate,
  taskPriorityLabel,
  taskStatusLabel,
} from '../task-display'

type TaskDetailsViewProps = {
  task: WorkTask
  heading: ReactNode
  children?: ReactNode
  assigneeEditor?: ReactNode
  labelEditor?: ReactNode
}

export function TaskDetailsView({
  task,
  heading,
  children,
  assigneeEditor,
  labelEditor,
}: TaskDetailsViewProps) {
  return (
    <div className="td-task-details__layout">
      <div className="td-task-details__main">
        {heading}
        <section aria-labelledby="task-description-heading">
          <h3 id="task-description-heading">Description</h3>
          {task.description?.trim() ? (
            <p className="td-task-details__description">{task.description}</p>
          ) : (
            <p className="td-task-details__empty">No description</p>
          )}
        </section>
        {children}
      </div>

      <div className="td-task-details__sidebar">
        <div className="td-task-details__status-bar">
          <span
            className={`td-task-details__status td-task-details__status--${task.status}`}
          >
            <span className="td-visually-hidden">Status: </span>
            {taskStatusLabel(task.status)}
          </span>
        </div>
        <section
          className="td-task-details__metadata"
          aria-labelledby="task-metadata-heading"
        >
          <h3 id="task-metadata-heading">Details</h3>
          <dl className="td-task-details__fields">
            <div>
              <dt>Assignees</dt>
              <dd>
                {task.assignees.length === 0 ? (
                  <span className="td-task-details__empty">Unassigned</span>
                ) : (
                  <ul className="td-task-details__chips">
                    {task.assignees.map(({ userId, email }) => (
                      <li key={userId}>{email}</li>
                    ))}
                  </ul>
                )}
                {assigneeEditor}
              </dd>
            </div>
            <div>
              <dt>Labels</dt>
              <dd>
                {task.labels.length === 0 ? (
                  <span className="td-task-details__empty">No labels</span>
                ) : (
                  <ul className="td-task-details__chips">
                    {task.labels.map(({ id, name }) => (
                      <li key={id}>{name}</li>
                    ))}
                  </ul>
                )}
                {labelEditor}
              </dd>
            </div>
            <div>
              <dt>Type</dt>
              <dd>{task.parentTaskId ? 'Subtask' : 'Task'}</dd>
            </div>
            <div>
              <dt>Priority</dt>
              <dd>{taskPriorityLabel(task.priority)}</dd>
            </div>
            <div>
              <dt>Due date</dt>
              <dd>{formatTaskDate(task.dueDate)}</dd>
            </div>
            <div>
              <dt>Start date</dt>
              <dd>{formatTaskDate(task.startDate)}</dd>
            </div>
            <div>
              <dt>Estimate</dt>
              <dd>{formatTaskEstimate(task.estimatedMinutes)}</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  )
}
