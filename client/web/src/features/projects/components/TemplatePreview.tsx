import {
  IconCalendarWeek,
  IconColumns,
  IconCopy,
  IconInfoCircle,
  IconListCheck,
  IconTemplate,
} from '@tabler/icons-react'
import type { ProjectTemplatePreview } from '../../../api/project-template-api'
import {
  PROJECT_REQUEST_MESSAGE,
  PROJECT_TEMPLATE_REQUEST_MESSAGE,
} from '../../../constants/project-request-messages'
import { Alert, Button, Skeleton } from '../../../ui'
import { TaskStatusBadge } from '../../tasks/components/TaskStatusBadge'
import { templateError, templateValidationMessages } from '../project-templates'

export function TemplateLoadError({
  error,
  message,
  retry,
}: {
  error: unknown
  message: string
  retry: () => void
}) {
  return (
    <Alert role="alert" variant="error" title={message}>
      <p>
        {templateValidationMessages(error).join(' ') ||
          templateError(error, PROJECT_TEMPLATE_REQUEST_MESSAGE.retryPrompt)}
      </p>
      <Button size="small" variant="secondary" onClick={retry}>
        {PROJECT_REQUEST_MESSAGE.retry}
      </Button>
    </Alert>
  )
}

export function TemplatePreview({
  preview,
  error,
  retry,
}: {
  preview?: ProjectTemplatePreview
  error?: unknown
  retry: () => void
}) {
  if (error)
    return (
      <TemplateLoadError
        error={error}
        message={PROJECT_TEMPLATE_REQUEST_MESSAGE.previewFailed}
        retry={retry}
      />
    )
  if (!preview)
    return (
      <Skeleton
        label={PROJECT_TEMPLATE_REQUEST_MESSAGE.loadingPreview}
        layout="cards"
      />
    )

  const { summary, payload } = preview
  const children = new Map<string | null, typeof payload.tasks>()
  for (const task of payload.tasks) {
    const parent = task.parentKey ?? null
    const siblings = children.get(parent)
    if (siblings) siblings.push(task)
    else children.set(parent, [task])
  }

  function taskTree(parentKey: string | null) {
    const tasks = children.get(parentKey)
    if (!tasks?.length) return null
    return (
      <ol>
        {tasks.map((task) => (
          <li key={task.key}>
            {task.title}
            {taskTree(task.key)}
          </li>
        ))}
      </ol>
    )
  }

  return (
    <section
      className="td-template-preview"
      aria-label={`Preview of ${summary.name}`}
    >
      {summary.description && (
        <div className="td-template-preview__intro">
          <span className="td-template-preview__icon">
            <IconTemplate aria-hidden="true" />
          </span>
          <p>{summary.description}</p>
        </div>
      )}
      <div className="td-template-preview__section">
        <div className="td-template-preview__section-header">
          <h3>
            <IconColumns aria-hidden="true" /> Board columns
          </h3>
          <span
            className="td-template-preview__sprints"
            data-enabled={payload.backlogSprintEnabled}
          >
            <IconCalendarWeek aria-hidden="true" />
            Backlog and sprints{' '}
            {payload.backlogSprintEnabled ? 'enabled' : 'disabled'}
          </span>
        </div>
        <ol className="td-template-preview__columns" aria-label="Column order">
          {payload.statuses.map((status) => (
            <li key={status.name}>
              <TaskStatusBadge status={status} />
              {status.isDefault && (
                <span className="td-template-preview__default">Default</span>
              )}
            </li>
          ))}
        </ol>
      </div>
      <div className="td-template-preview__section td-template-preview__tasks">
        <h3>
          <IconListCheck aria-hidden="true" /> Tasks and subtasks
        </h3>
        {taskTree(null) ?? <p>This template has no tasks.</p>}
      </div>
      <div className="td-template-preview__notes">
        <p>
          <IconCopy aria-hidden="true" />
          <span>
            <strong>Copied task details</strong> Descriptions, labels,
            priorities and estimates carry over. Tasks start in the default
            column.
          </span>
        </p>
        <p>
          <IconInfoCircle aria-hidden="true" />
          <span>
            <strong>Stays with the source</strong> Set assignees and dates
            again. Comments, activity, time entries, existing sprints and
            integrations stay with the source project.
          </span>
        </p>
      </div>
    </section>
  )
}
