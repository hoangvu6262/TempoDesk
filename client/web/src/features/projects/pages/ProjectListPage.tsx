import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  createProjectApi,
  type Project,
  type ProjectDraft,
} from '../../../api/project-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, Spinner } from '../../../ui'
import { useSelectedWorkspace } from '../../workspaces/routes/useSelectedWorkspace'
import { useWorkspaces } from '../../workspaces/state/WorkspaceContext'
import { ProjectForm } from '../components/ProjectForm'
import { projectFieldError, projectRequestError } from '../project-errors'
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
  const [creating, setCreating] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [accessRevoked, setAccessRevoked] = useState(false)
  const [nameError, setNameError] = useState<string>()
  const [descriptionError, setDescriptionError] = useState<string>()
  const [actionError, setActionError] = useState<string>()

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
          const workspaces = await refreshWorkspaces().catch(() => undefined)
          if (
            active &&
            workspaces &&
            !workspaces.some((item) => item.id === workspace.id)
          ) {
            navigate('/app', { replace: true })
          } else if (active) {
            setError('Projects are unavailable for this workspace.')
          }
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

  function cancelCreate() {
    setCreating(false)
    setNameError(undefined)
    setDescriptionError(undefined)
    setActionError(undefined)
  }

  async function createProject(draft: ProjectDraft) {
    setSubmitting(true)
    setNameError(undefined)
    setDescriptionError(undefined)
    setActionError(undefined)
    try {
      const project = await api.createProject(workspace.id, draft)
      setProjects((current) =>
        [...(current ?? []), project].sort((left, right) =>
          left.name.localeCompare(right.name),
        ),
      )
      navigate(encodeURIComponent(project.id), {
        state: {
          project,
          success: 'Project created.',
        } satisfies ProjectRouteState,
      })
      return true
    } catch (reason) {
      setNameError(projectFieldError(reason, 'name'))
      setDescriptionError(projectFieldError(reason, 'description'))
      if (reason instanceof ApiError && reason.status === 403) {
        setAccessRevoked(true)
        setActionError('You no longer have permission to create projects.')
      } else if (reason instanceof ApiError && reason.status === 404) {
        await refreshWorkspaces().catch(() => [])
        navigate('/app', { replace: true })
      } else {
        setActionError(
          projectRequestError(
            reason,
            'Unable to create the project. Please try again.',
          ),
        )
      }
      return false
    } finally {
      setSubmitting(false)
    }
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
        {canManageProjects(workspace.role) && !accessRevoked && !creating && (
          <Button onClick={() => setCreating(true)}>New project</Button>
        )}
      </header>

      {creating && (
        <ProjectForm
          nameError={nameError}
          descriptionError={descriptionError}
          requestError={actionError}
          submitting={submitting}
          disabled={accessRevoked}
          submitLabel="Create project"
          onSubmit={createProject}
          onCancel={cancelCreate}
        />
      )}

      {!creating && projects?.length === 0 ? (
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
