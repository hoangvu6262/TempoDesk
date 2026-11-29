import { Dialog } from '@base-ui/react/dialog'
import { useState, type FormEvent } from 'react'
import {
  statusColors,
  statusVersion,
  type ProjectTaskStatus,
  type projectTaskStatusApi,
  type StatusColor,
  type TaskStatus,
} from '../../../api/project-task-status-api'
import { ApiError } from '../../../lib/api'
import { Alert, Button, Checkbox, Input } from '../../../ui'
import { taskStatusLabel } from '../task-display'

type Panel = 'list' | 'add' | 'edit' | 'delete'

export function BoardSettings({
  statuses,
  api,
  refresh,
}: {
  statuses: ProjectTaskStatus[]
  api: ReturnType<typeof projectTaskStatusApi>
  refresh: () => Promise<void>
}) {
  const [panel, setPanel] = useState<Panel>()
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

  async function save(action: () => Promise<unknown>, next?: Panel) {
    setBusy(true)
    setError(undefined)
    try {
      await action()
      await refresh()
      setPanel(next)
    } catch (reason) {
      if (
        reason instanceof ApiError &&
        (reason.status === 409 || reason.status === 404)
      ) {
        setPanel('list')
        try {
          await refresh()
          setError(
            'Board settings changed. Review the updated columns and try again.',
          )
        } catch {
          setError(
            'Unable to reload Board settings. Close and reload the board.',
          )
        }
      } else if (reason instanceof ApiError && reason.status === 400) {
        setError(
          Object.values(reason.errors ?? {}).flat()[0] ??
            'Check the status settings and try again.',
        )
      } else {
        setError('Unable to save Board settings. Try again.')
      }
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (panel === 'edit' && selected) {
      void save(() => api.update(selected, name, color), 'list')
    } else {
      void save(() => api.create(name, color, category))
    }
  }

  function reorder(index: number, nextIndex: number) {
    const order = statuses.map(statusVersion)
    const [item] = order.splice(index, 1)
    order.splice(nextIndex, 0, item)
    void save(() => api.reorder(order), 'list')
  }

  return (
    <>
      <Button size="small" variant="secondary" onClick={() => open('add')}>
        Add status
      </Button>
      <Button size="small" variant="secondary" onClick={() => open('list')}>
        Board settings
      </Button>
      <Dialog.Root
        open={!!panel}
        onOpenChange={(next) => {
          if (!next && !busy) setPanel(undefined)
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="td-task-details__backdrop" />
          <Dialog.Viewport className="td-task-details__viewport">
            <Dialog.Popup className="td-task-modal__dialog">
              <header className="td-task-panel__header">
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
                    <Button size="small" variant="ghost" disabled={busy} />
                  }
                >
                  Close
                </Dialog.Close>
              </header>
              {error && <Alert variant="error" role="alert" title={error} />}
              {busy && <p role="status">Working…</p>}
              {panel === 'list' && (
                <ol className="td-board-settings__list">
                  {statuses.map((status, index) => (
                    <li key={status.id}>
                      <span
                        className="td-board-settings__status"
                        data-color={status.color}
                      >
                        {status.name} · {taskStatusLabel(status.category)}
                        {status.isDefault && ' · Default'}
                      </span>
                      <div className="td-board-settings__actions">
                        <Button
                          size="small"
                          variant="secondary"
                          disabled={busy}
                          onClick={() => open('edit', status)}
                          aria-label={`Edit ${status.name}`}
                        >
                          Edit
                        </Button>
                        <Button
                          size="small"
                          variant="secondary"
                          disabled={busy || index === 0}
                          aria-label={`Move ${status.name} left`}
                          onClick={() => reorder(index, index - 1)}
                        >
                          ←
                        </Button>
                        <Button
                          size="small"
                          variant="secondary"
                          disabled={busy || index === statuses.length - 1}
                          aria-label={`Move ${status.name} right`}
                          onClick={() => reorder(index, index + 1)}
                        >
                          →
                        </Button>
                        {status.category === 'todo' &&
                          !status.isDefault &&
                          currentDefault && (
                            <Button
                              size="small"
                              variant="secondary"
                              disabled={busy}
                              aria-label={`Set ${status.name} as default`}
                              onClick={() =>
                                void save(
                                  () =>
                                    api.setDefault(
                                      statusVersion(currentDefault),
                                      statusVersion(status),
                                    ),
                                  'list',
                                )
                              }
                            >
                              Set default
                            </Button>
                          )}
                        <Button
                          size="small"
                          variant="secondary"
                          disabled={busy}
                          aria-label={`Delete ${status.name}`}
                          onClick={() => void loadImpact(status)}
                        >
                          Delete
                        </Button>
                      </div>
                    </li>
                  ))}
                </ol>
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
                  <label>
                    Color
                    <select
                      value={color}
                      disabled={busy}
                      onChange={(event) =>
                        setColor(event.target.value as StatusColor)
                      }
                    >
                      {statusColors.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </label>
                  {panel === 'add' && (
                    <label>
                      Category
                      <select
                        value={category}
                        disabled={busy}
                        onChange={(event) =>
                          setCategory(event.target.value as TaskStatus)
                        }
                      >
                        {(['todo', 'in_progress', 'done'] as const).map(
                          (item) => (
                            <option key={item} value={item}>
                              {taskStatusLabel(item)}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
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
                    <label>
                      Replacement status
                      <select
                        value={replacementId}
                        disabled={busy}
                        onChange={(event) => {
                          setReplacementId(event.target.value)
                          setConfirmed(false)
                        }}
                      >
                        <option value="">Select a status</option>
                        {replacements.map(({ id, name }) => (
                          <option key={id} value={id}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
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
                        'list',
                      )
                    }
                  >
                    Delete status
                  </Button>
                </div>
              )}
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  )
}
