import {
  IconCalendar,
  IconCircle,
  IconCircleCheck,
  IconFlag,
  IconProgress,
  IconUser,
} from '@tabler/icons-react'
import { NavLink } from 'react-router'
import type { WorkTask } from '../../../api/task-api'
import {
  formatTaskDate,
  taskPriorityLabel,
  taskStatusLabel,
} from '../task-display'

export type TaskListProps = {
  tasks: WorkTask[]
  workspaceId: string
  projectId: string
}

type TaskItemProps = {
  task: WorkTask
  subtasks: WorkTask[]
  workspaceId: string
  projectId: string
  nested?: boolean
}

function TaskItem({
  task,
  subtasks,
  workspaceId,
  projectId,
  nested = false,
}: TaskItemProps) {
  const taskPath = `/app/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(task.id)}`
  const StatusIcon =
    task.status === 'done'
      ? IconCircleCheck
      : task.status === 'in_progress'
        ? IconProgress
        : IconCircle

  return (
    <li className={nested ? 'td-task-list__subtask' : undefined}>
      <NavLink
        className={({ isActive }) =>
          `td-task-list__item${isActive ? ' td-task-list__item--active' : ''}`
        }
        to={taskPath}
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

export function TaskList({ tasks, workspaceId, projectId }: TaskListProps) {
  const subtasksByParent = new Map<string, WorkTask[]>()
  for (const task of tasks) {
    if (!task.parentTaskId) continue
    const siblings = subtasksByParent.get(task.parentTaskId) ?? []
    siblings.push(task)
    subtasksByParent.set(task.parentTaskId, siblings)
  }

  return (
    <ul className="td-task-list" aria-label="Project tasks">
      {tasks
        .filter((task) => task.parentTaskId === null)
        .map((task) => (
          <TaskItem
            key={task.id}
            task={task}
            subtasks={subtasksByParent.get(task.id) ?? []}
            workspaceId={workspaceId}
            projectId={projectId}
          />
        ))}
    </ul>
  )
}
