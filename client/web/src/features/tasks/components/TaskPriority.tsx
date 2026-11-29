import {
  IconChevronDown,
  IconChevronUp,
  IconChevronsUp,
  IconEqual,
  IconMinus,
} from '@tabler/icons-react'
import type { TaskPriority } from '../../../api/task-api'
import { Select, type SelectProps } from '../../../ui'
import { TASK_PRIORITIES, taskPriorityLabel } from '../task-display'
import './TaskPriority.scss'

const icons = {
  none: IconMinus,
  low: IconChevronDown,
  medium: IconEqual,
  high: IconChevronUp,
  urgent: IconChevronsUp,
}

function PriorityIcon({ priority }: { priority: TaskPriority }) {
  const Icon = icons[priority]
  return (
    <Icon
      aria-hidden="true"
      className="td-task-priority__icon"
      data-priority={priority}
    />
  )
}

export function TaskPriorityLabel({
  priority,
  iconOnly = false,
}: {
  priority: TaskPriority
  iconOnly?: boolean
}) {
  const label = taskPriorityLabel(priority)
  return (
    <span className="td-task-priority" title={iconOnly ? label : undefined}>
      <PriorityIcon priority={priority} />
      {iconOnly ? <span className="td-visually-hidden">{label}</span> : label}
    </span>
  )
}

const options = TASK_PRIORITIES.map((priority) => ({
  value: priority,
  label: taskPriorityLabel(priority),
  icon: <PriorityIcon priority={priority} />,
}))

type TaskPrioritySelectProps = Omit<
  SelectProps,
  'options' | 'value' | 'onValueChange'
> & {
  value: TaskPriority
  onValueChange: (value: TaskPriority) => void
}

export function TaskPrioritySelect({
  onValueChange,
  ...props
}: TaskPrioritySelectProps) {
  return (
    <Select
      {...props}
      options={options}
      onValueChange={(value) => {
        const option = options.find((option) => option.value === value)
        if (option) onValueChange(option.value)
      }}
    />
  )
}
