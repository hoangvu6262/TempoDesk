import { useAppToast } from '../../../app/useAppToast'
import { Dialog } from '@base-ui/react/dialog'
import {
  IconArrowLeft,
  IconArrowRight,
  IconPencil,
  IconStar,
  IconTrash,
  IconX,
} from '@tabler/icons-react'
import { useState, type FormEvent, type RefObject } from 'react'
import {
  statusColors,
  statusVersion,
  type ProjectTaskStatus,
  type projectTaskStatusApi,
  type StatusColor,
  type TaskStatus,
} from '../../../api/project-task-status-api'
import { ApiError } from '../../../lib/api'
import {
  Alert,
  Button,
  Checkbox,
  FormField,
  IconButton,
  Input,
  Select,
  Skeleton,
} from '../../../ui'
import { taskStatusLabel } from '../task-display'

type Panel = 'list' | 'add' | 'edit' | 'delete'

const colorOptions = statusColors.map((color) => ({
  value: color,
  label: color[0].toUpperCase() + color.slice(1),
  icon: (
    <span
      className="td-board-settings__swatch"
      data-color={color}
      aria-hidden="true"
    />
  ),
}))

const categoryOptions = (['todo', 'in_progress', 'done'] as const).map(
  (value) => ({
    value,
    label: taskStatusLabel(value),
  }),
)

export function BoardSettings({
  initialPanel,
  finalFocus,
  onClose,
  statuses,
  api,
  refresh,
  canConfigure,
  groupByParent,
  onGroupByParentChange,
}: {
  initialPanel: 'list' | 'add'
  finalFocus: RefObject<HTMLButtonElement | null>
  onClose: () => void
  statuses: ProjectTaskStatus[]
  api: ReturnType<typeof projectTaskStatusApi>
  refresh: () => Promise<void>
  canConfigure: boolean
  groupByParent: boolean
  onGroupByParentChange: (enabled: boolean) => void
}) {
  const notify = useAppToast()
  const [panel, setPanel] = useState<Panel>(initialPanel)
  const [selected, setSelected] = useState<ProjectTaskStatus>()
  const [name, setName] = useState('')
  const [color, setColor] = useState<StatusColor>('gray')
  const [category, setCategory] = useState<TaskStatus>('todo')
  const [impact, setImpact] = useState<{
    taskCount: number
    rowVersion: number
  }>()
  const [replacementId, setReplacementId] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const currentDefault = statuses.find((status) => status.isDefault)
  const replacement = statuses.find((status) => status.id === replacementId)
  const categoryChanges =
    !!replacement && replacement.category !== selected?.category
  const replacements = statuses.filter(
    (status) =>
      status.id !== selected?.id &&
      (!selected?.isDefault || status.category === 'todo'),
  )

  function open(next: Panel, status?: ProjectTaskStatus) {
    setSelected(status)
    setName(status?.name ?? '')
    setColor(status?.color ?? 'gray')
    setCategory(status?.category ?? 'todo')
    setImpact(undefined)
    setReplacementId('')
    setConfirmed(false)
    setError(undefined)
    setPanel(next)
  }

  async function loadImpact(status: ProjectTaskStatus) {
    open('delete', status)
    setBusy(true)
    try {
      const nextImpact = await api.deleteImpact(status.id)
      if (nextImpact.rowVersion !== status.rowVersion) {
        await refresh()
        setPanel('list')
        setError(
          'Board settings changed. Review the updated columns and try again.',
        )
      } else {
        setImpact(nextImpact)
      }
    } catch {
      setError('Unable to load the number of affected tasks.')
    } finally {
      setBusy(false)
    }
  }

  async function save(
    action: () => Promise<unknown>,
    success: string,
    next?: Panel,
  ) {
    setBusy(true)
    setError(undefined)
    try {
      await action()
      try {
        await refresh()
      } catch {
        notify(
          'Board settings were saved, but the board could not be refreshed.',
          'warning',
        )
        onClose()
        return
      }
      notify(success, 'success')
      if (next) setPanel(next)
      else onClose()
    } catch (reason) {
      if (
        reason instanceof ApiError &&
        (reason.status === 409 || reason.status === 404)
      ) {
        setPanel('list')
        try {
          await refresh()
          notify(
            'Board settings changed. Review the updated columns and try again.',
            'warning',
          )
        } catch {
          notify(
            'Unable to reload Board settings. Close and reload the board.',
            'error',
          )
        }
      } else if (reason instanceof ApiError && reason.status === 400) {
        setError(
          Object.values(reason.errors ?? {}).flat()[0] ??
            'Check the status settings and try again.',
        )
      } else {
        notify('Unable to save Board settings. Try again.', 'error')
      }
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (panel === 'edit' && selected) {
      void save(
        () => api.update(selected, name, color),
        'Status updated.',
        'list',
      )
    } else {
      void save(() => api.create(name, color, category), 'Status created.')
    }
  }

  function reorder(index: number, nextIndex: number) {
    const order = statuses.map(statusVersion)
    const [item] = order.splice(index, 1)
    order.splice(nextIndex, 0, item)
    void save(() => api.reorder(order), 'Column order updated.', 'list')
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(next) => {
        if (!next && !busy) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="td-board-settings__backdrop" />
        <Dialog.Viewport className="td-board-settings__viewport">
          <Dialog.Popup
            className="td-board-settings__panel"
            finalFocus={finalFocus}
          >
            <header className="td-board-settings__header">
              <Dialog.Title>
                {panel === 'add'
                  ? 'Add status'
                  : panel === 'edit'
                    ? 'Edit status'
                    : panel === 'delete'
                      ? 'Delete status'
                      : 'Board settings'}
              </Dialog.Title>
              <Dialog.Close
                render={
                  <IconButton size="small" aria-label="Close" disabled={busy} />
                }
              >
                <IconX aria-hidden="true" />
              </Dialog.Close>
            </header>
            <div className="td-board-settings__body">
              {error && <Alert variant="error" role="alert" title={error} />}
              {busy &&
                (panel === 'delete' && !impact ? (
                  <Skeleton label="Loading affected tasks" layout="form" />
                ) : (
                  <p role="status">Saving Board settings…</p>
                ))}
              {panel === 'list' && (
                <section className="td-board-settings__view" aria-label="View">
                  <h3>View</h3>
                  <Checkbox
                    label="Group by parent"
                    checked={groupByParent}
                    onCheckedChange={onGroupByParentChange}
                  />
                </section>
              )}
              {canConfigure && panel === 'list' && (
                <section aria-label="Columns">
                  <h3>Columns</h3>
                  <ol className="td-board-settings__list">
                    {statuses.map((status, index) => (
                      <li key={status.id}>
                        <span
                          className="td-board-settings__status"
                          data-color={status.color}
                        >
                          <strong>{status.name}</strong>
                          <span className="td-board-settings__category">
                            {taskStatusLabel(status.category)}
                          </span>
                          {status.isDefault && (
                            <span className="td-board-settings__default">
                              Default
                            </span>
                          )}
                        </span>
                        <div className="td-board-settings__actions">
                          <IconButton
                            size="small"
                            data-action="edit"
                            title="Edit"
                            disabled={busy}
                            onClick={() => open('edit', status)}
                            aria-label={`Edit ${status.name}`}
                          >
                            <IconPencil />
                          </IconButton>
                          <IconButton
                            size="small"
                            data-action="move"
                            title="Move left"
                            disabled={busy || index === 0}
                            aria-label={`Move ${status.name} left`}
                            onClick={() => reorder(index, index - 1)}
                          >
                            <IconArrowLeft />
                          </IconButton>
                          <IconButton
                            size="small"
                            data-action="move"
                            title="Move right"
                            disabled={busy || index === statuses.length - 1}
                            aria-label={`Move ${status.name} right`}
                            onClick={() => reorder(index, index + 1)}
                          >
                            <IconArrowRight />
                          </IconButton>
                          {status.category === 'todo' &&
                            !status.isDefault &&
                            currentDefault && (
                              <IconButton
                                size="small"
                                data-action="default"
                                title="Set default"
                                disabled={busy}
                                aria-label={`Set ${status.name} as default`}
                                onClick={() =>
                                  void save(
                                    () =>
                                      api.setDefault(
                                        statusVersion(currentDefault),
                                        statusVersion(status),
                                      ),
                                    'Default status updated.',
                                    'list',
                                  )
                                }
                              >
                                <IconStar />
                              </IconButton>
                            )}
                          <IconButton
                            size="small"
                            data-action="delete"
                            title="Delete"
                            disabled={busy}
                            aria-label={`Delete ${status.name}`}
                            onClick={() => void loadImpact(status)}
                          >
                            <IconTrash />
                          </IconButton>
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              {(panel === 'add' || panel === 'edit') && (
                <form className="td-board-settings__form" onSubmit={submit}>
                  <label>
                    Status name
                    <Input
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      required
                      maxLength={100}
                      disabled={busy}
                    />
                  </label>
                  <FormField label="Color">
                    {(props) => (
                      <Select
                        {...props}
                        value={color}
                        options={colorOptions}
                        disabled={busy}
                        onValueChange={(value) =>
                          setColor(value as StatusColor)
                        }
                      />
                    )}
                  </FormField>
                  {panel === 'add' && (
                    <FormField label="Category">
                      {(props) => (
                        <Select
                          {...props}
                          value={category}
                          options={categoryOptions}
                          disabled={busy}
                          onValueChange={(value) =>
                            setCategory(value as TaskStatus)
                          }
                        />
                      )}
                    </FormField>
                  )}
                  <Button type="submit" size="small" disabled={busy}>
                    {panel === 'add' ? 'Create status' : 'Save status'}
                  </Button>
                </form>
              )}
              {panel === 'delete' && selected && impact && (
                <div className="td-board-settings__form">
                  <p>
                    {impact.taskCount}{' '}
                    {impact.taskCount === 1 ? 'task' : 'tasks'} affected
                  </p>
                  {(impact.taskCount > 0 || selected.isDefault) && (
                    <FormField label="Replacement status">
                      {(props) => (
                        <Select
                          {...props}
                          value={replacementId}
                          disabled={busy}
                          placeholder="Select a status"
                          options={replacements.map(({ id, name }) => ({
                            value: id,
                            label: name,
                          }))}
                          onValueChange={(value) => {
                            setReplacementId(value)
                            setConfirmed(false)
                          }}
                        />
                      )}
                    </FormField>
                  )}
                  {categoryChanges && (
                    <Checkbox
                      checked={confirmed}
                      disabled={busy}
                      onCheckedChange={setConfirmed}
                      label="I understand that the category will change"
                    />
                  )}
                  <Button
                    size="small"
                    disabled={
                      busy ||
                      ((impact.taskCount > 0 || selected.isDefault) &&
                        !replacement) ||
                      (categoryChanges && !confirmed)
                    }
                    onClick={() =>
                      void save(
                        () =>
                          api.remove(
                            { id: selected.id, rowVersion: impact.rowVersion },
                            impact.taskCount,
                            replacement ? statusVersion(replacement) : null,
                            confirmed,
                          ),
                        'Status deleted.',
                        'list',
                      )
                    }
                  >
                    Delete status
                  </Button>
                </div>
              )}
            </div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
