import {
  IconCalendarDue,
  IconCircleCheck,
  IconFilePlus,
  IconPencil,
} from '@tabler/icons-react'
import type { Options } from 'highcharts'
import { lazy, Suspense, useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { StatusColor } from '../../../api/project-task-status-api'
import type { TaskPriority, WorkTask } from '../../../api/task-api'
import { Select } from '../../../ui'
import {
  TaskIdentity,
  TaskTypeLabel,
} from '../../tasks/components/TaskIdentity'
import { TaskPreviewLink } from '../../tasks/components/TaskPreviewLink'
import { taskPriorityLabel } from '../../tasks/task-display'
import { summarizeProjectWork } from '../project-summary'

const ProjectSummaryChart = lazy(() => import('./ProjectSummaryChart'))
const priorities = ['urgent', 'high', 'medium', 'low', 'none'] as const
const workTypes = [
  { type: 'task', label: 'Task' },
  { type: 'subtask', label: 'Subtask' },
  { type: 'bug', label: 'Bug' },
  { type: 'story', label: 'Story' },
] as const

const statusColors: Record<StatusColor, string> = {
  gray: '#7d8ca5',
  blue: '#5290dc',
  green: '#36a183',
  purple: '#926ccb',
  orange: '#dc9b47',
  red: '#db6e70',
}
const priorityColors: Record<TaskPriority, string> = {
  urgent: '#c44967',
  high: '#d96f5d',
  medium: '#ac762c',
  low: '#5591cc',
  none: '#758195',
}
const activityDate = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})

function projectStatusColors(tasks: WorkTask[]) {
  const statuses = [
    ...new Map(tasks.map(({ status }) => [status.id, status])).values(),
  ].sort(
    (left, right) =>
      left.sortKey - right.sortKey || left.id.localeCompare(right.id),
  )
  const reserved = new Set(statuses.map((status) => statusColors[status.color]))
  const unused = Object.values(statusColors).filter(
    (color) => !reserved.has(color),
  )
  const used = new Set<string>()
  let fallbackIndex = 0

  return new Map(
    statuses.map((status) => {
      const base = statusColors[status.color]
      const color = used.has(base)
        ? (unused.shift() ??
          `hsl(${(fallbackIndex++ * 137.5 + 190) % 360}, 57%, 46%)`)
        : base
      used.add(color)
      return [status.id, color]
    }),
  )
}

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
  const visibleTasks = useMemo(
    () =>
      tasks.filter((task) => {
        if (assignee === 'all') return true
        if (assignee === 'unassigned') return task.assignees.length === 0
        return task.assignees.some(({ userId }) => userId === assignee)
      }),
    [assignee, tasks],
  )
  const summary = useMemo(
    () => summarizeProjectWork(visibleTasks, new Date()),
    [visibleTasks],
  )
  const { statusCounts, priorityCounts } = summary
  const total = visibleTasks.length
  const chartColors = useMemo(() => projectStatusColors(tasks), [tasks])

  const statusChart = useMemo<Options>(
    () => ({
      chart: { height: 180, spacing: [2, 2, 14, 2] },
      accessibility: {
        description: 'Work items grouped by current board column.',
      },
      plotOptions: {
        pie: {
          size: '96%',
          innerSize: '74%',
          center: ['50%', '50%'],
          allowPointSelect: false,
          borderColor: 'var(--summary-panel)',
          borderWidth: 1,
          dataLabels: { enabled: false },
        },
      },
      series: [
        {
          type: 'pie',
          name: 'Work items',
          data: statusCounts.map(({ status, count }) => ({
            name: status.name,
            color: chartColors.get(status.id),
            y: count,
          })),
        },
      ],
    }),
    [chartColors, statusCounts],
  )

  const priorityChart = useMemo<Options>(
    () => ({
      chart: { height: 192, spacing: [6, 0, 19, 0] },
      accessibility: { description: 'Count of work items by priority.' },
      xAxis: {
        categories: priorities.map(taskPriorityLabel),
        tickLength: 0,
        lineColor: 'var(--summary-border)',
        labels: { style: { color: 'var(--summary-muted)', fontSize: '11px' } },
      },
      yAxis: {
        title: { text: '' },
        min: 0,
        allowDecimals: false,
        gridLineColor: 'var(--summary-border)',
        labels: { style: { color: 'var(--summary-muted)', fontSize: '11px' } },
      },
      plotOptions: { column: { borderWidth: 0, maxPointWidth: 38 } },
      series: [
        {
          type: 'column',
          name: 'Work items',
          data: priorities.map((priority) => ({
            color: priorityColors[priority],
            y: priorityCounts[priority],
          })),
        },
      ],
    }),
    [priorityCounts],
  )

  const indicators = [
    {
      label: 'completed',
      period: 'Current total',
      count: summary.completed,
      icon: IconCircleCheck,
    },
    {
      label: 'updated',
      period: 'Last 7 days',
      count: summary.updated,
      icon: IconPencil,
    },
    {
      label: 'created',
      period: 'Last 7 days',
      count: summary.created,
      icon: IconFilePlus,
    },
    {
      label: 'due soon',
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

  return (
    <section className="td-project-summary" aria-label="Project summary">
      <div className="td-project-summary__toolbar">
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
      </div>
      <ul className="td-project-summary__indicators">
        {indicators.map(({ label, period, count, icon: Icon }) => (
          <li key={label} className="td-project-summary__indicator">
            <span className="td-project-summary__metric-icon">
              <Icon aria-hidden="true" />
            </span>
            <div>
              <strong>
                <span>{count}</span> {label}
              </strong>
              <small>{period}</small>
            </div>
          </li>
        ))}
      </ul>
      <div className="td-project-summary__grid">
        <section
          className="td-project-summary__panel"
          aria-labelledby="summary-status"
        >
          <header className="td-project-summary__panel-heading">
            <h2 id="summary-status">Status overview</h2>
            <Link to="tasks">View board</Link>
          </header>
          <div className="td-project-summary__status">
            <div className="td-project-summary__donut">
              {total > 0 ? (
                <Suspense
                  fallback={
                    <div className="td-project-summary__chart-placeholder" />
                  }
                >
                  <ProjectSummaryChart options={statusChart} />
                </Suspense>
              ) : (
                <div
                  className="td-project-summary__empty-ring"
                  aria-hidden="true"
                />
              )}
              <div className="td-project-summary__donut-total">
                <strong>{total}</strong>
                <small>Work items</small>
              </div>
            </div>
            {statusCounts.length ? (
              <ul
                className="td-project-summary__legend"
                aria-label="Work items by board column"
              >
                {statusCounts.map(({ status, count }) => (
                  <li key={status.id}>
                    <i
                      style={{ backgroundColor: chartColors.get(status.id) }}
                      aria-hidden="true"
                    />
                    <span>{status.name}</span>
                    <strong>{count}</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="td-project-summary__empty">
                No work items in this view.
              </p>
            )}
          </div>
        </section>
        <section
          className="td-project-summary__panel"
          aria-labelledby="summary-updates"
        >
          <header className="td-project-summary__panel-heading">
            <h2 id="summary-updates">Recent updates</h2>
            <small>Last 5 work items</small>
          </header>
          {recentTasks.length === 0 ? (
            <p className="td-project-summary__empty">No updates yet.</p>
          ) : (
            <ul className="td-project-summary__activity">
              {recentTasks.map((task) => (
                <li key={task.id}>
                  <div>
                    <TaskIdentity task={task} />
                    <TaskPreviewLink task={task}>{task.title}</TaskPreviewLink>
                  </div>
                  <time dateTime={task.updatedAt}>
                    {activityDate.format(new Date(task.updatedAt))}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section
          className="td-project-summary__panel"
          aria-labelledby="summary-priority"
        >
          <header className="td-project-summary__panel-heading">
            <h2 id="summary-priority">Priority breakdown</h2>
            <small>Work items by priority</small>
          </header>
          <Suspense
            fallback={<div className="td-project-summary__chart-placeholder" />}
          >
            <ProjectSummaryChart options={priorityChart} />
          </Suspense>
        </section>
        <section
          className="td-project-summary__panel"
          aria-labelledby="summary-types"
        >
          <header className="td-project-summary__panel-heading">
            <h2 id="summary-types">Types of work</h2>
            <small>Share of work items</small>
          </header>
          <ul className="td-project-summary__breakdown">
            {workTypes.map(({ type, label }) => {
              const percent = total
                ? Math.round((summary.typeCounts[type] / total) * 100)
                : 0
              return (
                <li key={type} data-type={type}>
                  <TaskTypeLabel type={type} />
                  <meter aria-label={label} min={0} max={100} value={percent} />
                  <strong>{percent}%</strong>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </section>
  )
}
