import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { createProjectApi, type Project } from '../../../api/project-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, Spinner } from '../../../ui'
import { useSelectedWorkspace } from '../../workspaces/routes/useSelectedWorkspace'
import { useWorkspaces } from '../../workspaces/state/WorkspaceContext'
import { canManageProjects } from '../project-permissions'
import './ProjectPages.scss'

export type ProjectRouteState = {
  project?: Project
  success?: string
}

const projectDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

export function ProjectListPage() {
  const navigate = useNavigate()
  const workspace = useSelectedWorkspace()
  const { client } = useApiRuntime()
  const { refreshWorkspaces } = useWorkspaces()
  const api = useMemo(() => createProjectApi(client), [client])
  const [projects, setProjects] = useState<Project[]>()
  const [error, setError] = useState<string>()
  const [loadVersion, setLoadVersion] = useState(0)

  useEffect(() => {
    let active = true
    void api
      .listProjects(workspace.id)
      .then((items) => {
        if (active) setProjects(items)
      })
      .catch(async (reason: unknown) => {
        if (!active) return
        if (reason instanceof ApiError && reason.status === 404) {
          await refreshWorkspaces().catch(() => [])
          if (active) navigate('/app', { replace: true })
          return
        }
        setError(
          reason instanceof ApiError && reason.status === 403
            ? 'You do not have permission to view projects in this workspace.'
            : 'Unable to load projects. Please try again.',
        )
      })
    return () => {
      active = false
    }
  }, [api, loadVersion, navigate, refreshWorkspaces, workspace.id])

  function retry() {
    setProjects(undefined)
    setError(undefined)
    setLoadVersion((value) => value + 1)
  }

  if (!projects && !error) {
    return (
      <div className="td-project-page__state" role="status">
        <Spinner /> Loading projects…
      </div>
    )
  }

  if (error) {
    return (
      <Alert variant="error" role="alert" title="Projects unavailable">
        <p>{error}</p>
        <Button size="small" variant="secondary" onClick={retry}>
          Try again
        </Button>
      </Alert>
    )
  }

  return (
    <section className="td-project-page" aria-labelledby="projects-heading">
      <header className="td-project-page__header">
        <div>
          <p className="td-project-page__eyebrow">Workspace projects</p>
          <h1 id="projects-heading">Projects</h1>
          <p>Choose a project to see its work.</p>
        </div>
      </header>

      {projects?.length === 0 ? (
        <div className="td-project-page__empty">
          <h2>No projects yet</h2>
          <p>
            {canManageProjects(workspace.role)
              ? 'Create the first project to organize this workspace.'
              : 'An Owner or Admin can create projects for this workspace.'}
          </p>
        </div>
      ) : (
        <ul className="td-project-list">
          {projects?.map((project) => (
            <li key={project.id}>
              <Link
                to={encodeURIComponent(project.id)}
                state={{ project } satisfies ProjectRouteState}
              >
                <strong>{project.name}</strong>
                <span>{project.description || 'No description'}</span>
                <small>
                  Updated{' '}
                  <time dateTime={project.updatedAt}>
                    {projectDate.format(new Date(project.updatedAt))}
                  </time>
                </small>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
