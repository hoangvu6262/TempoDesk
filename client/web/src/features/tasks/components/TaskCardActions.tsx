import { Menu } from '@base-ui/react/menu'
import { IconDots } from '@tabler/icons-react'
import { IconButton } from '../../../ui'

type TaskCardActionsProps = {
  title: string
  taskId: string
  disabled: boolean
  onMoveUp?: () => void
  onMoveDown?: () => void
  destinations: { label: string; run: () => void }[]
}

export function TaskCardActions({
  title,
  taskId,
  disabled,
  onMoveUp,
  onMoveDown,
  destinations,
}: TaskCardActionsProps) {
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger
        disabled={disabled}
        data-task-action={taskId}
        render={
          <IconButton
            size="small"
            className="td-task-board__action-trigger"
            aria-label={`Actions for ${title}`}
            disabled={disabled}
          />
        }
      >
        <IconDots />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          align="end"
          sideOffset={4}
          className="td-task-board__popup-positioner"
        >
          <Menu.Popup className="td-task-board__popup">
            {onMoveUp && (
              <Menu.Item
                className="td-task-board__menu-item"
                onClick={onMoveUp}
              >
                Move up
              </Menu.Item>
            )}
            {onMoveDown && (
              <Menu.Item
                className="td-task-board__menu-item"
                onClick={onMoveDown}
              >
                Move down
              </Menu.Item>
            )}
            {destinations.map(({ label, run }) => (
              <Menu.Item
                key={label}
                className="td-task-board__menu-item"
                onClick={run}
              >
                {label}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
