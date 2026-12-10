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
  IconClock,
  IconListCheck,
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
import { AssigneeSelect } from '../../tasks/components/AssigneeSelect'
import { TaskIdentity } from '../../tasks/components/TaskIdentity'
import { TaskAssigneeAvatars } from '../../tasks/components/TaskPerson'
import { TaskPreviewLink } from '../../tasks/components/TaskPreviewLink'
import { TaskPriorityLabel } from '../../tasks/components/TaskPriority'
import '../../tasks/pages/TaskPages.scss'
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
const sessionHour = new Intl.DateTimeFormat(undefined, {
  timeZone,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
const sessionDate = new Intl.DateTimeFormat(undefined, {
  timeZone,
  day: 'numeric',
  month: 'short',
})

function sessionTimeRange(start: Date, end: Date) {
  if (start.toDateString() === end.toDateString())
    return `${sessionHour.format(start)} – ${sessionHour.format(end)}`
  return `${sessionDate.format(start)} ${sessionHour.format(start)} – ${sessionDate.format(end)} ${sessionHour.format(end)}`
}

function sessionColor(id: string) {
  let hash = 0
  for (const char of id) hash = Math.imul(hash, 31) + char.charCodeAt(0)
  return `hsl(${(hash >>> 0) % 360} 58% 44%)`
}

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
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([])
  const [colorBy, setColorBy] = useState('member')
  const memberIds = useMemo(
    () =>
      scope === 'mine' && userId
        ? [userId]
        : scope === 'members'
          ? selectedMemberIds
          : [],
    [scope, userId, selectedMemberIds],
  )
  const [unscheduledRetry, setUnscheduledRetry] = useState(0)
  const [unscheduledIds, setUnscheduledIds] = useState<string[] | null>()
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{
    from: string
    to: string
    revision: number
    memberIds: string[]
    sessions?: WorkSession[]
    teamSessions?: WorkSession[]
  }>()
  const [members, setMembers] = useState<WorkspaceMemberListItem[]>()
  const [memberError, setMemberError] = useState(false)
  const [memberRevision, setMemberRevision] = useState(0)
  const [editing, setEditing] = useState<{
    session: WorkSession | null
    initialTaskId?: string
    trigger: HTMLElement
    day?: Date
    selection?: { start: Date; end: Date }
  }>()
  const from = period.start.toISOString()
  const to = period.end.toISOString()
  const current =
    result?.from === from &&
    result.to === to &&
    result.revision === revision &&
    result.memberIds === memberIds
      ? result
      : undefined
  const sessions = current?.sessions
  const unscheduledSet = useMemo(
    () => new Set(unscheduledIds),
    [unscheduledIds],
  )
  const unscheduled =
    unscheduledIds && tasks.filter(({ id }) => unscheduledSet.has(id))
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
      const color = sessionColor(
        colorBy === 'project'
          ? project.id
          : ([...session.assignedUserIds].sort()[0] ?? session.id),
      )
      const start = new Date(
        Math.max(Date.parse(session.plannedStart), +period.start),
      )
      return {
        id: session.id,
        backgroundColor: `color-mix(in srgb, ${color} 16%, var(--calendar-paper))`,
        borderColor: color,
        textColor: 'var(--calendar-ink)',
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
    void Promise.all([
      api.list(from, to, request.signal, memberIds),
      // The editor checks overlaps even for assignees hidden by the calendar filter.
      canWrite && memberIds.length > 0
        ? api.list(from, to, request.signal)
        : undefined,
    ]).then(
      ([items, teamSessions]) => {
        if (!request.signal.aborted)
          setResult({
            from,
            to,
            revision,
            memberIds,
            sessions: items,
            teamSessions,
          })
      },
      () => {
        if (!request.signal.aborted)
          setResult({ from, to, revision, memberIds })
      },
    )
    return () => request.abort()
  }, [api, canWrite, from, to, revision, memberIds])

  useEffect(() => {
    const request = new AbortController()
    void api.listUnscheduledTaskIds(request.signal).then(
      (ids) => {
        if (!request.signal.aborted) setUnscheduledIds(ids)
      },
      () => {
        if (!request.signal.aborted) setUnscheduledIds(null)
      },
    )
    return () => request.abort()
  }, [api, revision, unscheduledRetry])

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
    const teamSessions = await api.list(from, to)
    const items =
      memberIds.length > 0
        ? teamSessions.filter(({ assignedUserIds }) =>
            assignedUserIds.some((id) => memberIds.includes(id)),
          )
        : teamSessions
    setResult((previous) =>
      previous?.from === from &&
      previous.to === to &&
      previous.revision === revision &&
      previous.memberIds === memberIds
        ? { from, to, revision, memberIds, sessions: items, teamSessions }
        : previous,
    )
    return teamSessions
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
            value={scope}
            onValueChange={setScope}
            options={[
              { value: 'team', label: 'Team' },
              ...(userId ? [{ value: 'mine', label: 'Mine' }] : []),
              { value: 'members', label: 'Members' },
            ]}
          />
          {scope === 'members' && (
            <AssigneeSelect
              workspaceId={workspace.id}
              label="Filter members"
              emptyLabel="Choose members"
              clearLabel="Clear selection"
              members={members}
              selected={
                members?.filter(({ userId }) =>
                  selectedMemberIds.includes(userId),
                ) ?? []
              }
              disabled={!members}
              onChange={(ids) => {
                setSelectedMemberIds(ids)
                if (!ids.length) setScope('team')
              }}
            />
          )}
          <Select
            aria-label="Event colors"
            value={colorBy}
            onValueChange={setColorBy}
            options={[
              { value: 'member', label: 'By member' },
              { value: 'project', label: 'By project' },
            ]}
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
            slotEventOverlap={false}
            slotLabelFormat={{
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
            }}
            displayEventTime={false}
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
            eventContent={({ event, view, isStart }) => {
              const session = current?.sessions?.find(
                ({ id }) => id === event.id,
              )
              if (!session) return
              const task = taskById.get(session.taskId)
              const start = new Date(session.plannedStart)
              const end = new Date(session.plannedEnd)
              const time = sessionTimeRange(start, end)
              const spansDays = start.toDateString() !== end.toDateString()
              const assignees = session.assignedUserIds.map((userId) => ({
                userId,
                email: memberById.get(userId) ?? 'Unavailable member',
              }))
              const tooltip = `${event.title}\n${time}\n${assignees.map(({ email }) => email).join(', ')}`
              if (spansDays && !isStart && view.type.startsWith('timeGrid')) {
                return (
                  <div className="td-calendar__event" title={tooltip}>
                    <span className="td-visually-hidden">{event.title}</span>
                  </div>
                )
              }
              if (view.type !== 'listWeek') {
                return (
                  <div className="td-calendar__event-compact" title={tooltip}>
                    <span className="td-calendar__event-code">
                      {task?.key ?? event.title}
                    </span>
                    <span className="td-calendar__event-people">
                      <TaskAssigneeAvatars assignees={assignees} />
                    </span>
                    {task && (
                      <span className="td-visually-hidden">{task.title}</span>
                    )}
                    <span className="td-visually-hidden">{time}</span>
                  </div>
                )
              }
              return (
                <div className="td-calendar__event" title={tooltip}>
                  <span className="td-calendar__event-header">
                    {task && (
                      <span className="td-calendar__event-key">
                        <IconListCheck aria-hidden="true" />
                        {task.key}
                      </span>
                    )}
                    <span className="td-calendar__event-people">
                      <TaskAssigneeAvatars assignees={assignees} />
                    </span>
                  </span>
                  {event.url ? (
                    <a className="td-calendar__event-title" href={event.url}>
                      {task?.title ?? event.title}
                    </a>
                  ) : (
                    <strong className="td-calendar__event-title">
                      {task?.title ?? event.title}
                    </strong>
                  )}
                  {spansDays ? (
                    <span className="td-visually-hidden">{time}</span>
                  ) : (
                    <span className="td-calendar__event-time">
                      <IconClock aria-hidden="true" />
                      <span>{time}</span>
                    </span>
                  )}
                </div>
              )
            }}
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
        <aside className="td-calendar__sidebar" aria-label="Calendar sidebar">
          <CalendarMiniMonth {...datePicker} />
          <section
            className="td-calendar__unscheduled"
            aria-label="Unscheduled tasks"
          >
            <h3>Unscheduled tasks</h3>
            {unscheduled === undefined ? (
              <Skeleton label="Loading unscheduled tasks" />
            ) : unscheduled === null ? (
              <Alert variant="error" title="Could not load unscheduled tasks">
                <Button
                  size="small"
                  variant="secondary"
                  onClick={() => {
                    setUnscheduledIds(undefined)
                    setUnscheduledRetry((value) => value + 1)
                  }}
                >
                  Retry unscheduled tasks
                </Button>
              </Alert>
            ) : unscheduled.length === 0 ? (
              <p>No unscheduled tasks.</p>
            ) : (
              <ul className="td-task-list">
                {unscheduled.map((task) => (
                  <li key={task.id} className="td-task-board__card">
                    <TaskPreviewLink
                      task={task}
                      className={`td-task-list__item${canWrite ? ' td-task-list__item--with-actions' : ''}`}
                    >
                      <span className="td-task-list__title">
                        <strong>{task.title}</strong>
                      </span>
                      <span className="td-task-list__metadata">
                        <TaskIdentity task={task} />
                        <span className="td-task-list__card-attributes">
                          {task.priority !== 'none' && (
                            <TaskPriorityLabel
                              priority={task.priority}
                              iconOnly
                            />
                          )}
                          <TaskAssigneeAvatars assignees={task.assignees} />
                        </span>
                      </span>
                    </TaskPreviewLink>
                    {canWrite && (
                      <IconButton
                        className="td-calendar__schedule"
                        size="small"
                        variant="secondary"
                        aria-label={`Schedule ${task.key}`}
                        title="Schedule work session"
                        disabled={!canSchedule}
                        onClick={(event) =>
                          setEditing({
                            session: null,
                            initialTaskId: task.id,
                            trigger: event.currentTarget,
                          })
                        }
                      >
                        <IconPlus />
                      </IconButton>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
      {editing && canWrite && members && current?.sessions && (
        <WorkSessionDialog
          workspaceId={workspace.id}
          session={editing.session}
          initialTaskId={editing.initialTaskId}
          sessions={current.teamSessions ?? current.sessions}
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
          onRemove={async (rowVersion) => {
            if (!editing.session) return
            await api.remove(editing.session.id, rowVersion)
            setEditing(undefined)
            setRevision((value) => value + 1)
          }}
          onSave={async (taskId, draft, version, copy) => {
            if (editing.session && copy)
              await api.copy(
                editing.session.id,
                version ?? editing.session.rowVersion,
                draft,
              )
            else if (editing.session)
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
