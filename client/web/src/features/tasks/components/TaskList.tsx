import {
  IconCalendar,
  IconCircle,
  IconCircleCheck,
  IconFlag,
  IconProgress,
  IconUser,
} from '@tabler/icons-react'
import { useState, type DragEvent } from 'react'
import { NavLink } from 'react-router'
import type { TaskStatus, WorkTask } from '../../../api/task-api'
import {
  formatTaskDate,
  taskPriorityLabel,
  taskStatusLabel,
} from '../task-display'

const statuses: TaskStatus[] = ['todo', 'in_progress', 'done']

type TaskBoardProps = {
  tasks: WorkTask[]
  workspaceId: string
  projectId: string
  moving: boolean
  onMove?: (
    task: WorkTask,
    status: TaskStatus,
    beforeTaskId: string | null,
  ) => void
}

type BoardPosition = {
  status: TaskStatus
  beforeTaskId: string | null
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
  const StatusIcon =
    task.status === 'done'
      ? IconCircleCheck
      : task.status === 'in_progress'
        ? IconProgress
        : IconCircle

  return (
    <li
      className={nested ? 'td-task-list__subtask' : 'td-task-board__card'}
      data-drop-before={dropBefore || undefined}
      data-dragging={dragging || undefined}
      data-task-id={nested ? undefined : task.id}
    >
      <NavLink
        className={({ isActive }) =>
          `td-task-list__item${isActive ? ' td-task-list__item--active' : ''}`
        }
        to={taskPath}
        draggable={!!onDragStart}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      >
        <span className="td-task-list__title">
          <StatusIcon aria-hidden="true" />
          <strong>{task.title}</strong>
        </span>
        <span className="td-task-list__metadata">
          <span>{taskStatusLabel(task.status)}</span>
          <span>
            <IconFlag aria-hidden="true" />
            {taskPriorityLabel(task.priority)}
          </span>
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
          {!nested && subtasks.length > 0 && (
            <span>
              {subtasks.length} {subtasks.length === 1 ? 'subtask' : 'subtasks'}
            </span>
          )}
        </span>
      </NavLink>
      {children}
      {!nested && subtasks.length > 0 && (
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
      )}
    </li>
  )
}

export function TaskBoard({
  tasks,
  workspaceId,
  projectId,
  moving,
  onMove,
}: TaskBoardProps) {
  const [dragged, setDragged] = useState<WorkTask>()
  const [target, setTarget] = useState<BoardPosition>()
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
      current.beforeTaskId === position.beforeTaskId
        ? current
        : position,
    )
  }

  function drop(event: DragEvent, position: BoardPosition) {
    if (!dragged) return
    event.preventDefault()
    event.stopPropagation()
    const sourceColumn = tasks.filter(
      (task) => task.parentTaskId === null && task.status === dragged.status,
    )
    const next =
      sourceColumn[sourceColumn.findIndex((task) => task.id === dragged.id) + 1]
    if (
      position.status !== dragged.status ||
      position.beforeTaskId !== (next?.id ?? null)
    ) {
      onMove?.(dragged, position.status, position.beforeTaskId)
    }
    endDrag()
  }

  return (
    <div
      className="td-task-board"
      aria-busy={moving}
      onDragLeave={(event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        )
          setTarget(undefined)
      }}
    >
      {statuses.map((status) => {
        const column = tasks.filter(
          (task) => !task.parentTaskId && task.status === status,
        )
        function position(event: DragEvent<HTMLElement>): BoardPosition {
          const cards =
            event.currentTarget.querySelectorAll<HTMLElement>('[data-task-id]')
          const before = Array.from(cards).find((card) => {
            if (card.dataset.taskId === dragged?.id) return false
            const { top, height } = card.getBoundingClientRect()
            return event.clientY < top + height / 2
          })
          return { status, beforeTaskId: before?.dataset.taskId ?? null }
        }
        return (
          <section
            key={status}
            className="td-task-board__column"
            aria-label={taskStatusLabel(status)}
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
              {taskStatusLabel(status)} <span>{column.length}</span>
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
                      target.beforeTaskId === task.id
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
                      <select
                        className="td-task-board__move"
                        aria-label={`Move ${task.title}`}
                        disabled={moving}
                        value=""
                        onChange={({ target: { value } }) => {
                          if (value === 'up')
                            onMove(task, status, column[index - 1].id)
                          else if (value === 'down')
                            onMove(task, status, column[index + 2]?.id ?? null)
                          else {
                            const destination = statuses.find(
                              (item) => item === value,
                            )
                            if (destination) onMove(task, destination, null)
                          }
                        }}
                      >
                        <option value="" disabled>
                          Move…
                        </option>
                        {index > 0 && <option value="up">Move up</option>}
                        {index + 1 < column.length && (
                          <option value="down">Move down</option>
                        )}
                        {statuses
                          .filter((item) => item !== status)
                          .map((item) => (
                            <option key={item} value={item}>
                              {taskStatusLabel(item)}
                            </option>
                          ))}
                      </select>
                    )}
                  </TaskItem>
                )
              })}
            </ul>
            <div
              className="td-task-board__tail"
              data-drop-before={
                (target?.status === status && target.beforeTaskId === null) ||
                undefined
              }
            >
              {column.length === 0 && 'No tasks'}
            </div>
          </section>
        )
      })}
    </div>
  )
}
