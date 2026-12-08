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
    'status' | 'priority' | 'type' | 'dueDate' | 'createdAt' | 'updatedAt'
  >[],
  now: Date,
) {
  const statuses = new Map<
    string,
    { status: WorkTask['status']; count: number }
  >()
  const priorityCounts = { none: 0, low: 0, medium: 0, high: 0, urgent: 0 }
  const typeCounts = { task: 0, subtask: 0, bug: 0, story: 0 }
  const today = localDateKey(now)
  const future = new Date(now)
  future.setDate(now.getDate() + SUMMARY_DAYS)
  const dueThrough = localDateKey(future)
  const past = new Date(now)
  past.setDate(now.getDate() - SUMMARY_DAYS)

  let created = 0
  let updated = 0
  let dueSoon = 0
  let completed = 0
  function isRecent(value: string) {
    const timestamp = Date.parse(value)
    return timestamp >= past.getTime() && timestamp <= now.getTime()
  }
  for (const task of tasks) {
    const status = statuses.get(task.status.id)
    if (status) status.count += 1
    else statuses.set(task.status.id, { status: task.status, count: 1 })

    priorityCounts[task.priority] += 1
    typeCounts[task.type] += 1
    if (isRecent(task.createdAt)) created += 1
    if (isRecent(task.updatedAt)) updated += 1
    if (task.status.category === 'done') completed += 1
    if (
      task.status.category !== 'done' &&
      task.dueDate &&
      task.dueDate >= today &&
      task.dueDate <= dueThrough
    )
      dueSoon += 1
  }
  const statusCounts = [...statuses.values()].sort(
    (left, right) =>
      left.status.sortKey - right.status.sortKey ||
      left.status.name.localeCompare(right.status.name),
  )
  return {
    statusCounts,
    priorityCounts,
    typeCounts,
    created,
    updated,
    dueSoon,
    completed,
  }
}
