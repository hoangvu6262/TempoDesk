import {
  IconCalendar,
  IconCalendarDue,
  IconChevronRight,
  IconClock,
  IconFlag,
  IconListDetails,
  IconSubtask,
  IconTag,
  IconUser,
  IconUsers,
} from '@tabler/icons-react'
import type { ReactNode } from 'react'
import type { TaskDraft, WorkTask } from '../../../api/task-api'
import { TaskTypeLabel } from './TaskIdentity'
import type { ProjectTaskStatus } from '../../../api/project-task-status-api'
import { Select } from '../../../ui'
import { formatTaskDate, formatTaskEstimate } from '../task-display'
import { TaskDescription } from './TaskDescription'
import { TaskInlineField } from './TaskInlineField'
import { TaskPerson, TaskUnassignedLabel } from './TaskPerson'
import { TaskPriorityLabel, TaskPrioritySelect } from './TaskPriority'

type TaskDetailsViewProps = {
  task: WorkTask
  statuses: ProjectTaskStatus[] | undefined
  heading: ReactNode
  children?: ReactNode
  assigneeEditor?: ReactNode
  labelEditor?: ReactNode
  editor?: ReactNode
  parentLink?: ReactNode
  disabled?: boolean
  onUpdate?: (
    patch: Partial<TaskDraft>,
    successMessage: string,
  ) => Promise<boolean>
}

export function TaskDetailsView({
  task,
  statuses,
  heading,
  children,
  assigneeEditor,
  labelEditor,
  editor,
  parentLink,
  disabled = false,
  onUpdate,
}: TaskDetailsViewProps) {
  return (
    <div className="td-task-details__layout">
      <div className="td-task-details__main">
        {heading}
        {editor}
        <div className="td-task-details__main-content" hidden={!!editor}>
          <TaskDescription
            description={task.description}
            disabled={disabled}
            onSave={
              onUpdate
                ? (description) =>
                    onUpdate({ description }, 'Description updated.')
                : undefined
            }
          />
          {children}
        </div>
      </div>

      <div className="td-task-details__sidebar">
        <div className="td-task-details__status-bar">
          {onUpdate ? (
            <Select
              className={`td-task-details__status td-task-details__status--${task.status.category}`}
              aria-label="Task status"
              value={task.status.id}
              options={(statuses ?? [task.status]).map(({ id, name }) => ({
                value: id,
                label: name,
              }))}
              disabled={disabled || !statuses}
              onValueChange={(value) => {
                if (
                  value !== task.status.id &&
                  statuses?.some(({ id }) => id === value)
                ) {
                  void onUpdate({ statusId: value }, 'Status updated.')
                }
              }}
            />
          ) : (
            <span
              className={`td-task-details__status td-task-details__status--${task.status.category}`}
            >
              <span className="td-visually-hidden">Status: </span>
              {task.status.name}
            </span>
          )}
        </div>
        <details
          className="td-task-details__metadata"
          aria-labelledby="task-metadata-heading"
          open
        >
          <summary id="task-metadata-heading">
            <IconChevronRight aria-hidden="true" /> Details
          </summary>
          <dl className="td-task-details__fields">
            <div>
              <dt>
                <IconUsers aria-hidden="true" /> Assignees
              </dt>
              <dd>
                {assigneeEditor ??
                  (task.assignees.length === 0 ? (
                    <TaskUnassignedLabel />
                  ) : (
                    <ul className="td-task-details__chips">
                      {task.assignees.map(({ userId, email }) => (
                        <li key={userId}>
                          <TaskPerson email={email} />
                        </li>
                      ))}
                    </ul>
                  ))}
              </dd>
            </div>
            {parentLink && (
              <div>
                <dt>
                  <IconSubtask aria-hidden="true" /> Parent
                </dt>
                <dd>{parentLink}</dd>
              </div>
            )}
            <div>
              <dt>
                <IconTag aria-hidden="true" /> Labels
              </dt>
              <dd>
                {labelEditor ??
                  (task.labels.length === 0 ? (
                    <span className="td-task-details__empty">No labels</span>
                  ) : (
                    <ul className="td-task-details__chips">
                      {task.labels.map(({ id, name }) => (
                        <li key={id}>{name}</li>
                      ))}
                    </ul>
                  ))}
              </dd>
            </div>
            <div>
              <dt>
                <IconListDetails aria-hidden="true" /> Type
              </dt>
              <dd>
                <TaskTypeLabel type={task.type} />
              </dd>
            </div>
            <div>
              <dt>
                <IconFlag aria-hidden="true" /> Priority
              </dt>
              <dd>
                {onUpdate ? (
                  <TaskPrioritySelect
                    className="td-task-details__field-trigger"
                    aria-label="Task priority"
                    value={task.priority}
                    disabled={disabled}
                    onValueChange={(priority) => {
                      if (priority !== task.priority) {
                        void onUpdate({ priority }, 'Priority updated.')
                      }
                    }}
                  />
                ) : (
                  <TaskPriorityLabel priority={task.priority} />
                )}
              </dd>
            </div>
            <div>
              <dt>
                <IconCalendarDue aria-hidden="true" /> Due date
              </dt>
              <dd>
                {onUpdate ? (
                  <TaskInlineField
                    label="Due date"
                    value={task.dueDate ?? ''}
                    type="date"
                    disabled={disabled}
                    onSave={(dueDate) =>
                      onUpdate(
                        { dueDate: dueDate || null },
                        'Due date updated.',
                      )
                    }
                  />
                ) : (
                  formatTaskDate(task.dueDate)
                )}
              </dd>
            </div>
            <div>
              <dt>
                <IconCalendar aria-hidden="true" /> Start date
              </dt>
              <dd>
                {onUpdate ? (
                  <TaskInlineField
                    label="Start date"
                    value={task.startDate ?? ''}
                    type="date"
                    disabled={disabled}
                    onSave={(startDate) =>
                      onUpdate(
                        { startDate: startDate || null },
                        'Start date updated.',
                      )
                    }
                  />
                ) : (
                  formatTaskDate(task.startDate)
                )}
              </dd>
            </div>
            <div>
              <dt>
                <IconClock aria-hidden="true" /> Estimate
              </dt>
              <dd>
                {onUpdate ? (
                  <TaskInlineField
                    label="Estimate (minutes)"
                    value={task.estimatedMinutes?.toString() ?? ''}
                    type="number"
                    disabled={disabled}
                    onSave={(minutes) =>
                      onUpdate(
                        { estimatedMinutes: minutes ? Number(minutes) : null },
                        'Estimate updated.',
                      )
                    }
                  />
                ) : (
                  formatTaskEstimate(task.estimatedMinutes)
                )}
              </dd>
            </div>
            <div>
              <dt>
                <IconUser aria-hidden="true" /> Reporter
              </dt>
              <dd>
                {task.reporterEmail ? (
                  <TaskPerson email={task.reporterEmail} />
                ) : (
                  <span className="td-task-details__empty">Not available</span>
                )}
              </dd>
            </div>
          </dl>
        </details>
      </div>
    </div>
  )
}
