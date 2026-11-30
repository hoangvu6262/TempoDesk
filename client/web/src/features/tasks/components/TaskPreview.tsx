import { Dialog } from '@base-ui/react/dialog'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { createProjectApi, type Project } from '../../../api/project-api'
import {
  projectTaskStatusApi,
  type ProjectTaskStatus,
} from '../../../api/project-task-status-api'
import { createTaskApi, type WorkTask } from '../../../api/task-api'
import type { Workspace } from '../../../api/workspace-api'
import { useApiRuntime } from '../../../lib/api'
import { Button, Skeleton } from '../../../ui'
import { useWorkspaces } from '../../workspaces/state/WorkspaceContext'
import {
  readTaskPreview,
  taskPreviewLocation,
  type TaskPreviewTarget,
} from '../routes/task-path'
import type { ProjectTaskRouteContext } from '../routes/task-route-context'
import { TaskDetailsPanelContent } from './TaskDetailsPanel'

type TaskPreviewProps = {
  source: string
  projectContext?: ProjectTaskRouteContext
  tasks?: WorkTask[]
  statuses?: ProjectTaskStatus[]
  onSave(task: WorkTask): boolean
}

export function TaskPreview(props: TaskPreviewProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { state } = useWorkspaces()
  const target = readTaskPreview(location.search)
  if (!target) return null
  const { projectContext } = props
  const workspace =
    projectContext?.workspace ??
    state.workspaces.find(({ id }) => id === target.workspaceId)
  const sameProject =
    !projectContext || projectContext.project.id === target.projectId

  function close() {
    if (location.state?.taskPreviewOrigin) {
      void navigate(-1)
      return
    }
    const params = new URLSearchParams(location.search)
    params.delete('preview')
    params.delete('previewEdit')
    void navigate(
      {
        pathname: location.pathname,
        search: params.toString(),
        hash: location.hash,
      },
      { replace: true, preventScrollReset: true },
    )
  }

  if (!workspace || workspace.id !== target.workspaceId || !sameProject) {
    return <PreviewFallback close={close} failed />
  }
  return (
    <ResolvedPreview
      key={`${target.workspaceId}/${target.projectId}`}
      {...props}
      target={target}
      workspace={workspace}
      close={close}
    />
  )
}

function ResolvedPreview({
  target,
  workspace,
  close,
  source,
  projectContext,
  tasks,
  statuses,
  onSave,
}: TaskPreviewProps & {
  target: TaskPreviewTarget
  workspace: Workspace
  close(): void
}) {
  const location = useLocation()
  const { client } = useApiRuntime()
  const project = projectContext?.project
  const [data, setData] = useState<{
    project: Project
    tasks?: WorkTask[]
    statuses?: ProjectTaskStatus[]
  }>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const providedTasks = tasks !== undefined
  const providedStatuses = statuses !== undefined

  useEffect(() => {
    if (project && providedTasks && providedStatuses) return
    const controller = new AbortController()
    void Promise.all([
      project ??
        createProjectApi(client).getProject(workspace.id, target.projectId),
      providedTasks
        ? undefined
        : createTaskApi(client).listTasks(
            workspace.id,
            target.projectId,
            controller.signal,
          ),
      providedStatuses
        ? undefined
        : projectTaskStatusApi(client, workspace.id, target.projectId).list(),
    ]).then(
      ([resolved, items, columns]) => {
        if (!controller.signal.aborted) {
          setData({ project: resolved, tasks: items, statuses: columns })
          setFailed(false)
        }
      },
      () => {
        if (!controller.signal.aborted) setFailed(true)
      },
    )
    return () => controller.abort()
  }, [
    attempt,
    client,
    project,
    providedStatuses,
    providedTasks,
    target.projectId,
    workspace.id,
  ])

  const loaded = project ?? data?.project
  const preview = {
    close,
    source,
    destination: (item: TaskPreviewTarget) =>
      taskPreviewLocation(location, item),
    startEditing:
      new URLSearchParams(location.search).get('previewEdit') === '1',
  }

  if (loaded && loaded.id !== target.projectId) {
    return <PreviewFallback close={close} failed />
  }
  if (failed) {
    return (
      <PreviewFallback
        close={close}
        failed
        retry={() => {
          setFailed(false)
          setAttempt((value) => value + 1)
        }}
      />
    )
  }
  if (!loaded || !(tasks ?? data?.tasks) || !(statuses ?? data?.statuses)) {
    return <PreviewFallback close={close} />
  }
  return (
    <TaskDetailsPanelContent
      key={`${target.id}/${preview.startEditing}`}
      taskId={target.id}
      preview={preview}
      context={{
        workspace,
        project: loaded,
        tasks: tasks ?? data?.tasks,
        statuses: statuses ?? data?.statuses,
        saveTask: (task) => {
          if (
            task.workspaceId !== workspace.id ||
            task.projectId !== loaded.id ||
            !onSave(task)
          )
            return false
          setData((current) =>
            current?.tasks
              ? {
                  ...current,
                  tasks: [
                    ...current.tasks.filter(({ id }) => id !== task.id),
                    task,
                  ],
                }
              : current,
          )
          return true
        },
      }}
    />
  )
}

function PreviewFallback({
  close,
  failed = false,
  retry,
}: {
  close(): void
  failed?: boolean
  retry?: () => void
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="td-task-details__backdrop" />
        <Dialog.Viewport className="td-task-details__viewport">
          <Dialog.Popup className="td-task-details">
            <div className="td-task-details__body">
              <Dialog.Title>
                {failed ? 'Task unavailable' : 'Task details'}
              </Dialog.Title>
              {failed ? (
                <p>This task could not be opened in the current workspace.</p>
              ) : (
                <Skeleton label="Loading task" layout="form" />
              )}
              {retry && <Button onClick={retry}>Try again</Button>}
              <Dialog.Close render={<Button variant="secondary" />}>
                Close task details
              </Dialog.Close>
            </div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
