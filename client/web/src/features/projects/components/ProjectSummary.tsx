import {
  IconCalendarDue,
  IconCircleCheck,
  IconFilePlus,
  IconPencil,
} from '@tabler/icons-react'
import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import type { WorkTask } from '../../../api/task-api'
import { Select } from '../../../ui'
import { TaskPriorityLabel } from '../../tasks/components/TaskPriority'
import { taskPriorityLabel, taskStatusLabel } from '../../tasks/task-display'
import { summarizeProjectWork } from '../project-summary'
import { TaskPreviewLink } from '../../tasks/components/TaskPreviewLink'

const STATUSES = ['done', 'in_progress', 'todo'] as const
const PRIORITIES = ['urgent', 'high', 'medium', 'low', 'none'] as const
const activityDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

type ProjectSummaryProps = {
  tasks: WorkTask[]
  description: string | null
}

export function ProjectSummary({ tasks, description }: ProjectSummaryProps) {
  const [assignee, setAssignee] = useState('all')
  const assignees = new Map<string, string>()
  for (const task of tasks) {
    for (const { userId, email } of task.assignees) assignees.set(userId, email)
  }
  const options = [
    { value: 'all', label: 'All assignees' },
    { value: 'unassigned', label: 'Unassigned' },
    ...[...assignees]
      .sort(([, left], [, right]) => left.localeCompare(right))
      .map(([value, label]) => ({ value, label })),
  ]
  const visibleTasks = tasks.filter((task) => {
    if (assignee === 'all') return true
    if (assignee === 'unassigned') return task.assignees.length === 0
    return task.assignees.some(({ userId }) => userId === assignee)
  })
  const summary = summarizeProjectWork(visibleTasks, new Date())
  const total = visibleTasks.length
  const donePercent = total ? (summary.statusCounts.done / total) * 100 : 0
  const startedPercent = total
    ? 100 - (summary.statusCounts.todo / total) * 100
    : 0
  const indicators = [
    {
      label: 'Completed',
      period: 'Total',
      count: summary.statusCounts.done,
      icon: IconCircleCheck,
    },
    {
      label: 'Updated',
      period: 'Last 7 days',
      count: summary.updated,
      icon: IconPencil,
    },
    {
      label: 'Created',
      period: 'Last 7 days',
      count: summary.created,
      icon: IconFilePlus,
    },
    {
      label: 'Due soon',
      period: 'Next 7 days',
      count: summary.dueSoon,
      icon: IconCalendarDue,
    },
  ]
  const recentTasks = [...visibleTasks]
    .sort(
      (left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt),
    )
    .slice(0, 5)
  const workTypes = [
    { label: 'Task', count: total - summary.subtasks },
    { label: 'Subtask', count: summary.subtasks },
  ]

  return (
    <section className="td-project-summary" aria-label="Project summary">
      {description && (
        <p className="td-project-summary__description">{description}</p>
      )}
      <div className="td-project-summary__filter">
        <Select
          aria-label="Filter summary by assignee"
          options={options}
          value={assignee}
          onValueChange={setAssignee}
        />
      </div>
      <ul className="td-project-summary__indicators">
        {indicators.map(({ label, period, count, icon: Icon }) => (
          <li key={label} className="td-project-summary__indicator">
            <Icon aria-hidden="true" />
            <div>
              <strong>
                {count} {label.toLowerCase()}
              </strong>
              <small>{period}</small>
            </div>
          </li>
        ))}
      </ul>
      <div className="td-project-summary__grid">
        <section className="td-project-summary__panel">
          <h2>Status overview</h2>
          <Link to="tasks">View board</Link>
          <div className="td-project-summary__status">
            <div
              className={`td-project-summary__ring${total ? ' td-project-summary__ring--filled' : ''}`}
              style={
                {
                  '--done-end': `${donePercent}%`,
                  '--started-end': `${startedPercent}%`,
                } as CSSProperties
              }
            >
              <span>
                <strong>{total}</strong>
                <small>Total work items</small>
              </span>
            </div>
            <ul className="td-project-summary__legend">
              {STATUSES.map((status) => (
                <li key={status}>
                  <i data-status={status} aria-hidden="true" />
                  {taskStatusLabel(status)}: {summary.statusCounts[status]}
                </li>
              ))}
            </ul>
          </div>
        </section>
        <section className="td-project-summary__panel">
          <h2>Recent activity</h2>
          {recentTasks.length === 0 ? (
            <p className="td-project-summary__empty">No activity yet</p>
          ) : (
            <ul className="td-project-summary__activity">
              {recentTasks.map((task) => (
                <li key={task.id}>
                  <TaskPreviewLink task={task}>{task.title}</TaskPreviewLink>
                  <time dateTime={task.updatedAt}>
                    {activityDate.format(new Date(task.updatedAt))}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="td-project-summary__panel">
          <h2>Priority breakdown</h2>
          <ul className="td-project-summary__breakdown">
            {PRIORITIES.map((priority) => (
              <li key={priority}>
                <TaskPriorityLabel priority={priority} />
                <meter
                  aria-label={taskPriorityLabel(priority)}
                  min={0}
                  max={total || 1}
                  value={summary.priorityCounts[priority]}
                />
                <span>{summary.priorityCounts[priority]}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="td-project-summary__panel">
          <h2>Types of work</h2>
          <ul className="td-project-summary__breakdown">
            {workTypes.map(({ label, count }) => (
              <li key={label}>
                <span>{label}</span>
                <meter
                  aria-label={label}
                  min={0}
                  max={total || 1}
                  value={count}
                />
                <span>{count}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </section>
  )
}
