import { Menu } from '@base-ui/react/menu'
import { IconChevronRight, IconDotsVertical } from '@tabler/icons-react'
import { useRef, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import type { ProjectTaskStatus } from '../../../api/project-task-status-api'
import type { TaskDraft, WorkTask } from '../../../api/task-api'
import { IconButton } from '../../../ui'
import { TaskPriorityLabel } from '../../tasks/components/TaskPriority'
import { TaskStatusBadge } from '../../tasks/components/TaskStatusBadge'
import { taskPath, taskPreviewLocation } from '../../tasks/routes/task-path'
import { TASK_PRIORITIES, taskPriorityLabel } from '../../tasks/task-display'

export type BacklogTaskAction = 'assignees' | 'estimate' | 'delete'

type Props = {
  task: WorkTask
  canEdit: boolean
  pending: boolean
  statuses: ProjectTaskStatus[]
  destinations: { id: string | null; label: string }[]
  onMove: (id: string | null) => void
  onCopy: (value: string, kind: 'link' | 'key') => void
  onUpdate: (patch: Partial<TaskDraft>) => void
  onDialog: (kind: BacklogTaskAction, trigger: HTMLElement) => void
}

const menuItem = 'td-task-board__menu-item'
const popup = 'td-task-board__popup td-backlog__menu'
const positioner = 'td-task-board__popup-positioner'

function ActionSubmenu({
  label,
  pending,
  choices,
}: {
  label: string
  pending: boolean
  choices: {
    id: string
    label: string
    content?: ReactNode
    selected?: boolean
    run: () => void
  }[]
}) {
  return (
    <Menu.SubmenuRoot>
      <Menu.SubmenuTrigger
        className={`${menuItem} td-backlog__submenu-trigger`}
        disabled={pending}
      >
        {label}
        <IconChevronRight size={14} aria-hidden="true" />
      </Menu.SubmenuTrigger>
      <Menu.Portal>
        <Menu.Positioner align="start" sideOffset={4} className={positioner}>
          <Menu.Popup className={popup}>
            {choices.map(({ id, label, content, selected, run }) => (
              <Menu.Item
                key={id}
                label={label}
                className={menuItem}
                disabled={pending || selected}
                onClick={run}
              >
                {content ?? label}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.SubmenuRoot>
  )
}

export function BacklogTaskActions({
  task,
  canEdit,
  pending,
  statuses,
  destinations,
  onMove,
  onCopy,
  onUpdate,
  onDialog,
}: Props) {
  const trigger = useRef<HTMLButtonElement>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const openDetails = () =>
    navigate(taskPreviewLocation(location, task), {
      state: { ...location.state, taskPreviewOrigin: location.key },
      preventScrollReset: true,
    })
  const openDialog = (kind: BacklogTaskAction) => {
    if (trigger.current) onDialog(kind, trigger.current)
  }

  return (
    <Menu.Root modal={false}>
      <Menu.Trigger
        ref={trigger}
        render={
          <IconButton
            size="small"
            className="td-backlog__task-actions"
            aria-label={`Actions for ${task.key}`}
          />
        }
      >
        <IconDotsVertical aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className={positioner}>
          <Menu.Popup className={popup}>
            {canEdit && destinations.length > 0 && (
              <>
                <ActionSubmenu
                  label="Move work item"
                  pending={pending}
                  choices={destinations.map(({ id, label }) => ({
                    id: id ?? 'backlog',
                    label,
                    run: () => onMove(id),
                  }))}
                />
                <Menu.Separator className="td-backlog__menu-separator" />
              </>
            )}
            <Menu.Item className={menuItem} onClick={() => void openDetails()}>
              Open details
            </Menu.Item>
            <Menu.Item
              className={menuItem}
              onClick={() =>
                onCopy(
                  new URL(taskPath(task), window.location.origin).href,
                  'link',
                )
              }
            >
              Copy link
            </Menu.Item>
            <Menu.Item
              className={menuItem}
              onClick={() => onCopy(task.key, 'key')}
            >
              Copy key
            </Menu.Item>
            {canEdit && (
              <>
                <Menu.Separator className="td-backlog__menu-separator" />
                <ActionSubmenu
                  label="Change status"
                  pending={pending}
                  choices={statuses.map((status) => ({
                    id: status.id,
                    label: status.name,
                    content: <TaskStatusBadge status={status} />,
                    selected: status.id === task.status.id,
                    run: () => onUpdate({ statusId: status.id }),
                  }))}
                />
                <ActionSubmenu
                  label="Change priority"
                  pending={pending}
                  choices={TASK_PRIORITIES.map((priority) => ({
                    id: priority,
                    label: taskPriorityLabel(priority),
                    content: <TaskPriorityLabel priority={priority} />,
                    selected: priority === task.priority,
                    run: () => onUpdate({ priority }),
                  }))}
                />
                <Menu.Item
                  className={menuItem}
                  disabled={pending}
                  onClick={() => openDialog('assignees')}
                >
                  Assignees
                </Menu.Item>
                <Menu.Item
                  className={menuItem}
                  disabled={pending}
                  onClick={() => openDialog('estimate')}
                >
                  Estimate
                </Menu.Item>
                <Menu.Separator className="td-backlog__menu-separator" />
                <Menu.Item
                  className={`${menuItem} td-backlog__menu-danger`}
                  disabled={pending}
                  onClick={() => openDialog('delete')}
                >
                  Delete
                </Menu.Item>
              </>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
