import { IconFolder, IconSearch } from '@tabler/icons-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { createProjectApi, type Project } from '../../../api/project-api'
import { PROJECT_REQUEST_MESSAGE } from '../../../constants/project-request-messages'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, Input, Skeleton } from '../../../ui'
import { useSelectedWorkspace } from '../../workspaces/routes/useSelectedWorkspace'
import { useWorkspaces } from '../../workspaces/state/WorkspaceContext'
import { NewProjectDialog } from '../components/NewProjectDialog'
import { ProjectTemplateSuggestions } from '../components/ProjectTemplateSuggestions'
import { projectPath } from '../project-path'
import { canManageProjects } from '../project-permissions'
import './ProjectPages.scss'

export type ProjectRouteState = {
  project?: Project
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
  const [creation, setCreation] = useState<{ templateId?: string }>()
  const [createAccessRevoked, setCreateAccessRevoked] = useState(false)
  const [query, setQuery] = useState('')
  const createTrigger = useRef<HTMLButtonElement>(null)
  const canManage = canManageProjects(workspace.role)
  const canCreate = canManage && !createAccessRevoked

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
            setError(PROJECT_REQUEST_MESSAGE.listUnavailable)
          }
          return
        }
        setError(
          reason instanceof ApiError && reason.status === 403
            ? PROJECT_REQUEST_MESSAGE.listForbidden
            : PROJECT_REQUEST_MESSAGE.listFailed,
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

  function openNewProject(trigger: HTMLButtonElement, templateId?: string) {
    createTrigger.current = trigger
    setCreation({ templateId })
  }

  function projectCreated(project: Project) {
    setProjects((current) =>
      [...(current ?? []), project].sort((left, right) =>
        left.name.localeCompare(right.name),
      ),
    )
    navigate(projectPath(workspace.id, project.key), {
      state: { project } satisfies ProjectRouteState,
    })
  }

  async function leaveUnavailableWorkspace() {
    await refreshWorkspaces().catch(() => [])
    navigate('/app', { replace: true })
  }

  if (error) {
    return (
      <Alert
        variant="error"
        role="alert"
        title={PROJECT_REQUEST_MESSAGE.listUnavailableTitle}
      >
        <p>{error}</p>
        <Button size="small" variant="secondary" onClick={retry}>
          {PROJECT_REQUEST_MESSAGE.retry}
        </Button>
      </Alert>
    )
  }

  if (!projects) {
    return (
      <Skeleton label={PROJECT_REQUEST_MESSAGE.loadingList} layout="cards" />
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
        <div className="td-project-page__actions">
          <Link className="td-project-page__back" to="../project-templates">
            Project templates
          </Link>
          {canCreate && (
            <Button
              size="small"
              onClick={(event) => openNewProject(event.currentTarget)}
            >
              New project
            </Button>
          )}
        </div>
      </header>

      {creation && canManage && (
        <NewProjectDialog
          workspaceId={workspace.id}
          api={api}
          trigger={createTrigger}
          initialTemplateId={creation.templateId}
          accessRevoked={createAccessRevoked}
          onClose={() => setCreation(undefined)}
          onCreated={projectCreated}
          onAccessRevoked={() => setCreateAccessRevoked(true)}
          onWorkspaceUnavailable={leaveUnavailableWorkspace}
        />
      )}

      <div className="td-project-page__layout">
        <div className="td-project-page__main">
          {projects.length === 0 ? (
            <div className="td-project-page__empty">
              <h2>No projects yet</h2>
              <p>
                {canManage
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
        </div>
        <ProjectTemplateSuggestions
          workspaceId={workspace.id}
          onUseTemplate={
            canCreate
              ? (templateId, trigger) => openNewProject(trigger, templateId)
              : undefined
          }
        />
      </div>
    </section>
  )
}
