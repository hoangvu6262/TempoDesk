import { Tooltip } from '@base-ui/react/tooltip'
import type { ReactNode } from 'react'
import { IconButton } from '../../../ui'

type TaskDetailIconActionProps = {
  label: string
  disabled: boolean
  onClick: () => void
  children: ReactNode
}

export function TaskDetailIconAction({
  label,
  disabled,
  onClick,
  children,
}: TaskDetailIconActionProps) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        render={
          <IconButton
            size="small"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
          />
        }
      >
        {children}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner
          side="top"
          sideOffset={4}
          className="td-task-details__tooltip-positioner"
        >
          <Tooltip.Popup className="td-task-details__tooltip">
            {label}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
