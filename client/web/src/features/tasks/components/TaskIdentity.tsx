import {
  IconBookmark,
  IconBug,
  IconSquareCheck,
  IconSquares,
} from '@tabler/icons-react'
import type { TaskType, WorkTask } from '../../../api/task-api'
import { Select, type SelectProps } from '../../../ui'
import './TaskIdentity.scss'

const taskTypeLabels = {
  task: 'Task',
  subtask: 'Subtask',
  story: 'Story',
  bug: 'Bug',
} satisfies Record<TaskType, string>

const taskTypeIcons = {
  task: IconSquareCheck,
  subtask: IconSquares,
  story: IconBookmark,
  bug: IconBug,
}

export function TaskTypeIcon({
  type,
  decorative = false,
}: {
  type: TaskType
  decorative?: boolean
}) {
  const Icon = taskTypeIcons[type]
  const label = taskTypeLabels[type]
  return (
    <span
      className="td-task-type-icon"
      data-type={type}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative || undefined}
      title={decorative ? undefined : label}
    >
      <Icon aria-hidden="true" />
    </span>
  )
}

export function TaskTypeLabel({ type }: { type: TaskType }) {
  return (
    <span className="td-task-identity">
      <TaskTypeIcon type={type} decorative />
      {taskTypeLabels[type]}
    </span>
  )
}

const topLevelTypeOptions = (['task', 'story', 'bug'] as const).map((type) => ({
  value: type,
  label: taskTypeLabels[type],
  icon: <TaskTypeIcon type={type} decorative />,
}))

export function TaskTypeSelect(props: Omit<SelectProps, 'options'>) {
  return <Select {...props} options={topLevelTypeOptions} />
}

export function TaskIdentity({
  task,
}: {
  task: Pick<WorkTask, 'key' | 'type'>
}) {
  return (
    <span className="td-task-identity">
      <TaskTypeIcon type={task.type} />
      {task.key}
    </span>
  )
}
