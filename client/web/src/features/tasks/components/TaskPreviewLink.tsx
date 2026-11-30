import type { ComponentPropsWithRef } from 'react'
import { Link, useLocation } from 'react-router'
import {
  taskPreviewLocation,
  type TaskPreviewTarget,
} from '../routes/task-path'

export function TaskPreviewLink({
  task,
  ...props
}: Omit<ComponentPropsWithRef<typeof Link>, 'to'> & {
  task: TaskPreviewTarget
}) {
  const location = useLocation()
  return (
    <Link
      {...props}
      to={taskPreviewLocation(location, task)}
      state={{ ...location.state, taskPreviewOrigin: location.key }}
      preventScrollReset
    />
  )
}
