import { IconFolder, IconSearch } from '@tabler/icons-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  createProjectApi,
  type Project,
  type ProjectDraft,
} from '../../../api/project-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, Input, Spinner } from '../../../ui'
import { useSelectedWorkspace } from '../../workspaces/routes/useSelectedWorkspace'
import { useWorkspaces } from '../../workspaces/state/WorkspaceContext'
import { ProjectForm } from '../components/ProjectForm'
import { projectPath } from '../project-path'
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
  const [keyError, setKeyError] = useState<string>()
  const [descriptionError, setDescriptionError] = useState<string>()
  const [actionError, setActionError] = useState<string>()
  const [query, setQuery] = useState('')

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

  useEffect(() => {
    if (!creating) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || submitting) return
      setCreating(false)
      setNameError(undefined)
      setKeyError(undefined)
      setDescriptionError(undefined)
      setActionError(undefined)
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [creating, submitting])

  function retry() {
    setProjects(undefined)
    setError(undefined)
    setLoadVersion((value) => value + 1)
  }

  function cancelCreate() {
    setCreating(false)
    setNameError(undefined)
    setKeyError(undefined)
    setDescriptionError(undefined)
    setActionError(undefined)
  }

  async function createProject(draft: ProjectDraft) {
    setSubmitting(true)
    setNameError(undefined)
    setKeyError(undefined)
    setDescriptionError(undefined)
    setActionError(undefined)
    try {
      const project = await api.createProject(workspace.id, draft)
      setProjects((current) =>
        [...(current ?? []), project].sort((left, right) =>
          left.name.localeCompare(right.name),
        ),
      )
      navigate(projectPath(workspace.id, project.key), {
        state: {
          project,
          success: 'Project created.',
        } satisfies ProjectRouteState,
      })
      return true
    } catch (reason) {
      setNameError(projectFieldError(reason, 'name'))
      const projectKeyError = projectFieldError(reason, 'key')
      setKeyError(projectKeyError)
      setDescriptionError(projectFieldError(reason, 'description'))
      if (reason instanceof ApiError && reason.status === 403) {
        setAccessRevoked(true)
        setActionError('You no longer have permission to create projects.')
      } else if (reason instanceof ApiError && reason.status === 404) {
        await refreshWorkspaces().catch(() => [])
        navigate('/app', { replace: true })
      } else if (!projectKeyError) {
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

  if (!projects) {
    return (
      <div className="td-project-page__state" role="status">
        <Spinner /> Loading projects…
      </div>
    )
  }

  const searchTerm = query.trim().toLowerCase()
  const visibleProjects = projects.filter(({ name }) =>
    name.toLowerCase().includes(searchTerm),
  )

  return (
    <section className="td-project-page" aria-labelledby="projects-heading">
      <header className="td-project-page__header">
        <div>
          <p className="td-project-page__eyebrow">{workspace.name}</p>
          <h1 id="projects-heading">Projects</h1>
        </div>
        {canManageProjects(workspace.role) && !accessRevoked && (
          <Button size="small" onClick={() => setCreating(true)}>
            New project
          </Button>
        )}
      </header>

      {creating && (
        <div
          className="td-project-modal"
          onClick={(event) => {
            if (event.target === event.currentTarget && !submitting) {
              cancelCreate()
            }
          }}
        >
          <section
            className="td-project-modal__dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-create-heading"
          >
            <header className="td-project-modal__header">
              <h2 id="project-create-heading">New project</h2>
              <Button
                size="small"
                variant="ghost"
                disabled={submitting}
                onClick={cancelCreate}
              >
                Close
              </Button>
            </header>
            <ProjectForm
              nameError={nameError}
              keyError={keyError}
              descriptionError={descriptionError}
              requestError={actionError}
              submitting={submitting}
              disabled={accessRevoked}
              submitLabel="Create project"
              onSubmit={createProject}
              onCancel={cancelCreate}
            />
          </section>
        </div>
      )}

      {projects.length === 0 ? (
        <div className="td-project-page__empty">
          <h2>No projects yet</h2>
          <p>
            {canManageProjects(workspace.role)
              ? 'Create the first project to organize this workspace.'
              : 'An Owner or Admin can create projects for this workspace.'}
          </p>
        </div>
      ) : (
        <>
          <div className="td-project-page__search">
            <IconSearch
              className="td-project-page__search-icon"
              aria-hidden="true"
            />
            <Input
              className="td-project-page__search-input"
              type="search"
              aria-label="Search projects"
              placeholder="Search projects"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          {visibleProjects.length === 0 ? (
            <p className="td-project-page__no-matches" role="status">
              No projects match your search.
            </p>
          ) : (
            <div className="td-project-table">
              <table aria-label={`Projects in ${workspace.name}`}>
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Description</th>
                    <th scope="col">Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleProjects.map((project) => (
                    <tr key={project.id}>
                      <td>
                        <Link
                          to={projectPath(workspace.id, project.key)}
                          state={{ project } satisfies ProjectRouteState}
                        >
                          <IconFolder aria-hidden="true" /> {project.name}
                        </Link>
                      </td>
                      <td>{project.description || '—'}</td>
                      <td>
                        <time dateTime={project.updatedAt}>
                          {projectDate.format(new Date(project.updatedAt))}
                        </time>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  )
}
