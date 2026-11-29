import { Tooltip } from '@base-ui/react/tooltip'
import type { ComponentProps, ReactNode } from 'react'
import { IconButton } from '../../../ui'

type TaskIconActionProps = {
  label: string
  children: ReactNode
} & Pick<
  ComponentProps<typeof IconButton>,
  'variant' | 'disabled' | 'onClick' | 'aria-haspopup'
>

export function TaskIconAction({
  label,
  children,
  ...buttonProps
}: TaskIconActionProps) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        render={<IconButton size="small" aria-label={label} {...buttonProps} />}
      >
        {children}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner
          side="top"
          sideOffset={4}
          className="td-task-details__tooltip-positioner"
        >
          <Tooltip.Popup className="td-task-details__tooltip" role="tooltip">
            {label}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
