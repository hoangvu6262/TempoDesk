import { IconCircle, IconCircleCheck, IconProgress } from '@tabler/icons-react'
import type { ProjectTaskStatus } from '../../../api/project-task-status-api'

const statusIcons = {
  todo: IconCircle,
  in_progress: IconProgress,
  done: IconCircleCheck,
}

export function TaskStatusBadge({
  status,
}: {
  status: Pick<ProjectTaskStatus, 'category' | 'color' | 'name'>
}) {
  const Icon = statusIcons[status.category]
  return (
    <span className="td-task-toolbar__status-badge" data-color={status.color}>
      <Icon aria-hidden="true" />
      {status.name}
    </span>
  )
}
