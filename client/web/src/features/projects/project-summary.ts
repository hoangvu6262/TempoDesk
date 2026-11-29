import type { WorkTask } from '../../api/task-api'

const SUMMARY_DAYS = 7

function localDateKey(date: Date) {
  return [
    String(date.getFullYear()).padStart(4, '0'),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

export function summarizeProjectWork(
  tasks: readonly Pick<
    WorkTask,
    | 'status'
    | 'priority'
    | 'parentTaskId'
    | 'dueDate'
    | 'createdAt'
    | 'updatedAt'
  >[],
  now: Date,
) {
  const statusCounts = { todo: 0, in_progress: 0, done: 0 }
  const priorityCounts = { none: 0, low: 0, medium: 0, high: 0, urgent: 0 }
  const today = localDateKey(now)
  const future = new Date(now)
  future.setDate(now.getDate() + SUMMARY_DAYS)
  const dueThrough = localDateKey(future)
  const past = new Date(now)
  past.setDate(now.getDate() - SUMMARY_DAYS)

  let created = 0
  let updated = 0
  let dueSoon = 0
  let subtasks = 0
  function isRecent(value: string) {
    const timestamp = Date.parse(value)
    return timestamp >= past.getTime() && timestamp <= now.getTime()
  }
  for (const task of tasks) {
    statusCounts[task.status.category] += 1
    priorityCounts[task.priority] += 1
    if (isRecent(task.createdAt)) created += 1
    if (isRecent(task.updatedAt)) updated += 1
    if (task.parentTaskId) subtasks += 1
    if (
      task.status.category !== 'done' &&
      task.dueDate &&
      task.dueDate >= today &&
      task.dueDate <= dueThrough
    )
      dueSoon += 1
  }
  return { statusCounts, priorityCounts, created, updated, dueSoon, subtasks }
}
