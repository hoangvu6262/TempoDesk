import { Dialog } from '@base-ui/react/dialog'
import { IconX } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import type {
  projectSprintApi,
  Sprint,
  SprintSnapshotItem,
} from '../../../api/project-sprint-api'
import { Alert, Button, IconButton, Input, Skeleton } from '../../../ui'
import {
  formatTaskDate,
  formatTaskEstimate,
  taskPriorityLabel,
} from '../task-display'
import { TaskDescription } from './TaskDescription'

export function SprintHistoryBoard({
  sprint,
  api,
}: {
  sprint: Sprint
  api: ReturnType<typeof projectSprintApi>
}) {
  const [items, setItems] = useState<SprintSnapshotItem[]>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const selected = items?.find(
    (item) => item.taskId === params.get('historyTask'),
  )

  function openTask(item: SprintSnapshotItem) {
    const next = new URLSearchParams(params)
    next.set('historyTask', item.taskId)
    setParams(next, {
      state: { ...location.state, sprintHistoryPreview: true },
      preventScrollReset: true,
    })
  }

  function closeTask() {
    if (location.state?.sprintHistoryPreview) {
      void navigate(-1)
      return
    }
    const next = new URLSearchParams(params)
    next.delete('historyTask')
    setParams(next, { replace: true, preventScrollReset: true })
  }
  useEffect(() => {
    const controller = new AbortController()
    void api.snapshot(sprint.id, controller.signal).then(
      (snapshot) => {
        if (!controller.signal.aborted) setItems(snapshot)
      },
      () => {
        if (!controller.signal.aborted) setFailed(true)
      },
    )
    return () => controller.abort()
  }, [api, attempt, sprint.id])

  if (failed) {
    return (
      <Alert variant="error" title="Sprint history unavailable">
        <Button
          onClick={() => {
            setFailed(false)
            setAttempt((value) => value + 1)
          }}
        >
          Try again
        </Button>
      </Alert>
    )
  }
  if (!items) return <Skeleton label="Loading sprint history" layout="board" />
  if (!items.length) return <p>No tasks were recorded for this sprint.</p>

  const columns = new Map<string, SprintSnapshotItem[]>()
  for (const item of items) {
    const column = columns.get(item.statusId)
    if (column) column.push(item)
    else columns.set(item.statusId, [item])
  }
  const terms = query.trim().toLowerCase()
  return (
    <>
      <div className="td-task-toolbar">
        <Input
          type="search"
          aria-label="Search sprint history"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
        <label>
          Status
          <select
            value={status}
            onChange={(event) => setStatus(event.currentTarget.value)}
          >
            <option value="">All statuses</option>
            {[...columns].map(([id, cards]) => (
              <option key={id} value={id}>
                {cards[0].statusName}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="td-task-board">
        {[...columns]
          .filter(([id]) => !status || id === status)
          .map(([id, cards]) => {
            const { statusColor, statusName } = cards[0]
            return (
              <section
                key={id}
                aria-label={statusName}
                data-color={statusColor}
                className="td-task-board__column"
              >
                <h3>{statusName}</h3>
                <ul className="td-task-list">
                  {cards
                    .filter(
                      (item) =>
                        item.key.toLowerCase().includes(terms) ||
                        item.title.toLowerCase().includes(terms),
                    )
                    .map((item) => (
                      <li key={item.taskId} className="td-task-board__card">
                        <button
                          type="button"
                          className="td-task-list__item td-sprint-history-card"
                          onClick={() => openTask(item)}
                        >
                          <span className="td-task-list__title">
                            <strong>{item.title}</strong>
                          </span>
                          <span className="td-task-list__metadata">
                            {item.key}
                          </span>
                        </button>
                      </li>
                    ))}
                </ul>
              </section>
            )
          })}
      </div>
      {selected && (
        <Dialog.Root
          open
          onOpenChange={(open) => {
            if (!open) closeTask()
          }}
        >
          <Dialog.Portal>
            <Dialog.Backdrop className="td-task-details__backdrop" />
            <Dialog.Viewport className="td-task-details__viewport">
              <Dialog.Popup className="td-task-details">
                <header className="td-task-details__topbar">
                  <span>
                    {sprint.name} / {selected.key}
                  </span>
                  <Dialog.Close
                    render={
                      <IconButton
                        aria-label="Close task details"
                        size="small"
                      />
                    }
                  >
                    <IconX aria-hidden="true" />
                  </Dialog.Close>
                </header>
                <div className="td-task-details__body">
                  <Dialog.Title>{selected.title}</Dialog.Title>
                  <dl>
                    <dt>Status</dt>
                    <dd>{selected.statusName}</dd>
                    <dt>Type</dt>
                    <dd>{selected.type}</dd>
                    <dt>Priority</dt>
                    <dd>{taskPriorityLabel(selected.priority)}</dd>
                    <dt>Start date</dt>
                    <dd>{formatTaskDate(selected.startDate)}</dd>
                    <dt>Due date</dt>
                    <dd>{formatTaskDate(selected.dueDate)}</dd>
                    <dt>Estimate</dt>
                    <dd>{formatTaskEstimate(selected.estimatedMinutes)}</dd>
                  </dl>
                  <TaskDescription
                    key={selected.taskId}
                    description={selected.description}
                    disabled
                  />
                </div>
              </Dialog.Popup>
            </Dialog.Viewport>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </>
  )
}
