import { Popover } from '@base-ui/react/popover'
import {
  IconCalendar,
  IconCheck,
  IconChevronDown,
  IconInbox,
  IconX,
} from '@tabler/icons-react'
import { useState } from 'react'
import type { Sprint } from '../../../api/project-sprint-api'
import { Button, IconButton } from '../../../ui'
import { formatTaskDate } from '../task-display'
import './BoardSprintPicker.scss'

const sprintGroups = [
  { status: 'active', title: 'Active sprints' },
  { status: 'draft', title: 'Upcoming' },
  { status: 'completed', title: 'Completed' },
] as const

type Props = {
  scope: string
  sprint?: Sprint
  sprints: Sprint[]
  activeSprint?: Sprint
  disabled: boolean
  onComplete?: (sprint: Sprint) => void
  onChange(scope: string): void
}

export function BoardSprintPicker({
  scope,
  sprint,
  sprints,
  activeSprint,
  disabled,
  onComplete,
  onChange,
}: Props) {
  const [open, setOpen] = useState(false)
  const label = sprint?.name ?? 'Backlog'

  function pick(value: string) {
    setOpen(false)
    if (value !== scope) onChange(value)
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={
          <Button
            variant="secondary"
            size="small"
            className="td-board-sprint-trigger"
            startIcon={sprint ? <IconCalendar /> : <IconInbox />}
            endIcon={<IconChevronDown />}
            disabled={disabled}
            aria-label={`Board scope: ${label}`}
            title={label}
          />
        }
      >
        <span className="td-board-sprint-trigger__label">{label}</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="td-board-sprint-positioner"
        >
          <Popover.Popup className="td-board-sprint-picker">
            <header className="td-board-sprint-picker__header">
              <Popover.Title>Sprints</Popover.Title>
              <Popover.Close
                render={
                  <IconButton size="small" aria-label="Close sprint picker" />
                }
              >
                <IconX aria-hidden="true" />
              </Popover.Close>
            </header>
            <div className="td-board-sprint-picker__list">
              <div className="td-board-sprint-picker__shortcuts">
                <button
                  type="button"
                  aria-pressed={scope === 'backlog'}
                  onClick={() => pick('backlog')}
                >
                  <IconInbox aria-hidden="true" />
                  Backlog
                </button>
                <button
                  type="button"
                  aria-pressed={scope === 'active'}
                  disabled={!activeSprint}
                  onClick={() => pick('active')}
                >
                  <IconCalendar aria-hidden="true" />
                  Active sprint
                </button>
              </div>
              {sprintGroups.map(({ status, title }) => {
                const entries = sprints.filter((item) => item.status === status)
                if (entries.length === 0) return null
                return (
                  <section
                    key={status}
                    aria-label={title}
                    className="td-board-sprint-picker__group"
                  >
                    <h3>{title}</h3>
                    {entries.map((item) => (
                      <div
                        key={item.id}
                        className="td-board-sprint-picker__row"
                      >
                        <button
                          type="button"
                          className="td-board-sprint-picker__item"
                          aria-labelledby={`sprint-name-${item.id}`}
                          aria-describedby={
                            [
                              (item.startDate || item.endDate) &&
                                `sprint-dates-${item.id}`,
                              item.goal && `sprint-goal-${item.id}`,
                            ]
                              .filter(Boolean)
                              .join(' ') || undefined
                          }
                          aria-pressed={scope === item.id}
                          onClick={() => pick(item.id)}
                        >
                          <span
                            className="td-board-sprint-picker__indicator"
                            data-status={status}
                            aria-hidden="true"
                          />
                          <span className="td-board-sprint-picker__details">
                            <strong id={`sprint-name-${item.id}`}>
                              {item.name}
                            </strong>
                            {(item.startDate || item.endDate) && (
                              <span id={`sprint-dates-${item.id}`}>
                                {[item.startDate, item.endDate]
                                  .filter(Boolean)
                                  .map(formatTaskDate)
                                  .join(' – ')}
                              </span>
                            )}
                            {item.goal && (
                              <span id={`sprint-goal-${item.id}`}>
                                {item.goal}
                              </span>
                            )}
                          </span>
                          {scope === item.id && (
                            <IconCheck
                              className="td-board-sprint-picker__check"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                        {status === 'active' && onComplete && (
                          <Button
                            size="small"
                            startIcon={<IconCheck />}
                            aria-label={`Complete sprint: ${item.name}`}
                            onClick={() => {
                              setOpen(false)
                              onComplete(item)
                            }}
                          >
                            Complete
                          </Button>
                        )}
                      </div>
                    ))}
                  </section>
                )
              })}
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
