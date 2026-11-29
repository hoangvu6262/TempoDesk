import {
  IconCalendar,
  IconCircle,
  IconCircleCheck,
  IconPlus,
  IconProgress,
  IconUser,
} from '@tabler/icons-react'
import {
  useLayoutEffect,
  useRef,
  useState,
  type MouseEventHandler,
  type ReactNode,
} from 'react'
import { NavLink } from 'react-router'
import type { ProjectTaskStatus } from '../../../api/project-task-status-api'
import type { WorkTask } from '../../../api/task-api'
import { IconButton } from '../../../ui'
import { nextBoardAnchor } from '../task-board-view'
import { formatTaskDate } from '../task-display'
import { TaskCardActions } from './TaskCardActions'
import { TaskIconAction } from './TaskIconAction'
import { TaskIdentity } from './TaskIdentity'
import { TaskPriorityLabel } from './TaskPriority'

type TaskBoardProps = {
  tasks: WorkTask[]
  statuses: ProjectTaskStatus[]
  visibleTaskIds: ReadonlySet<string>
  matchedSubtaskParents: ReadonlySet<string>
  workspaceId: string
  projectId: string
  moving: boolean
  onCreate?: (status: string) => void
  onAddStatus?: MouseEventHandler<HTMLButtonElement>
  onMove?: (task: WorkTask, status: string, beforeTaskId: string | null) => void
}

type BoardPosition = {
  status: string
  beforeTaskId: string | null
  markerBeforeId: string | null
}

const taskSensors = [
  PointerSensor.configure({
    activationConstraints: ({ pointerType }) =>
      pointerType === 'touch'
        ? [new PointerActivationConstraints.Delay({ value: 250, tolerance: 5 })]
        : [new PointerActivationConstraints.Distance({ value: 6 })],
  }),
  KeyboardSensor.configure({
    keyboardCodes: {
      ...KeyboardSensor.defaults.keyboardCodes,
      start: ['Space'],
      end: ['Space', 'Tab'],
    },
  }),
]

type TaskItemProps = {
  task: WorkTask
  subtasks: WorkTask[]
  workspaceId: string
  projectId: string
  nested?: boolean
  index?: number
  canMove?: boolean
  dropBefore?: boolean
  expandSubtasks?: boolean
  children?: React.ReactNode
}

function TaskItem({
  task,
  subtasks,
  workspaceId,
  projectId,
  nested = false,
  index,
  canMove = false,
  dropBefore,
  expandSubtasks,
  children,
}: TaskItemProps) {
  const sortable = index !== undefined && !nested
  const dragEnabled = sortable && canMove
  const { ref, handleRef, isDragging } = useSortable({
    id: task.id,
    index: index ?? 0,
    group: task.status.id,
    disabled: !dragEnabled,
    // Keep React's task order in place until the server confirms the move.
    plugins: [SortableKeyboardPlugin],
  })
  const taskPath = `/app/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(task.id)}`
  const hasSubtasks = !nested && subtasks.length > 0
  const StatusIcon =
    task.status.category === 'done'
      ? IconCircleCheck
      : task.status.category === 'in_progress'
        ? IconProgress
        : IconCircle

  return (
    <li
      ref={sortable ? ref : undefined}
      role={sortable ? 'listitem' : undefined}
      tabIndex={sortable ? -1 : undefined}
      className={
        nested
          ? 'td-task-list__subtask'
          : `td-task-board__card${hasSubtasks ? ' td-task-board__card--with-subtasks' : ''}`
      }
      data-drop-before={dropBefore || undefined}
      data-dragging={isDragging || undefined}
      data-task-id={nested ? undefined : task.id}
    >
      <NavLink
        ref={sortable ? handleRef : undefined}
        role={sortable ? 'link' : undefined}
        className={({ isActive }) =>
          `td-task-list__item${isActive ? ' td-task-list__item--active' : ''}${children ? ' td-task-list__item--with-actions' : ''}`
        }
        to={taskPath}
        draggable={false}
        data-drag-enabled={dragEnabled || undefined}
        aria-keyshortcuts={dragEnabled ? 'Space' : undefined}
      >
        <span className="td-task-list__title">
          <StatusIcon aria-hidden="true" data-status={task.status.category} />
          <strong>{task.title}</strong>
        </span>
        <span className="td-task-list__metadata">
          <TaskIdentity task={task} />
          {nested && <span>{task.status.name}</span>}
          <TaskPriorityLabel priority={task.priority} />
          {task.dueDate && (
            <span>
              <IconCalendar aria-hidden="true" />
              {formatTaskDate(task.dueDate)}
            </span>
          )}
          <span>
            <IconUser aria-hidden="true" />
            {task.assignees.length}{' '}
            {task.assignees.length === 1 ? 'assignee' : 'assignees'}
          </span>
        </span>
      </NavLink>
      {children}
      {hasSubtasks && (
        <details
          className="td-task-list__subtask-disclosure"
          open={expandSubtasks}
        >
          <summary>
            {subtasks.length} {subtasks.length === 1 ? 'subtask' : 'subtasks'}
          </summary>
          <ul
            className="td-task-list__subtasks"
            aria-label={`Subtasks for ${task.title}`}
          >
            {subtasks.map((subtask) => (
              <TaskItem
                key={subtask.id}
                task={subtask}
                subtasks={[]}
                workspaceId={workspaceId}
                projectId={projectId}
                nested
              />
            ))}
          </ul>
        </details>
      )}
    </li>
  )
}

function BoardColumn({
  status,
  disabled,
  children,
}: {
  status: ProjectTaskStatus
  disabled: boolean
  children: ReactNode
}) {
  const { ref } = useDroppable({
    id: status.id,
    disabled,
    collisionPriority: -1,
  })
  return (
    <section
      ref={ref}
      className="td-task-board__column"
      aria-label={status.name}
      data-color={status.color}
    >
      {children}
    </section>
  )
}

export function TaskBoard({
  tasks,
  statuses,
  visibleTaskIds,
  matchedSubtaskParents,
  workspaceId,
  projectId,
  moving,
  onMove,
  onCreate,
  onAddStatus,
}: TaskBoardProps) {
  const [target, setTarget] = useState<BoardPosition>()
  const boardRef = useRef<HTMLDivElement>(null)
  const actionFocus = useRef<{ id: string; link?: boolean }>(null)
  useLayoutEffect(() => {
    if (moving || !actionFocus.current) return
    const { id, link } = actionFocus.current
    const escaped = CSS.escape(id)
    const trigger = boardRef.current?.querySelector<HTMLElement>(
      link
        ? `[data-task-id="${escaped}"] > a`
        : `[data-task-action="${escaped}"]`,
    )
    const focusTarget = trigger ?? document.getElementById('project-board-tab')
    focusTarget?.focus()
    actionFocus.current = null
  }, [moving])

  const canMove = !!onMove && !moving
  const columns = statuses.map((status) => {
    const full = tasks.filter(
      (task) => !task.parentTaskId && task.status.id === status.id,
    )
    return {
      status,
      full,
      visible: full.filter(({ id }) => visibleTaskIds.has(id)),
    }
  })
  const visibleColumns = Object.fromEntries(
    columns.map(({ status, visible }) => [status.id, visible]),
  )
  const subtasksByParent = new Map<string, WorkTask[]>()
  for (const task of tasks) {
    if (!task.parentTaskId) continue
    const siblings = subtasksByParent.get(task.parentTaskId) ?? []
    siblings.push(task)
    subtasksByParent.set(task.parentTaskId, siblings)
  }

  function getMove(event: DragOverEvent | DragEndEvent) {
    const { source, target } = event.operation
    if (!canMove || !source || !target) return
    const task = tasks.find(({ id }) => id === source.id)
    if (!task) return
    const reordered = move(visibleColumns, event)
    if (reordered === visibleColumns) return
    const destination = columns.find(({ status }) =>
      reordered[status.id].some(({ id }) => id === task.id),
    )
    if (!destination) return
    const status = destination.status.id
    const cards = reordered[status]
    const index = cards.findIndex(({ id }) => id === task.id)
    const markerBeforeId = cards[index + 1]?.id ?? null
    const previous = cards[index - 1]
    const beforeTaskId =
      markerBeforeId ??
      (previous
        ? nextBoardAnchor(destination.full, task.id, previous.id)
        : null)
    const currentColumn = columns.find(
      ({ status }) => status.id === task.status.id,
    )?.full
    const currentIndex =
      currentColumn?.findIndex(({ id }) => id === task.id) ?? -1
    if (
      status === task.status.id &&
      beforeTaskId === (currentColumn?.[currentIndex + 1]?.id ?? null)
    )
      return
    return { task, position: { status, beforeTaskId, markerBeforeId } }
  }

  function moveFromMenu(
    task: WorkTask,
    status: string,
    beforeTaskId: string | null,
  ) {
    actionFocus.current = { id: task.id }
    onMove?.(task, status, beforeTaskId)
  }

  return (
    <DragDropProvider
      sensors={taskSensors}
      onDragOver={(event) => setTarget(getMove(event)?.position)}
      onDragEnd={(event) => {
        setTarget(undefined)
        if (event.canceled) return
        const result = getMove(event)
        if (!result) return
        const { task, position } = result
        if (event.operation.activatorEvent instanceof KeyboardEvent) {
          actionFocus.current = { id: task.id, link: true }
        }
        onMove?.(task, position.status, position.beforeTaskId)
      }}
    >
      <div className="td-task-board" ref={boardRef} aria-busy={moving}>
        {columns.map(
          ({ status: columnStatus, full: fullColumn, visible: column }) => {
            const { id: status, name } = columnStatus
            return (
              <BoardColumn
                key={status}
                status={columnStatus}
                disabled={!canMove}
              >
                <h3>
                  {name} <span>{column.length}</span>
                </h3>
                <ul className="td-task-list">
                  {column.map((task, index) => {
                    return (
                      <TaskItem
                        key={task.id}
                        task={task}
                        subtasks={subtasksByParent.get(task.id) ?? []}
                        workspaceId={workspaceId}
                        projectId={projectId}
                        expandSubtasks={
                          matchedSubtaskParents.has(task.id) || undefined
                        }
                        index={onMove ? index : undefined}
                        canMove={canMove}
                        dropBefore={
                          target?.status === status &&
                          target.markerBeforeId === task.id
                        }
                      >
                        {onMove && (
                          <TaskCardActions
                            title={task.title}
                            taskId={task.id}
                            disabled={moving}
                            onMoveUp={
                              index > 0
                                ? () =>
                                    moveFromMenu(
                                      task,
                                      status,
                                      column[index - 1].id,
                                    )
                                : undefined
                            }
                            onMoveDown={
                              index + 1 < column.length
                                ? () =>
                                    moveFromMenu(
                                      task,
                                      status,
                                      nextBoardAnchor(
                                        fullColumn,
                                        task.id,
                                        column[index + 1].id,
                                      ),
                                    )
                                : undefined
                            }
                            destinations={statuses
                              .filter((item) => item.id !== status)
                              .map((item) => ({
                                label: `Move to ${item.name}`,
                                run: () => moveFromMenu(task, item.id, null),
                              }))}
                          />
                        )}
                      </TaskItem>
                    )
                  })}
                </ul>
                <div
                  className="td-task-board__tail"
                  data-drop-before={
                    (target?.status === status &&
                      target.markerBeforeId === null) ||
                    undefined
                  }
                >
                  {column.length === 0 && 'No tasks'}
                  {onCreate && (
                    <IconButton
                      className="td-task-board__add"
                      size="small"
                      aria-label={`Create task in ${name}`}
                      disabled={moving}
                      onClick={() => onCreate(status)}
                    >
                      <IconPlus />
                    </IconButton>
                  )}
                </div>
              </BoardColumn>
            )
          },
        )}
        {onAddStatus && (
          <TaskIconAction
            label="Add status"
            variant="secondary"
            aria-haspopup="dialog"
            disabled={moving}
            onClick={onAddStatus}
          >
            <IconPlus aria-hidden="true" />
          </TaskIconAction>
        )}
      </div>
    </DragDropProvider>
  )
}
import {
  KeyboardSensor,
  PointerActivationConstraints,
  PointerSensor,
} from '@dnd-kit/dom'
import { SortableKeyboardPlugin } from '@dnd-kit/dom/sortable'
import { move } from '@dnd-kit/helpers'
import {
  DragDropProvider,
  useDroppable,
  type DragEndEvent,
  type DragOverEvent,
} from '@dnd-kit/react'
import { useSortable } from '@dnd-kit/react/sortable'
