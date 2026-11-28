# SCRUM-40 Project Navigation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the first SCRUM-40 vertical slice: workspace-scoped project navigation, read states, and Owner/Admin create and edit flows.

**Architecture:** Add a typed project API on the existing Axios runtime, then build route-level project list and detail pages under the existing workspace route. Pass an already-loaded project through router state for normal navigation and fall back to the read endpoint for deep links; keep form drafts local so authentication retries and mutation failures do not clear user input.

**Tech Stack:** React 19, TypeScript 6, React Router 8, Axios, Sass, existing TempoDesk UI kit.

## Global Constraints

- Keep `/app/account/sessions` and all existing workspace/member routes reachable.
- Scope every project request and route by the active `workspaceId`.
- Only Owner and Admin see project mutation controls; backend authorization remains authoritative.
- Preserve local form drafts across pending requests, token refresh, validation, forbidden, and network failures.
- Prevent duplicate submissions and announce loading, success, and failure states accessibly.
- Add no runtime or development dependency.
- Automated frontend test infrastructure remains in SCRUM-41 by explicit approval; verify this slice with format, lint, build, and the manual matrix in Task 4.
- Do not add project archiving, tasks, subtasks, comments, activity, My Work, Kanban, or realtime behavior.

---

### Task 1: Project API and shared project helpers

**Files:**
- Create: `client/web/src/api/project-api.ts`
- Create: `client/web/src/features/projects/project-errors.ts`
- Create: `client/web/src/features/projects/project-permissions.ts`

**Interfaces:**
- Consumes: the shared `AxiosInstance` and normalized `ApiError` produced by `client/web/src/lib/api`.
- Produces: `Project`, `ProjectDraft`, `ProjectApi`, `createProjectApi`, `projectFieldError`, `projectRequestError`, and `canManageProjects`.

- [ ] **Step 1: Add the typed project API**

Create `client/web/src/api/project-api.ts`:

```typescript
import type { AxiosInstance } from 'axios'

export type Project = {
  id: string
  name: string
  description: string | null
  createdAt: string
  updatedAt: string
}

export type ProjectDraft = {
  name: string
  description: string
}

export type ProjectApi = {
  listProjects(workspaceId: string): Promise<Project[]>
  getProject(workspaceId: string, projectId: string): Promise<Project>
  createProject(workspaceId: string, draft: ProjectDraft): Promise<Project>
  updateProject(
    workspaceId: string,
    projectId: string,
    draft: ProjectDraft,
  ): Promise<Project>
}

const pathId = (value: string) => encodeURIComponent(value)
const projectPath = (workspaceId: string) =>
  `/api/workspaces/${pathId(workspaceId)}/projects`

export function createProjectApi(client: AxiosInstance): ProjectApi {
  return {
    listProjects: async (workspaceId) =>
      (await client.get<Project[]>(projectPath(workspaceId))).data,
    getProject: async (workspaceId, projectId) =>
      (
        await client.get<Project>(
          `${projectPath(workspaceId)}/${pathId(projectId)}`,
        )
      ).data,
    createProject: async (workspaceId, draft) =>
      (await client.post<Project>(projectPath(workspaceId), draft)).data,
    updateProject: async (workspaceId, projectId, draft) =>
      (
        await client.patch<Project>(
          `${projectPath(workspaceId)}/${pathId(projectId)}`,
          draft,
        )
      ).data,
  }
}
```

- [ ] **Step 2: Add project error mapping**

Create `client/web/src/features/projects/project-errors.ts`:

```typescript
import { ApiError } from '../../lib/api'

export function projectFieldError(error: unknown, fieldName: string) {
  if (!(error instanceof ApiError) || !error.errors) return undefined
  const key = Object.keys(error.errors).find(
    (candidate) => candidate.toLowerCase() === fieldName.toLowerCase(),
  )
  return key ? error.errors[key][0] : undefined
}

export function projectRequestError(error: unknown, fallback: string) {
  return error instanceof ApiError && error.detail ? error.detail : fallback
}
```

- [ ] **Step 3: Add the frontend permission hint**

Create `client/web/src/features/projects/project-permissions.ts`:

```typescript
import type { WorkspaceRole } from '../../api/workspace-api'

export function canManageProjects(role: WorkspaceRole) {
  return role === 'owner' || role === 'admin'
}
```

- [ ] **Step 4: Verify the foundation compiles and formats**

Run:

```bash
npm --prefix client/web run format -- src/api/project-api.ts src/features/projects/project-errors.ts src/features/projects/project-permissions.ts
npm --prefix client/web run lint
npm --prefix client/web run build
```

Expected: all commands exit `0`; the build emits the Vite production bundle.

- [ ] **Step 5: Commit the foundation**

```bash
git add client/web/src/api/project-api.ts client/web/src/features/projects/project-errors.ts client/web/src/features/projects/project-permissions.ts
git commit -m "feat(web): add project API foundation"
```

---

### Task 2: Read-only project navigation

**Files:**
- Create: `client/web/src/features/projects/pages/ProjectListPage.tsx`
- Create: `client/web/src/features/projects/pages/ProjectDetailsPage.tsx`
- Create: `client/web/src/features/projects/pages/ProjectPages.scss`
- Modify: `client/web/src/routes/AppRoutes.tsx`
- Modify: `client/web/src/app/AuthenticatedAppShell.tsx`

**Interfaces:**
- Consumes: `createProjectApi`, `Project`, `useApiRuntime`, `useSelectedWorkspace`, `useWorkspaces`, and existing `Alert`, `Button`, and `Spinner` components.
- Produces: `/app/workspaces/:workspaceId/projects` and `/app/workspaces/:workspaceId/projects/:projectId`, with cached navigation through `ProjectRouteState`.

- [ ] **Step 1: Add the project list page**

Create `client/web/src/features/projects/pages/ProjectListPage.tsx` with these behaviors:

```tsx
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
    setProjects(undefined)
    setError(undefined)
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
        <Button
          size="small"
          variant="secondary"
          onClick={() => setLoadVersion((value) => value + 1)}
        >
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
```

- [ ] **Step 2: Add the project detail page with deep-link fallback**

Create `client/web/src/features/projects/pages/ProjectDetailsPage.tsx`:

```tsx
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
  const cachedProject =
    routeState?.project?.id === projectId ? routeState.project : undefined
  const [project, setProject] = useState<Project | undefined>(cachedProject)
  const [error, setError] = useState<string>()
  const [notFound, setNotFound] = useState(false)
  const [loadVersion, setLoadVersion] = useState(0)

  useEffect(() => {
    if (!projectId || cachedProject) return
    let active = true
    setProject(undefined)
    setError(undefined)
    setNotFound(false)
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
  }, [api, cachedProject, loadVersion, navigate, projectId, refreshWorkspaces, workspace.id])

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
        <Button
          size="small"
          variant="secondary"
          onClick={() => setLoadVersion((value) => value + 1)}
        >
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
```

- [ ] **Step 3: Add project page styles**

Create `client/web/src/features/projects/pages/ProjectPages.scss`:

```scss
.td-project-page {
  max-width: 56rem;

  &__header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-5);
    margin-bottom: var(--space-8);
  }

  &__header h1,
  &__empty h1,
  h1 {
    margin: 0;
  }

  &__header p,
  &__empty p {
    margin: var(--space-2) 0 0;
    color: var(--color-text-muted);
  }

  &__eyebrow {
    margin: 0 0 var(--space-2);
    color: var(--color-primary);
    font-size: var(--font-size-caption);
    font-weight: var(--font-weight-semibold);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  &__state,
  &__empty {
    display: flex;
    min-height: 14rem;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-large);
    background: var(--color-surface);
  }

  &__state {
    gap: var(--space-3);
    color: var(--color-text-muted);
  }

  &__empty {
    flex-direction: column;
    padding: var(--space-8);
    text-align: center;
  }

  &__back {
    display: inline-block;
    margin-bottom: var(--space-6);
  }

  &__description {
    max-width: 42rem;
    color: var(--color-text-muted);
    white-space: pre-wrap;
  }

  &__meta {
    color: var(--color-text-muted);
    font-size: var(--font-size-caption);
  }
}

.td-project-list {
  display: grid;
  gap: var(--space-4);
  margin: 0;
  padding: 0;
  list-style: none;

  a {
    display: grid;
    gap: var(--space-2);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-large);
    padding: var(--space-5);
    background: var(--color-surface);
    color: var(--color-text);
    text-decoration: none;
  }

  a:hover {
    border-color: var(--color-border-strong);
  }

  a:focus-visible {
    outline: 3px solid var(--color-focus);
    outline-offset: 2px;
  }

  span,
  small {
    color: var(--color-text-muted);
  }

  span {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }
}

@media (max-width: 640px) {
  .td-project-page__header {
    align-items: stretch;
    flex-direction: column;
  }
}
```

- [ ] **Step 4: Wire the routes**

In `client/web/src/routes/AppRoutes.tsx`, import both pages:

```tsx
import { ProjectDetailsPage } from '../features/projects/pages/ProjectDetailsPage'
import { ProjectListPage } from '../features/projects/pages/ProjectListPage'
```

Inside the existing `workspaces/:workspaceId` route, add:

```tsx
<Route path="projects">
  <Route index element={<ProjectListPage />} />
  <Route path=":projectId" element={<ProjectDetailsPage />} />
</Route>
```

Keep the existing workspace index and Members route unchanged.

- [ ] **Step 5: Add Projects to workspace navigation**

In `client/web/src/app/AuthenticatedAppShell.tsx`, add this `NavLink` between Overview and Members:

```tsx
<NavLink
  to={`/app/workspaces/${encodeURIComponent(selectedWorkspace.id)}/projects`}
>
  Projects
</NavLink>
```

- [ ] **Step 6: Format and verify the read-only slice**

Run:

```bash
npm --prefix client/web run format
npm --prefix client/web run lint
npm --prefix client/web run build
```

Expected: all commands exit `0`; no existing route is removed; TypeScript accepts router state and error handling.

- [ ] **Step 7: Commit read-only project navigation**

```bash
git add client/web/src/features/projects/pages client/web/src/routes/AppRoutes.tsx client/web/src/app/AuthenticatedAppShell.tsx
git commit -m "feat(web): add project navigation"
```

---

### Task 3: Owner/Admin project create and edit flows

**Files:**
- Create: `client/web/src/features/projects/components/ProjectForm.tsx`
- Modify: `client/web/src/features/projects/pages/ProjectListPage.tsx`
- Modify: `client/web/src/features/projects/pages/ProjectDetailsPage.tsx`
- Modify: `client/web/src/features/projects/pages/ProjectPages.scss`

**Interfaces:**
- Consumes: `ProjectDraft`, `createProjectApi`, `projectFieldError`, `projectRequestError`, `canManageProjects`, and the read-only pages from Task 2.
- Produces: a reusable controlled mutation boundary with `onSubmit(draft): Promise<boolean>`; create and edit controls that keep the form mounted after failed requests.

- [ ] **Step 1: Add the shared project form**

Create `client/web/src/features/projects/components/ProjectForm.tsx`:

```tsx
import { useState, type FormEvent } from 'react'
import type { ProjectDraft } from '../../../api/project-api'
import { Button, FormField, Input } from '../../../ui'

const PROJECT_NAME_MAX_LENGTH = 200

export type ProjectFormProps = {
  initialValue?: ProjectDraft
  nameError?: string
  descriptionError?: string
  requestError?: string
  submitting: boolean
  submitLabel: string
  onSubmit(draft: ProjectDraft): Promise<boolean>
  onCancel(): void
}

export function ProjectForm({
  initialValue = { name: '', description: '' },
  nameError,
  descriptionError,
  requestError,
  submitting,
  submitLabel,
  onSubmit,
  onCancel,
}: ProjectFormProps) {
  const [draft, setDraft] = useState(initialValue)
  const [clientNameError, setClientNameError] = useState<string>()

  async function submit(event: FormEvent) {
    event.preventDefault()
    const normalizedName = draft.name.trim()
    const nextError = !normalizedName
      ? 'Name is required.'
      : normalizedName.length > PROJECT_NAME_MAX_LENGTH
        ? 'Name is too long.'
        : undefined
    setClientNameError(nextError)
    if (nextError) return
    await onSubmit({ name: normalizedName, description: draft.description })
  }

  return (
    <form className="td-project-form" onSubmit={submit}>
      {requestError && (
        <div className="td-project-form__error" role="alert">
          {requestError}
        </div>
      )}
      <FormField label="Project name" error={clientNameError ?? nameError} required>
        {(props) => (
          <Input
            {...props}
            autoFocus
            disabled={submitting}
            maxLength={PROJECT_NAME_MAX_LENGTH + 1}
            value={draft.name}
            onChange={(event) => {
              setDraft((current) => ({ ...current, name: event.target.value }))
              setClientNameError(undefined)
            }}
          />
        )}
      </FormField>
      <FormField label="Description" error={descriptionError}>
        {(props) => (
          <textarea
            {...props}
            className="td-project-form__textarea"
            disabled={submitting}
            rows={5}
            value={draft.description}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                description: event.target.value,
              }))
            }
          />
        )}
      </FormField>
      <div className="td-project-form__actions">
        <Button type="submit" loading={submitting}>
          {submitLabel}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={submitting}
          onClick={onCancel}
        >
          Cancel
        </Button>
      </div>
    </form>
  )
}
```

- [ ] **Step 2: Replace the reserved list action with create behavior**

Update `ProjectListPage` to add local `creating`, `submitting`, `accessRevoked`, `nameError`, `descriptionError`, and `actionError` state. The working control is:

```tsx
{canManageProjects(workspace.role) && !accessRevoked && !creating && (
  <Button onClick={() => setCreating(true)}>New project</Button>
)}
```

When `creating` is true, render `ProjectForm` before the list. Its submit handler must:

```typescript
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
```

Do not close `ProjectForm` in any failure branch. Cancel explicitly clears its field/action errors and closes it.

- [ ] **Step 3: Add edit behavior to project details**

Update `ProjectDetailsPage` with `editing`, `submitting`, `accessRevoked`, field error, action error, and success state. Initialize success from `location.state?.success`, then clear it when beginning an edit.

Render `Edit project` only when `canManageProjects(workspace.role) && !accessRevoked && !editing`. While editing, keep `ProjectForm` mounted and use:

```tsx
<ProjectForm
  initialValue={{
    name: project.name,
    description: project.description ?? '',
  }}
  nameError={nameError}
  descriptionError={descriptionError}
  requestError={actionError}
  submitting={submitting}
  submitLabel="Save changes"
  onSubmit={saveProject}
  onCancel={cancelEdit}
/>
```

The `saveProject` handler must update the rendered project from the server response and exit edit mode only on success. On HTTP 403, set `accessRevoked` but keep `editing` true so the form draft remains mounted. On HTTP 404, refresh workspaces and distinguish a removed workspace from a removed project using the same workspace check as Task 2. Other failures use `projectRequestError` and preserve the form.

After a successful save:

```typescript
setProject(updatedProject)
setEditing(false)
setSuccess('Project updated.')
navigate('.', {
  replace: true,
  state: { project: updatedProject } satisfies ProjectRouteState,
})
```

Announce success with `<p className="td-project-page__success" role="status">`.

- [ ] **Step 4: Style the form and mutation feedback**

Extend `ProjectPages.scss` with:

- `.td-project-form` as a grid card using existing border, radius, surface, spacing, and raised-shadow tokens.
- `&__textarea` with the same border, radius, text, background, focus outline, disabled state, and invalid state conventions as `.td-input`.
- `&__actions` as a wrapping flex row.
- `&__error` using the danger text and subtle danger background tokens already present in the UI theme.
- `.td-project-page__success` using the success text/surface tokens.
- Mobile form padding and vertically stretched actions at `640px`.

Use only CSS custom properties already defined in `client/web/src/ui/tokens.scss`; verify each chosen token exists before using it.

- [ ] **Step 5: Format and verify project mutations**

Run:

```bash
npm --prefix client/web run format
npm --prefix client/web run lint
npm --prefix client/web run build
```

Expected: all commands exit `0`; no React hooks lint failures; TypeScript confirms both submit handlers return `Promise<boolean>`.

- [ ] **Step 6: Commit project mutations**

```bash
git add client/web/src/features/projects
git commit -m "feat(web): add project create and edit flows"
```

---

### Task 4: Acceptance verification and handoff

**Files:**
- Modify only files required by failures found during the checks above.

**Interfaces:**
- Consumes: the complete project slice from Tasks 1–3.
- Produces: a clean verified frontend build and a recorded manual acceptance result in the final handoff; no new feature surface.

- [ ] **Step 1: Run the required automated checks from a clean worktree**

Run:

```bash
git status --short
npm --prefix client/web run format:check
npm --prefix client/web run lint
npm --prefix client/web run build
git diff --check
```

Expected: the three npm commands and `git diff --check` exit `0`. `git status --short` shows no unrelated files.

- [ ] **Step 2: Check route preservation**

Using the development app, confirm these URLs still render their previous flows:

```text
/app
/app/workspaces/new
/app/workspaces/{workspaceId}
/app/workspaces/{workspaceId}/members
/app/account/sessions
```

Expected: each route remains reachable from the authenticated shell.

- [ ] **Step 3: Check workspace isolation and deep links**

Verify:

1. `/app/workspaces/{workspaceA}/projects` shows only workspace A projects.
2. Switching to workspace B navigates away from A and never displays A project cards.
3. A direct `/app/workspaces/{workspaceB}/projects/{projectId}` load fetches that project.
4. A project ID from workspace A under workspace B renders the safe not-found state.

- [ ] **Step 4: Check permissions and keyboard behavior**

Verify Owner and Admin can open, submit, cancel, and retry create/edit forms using the keyboard. Verify Member and Viewer can open list/detail routes but do not see `New project` or `Edit project` controls.

- [ ] **Step 5: Check mutation resilience**

Verify empty and overlong names show inline errors; double submission is prevented; simulated 403 and network failures leave the typed draft visible; 404 distinguishes a removed project from a removed workspace; successful create and edit operations announce their result.

- [ ] **Step 6: Inspect the final diff and commit only necessary fixes**

Run:

```bash
git diff --stat HEAD~3..HEAD
git diff HEAD~3..HEAD -- client/web/src
git status --short
```

If verification required a fix, stage only its exact files and commit:

```bash
git add client/web/src
git commit -m "fix(web): harden project navigation slice"
```

If no fix was required, do not create an empty commit.
