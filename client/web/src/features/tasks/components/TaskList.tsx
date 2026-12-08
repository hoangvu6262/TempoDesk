import { IconChevronRight, IconPlus } from '@tabler/icons-react'
import {
  useLayoutEffect,
  useRef,
  useState,
  type MouseEventHandler,
  type ReactNode,
} from 'react'
import { useLocation } from 'react-router'
import type { ProjectTaskStatus } from '../../../api/project-task-status-api'
import type { WorkTask } from '../../../api/task-api'
import { IconButton } from '../../../ui'
import { readTaskPreview } from '../routes/task-path'
import { nextBoardAnchor } from '../task-board-view'
import { TaskCardActions } from './TaskCardActions'
import { TaskIconAction } from './TaskIconAction'
import { TaskIdentity } from './TaskIdentity'
import { TaskAssigneeAvatars } from './TaskPerson'
import { TaskPriorityLabel } from './TaskPriority'
import { TaskPreviewLink } from './TaskPreviewLink'

type TaskBoardProps = {
  tasks: WorkTask[]
  statuses: ProjectTaskStatus[]
  visibleTaskIds: ReadonlySet<string>
  matchedSubtaskParents: ReadonlySet<string>
  groupByParent: boolean
  moving: boolean
  onCreate?: (status: string, parentId?: string) => void
  onAddStatus?: MouseEventHandler<HTMLButtonElement>
  onMove?: (task: WorkTask, status: string, beforeTaskId: string | null) => void
}

type BoardPosition = {
  status: string
  beforeTaskId: string | null
  markerBeforeId: string | null
  columnId: string
}

function columnId(parentId: string | null, status: string) {
  return `${parentId ?? 'root'}/${status}`
}

function laneType(parentId: string | null) {
  return parentId ?? 'root'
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
  nested = false,
  index,
  canMove = false,
  dropBefore,
  expandSubtasks,
  children,
}: TaskItemProps) {
  const sortable = index !== undefined && !nested
  const { search, pathname } = useLocation()
  const isActive =
    readTaskPreview(search)?.id === task.id ||
    pathname.endsWith(`/${encodeURIComponent(task.key)}`)
  const dragEnabled = sortable && canMove
  const { ref, handleRef, isDragging } = useSortable({
    id: task.id,
    index: index ?? 0,
    group: columnId(task.parentTaskId, task.status.id),
    type: laneType(task.parentTaskId),
    accept: laneType(task.parentTaskId),
    disabled: !dragEnabled,
    // Keep React's task order in place until the server confirms the move.
    plugins: [SortableKeyboardPlugin],
  })
  const hasSubtasks = !nested && subtasks.length > 0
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
      <TaskPreviewLink
        ref={sortable ? handleRef : undefined}
        role={sortable ? 'link' : undefined}
        className={`td-task-list__item${isActive ? ' td-task-list__item--active' : ''}${children ? ' td-task-list__item--with-actions' : ''}`}
        task={task}
        draggable={false}
        data-drag-enabled={dragEnabled || undefined}
        aria-keyshortcuts={dragEnabled ? 'Space' : undefined}
      >
        <span className="td-task-list__title">
          <strong>{task.title}</strong>
        </span>
        <span className="td-task-list__metadata">
          <TaskIdentity task={task} />
          <span className="td-task-list__card-attributes">
            {task.priority !== 'none' && (
              <TaskPriorityLabel priority={task.priority} iconOnly />
            )}
            <TaskAssigneeAvatars assignees={task.assignees} />
          </span>
        </span>
      </TaskPreviewLink>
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
              <TaskItem key={subtask.id} task={subtask} subtasks={[]} nested />
            ))}
          </ul>
        </details>
      )}
    </li>
  )
}

function BoardColumn({
  status,
  parentId,
  grouped,
  disabled,
  children,
}: {
  status: ProjectTaskStatus
  parentId: string | null
  grouped: boolean
  disabled: boolean
  children: ReactNode
}) {
  const { ref } = useDroppable({
    id: columnId(parentId, status.id),
    accept: laneType(parentId),
    disabled,
    collisionPriority: -1,
  })
  return (
    <section
      ref={ref}
      className="td-task-board__column"
      aria-label={grouped ? undefined : status.name}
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
  groupByParent,
  moving,
  onMove,
  onCreate,
  onAddStatus,
}: TaskBoardProps) {
  const [target, setTarget] = useState<BoardPosition>()
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(
    () => new Set(),
  )
  const boardRef = useRef<HTMLDivElement>(null)
  const actionFocus = useRef<{ id: string; link?: boolean }>(null)
  useLayoutEffect(() => {
    if (moving || !actionFocus.current) return
    const { id, link } = actionFocus.current
    const escaped = CSS.escape(id)
    const trigger = boardRef.current?.querySelector<HTMLElement>(
      link
        ? '[data-task-id="' + escaped + '"] > a'
        : '[data-task-action="' + escaped + '"]',
    )
    const focusTarget = trigger ?? document.getElementById('project-board-tab')
    focusTarget?.focus()
    actionFocus.current = null
  }, [moving])

  const canMove = !!onMove && !moving
  const tasksByParent = new Map<string | null, WorkTask[]>()
  for (const task of tasks) {
    const siblings = tasksByParent.get(task.parentTaskId) ?? []
    siblings.push(task)
    tasksByParent.set(task.parentTaskId, siblings)
  }

  function buildColumns(parentId: string | null, laneTasks: WorkTask[]) {
    return statuses.map((status) => {
      const full = laneTasks.filter((task) => task.status.id === status.id)
      return {
        id: columnId(parentId, status.id),
        parentId,
        status,
        full,
        visible: full.filter(({ id }) => visibleTaskIds.has(id)),
      }
    })
  }

  const rootTasks = tasksByParent.get(null) ?? []
  const rootColumns = buildColumns(null, rootTasks)
  const lanes = groupByParent
    ? rootTasks.flatMap((parent) => {
        const children = tasksByParent.get(parent.id)
        if (!children) return []
        const columns = buildColumns(parent.id, children)
        const count = columns.reduce(
          (total, column) => total + column.visible.length,
          0,
        )
        return count ? [{ parent, columns, count }] : []
      })
    : []
  const allColumns = [
    ...rootColumns,
    ...lanes.flatMap(({ parent, columns }) =>
      collapsed.has(parent.id) ? [] : columns,
    ),
  ]
  const visibleColumns = Object.fromEntries(
    allColumns.map(({ id, visible }) => [id, visible]),
  )

  function getMove(event: DragOverEvent | DragEndEvent) {
    const { source, target } = event.operation
    if (!canMove || !source || !target) return
    const task = tasks.find(({ id }) => id === source.id)
    if (!task) return
    const reordered = move(visibleColumns, event)
    if (reordered === visibleColumns) return
    const destination = allColumns.find(({ id }) =>
      reordered[id]?.some((item) => item.id === task.id),
    )
    if (!destination || destination.parentId !== task.parentTaskId) return
    const status = destination.status.id
    const cards = reordered[destination.id]
    const index = cards.findIndex(({ id }) => id === task.id)
    const markerBeforeId = cards[index + 1]?.id ?? null
    const previous = cards[index - 1]
    const beforeTaskId =
      markerBeforeId ??
      (previous
        ? nextBoardAnchor(destination.full, task.id, previous.id)
        : null)
    const currentColumn = allColumns.find(
      ({ id }) => id === columnId(task.parentTaskId, task.status.id),
    )?.full
    const currentIndex =
      currentColumn?.findIndex(({ id }) => id === task.id) ?? -1
    if (
      status === task.status.id &&
      beforeTaskId === (currentColumn?.[currentIndex + 1]?.id ?? null)
    )
      return
    return {
      task,
      position: {
        status,
        beforeTaskId,
        markerBeforeId,
        columnId: destination.id,
      },
    }
  }

  function moveFromMenu(
    task: WorkTask,
    status: string,
    beforeTaskId: string | null,
  ) {
    actionFocus.current = { id: task.id }
    onMove?.(task, status, beforeTaskId)
  }

  function renderColumns(columns: typeof rootColumns) {
    return columns.map(
      ({ id, parentId, status: columnStatus, full, visible }) => {
        const { id: status, name } = columnStatus
        return (
          <BoardColumn
            key={id}
            parentId={parentId}
            grouped={parentId !== null}
            status={columnStatus}
            disabled={!canMove}
          >
            <h3>
              {name} <span>{visible.length}</span>
            </h3>
            <ul
              className="td-task-list"
              aria-label={parentId ? name : undefined}
            >
              {visible.map((task, index) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  subtasks={
                    matchedSubtaskParents.has(task.id)
                      ? (tasksByParent.get(task.id) ?? [])
                      : []
                  }
                  expandSubtasks={
                    matchedSubtaskParents.has(task.id) || undefined
                  }
                  index={onMove ? index : undefined}
                  canMove={canMove}
                  dropBefore={
                    target?.columnId === id && target.markerBeforeId === task.id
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
                              moveFromMenu(task, status, visible[index - 1].id)
                          : undefined
                      }
                      onMoveDown={
                        index + 1 < visible.length
                          ? () =>
                              moveFromMenu(
                                task,
                                status,
                                nextBoardAnchor(
                                  full,
                                  task.id,
                                  visible[index + 1].id,
                                ),
                              )
                          : undefined
                      }
                      destinations={statuses
                        .filter((item) => item.id !== status)
                        .map((item) => ({
                          label: 'Move to ' + item.name,
                          run: () => moveFromMenu(task, item.id, null),
                        }))}
                    />
                  )}
                </TaskItem>
              ))}
            </ul>
            <div
              className="td-task-board__tail"
              data-drop-before={
                (target?.columnId === id && target.markerBeforeId === null) ||
                undefined
              }
            >
              {onCreate && (
                <IconButton
                  className="td-task-board__add"
                  size="small"
                  aria-label={
                    (parentId ? 'Create subtask in ' : 'Create task in ') + name
                  }
                  disabled={moving}
                  onClick={() => onCreate(status, parentId ?? undefined)}
                >
                  <IconPlus />
                </IconButton>
              )}
            </div>
          </BoardColumn>
        )
      },
    )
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
      <div
        ref={boardRef}
        className="td-task-board-layout"
        data-grouped={groupByParent || undefined}
        aria-busy={moving}
      >
        <div className="td-task-board">
          {renderColumns(rootColumns)}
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
        {lanes.map(({ parent, count, columns }) => {
          const open = !collapsed.has(parent.id)
          const panelId = 'subtask-lane-' + parent.id
          return (
            <section
              key={parent.id}
              className="td-task-board__group"
              aria-label={'Subtasks for ' + parent.title}
            >
              <div className="td-task-board__group-heading">
                <IconButton
                  size="small"
                  aria-label={
                    (open ? 'Collapse' : 'Expand') +
                    ' subtasks for ' +
                    parent.title
                  }
                  aria-expanded={open}
                  aria-controls={panelId}
                  onClick={() =>
                    setCollapsed((current) => {
                      const next = new Set(current)
                      if (next.has(parent.id)) next.delete(parent.id)
                      else next.add(parent.id)
                      return next
                    })
                  }
                >
                  <IconChevronRight />
                </IconButton>
                <h3>
                  <TaskPreviewLink task={parent}>
                    <TaskIdentity task={parent} />
                    <span>{parent.title}</span>
                  </TaskPreviewLink>
                </h3>
                <span
                  className="td-task-board__group-status"
                  data-status={parent.status.category}
                >
                  {parent.status.name}
                </span>
                {parent.assignees.length > 0 && (
                  <TaskAssigneeAvatars assignees={parent.assignees} />
                )}
                <span aria-label={count + ' subtasks'}>{count}</span>
              </div>
              <div
                id={panelId}
                hidden={!open}
                className="td-task-board__group-cells"
                style={{
                  gridTemplateColumns:
                    'repeat(' +
                    statuses.length +
                    ', var(--board-column-width))',
                }}
              >
                {open && renderColumns(columns)}
              </div>
            </section>
          )
        })}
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
