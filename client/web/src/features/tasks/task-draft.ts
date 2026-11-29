import type { TaskDraft, WorkTask } from '../../api/task-api'

export function toTaskDraft(task: WorkTask): TaskDraft {
  const {
    title,
    type,
    description,
    status,
    priority,
    startDate,
    dueDate,
    estimatedMinutes,
  } = task
  return {
    title,
    type,
    description,
    statusId: status.id,
    priority,
    startDate,
    dueDate,
    estimatedMinutes,
  }
}

export function taskDraftChanges(
  original: TaskDraft,
  draft: TaskDraft,
): Partial<TaskDraft> {
  const fields = Object.keys(original) as (keyof TaskDraft)[]
  return Object.fromEntries(
    fields
      .filter((field) => original[field] !== draft[field])
      .map((field) => [field, draft[field]]),
  )
}
