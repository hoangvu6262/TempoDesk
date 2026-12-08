import { useAppToast } from '../../../app/useAppToast'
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
import {
  PROJECT_REQUEST_MESSAGE,
  PROJECT_TEMPLATE_REQUEST_MESSAGE,
} from '../../../constants/project-request-messages'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, Skeleton } from '../../../ui'
import { useSelectedWorkspace } from '../../workspaces/routes/useSelectedWorkspace'
import { useWorkspaces } from '../../workspaces/state/WorkspaceContext'
import { ProjectForm } from '../components/ProjectForm'
import { TemplateMutationDialog } from '../components/TemplateMutationDialog'
import type { ProjectTemplateMetadata } from '../../../api/project-template-api'
import { useProjectTemplateApi } from '../project-templates'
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
  const notify = useAppToast()
  const { projectId: projectReference } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const workspace = useSelectedWorkspace()
  const { client } = useApiRuntime()
  const { refreshWorkspaces } = useWorkspaces()
  const api = useMemo(() => createProjectApi(client), [client])
  const templateApi = useProjectTemplateApi(workspace.id)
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
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [accessRevoked, setAccessRevoked] = useState(false)
  const [nameError, setNameError] = useState<string>()
  const [descriptionError, setDescriptionError] = useState<string>()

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
            ? PROJECT_REQUEST_MESSAGE.viewForbidden
            : PROJECT_REQUEST_MESSAGE.loadFailed,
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
    setEditing(true)
  }

  function cancelEdit() {
    setNameError(undefined)
    setDescriptionError(undefined)
    setEditing(false)
  }

  async function saveProject(draft: ProjectDraft) {
    if (!projectId) return false
    setSubmitting(true)
    setNameError(undefined)
    setDescriptionError(undefined)
    try {
      const updatedProject = await api.updateProject(
        workspace.id,
        projectId,
        draft,
      )
      setProject(updatedProject)
      setEditing(false)
      notify(PROJECT_REQUEST_MESSAGE.updated, 'success')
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
        notify(PROJECT_REQUEST_MESSAGE.updateForbidden, 'error')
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
        notify(
          projectRequestError(reason, PROJECT_REQUEST_MESSAGE.updateFailed),
          'error',
        )
      }
      return false
    } finally {
      setSubmitting(false)
    }
  }

  async function saveTemplate(metadata: ProjectTemplateMetadata) {
    if (!projectId) return
    await templateApi.save(projectId, metadata)
    setSavingTemplate(false)
    notify(PROJECT_TEMPLATE_REQUEST_MESSAGE.saved, 'success')
  }

  if (!projectReference || notFound) {
    return (
      <section className="td-project-page__empty">
        <h1>{PROJECT_REQUEST_MESSAGE.notFoundTitle}</h1>
        <p>{PROJECT_REQUEST_MESSAGE.notFound}</p>
        <Link to="../">Back to projects</Link>
      </section>
    )
  }

  if (error) {
    return (
      <Alert
        variant="error"
        role="alert"
        title={PROJECT_REQUEST_MESSAGE.unavailableTitle}
      >
        <p>{error}</p>
        <Button size="small" variant="secondary" onClick={retry}>
          {PROJECT_REQUEST_MESSAGE.retry}
        </Button>
      </Alert>
    )
  }

  if (!project) {
    return (
      <Skeleton label={PROJECT_REQUEST_MESSAGE.loadingProject} layout="cards" />
    )
  }

  const currentPath = location.pathname.replace(/\/+$/, '')
  const backlogEnabled = project.backlogSprintEnabled !== false
  const requestedPage = currentPath.split('/').slice(6).join('/')
  const suffix =
    requestedPage.toLowerCase() === 'backlog' && !backlogEnabled
      ? ''
      : requestedPage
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
          <div className="td-project-page__actions">
            <Button variant="secondary" onClick={() => setSavingTemplate(true)}>
              Save as template
            </Button>
            <Button variant="secondary" onClick={startEdit}>
              Edit project
            </Button>
          </div>
        )}
      </header>
      {savingTemplate && canManageProjects(workspace.role) && (
        <TemplateMutationDialog
          action={{ kind: 'save', name: project.name }}
          onClose={() => setSavingTemplate(false)}
          onSubmit={saveTemplate}
        />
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
          submitting={submitting}
          disabled={accessRevoked}
          submitLabel="Save changes"
          onSubmit={saveProject}
          onCancel={cancelEdit}
        />
      ) : (
        <>
          <nav className="td-project-page__tabs" aria-label="Project">
            {PROJECT_TABS.filter(
              (tab) => backlogEnabled || tab.label !== 'Backlog',
            ).map(({ label, icon: Icon, ...tab }) =>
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
