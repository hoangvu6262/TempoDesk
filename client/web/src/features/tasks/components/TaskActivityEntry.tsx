import { IconArrowRight } from '@tabler/icons-react'
import type { TaskActivity, TaskPriority } from '../../../api/task-api'
import {
  formatTaskDate,
  formatTaskEstimate,
  TASK_PRIORITIES,
  taskPriorityLabel,
} from '../task-display'
import { TaskPerson } from './TaskPerson'

const eventLabels: Record<string, string> = {
  task_created: 'Created this task',
  task_updated: 'Updated this task',
  assignees_changed: 'Changed assignees',
  labels_changed: 'Changed labels',
  comment_added: 'Added a comment',
  comment_edited: 'Edited a comment',
  task_deleted: 'Deleted this task',
  task_restored: 'Restored this task',
  sprint_changed: 'Changed the sprint',
  sprint_completed: 'Recorded this task in the sprint completion',
  work_session_copied: 'Duplicated a work session',
}

const fieldLabels: Record<string, string> = {
  title: 'Title',
  description: 'Description',
  priority: 'Priority',
  startDate: 'Start date',
  dueDate: 'Due date',
  estimatedMinutes: 'Estimate',
  parentTaskId: 'Parent',
  type: 'Type',
  status: 'Status',
  sprintId: 'Sprint',
  sortKey: 'Rank',
}

const date = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})

function formatValue(
  field: string,
  value: unknown,
  sprintNames: ReadonlyMap<string, string>,
) {
  if (field === 'sprintId') {
    return typeof value === 'string'
      ? (sprintNames.get(value) ?? 'Sprint unavailable')
      : 'Backlog'
  }
  if (value == null || value === '') return 'None'
  if (
    field === 'status' &&
    typeof value === 'object' &&
    'name' in value &&
    typeof value.name === 'string'
  )
    return value.name
  if (field === 'estimatedMinutes' && typeof value === 'number')
    return formatTaskEstimate(value)
  if (typeof value !== 'string') return undefined
  if (field === 'priority' && TASK_PRIORITIES.includes(value as TaskPriority))
    return taskPriorityLabel(value as TaskPriority)
  if (
    (field === 'startDate' || field === 'dueDate') &&
    /^\d{4}-\d{2}-\d{2}$/.test(value)
  )
    return formatTaskDate(value)
  if (field === 'type') return value.charAt(0).toUpperCase() + value.slice(1)
  if (field === 'title') return value
  return undefined
}

export function TaskActivityEntry({
  activity,
  sprintNames,
}: {
  activity: TaskActivity
  sprintNames: ReadonlyMap<string, string>
}) {
  const details = activity.details
  const fields =
    activity.eventType === 'sprint_changed' &&
    details &&
    'destinationSprintId' in details
      ? ([
          [
            'sprintId',
            { from: details.fromSprintId, to: details.destinationSprintId },
          ],
        ] as const)
      : details?.changes && typeof details.changes === 'object'
        ? Object.entries(details.changes)
        : []
  const changes = fields.flatMap(([field, change]) => {
    if (
      !Object.hasOwn(fieldLabels, field) ||
      !change ||
      typeof change !== 'object' ||
      !('from' in change) ||
      !('to' in change)
    )
      return []
    let from = formatValue(field, change.from, sprintNames)
    let to = formatValue(field, change.to, sprintNames)
    if (
      field === 'sortKey' &&
      typeof change.from === 'number' &&
      typeof change.to === 'number'
    ) {
      from = 'Previous position'
      to = change.to < change.from ? 'Ranked higher' : 'Ranked lower'
    }
    return [
      { label: fieldLabels[field], from: from && to ? from : undefined, to },
    ]
  })
  const action =
    changes.length === 1
      ? `Updated the ${changes[0].label}`
      : (eventLabels[activity.eventType] ?? 'Updated this task')
  return (
    <li data-entry="activity">
      <div className="td-task-details__row">
        <TaskPerson email={activity.actorEmail} />
        <span className="td-task-details__history-action">{action}</span>
        <time dateTime={activity.createdAt}>
          {date.format(new Date(activity.createdAt))}
        </time>
      </div>
      {(changes.length > 1 || changes.some(({ from, to }) => from && to)) && (
        <div className="td-task-details__history-changes">
          {changes.map(({ label, from, to }) => (
            <div key={label}>
              {changes.length > 1 && <strong>{label}</strong>}
              {from && to && (
                <span>
                  {from} <IconArrowRight aria-label="to" role="img" /> {to}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </li>
  )
}
