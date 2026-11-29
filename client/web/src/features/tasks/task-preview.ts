import type { TaskActivity, TaskComment } from '../../api/task-api'

export type TaskTimelineFilter = 'all' | 'comments' | 'history'
type TimelineEntry =
  | { type: 'comment'; item: TaskComment }
  | { type: 'activity'; item: TaskActivity }

export function buildTaskTimeline(
  comments: TaskComment[],
  activity: TaskActivity[],
  filter: TaskTimelineFilter,
) {
  const entries: TimelineEntry[] = []
  if (filter !== 'history') {
    for (const item of comments) entries.push({ type: 'comment', item })
  }
  if (filter !== 'comments') {
    for (const item of activity) {
      if (filter === 'all' && item.eventType === 'comment_added') continue
      entries.push({ type: 'activity', item })
    }
  }
  return entries.sort(
    (left, right) =>
      Date.parse(right.item.createdAt) - Date.parse(left.item.createdAt),
  )
}
