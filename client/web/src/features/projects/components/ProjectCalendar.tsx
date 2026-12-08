import FullCalendar from '@fullcalendar/react'
import type { DatesSetArg } from '@fullcalendar/core'
import dayGrid from '@fullcalendar/daygrid'
import timeGrid from '@fullcalendar/timegrid'
import list from '@fullcalendar/list'
import interaction from '@fullcalendar/interaction'
import {
  IconChevronLeft,
  IconChevronRight,
  IconChevronsLeft,
  IconChevronsRight,
  IconPlus,
} from '@tabler/icons-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import type { Project } from '../../../api/project-api'
import type { WorkTask } from '../../../api/task-api'
import { workSessionApi, type WorkSession } from '../../../api/work-session-api'
import {
  createWorkspaceApi,
  type Workspace,
  type WorkspaceMemberListItem,
} from '../../../api/workspace-api'
import { useApiRuntime } from '../../../lib/api'
import { Alert, Button, IconButton, Select, Skeleton } from '../../../ui'
import { useAuth } from '../../auth/state/AuthContext'
import { taskPreviewLocation } from '../../tasks/routes/task-path'
import { canManageTasks } from '../../tasks/task-permissions'
import { addLocalDays, localWeekStart } from '../calendar-dates'
import { CalendarDatePicker, CalendarMiniMonth } from './CalendarDatePicker'
import { WorkSessionDialog } from './WorkSessionDialog'
import './ProjectCalendar.scss'

const plugins = [dayGrid, timeGrid, list, interaction]
const views = { timeGridThreeDay: { type: 'timeGrid', duration: { days: 3 } } }
const viewOptions = [
  ['timeGridDay', 'Day'],
  ['timeGridThreeDay', '3 days'],
  ['timeGridWeek', 'Week'],
  ['dayGridMonth', 'Month'],
  ['listWeek', 'List'],
] as const
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
const weekdayLabel = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const dayNumber = new Intl.DateTimeFormat(undefined, { day: 'numeric' })

export function ProjectCalendar({
  workspace,
  project,
  tasks,
}: {
  workspace: Workspace
  project: Project
  tasks: WorkTask[]
}) {
  const { client } = useApiRuntime()
  const { userId } = useAuth()
  const api = useMemo(
    () => workSessionApi(client, workspace.id, project.id),
    [client, workspace.id, project.id],
  )
  const calendar = useRef<FullCalendar>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const [period, setPeriod] = useState(() => {
    const date = new Date()
    const start = localWeekStart(date)
    return {
      date,
      start,
      end: addLocalDays(start, 7),
      selectionStart: start,
      selectionEnd: addLocalDays(start, 7),
      title: '',
      view: 'timeGridWeek',
    }
  })
  const onDates = useCallback(({ start, end, view }: DatesSetArg) => {
    setPeriod({
      date: view.calendar.getDate(),
      start,
      end,
      selectionStart: view.currentStart,
      selectionEnd: view.currentEnd,
      title: view.title,
      view: view.type,
    })
  }, [])
  const [scope, setScope] = useState('team')
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{
    from: string
    to: string
    revision: number
    sessions?: WorkSession[]
  }>()
  const [members, setMembers] = useState<WorkspaceMemberListItem[]>()
  const [memberError, setMemberError] = useState(false)
  const [memberRevision, setMemberRevision] = useState(0)
  const [editing, setEditing] = useState<{
    session: WorkSession | null
    trigger: HTMLElement
    day?: Date
    selection?: { start: Date; end: Date }
  }>()
  const from = period.start.toISOString()
  const to = period.end.toISOString()
  const current =
    result?.from === from && result.to === to && result.revision === revision
      ? result
      : undefined
  const sessions = current?.sessions?.filter(
    (session) =>
      scope !== 'mine' || !userId || session.assignedUserId === userId,
  )
  const taskById = new Map(tasks.map((task) => [task.id, task]))
  const memberById = new Map(
    members?.map((member) => [member.userId, member.email]),
  )
  const canWrite = canManageTasks(workspace.role)
  const canSchedule =
    canWrite && Boolean(members?.length && tasks.length && current?.sessions)
  const newSessionButton = useRef<HTMLButtonElement>(null)
  const datePicker = {
    date: period.date,
    from: period.selectionStart,
    to: period.selectionEnd,
    onChoose: (date: Date) => calendar.current?.getApi().gotoDate(date),
  }
  const sessionEvents =
    sessions?.map((session) => {
      const task = taskById.get(session.taskId)
      const target = task && taskPreviewLocation(location, task)
      const start = new Date(
        Math.max(Date.parse(session.plannedStart), +period.start),
      )
      return {
        id: session.id,
        title: task ? `${task.key} ${task.title}` : 'Work item unavailable',
        start: session.plannedStart,
        end:
          period.view === 'listWeek'
            ? new Date(
                Math.min(
                  Date.parse(session.plannedEnd),
                  +addLocalDays(start, 1),
                ),
              ).toISOString()
            : session.plannedEnd,
        url: target && target.pathname + target.search + target.hash,
        extendedProps: {
          assignee:
            memberById.get(session.assignedUserId) ?? 'Unavailable member',
          start: session.plannedStart,
          end: session.plannedEnd,
        },
      }
    }) ?? []

  function openSlot(start: Date, end: Date, allDay: boolean) {
    if (!canSchedule || !newSessionButton.current) return
    setEditing({
      session: null,
      trigger: newSessionButton.current,
      day: start,
      selection: allDay ? undefined : { start, end },
    })
    calendar.current?.getApi().unselect()
  }

  useEffect(() => {
    const request = new AbortController()
    void api.list(from, to, request.signal).then(
      (items) => {
        if (!request.signal.aborted)
          setResult({ from, to, revision, sessions: items })
      },
      () => {
        if (!request.signal.aborted) setResult({ from, to, revision })
      },
    )
    return () => request.abort()
  }, [api, from, to, revision])

  useEffect(() => {
    let active = true
    void createWorkspaceApi(client)
      .listMembers(workspace.id)
      .then(
        (items) => {
          if (active) setMembers(items)
        },
        () => {
          if (active) setMemberError(true)
        },
      )
    return () => {
      active = false
    }
  }, [client, memberRevision, workspace.id])

  async function reloadWeek() {
    const items = await api.list(from, to)
    setResult((previous) =>
      previous?.from === from &&
      previous.to === to &&
      previous.revision === revision
        ? { from, to, revision, sessions: items }
        : previous,
    )
    return items
  }

  return (
    <section className="td-project-work td-calendar" aria-label="Calendar">
      <header className="td-calendar__toolbar">
        <div
          className="td-calendar__controls td-calendar__navigation"
          aria-label="Calendar navigation"
          role="group"
        >
          <IconButton
            size="small"
            variant="secondary"
            aria-label="Previous period"
            onClick={() => calendar.current?.getApi().prev()}
          >
            <IconChevronLeft />
          </IconButton>
          <IconButton
            size="small"
            variant="secondary"
            aria-label="Jump back one month"
            title="Jump back one month"
            onClick={() =>
              calendar.current?.getApi().incrementDate({ months: -1 })
            }
          >
            <IconChevronsLeft />
          </IconButton>
          <Button
            size="small"
            variant="secondary"
            onClick={() => calendar.current?.getApi().today()}
          >
            Today
          </Button>
          <CalendarDatePicker {...datePicker} title={period.title} />
          <IconButton
            size="small"
            variant="secondary"
            aria-label="Jump forward one month"
            title="Jump forward one month"
            onClick={() =>
              calendar.current?.getApi().incrementDate({ months: 1 })
            }
          >
            <IconChevronsRight />
          </IconButton>
          <IconButton
            size="small"
            variant="secondary"
            aria-label="Next period"
            onClick={() => calendar.current?.getApi().next()}
          >
            <IconChevronRight />
          </IconButton>
        </div>
        <div
          className="td-calendar__controls"
          aria-label="Calendar view"
          role="group"
        >
          {viewOptions.map(([view, label]) => (
            <Button
              key={view}
              size="small"
              variant={period.view === view ? 'primary' : 'secondary'}
              aria-pressed={period.view === view}
              onClick={() => calendar.current?.getApi().changeView(view)}
            >
              {label}
            </Button>
          ))}
          <Select
            aria-label="Show sessions"
            value={userId ? scope : 'team'}
            onValueChange={setScope}
            options={
              userId
                ? [
                    { value: 'team', label: 'Team' },
                    { value: 'mine', label: 'Mine' },
                  ]
                : [{ value: 'team', label: 'Team' }]
            }
          />
          {canWrite && (
            <Button
              size="small"
              ref={newSessionButton}
              disabled={!canSchedule}
              startIcon={<IconPlus />}
              onClick={(event) =>
                setEditing({ session: null, trigger: event.currentTarget })
              }
            >
              New work session
            </Button>
          )}
        </div>
      </header>
      <div className="td-calendar__period">{timeZone}</div>
      {memberError && (
        <Alert variant="warning" title="Could not load workspace members">
          <Button
            size="small"
            variant="secondary"
            onClick={() => {
              setMemberError(false)
              setMemberRevision((value) => value + 1)
            }}
          >
            Retry members
          </Button>
        </Alert>
      )}
      {!current ? (
        <Skeleton label="Loading work sessions" />
      ) : !sessions ? (
        <Alert
          variant="error"
          role="alert"
          title="Could not load work sessions"
        >
          <Button
            size="small"
            variant="secondary"
            onClick={() => setRevision(revision + 1)}
          >
            Try again
          </Button>
        </Alert>
      ) : null}
      {sessions?.length === 0 && (
        <p role="status">No work sessions in this period.</p>
      )}
      <div className="td-calendar__layout">
        <div className="td-calendar__grid">
          <FullCalendar
            ref={calendar}
            plugins={plugins}
            views={views}
            initialView="timeGridWeek"
            firstDay={1}
            headerToolbar={false}
            datesSet={onDates}
            events={sessionEvents}
            height="100%"
            scrollTime="08:00:00"
            nowIndicator
            dayHeaderContent={({ date, text, view }) =>
              view.type.startsWith('timeGrid') ? (
                <span className="td-calendar__day-heading">
                  <span>
                    <strong>{dayNumber.format(date)}</strong>{' '}
                    {weekdayLabel.format(date)}
                  </span>
                  {scope === 'mine' && userId && memberById.get(userId) && (
                    <span className="td-calendar__day-assignee">
                      {memberById.get(userId)}
                    </span>
                  )}
                </span>
              ) : (
                text
              )
            }
            dayMaxEvents
            selectable={canSchedule}
            selectMirror
            dateClick={({ date, allDay }) =>
              openSlot(date, new Date(+date + 30 * 60_000), allDay)
            }
            select={({ start, end, allDay }) => openSlot(start, end, allDay)}
            eventContent={({ event, timeText, view }) => (
              <div className="td-calendar__event">
                {view.type === 'listWeek' && event.url ? (
                  <a href={event.url}>{event.title}</a>
                ) : (
                  <strong>{event.title}</strong>
                )}
                <span>
                  {view.type === 'listWeek'
                    ? new Intl.DateTimeFormat(undefined, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).formatRange(
                        new Date(event.extendedProps.start),
                        new Date(event.extendedProps.end),
                      )
                    : timeText}
                </span>
                <span>{event.extendedProps.assignee}</span>
              </div>
            )}
            eventClick={({ event, el, jsEvent }) => {
              if (
                jsEvent.metaKey ||
                jsEvent.ctrlKey ||
                jsEvent.shiftKey ||
                jsEvent.altKey
              )
                return
              jsEvent.preventDefault()
              const session = current?.sessions?.find(
                ({ id }) => id === event.id,
              )
              if (!session) return
              if (canWrite && members && taskById.has(session.taskId)) {
                setEditing({ session, trigger: el })
              } else {
                const task = taskById.get(session.taskId)
                if (task)
                  void navigate(taskPreviewLocation(location, task), {
                    state: {
                      ...location.state,
                      taskPreviewOrigin: location.key,
                    },
                    preventScrollReset: true,
                  })
              }
            }}
          />
        </div>
        <aside
          className="td-calendar__sidebar"
          aria-label="Calendar date navigation"
        >
          <CalendarMiniMonth {...datePicker} />
        </aside>
      </div>
      {editing && canWrite && members && current?.sessions && (
        <WorkSessionDialog
          session={editing.session}
          sessions={current.sessions}
          tasks={tasks.map((task) => ({
            value: task.id,
            label: `${task.key} ${task.title}`,
          }))}
          assignees={members.map((member) => ({
            value: member.userId,
            label: member.email,
          }))}
          defaultAssignee={userId && memberById.has(userId) ? userId : ''}
          defaultDay={editing.day ?? period.date}
          selection={editing.selection}
          task={
            editing.session ? taskById.get(editing.session.taskId) : undefined
          }
          timeZone={timeZone}
          trigger={editing.trigger}
          onClose={() => setEditing(undefined)}
          onReload={reloadWeek}
          onSave={async (taskId, draft, version) => {
            if (editing.session)
              await api.update(
                editing.session.id,
                version ?? editing.session.rowVersion,
                draft,
              )
            else await api.create(taskId, draft)
            setEditing(undefined)
            setRevision((value) => value + 1)
          }}
        />
      )}
    </section>
  )
}
