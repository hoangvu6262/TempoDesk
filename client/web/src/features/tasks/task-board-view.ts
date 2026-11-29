import type { TaskPriority, WorkTask } from '../../api/task-api'

export type TaskBoardView = {
  query: string
  priorities: TaskPriority[]
  assigneeIds: (string | null)[]
  statusIds: string[]
}

export const EMPTY_BOARD_VIEW: TaskBoardView = {
  query: '',
  priorities: [],
  assigneeIds: [],
  statusIds: [],
}

export function matchesBoardView(
  task: Pick<WorkTask, 'title' | 'key' | 'priority' | 'assignees' | 'status'>,
  view: TaskBoardView,
) {
  const query = view.query.trim().toLowerCase()
  if (
    !task.title.toLowerCase().includes(query) &&
    !task.key.toLowerCase().includes(query)
  ) {
    return false
  }
  if (view.priorities.length && !view.priorities.includes(task.priority)) {
    return false
  }
  if (view.statusIds.length && !view.statusIds.includes(task.status.id))
    return false
  if (!view.assigneeIds.length) return true
  if (!task.assignees.length) return view.assigneeIds.includes(null)
  return task.assignees.some(({ userId }) => view.assigneeIds.includes(userId))
}

export function nextBoardAnchor(
  column: readonly Pick<WorkTask, 'id'>[],
  movingId: string,
  afterId: string,
): string | null {
  const index = column.findIndex(({ id }) => id === afterId)
  if (index < 0) return null
  const next = column[index + 1]
  return (next?.id === movingId ? column[index + 2]?.id : next?.id) ?? null
}
