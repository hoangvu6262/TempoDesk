import { Popover } from '@base-ui/react/popover'
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react'
import { useState } from 'react'
import { Button, IconButton, Select } from '../../../ui'
import { addLocalDays, localWeekStart } from '../calendar-dates'

const monthName = new Intl.DateTimeFormat(undefined, {
  month: 'long',
  year: 'numeric',
})
const monthOnly = new Intl.DateTimeFormat(undefined, { month: 'long' })
const dateName = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' })
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const monthOptions = Array.from({ length: 12 }, (_, index) => ({
  value: String(index),
  label: monthOnly.format(new Date(2026, index, 1)),
}))

function monthAt(date: Date, offset = 0) {
  return new Date(date.getFullYear(), date.getMonth() + offset, 1)
}

type Props = { date: Date; from: Date; to: Date; onChoose(date: Date): void }

export function CalendarMiniMonth({
  date,
  from,
  to,
  onChoose,
  month,
  onMonth,
  showSelectors = false,
}: Props & {
  month?: Date
  onMonth?(date: Date): void
  showSelectors?: boolean
}) {
  const [offset, setOffset] = useState(0)
  const current = month ?? monthAt(date, offset)
  const first = localWeekStart(current)
  const today = addLocalDays(new Date(), 0)
  const year = current.getFullYear()
  const years = Array.from({ length: 21 }, (_, index) =>
    String(year + index - 10),
  ).map((value) => ({ value, label: value }))

  function move(delta: number) {
    if (onMonth) onMonth(monthAt(current, delta))
    else setOffset(offset + delta)
  }

  return (
    <section
      className="td-calendar-mini"
      aria-label={monthName.format(current)}
    >
      <div className="td-calendar-mini__header">
        <IconButton
          size="small"
          aria-label="Previous month"
          onClick={() => move(-1)}
        >
          <IconChevronLeft />
        </IconButton>
        {showSelectors && onMonth ? (
          <>
            <Select
              aria-label="Month"
              options={monthOptions}
              value={String(current.getMonth())}
              onValueChange={(value) =>
                onMonth(new Date(year, Number(value), 1))
              }
            />
            <Select
              aria-label="Year"
              options={years}
              value={String(year)}
              onValueChange={(value) =>
                onMonth(new Date(Number(value), current.getMonth(), 1))
              }
            />
          </>
        ) : (
          <strong>{monthName.format(current)}</strong>
        )}
        <IconButton
          size="small"
          aria-label="Next month"
          onClick={() => move(1)}
        >
          <IconChevronRight />
        </IconButton>
      </div>
      <div className="td-calendar-mini__days">
        {Array.from({ length: 7 }, (_, index) => (
          <span key={index}>{weekday.format(addLocalDays(first, index))}</span>
        ))}
        {Array.from({ length: 42 }, (_, index) => {
          const day = addLocalDays(first, index)
          const inMonth = day.getMonth() === current.getMonth()
          const inRange = inMonth && day >= from && day < to
          return (
            <Button
              key={index}
              size="small"
              variant="ghost"
              aria-label={dateName.format(day)}
              aria-current={+day === +today ? 'date' : undefined}
              aria-pressed={inRange}
              data-range-start={(inRange && +day === +from) || undefined}
              data-range-end={
                (inRange && +addLocalDays(day, 1) === +to) || undefined
              }
              data-other-month={!inMonth || undefined}
              disabled={showSelectors && !inMonth}
              onClick={() => {
                setOffset(0)
                onChoose(day)
              }}
            >
              {day.getDate()}
            </Button>
          )
        })}
      </div>
    </section>
  )
}

export function CalendarDatePicker({
  title,
  ...props
}: Props & { title: string }) {
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(() => monthAt(props.date))
  function choose(date: Date) {
    props.onChoose(date)
    setOpen(false)
  }
  return (
    <Popover.Root
      open={open}
      onOpenChange={(value) => {
        if (value) setMonth(monthAt(props.date))
        setOpen(value)
      }}
    >
      <Popover.Trigger
        render={
          <Button
            size="small"
            variant="secondary"
            aria-label="Choose calendar date"
          />
        }
      >
        {title}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          className="td-calendar-picker-positioner"
          sideOffset={6}
        >
          <Popover.Popup
            className="td-calendar-picker"
            aria-label="Choose calendar date"
          >
            <CalendarMiniMonth
              {...props}
              month={month}
              onMonth={setMonth}
              onChoose={choose}
              showSelectors
            />
            <CalendarMiniMonth
              {...props}
              month={monthAt(month, 1)}
              onMonth={(next) => setMonth(monthAt(next, -1))}
              onChoose={choose}
              showSelectors
            />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
