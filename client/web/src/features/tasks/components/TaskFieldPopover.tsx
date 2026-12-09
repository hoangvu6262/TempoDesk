import { Popover } from '@base-ui/react/popover'
import { IconChevronDown } from '@tabler/icons-react'
import type { ReactNode } from 'react'

type TaskFieldPopoverProps = {
  label: string
  value: string
  valueContent?: ReactNode
  disabled: boolean
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  children: ReactNode
}

export function TaskFieldPopover({
  label,
  value,
  valueContent,
  disabled,
  isOpen,
  onOpenChange,
  children,
}: TaskFieldPopoverProps) {
  return (
    <Popover.Root open={isOpen} onOpenChange={onOpenChange}>
      <Popover.Trigger
        aria-label={`${label}: ${value}`}
        title={value}
        disabled={disabled && !isOpen}
        className="td-task-details__field-trigger td-task-details__field-trigger--popover"
      >
        <span className="td-task-details__field-value">
          {valueContent ?? value}
        </span>
        <IconChevronDown aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          align="start"
          sideOffset={4}
          className="td-task-details__field-positioner"
        >
          <Popover.Popup className="td-task-details__field-popover">
            <Popover.Title className="td-task-details__field-title">
              {label}
            </Popover.Title>
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
