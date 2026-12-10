import { useEffect, useState } from 'react'
import { Alert, Button, Checkbox, Input, Skeleton } from '../../../ui'
import { useWorkspaces } from '../../workspaces/state/WorkspaceContext'
import { taskActionError } from '../task-errors'
import { TaskFieldPopover } from './TaskFieldPopover'
import { TaskPerson, TaskUnassignedLabel } from './TaskPerson'

type Member = { userId: string; email: string }

type Props = {
  workspaceId: string
  members?: readonly Member[]
  selected: readonly Member[]
  disabled: boolean
  label?: string
  emptyLabel?: string
  clearLabel?: string
  onChange(ids: string[]): void
}

export function AssigneeSelect({
  selected,
  disabled,
  label = 'Edit assignees',
  emptyLabel,
  ...props
}: Props) {
  const [open, setOpen] = useState(false)
  const [first, ...rest] = selected

  return (
    <TaskFieldPopover
      label={label}
      value={
        selected.map(({ email }) => email).join(', ') ||
        emptyLabel ||
        'Unassigned'
      }
      valueContent={
        first ? (
          <>
            <TaskPerson email={first.email} />
            {rest.length > 0 && <span aria-hidden="true">+{rest.length}</span>}
          </>
        ) : (
          (emptyLabel ?? <TaskUnassignedLabel />)
        )
      }
      disabled={disabled}
      isOpen={open}
      onOpenChange={(next) => {
        if (next || !disabled) setOpen(next)
      }}
    >
      {open && (
        <AssigneeOptions {...props} selected={selected} disabled={disabled} />
      )}
    </TaskFieldPopover>
  )
}

export function AssigneeOptions({
  workspaceId,
  members,
  selected,
  disabled,
  clearLabel = 'Unassigned',
  onChange,
}: Props) {
  const { api } = useWorkspaces()
  const [query, setQuery] = useState('')
  const [retry, setRetry] = useState(0)
  const [result, setResult] = useState<{
    attempt: number
    members?: Member[]
    error?: string
  }>()

  useEffect(() => {
    if (members) return
    let active = true
    void api.listMembers(workspaceId).then(
      (items) => {
        if (active) setResult({ attempt: retry, members: items })
      },
      (reason: unknown) => {
        if (active)
          setResult({
            attempt: retry,
            error: taskActionError(reason, 'Unable to load workspace members.'),
          })
      },
    )
    return () => {
      active = false
    }
  }, [api, members, retry, workspaceId])

  const current = result?.attempt === retry ? result : undefined
  const options = members ?? current?.members
  if (!options)
    return current?.error ? (
      <Alert variant="error" role="alert">
        {current.error}
        <Button
          size="small"
          variant="secondary"
          onClick={() => setRetry((value) => value + 1)}
        >
          Retry members
        </Button>
      </Alert>
    ) : (
      <Skeleton label="Loading members" />
    )

  const selectedIds = selected.map(({ userId }) => userId)
  const visible = [
    ...new Map(
      [...selected, ...options].map((item) => [item.userId, item]),
    ).values(),
  ].filter(({ email }) =>
    email.toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <div className="td-task-details__editor">
      <fieldset className="td-task-details__assignee-list" disabled={disabled}>
        <legend className="td-visually-hidden">Workspace members</legend>
        <Input
          type="search"
          aria-label="Search members"
          placeholder="Search members"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Button
          size="small"
          variant="ghost"
          disabled={disabled || !selectedIds.length}
          onClick={() => onChange([])}
        >
          {clearLabel}
        </Button>
        {visible.length === 0 && <p role="status">No matching members</p>}
        {visible.map(({ userId, email }) => (
          <Checkbox
            key={userId}
            label={
              <>
                <span aria-hidden="true">
                  <TaskPerson email={email} />
                </span>
                <span className="td-visually-hidden">{email}</span>
              </>
            }
            checked={selectedIds.includes(userId)}
            disabled={disabled}
            onCheckedChange={(checked) =>
              onChange(
                checked
                  ? [...selectedIds, userId]
                  : selectedIds.filter((id) => id !== userId),
              )
            }
          />
        ))}
      </fieldset>
    </div>
  )
}
