import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { Project } from '../../../api/project-api'
import { createTaskApi, type WorkTask } from '../../../api/task-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, Spinner } from '../../../ui'
import { useProjectTaskRoute } from '../../tasks/routes/task-route-context'
import { formatTaskDate, taskStatusLabel } from '../../tasks/task-display'
import { ProjectSummary } from '../components/ProjectSummary'
import './ProjectWorkPage.scss'

const WORK_VIEWS = {
  backlog: { label: 'Backlog', empty: 'No work items in To do.' },
  calendar: { label: 'Calendar', empty: 'No work items with a due date.' },
  timeline: {
    label: 'Timeline',
    empty: 'No work items with a start or due date.',
  },
} as const

type WorkView = keyof typeof WORK_VIEWS
type ProjectWorkPageProps = { view: 'summary' | WorkView }
type ProjectWorkContentProps = ProjectWorkPageProps & {
  project: Project
  workspaceId: string
}

type WorkLoadState =
  | { status: 'loading' }
  | { status: 'ready'; tasks: WorkTask[] }
  | { status: 'error'; message: string }

export function ProjectWorkPage({ view }: ProjectWorkPageProps) {
  const { workspace, project } = useProjectTaskRoute()
  return (
    <ProjectWorkContent
      key={project.id}
      view={view}
      workspaceId={workspace.id}
      project={project}
    />
  )
}

function ProjectWorkContent({
  view,
  workspaceId,
  project,
}: ProjectWorkContentProps) {
  const { client } = useApiRuntime()
  const [state, setState] = useState<WorkLoadState>({ status: 'loading' })
  const [loadVersion, setLoadVersion] = useState(0)

  useEffect(() => {
    let isCurrent = true
    void createTaskApi(client)
      .listTasks(workspaceId, project.id)
      .then(
        (tasks) => {
          if (isCurrent) setState({ status: 'ready', tasks })
        },
        (reason: unknown) => {
          if (!isCurrent) return
          const message =
            reason instanceof ApiError && reason.status === 403
              ? 'You do not have permission to view work items in this project.'
              : 'Could not load project work. Please try again.'
          setState({ status: 'error', message })
        },
      )
    return () => {
      isCurrent = false
    }
  }, [client, loadVersion, project.id, workspaceId])

  if (state.status === 'loading') {
    return (
      <div className="td-project-page__state" role="status">
        <Spinner /> Loading project work…
      </div>
    )
  }
  if (state.status === 'error') {
    return (
      <Alert variant="error" role="alert" title="Project work unavailable">
        <p>{state.message}</p>
        <Button
          size="small"
          variant="secondary"
          onClick={() => {
            setState({ status: 'loading' })
            setLoadVersion((version) => version + 1)
          }}
        >
          Try again
        </Button>
      </Alert>
    )
  }
  if (view === 'summary') {
    return (
      <ProjectSummary tasks={state.tasks} description={project.description} />
    )
  }
  return <ProjectWorkList view={view} tasks={state.tasks} />
}

function ProjectWorkList({
  view,
  tasks,
}: {
  view: WorkView
  tasks: WorkTask[]
}) {
  const { label, empty } = WORK_VIEWS[view]
  const workItems = tasks.filter((task) => {
    if (view === 'backlog') return task.status === 'todo'
    if (view === 'calendar') return task.dueDate !== null
    return task.startDate !== null || task.dueDate !== null
  })
  if (view !== 'backlog') {
    const dateKey = (task: WorkTask) =>
      view === 'calendar'
        ? (task.dueDate ?? '')
        : (task.startDate ?? task.dueDate ?? '')
    workItems.sort((left, right) => dateKey(left).localeCompare(dateKey(right)))
  }
  return (
    <section className="td-project-work" aria-label={label}>
      {workItems.length === 0 ? (
        <p>{empty}</p>
      ) : (
        <div className="td-project-table">
          <table aria-label={label}>
            <thead>
              <tr>
                <th scope="col">Work item</th>
                <th scope="col">Status</th>
                {view === 'timeline' && <th scope="col">Start date</th>}
                <th scope="col">Due date</th>
              </tr>
            </thead>
            <tbody>
              {workItems.map((task) => (
                <tr key={task.id}>
                  <td>
                    <Link to={`../tasks/${encodeURIComponent(task.id)}`}>
                      {task.title}
                    </Link>
                  </td>
                  <td>{taskStatusLabel(task.status)}</td>
                  {view === 'timeline' && (
                    <td>{formatTaskDate(task.startDate)}</td>
                  )}
                  <td>{formatTaskDate(task.dueDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
