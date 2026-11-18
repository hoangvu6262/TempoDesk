import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { createProjectApi, type Project } from '../../../api/project-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, Spinner } from '../../../ui'
import { useSelectedWorkspace } from '../../workspaces/routes/useSelectedWorkspace'
import { useWorkspaces } from '../../workspaces/state/WorkspaceContext'
import type { ProjectRouteState } from './ProjectListPage'
import './ProjectPages.scss'

const projectDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

export function ProjectDetailsPage() {
  const { projectId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const workspace = useSelectedWorkspace()
  const { client } = useApiRuntime()
  const { refreshWorkspaces } = useWorkspaces()
  const api = useMemo(() => createProjectApi(client), [client])
  const routeState = location.state as ProjectRouteState | null
  const stateProject = routeState?.project
  const cachedProject =
    stateProject?.id === projectId ? stateProject : undefined
  const [project, setProject] = useState<Project | undefined>(cachedProject)
  const [error, setError] = useState<string>()
  const [notFound, setNotFound] = useState(false)
  const [loadVersion, setLoadVersion] = useState(0)

  useEffect(() => {
    if (!projectId || cachedProject) return
    let active = true
    void api
      .getProject(workspace.id, projectId)
      .then((item) => {
        if (active) setProject(item)
      })
      .catch(async (reason: unknown) => {
        if (!active) return
        if (reason instanceof ApiError && reason.status === 404) {
          const workspaces = await refreshWorkspaces().catch(() => undefined)
          if (
            active &&
            workspaces &&
            !workspaces.some((item) => item.id === workspace.id)
          ) {
            navigate('/app', { replace: true })
          } else if (active) {
            setNotFound(true)
          }
          return
        }
        setError(
          reason instanceof ApiError && reason.status === 403
            ? 'You do not have permission to view this project.'
            : 'Unable to load this project. Please try again.',
        )
      })
    return () => {
      active = false
    }
  }, [
    api,
    cachedProject,
    loadVersion,
    navigate,
    projectId,
    refreshWorkspaces,
    workspace.id,
  ])

  function retry() {
    setProject(undefined)
    setError(undefined)
    setNotFound(false)
    setLoadVersion((value) => value + 1)
  }

  if (!projectId || notFound) {
    return (
      <section className="td-project-page__empty">
        <h1>Project not found</h1>
        <p>This project is unavailable in the current workspace.</p>
        <Link to="../">Back to projects</Link>
      </section>
    )
  }

  if (error) {
    return (
      <Alert variant="error" role="alert" title="Project unavailable">
        <p>{error}</p>
        <Button size="small" variant="secondary" onClick={retry}>
          Try again
        </Button>
      </Alert>
    )
  }

  if (!project) {
    return (
      <div className="td-project-page__state" role="status">
        <Spinner /> Loading project…
      </div>
    )
  }

  return (
    <article className="td-project-page" aria-labelledby="project-heading">
      <Link className="td-project-page__back" to="../">
        ← Projects
      </Link>
      <p className="td-project-page__eyebrow">Project</p>
      <h1 id="project-heading">{project.name}</h1>
      <p className="td-project-page__description">
        {project.description || 'No description'}
      </p>
      <p className="td-project-page__meta">
        Updated{' '}
        <time dateTime={project.updatedAt}>
          {projectDate.format(new Date(project.updatedAt))}
        </time>
      </p>
    </article>
  )
}
