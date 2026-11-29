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
  type DragEvent,
  type MouseEventHandler,
} from 'react'
import { NavLink } from 'react-router'
import type { ProjectTaskStatus } from '../../../api/project-task-status-api'
import type { WorkTask } from '../../../api/task-api'
import { IconButton } from '../../../ui'
import { nextBoardAnchor } from '../task-board-view'
import { formatTaskDate } from '../task-display'
import { TaskCardActions } from './TaskCardActions'
import { TaskIconAction } from './TaskIconAction'
import { TaskPriorityLabel } from './TaskPriority'

type TaskBoardProps = {
  tasks: WorkTask[]
  statuses: ProjectTaskStatus[]
  visibleTaskIds: ReadonlySet<string>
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

type TaskItemProps = {
  task: WorkTask
  subtasks: WorkTask[]
  workspaceId: string
  projectId: string
  nested?: boolean
  onDragStart?: (event: DragEvent<HTMLAnchorElement>) => void
  onDragEnd?: () => void
  dropBefore?: boolean
  dragging?: boolean
  children?: React.ReactNode
}

function TaskItem({
  task,
  subtasks,
  workspaceId,
  projectId,
  nested = false,
  onDragStart,
  onDragEnd,
  dropBefore,
  dragging,
  children,
}: TaskItemProps) {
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
      className={
        nested
          ? 'td-task-list__subtask'
          : `td-task-board__card${hasSubtasks ? ' td-task-board__card--with-subtasks' : ''}`
      }
      data-drop-before={dropBefore || undefined}
      data-dragging={dragging || undefined}
      data-task-id={nested ? undefined : task.id}
    >
      <NavLink
        className={({ isActive }) =>
          `td-task-list__item${isActive ? ' td-task-list__item--active' : ''}${children ? ' td-task-list__item--with-actions' : ''}`
        }
        to={taskPath}
        draggable={!!onDragStart}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      >
        <span className="td-task-list__title">
          <StatusIcon aria-hidden="true" data-status={task.status.category} />
          <strong>{task.title}</strong>
        </span>
        <span className="td-task-list__metadata">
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
        <details className="td-task-list__subtask-disclosure">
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

export function TaskBoard({
  tasks,
  statuses,
  visibleTaskIds,
  workspaceId,
  projectId,
  moving,
  onMove,
  onCreate,
  onAddStatus,
}: TaskBoardProps) {
  const [dragged, setDragged] = useState<WorkTask>()
  const [target, setTarget] = useState<BoardPosition>()
  const boardRef = useRef<HTMLDivElement>(null)
  const actionFocus = useRef<string>(null)
  useLayoutEffect(() => {
    if (moving || !actionFocus.current) return
    const trigger = boardRef.current?.querySelector<HTMLButtonElement>(
      `[data-task-action="${CSS.escape(actionFocus.current)}"]`,
    )
    const focusTarget = trigger ?? document.getElementById('project-board-tab')
    focusTarget?.focus()
    actionFocus.current = null
  }, [moving])

  const canMove = !!onMove && !moving
  const subtasksByParent = new Map<string, WorkTask[]>()
  for (const task of tasks) {
    if (!task.parentTaskId) continue
    const siblings = subtasksByParent.get(task.parentTaskId) ?? []
    siblings.push(task)
    subtasksByParent.set(task.parentTaskId, siblings)
  }

  function endDrag() {
    setDragged(undefined)
    setTarget(undefined)
  }

  function preview(event: DragEvent, position: BoardPosition) {
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = 'move'
    setTarget((current) =>
      current?.status === position.status &&
      current.beforeTaskId === position.beforeTaskId &&
      current.markerBeforeId === position.markerBeforeId
        ? current
        : position,
    )
  }

  function drop(event: DragEvent, position: BoardPosition) {
    if (!dragged) return
    event.preventDefault()
    event.stopPropagation()
    const card =
      event.target instanceof Element
        ? event.target.closest('[data-task-id]')
        : null
    if (card?.getAttribute('data-task-id') === dragged.id) {
      endDrag()
      return
    }
    const sourceColumn = tasks.filter(
      (task) =>
        task.parentTaskId === null && task.status.id === dragged.status.id,
    )
    const next =
      sourceColumn[sourceColumn.findIndex((task) => task.id === dragged.id) + 1]
    if (
      position.status !== dragged.status.id ||
      position.beforeTaskId !== (next?.id ?? null)
    ) {
      onMove?.(dragged, position.status, position.beforeTaskId)
    }
    endDrag()
  }

  function moveFromMenu(
    task: WorkTask,
    status: string,
    beforeTaskId: string | null,
  ) {
    actionFocus.current = task.id
    onMove?.(task, status, beforeTaskId)
  }

  return (
    <div
      className="td-task-board"
      ref={boardRef}
      aria-busy={moving}
      onDragLeave={(event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        )
          setTarget(undefined)
      }}
    >
      {statuses.map(({ id: status, name, color }) => {
        const fullColumn = tasks.filter(
          (task) => !task.parentTaskId && task.status.id === status,
        )
        const column = fullColumn.filter(({ id }) => visibleTaskIds.has(id))
        function position(event: DragEvent<HTMLElement>): BoardPosition {
          const cards =
            event.currentTarget.querySelectorAll<HTMLElement>('[data-task-id]')
          const before = Array.from(cards).find((card) => {
            if (card.dataset.taskId === dragged?.id) return false
            const { top, height } = card.getBoundingClientRect()
            return event.clientY < top + height / 2
          })
          const markerBeforeId = before?.dataset.taskId ?? null
          const last = column.findLast(({ id }) => id !== dragged?.id)
          const beforeTaskId =
            markerBeforeId ??
            (last && dragged
              ? nextBoardAnchor(fullColumn, dragged.id, last.id)
              : null)
          return { status, beforeTaskId, markerBeforeId }
        }
        return (
          <section
            key={status}
            className="td-task-board__column"
            aria-label={name}
            data-color={color}
            onDragOver={
              dragged && canMove
                ? (event) => preview(event, position(event))
                : undefined
            }
            onDrop={
              dragged && canMove
                ? (event) => drop(event, position(event))
                : undefined
            }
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
                    dragging={task.id === dragged?.id}
                    dropBefore={
                      target?.status === status &&
                      target.markerBeforeId === task.id
                    }
                    onDragStart={
                      canMove
                        ? (event) => {
                            event.dataTransfer.effectAllowed = 'move'
                            event.dataTransfer.setData('text/plain', task.title)
                            setDragged(task)
                          }
                        : undefined
                    }
                    onDragEnd={endDrag}
                  >
                    {onMove && (
                      <TaskCardActions
                        title={task.title}
                        taskId={task.id}
                        disabled={moving}
                        onMoveUp={
                          index > 0
                            ? () =>
                                moveFromMenu(task, status, column[index - 1].id)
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
                (target?.status === status && target.markerBeforeId === null) ||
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
          </section>
        )
      })}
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
  )
}
