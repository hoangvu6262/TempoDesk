import type { TaskPriority, TaskStatus } from '../../api/task-api'

export const TASK_PRIORITIES = [
  'none',
  'low',
  'medium',
  'high',
  'urgent',
] as const

const TASK_STATUS_LABELS = {
  todo: 'To do',
  in_progress: 'In progress',
  done: 'Done',
} satisfies Record<TaskStatus, string>

const TASK_PRIORITY_LABELS = {
  none: 'No priority',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
} satisfies Record<TaskPriority, string>

const taskDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

export function taskStatusLabel(status: TaskStatus) {
  return TASK_STATUS_LABELS[status]
}

export function taskPriorityLabel(priority: TaskPriority) {
  return TASK_PRIORITY_LABELS[priority]
}

export function formatTaskDate(value: string | null) {
  return value ? taskDate.format(new Date(`${value}T00:00:00`)) : 'Not set'
}

export function formatTaskEstimate(minutes: number | null) {
  if (minutes === null) return 'Not set'
  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60
  if (hours === 0) return `${remainingMinutes}m`
  return remainingMinutes === 0 ? `${hours}h` : `${hours}h ${remainingMinutes}m`
}
