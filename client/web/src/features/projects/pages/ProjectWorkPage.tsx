import { useEffect, useState } from 'react'
import type { Project } from '../../../api/project-api'
import { createTaskApi, type WorkTask } from '../../../api/task-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, Skeleton } from '../../../ui'
import {
  useProjectTaskRoute,
  type ProjectTaskRouteContext,
} from '../../tasks/routes/task-route-context'
import { formatTaskDate } from '../../tasks/task-display'
import { ProjectSummary } from '../components/ProjectSummary'
import './ProjectWorkPage.scss'
import { TaskPreview } from '../../tasks/components/TaskPreview'
import { TaskPreviewLink } from '../../tasks/components/TaskPreviewLink'

const WORK_VIEWS = {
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
  workspace: ProjectTaskRouteContext['workspace']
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
      workspace={workspace}
      project={project}
    />
  )
}

function ProjectWorkContent({
  view,
  workspace,
  project,
}: ProjectWorkContentProps) {
  const workspaceId = workspace.id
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
      <Skeleton
        label="Loading project work"
        layout={view === 'summary' ? 'cards' : 'list'}
      />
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
  function saveTask(task: WorkTask) {
    if (task.workspaceId !== workspaceId || task.projectId !== project.id)
      return false
    setState((current) =>
      current.status === 'ready'
        ? {
            status: 'ready',
            tasks: current.tasks.some(({ id }) => id === task.id)
              ? current.tasks.map((item) => (item.id === task.id ? task : item))
              : [...current.tasks, task],
          }
        : current,
    )
    return true
  }
  return (
    <>
      {view === 'summary' ? (
        <ProjectSummary tasks={state.tasks} description={project.description} />
      ) : (
        <ProjectWorkList view={view} tasks={state.tasks} />
      )}
      <TaskPreview
        source={view === 'summary' ? 'Summary' : WORK_VIEWS[view].label}
        projectContext={{ workspace, project }}
        tasks={state.tasks}
        onSave={saveTask}
      />
    </>
  )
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
    if (view === 'calendar') return task.dueDate !== null
    return task.startDate !== null || task.dueDate !== null
  })
  const dateKey = (task: WorkTask) =>
    view === 'calendar'
      ? (task.dueDate ?? '')
      : (task.startDate ?? task.dueDate ?? '')
  workItems.sort((left, right) => dateKey(left).localeCompare(dateKey(right)))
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
                    <TaskPreviewLink task={task}>{task.title}</TaskPreviewLink>
                  </td>
                  <td>{task.status.name}</td>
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
