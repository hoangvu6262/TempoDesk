import {
  IconCalendar,
  IconColumns,
  IconFileText,
  IconForms,
  IconGlobe,
  IconListDetails,
  IconTimeline,
} from '@tabler/icons-react'
import { useEffect, useMemo, useState } from 'react'
import {
  Link,
  Navigate,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router'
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
import { projectPath } from '../project-path'
import type { ProjectTaskRouteContext } from '../../tasks/routes/task-route-context'
import type { ProjectRouteState } from './ProjectListPage'
import './ProjectPages.scss'

const PROJECT_TABS = [
  { to: '.', label: 'Summary', icon: IconGlobe },
  { to: 'backlog', label: 'Backlog', icon: IconListDetails },
  { to: 'tasks', label: 'Board', icon: IconColumns, id: 'project-board-tab' },
  { to: 'calendar', label: 'Calendar', icon: IconCalendar },
  { to: 'timeline', label: 'Timeline', icon: IconTimeline },
  { label: 'Docs', icon: IconFileText },
  { label: 'Forms', icon: IconForms },
] as const

export function ProjectDetailsPage() {
  const { projectId } = useParams()
  return <ProjectDetailsContent key={projectId} />
}

function ProjectDetailsContent() {
  const { projectId: projectReference } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const workspace = useSelectedWorkspace()
  const { client } = useApiRuntime()
  const { refreshWorkspaces } = useWorkspaces()
  const api = useMemo(() => createProjectApi(client), [client])
  const routeState = location.state as ProjectRouteState | null
  const stateProject = routeState?.project
  const cachedProject =
    stateProject &&
    (stateProject.id === projectReference ||
      stateProject.key === projectReference)
      ? stateProject
      : undefined
  const [project, setProject] = useState<Project | undefined>(cachedProject)
  const projectId = project?.id
  const [error, setError] = useState<string>()
  const [notFound, setNotFound] = useState(false)
  const [loadVersion, setLoadVersion] = useState(0)
  const [editing, setEditing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [accessRevoked, setAccessRevoked] = useState(false)
  const [nameError, setNameError] = useState<string>()
  const [descriptionError, setDescriptionError] = useState<string>()
  const [actionError, setActionError] = useState<string>()
  const [success, setSuccess] = useState(routeState?.success)

  useEffect(() => {
    if (!projectReference || cachedProject) return
    let active = true
    const request = /^[A-Z][A-Z0-9]{1,7}$/i.test(projectReference)
      ? api
          .listProjects(workspace.id)
          .then((projects) =>
            projects.find(({ key }) => key === projectReference.toUpperCase()),
          )
      : api.getProject(workspace.id, projectReference)
    void request
      .then((item) => {
        if (!active) return
        if (item) setProject(item)
        else setNotFound(true)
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
    projectReference,
    refreshWorkspaces,
    workspace.id,
  ])

  function retry() {
    setProject(undefined)
    setError(undefined)
    setNotFound(false)
    setLoadVersion((value) => value + 1)
  }

  function startEdit() {
    setNameError(undefined)
    setDescriptionError(undefined)
    setActionError(undefined)
    setSuccess(undefined)
    setEditing(true)
  }

  function cancelEdit() {
    setNameError(undefined)
    setDescriptionError(undefined)
    setActionError(undefined)
    setEditing(false)
  }

  async function saveProject(draft: ProjectDraft) {
    if (!projectId) return false
    setSubmitting(true)
    setNameError(undefined)
    setDescriptionError(undefined)
    setActionError(undefined)
    try {
      const updatedProject = await api.updateProject(
        workspace.id,
        projectId,
        draft,
      )
      setProject(updatedProject)
      setEditing(false)
      setSuccess('Project updated.')
      navigate('.', {
        replace: true,
        state: { project: updatedProject } satisfies ProjectRouteState,
      })
      return true
    } catch (reason) {
      setNameError(projectFieldError(reason, 'name'))
      setDescriptionError(projectFieldError(reason, 'description'))
      if (reason instanceof ApiError && reason.status === 403) {
        setAccessRevoked(true)
        setActionError('You no longer have permission to edit this project.')
      } else if (reason instanceof ApiError && reason.status === 404) {
        const workspaces = await refreshWorkspaces().catch(() => undefined)
        if (
          workspaces &&
          !workspaces.some((item) => item.id === workspace.id)
        ) {
          navigate('/app', { replace: true })
        } else {
          setNotFound(true)
        }
      } else {
        setActionError(
          projectRequestError(
            reason,
            'Unable to update the project. Please try again.',
          ),
        )
      }
      return false
    } finally {
      setSubmitting(false)
    }
  }

  if (!projectReference || notFound) {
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

  const currentPath = location.pathname.replace(/\/+$/, '')
  const suffix = currentPath.split('/').slice(6).join('/')
  const canonicalPath =
    projectPath(workspace.id, project.key) + (suffix ? `/${suffix}` : '')
  if (canonicalPath !== currentPath) {
    return (
      <Navigate
        replace
        to={{
          pathname: canonicalPath,
          search: location.search,
          hash: location.hash,
        }}
        state={{ project }}
      />
    )
  }

  return (
    <article
      className="td-project-page td-project-page--wide"
      aria-labelledby="project-heading"
    >
      <Link className="td-project-page__back" to="../">
        ← Projects
      </Link>
      <header className="td-project-page__header">
        <div>
          <h1 id="project-heading">{project.name}</h1>
        </div>
        {canManageProjects(workspace.role) && !accessRevoked && !editing && (
          <Button variant="secondary" onClick={startEdit}>
            Edit project
          </Button>
        )}
      </header>
      {success && (
        <p className="td-project-page__success" role="status">
          {success}
        </p>
      )}
      {editing ? (
        <ProjectForm
          projectKey={project.key}
          initialValue={{
            name: project.name,
            description: project.description ?? '',
          }}
          nameError={nameError}
          descriptionError={descriptionError}
          requestError={actionError}
          submitting={submitting}
          disabled={accessRevoked}
          submitLabel="Save changes"
          onSubmit={saveProject}
          onCancel={cancelEdit}
        />
      ) : (
        <>
          <nav className="td-project-page__tabs" aria-label="Project">
            {PROJECT_TABS.map(({ label, icon: Icon, ...tab }) =>
              'to' in tab ? (
                <NavLink
                  key={label}
                  to={tab.to}
                  end={tab.to === '.'}
                  id={'id' in tab ? tab.id : undefined}
                >
                  <Icon aria-hidden="true" /> {label}
                </NavLink>
              ) : (
                <span
                  key={label}
                  aria-disabled="true"
                  title={`${label} is not available yet`}
                >
                  <Icon aria-hidden="true" /> {label}
                </span>
              ),
            )}
          </nav>
          <Outlet
            context={{ workspace, project } satisfies ProjectTaskRouteContext}
          />
        </>
      )}
    </article>
  )
}
