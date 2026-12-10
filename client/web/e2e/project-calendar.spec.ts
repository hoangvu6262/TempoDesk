import { expect, test, type Page } from '@playwright/test'
import type { WorkSessionDraft } from '../src/api/work-session-api.js'

test.use({ timezoneId: 'Europe/Berlin' })

test('jumps from the two-month picker and Today keeps the chosen view', async ({
  page,
}) => {
  await setup(page)
  await page.route('**/work-sessions?*', (route) => route.fulfill({ json: [] }))
  await page.goto(path)
  const calendar = page.getByRole('region', { name: 'Calendar', exact: true })
  const back = page.getByRole('link', { name: '← Projects', exact: true })
  await expect(back).toBeVisible()
  const backBox = (await back.boundingBox())!
  const calendarBox = (await calendar.boundingBox())!
  await page.mouse.click(
    calendarBox.x + calendarBox.width / 2,
    backBox.y + backBox.height / 2,
  )
  await expect(page).toHaveURL(path)
  await calendar.getByRole('button', { name: 'Month', exact: true }).click()
  await calendar.getByRole('button', { name: 'Choose calendar date' }).click()
  const picker = page.getByRole('dialog', { name: 'Choose calendar date' })
  const nextMonth = picker.getByRole('region', { name: 'January 2027' })
  await nextMonth.getByRole('combobox', { name: 'Month', exact: true }).click()
  await page.getByRole('option', { name: 'February', exact: true }).click()
  await picker
    .getByRole('region', { name: 'February 2027' })
    .getByRole('combobox', { name: 'Month', exact: true })
    .click()
  await page.getByRole('option', { name: 'January', exact: true }).click()
  await picker
    .getByRole('button', { name: 'January 12, 2027', exact: true })
    .click()
  await expect(
    calendar.getByRole('button', { name: 'Choose calendar date' }),
  ).toHaveText('January 2027')
  await calendar.getByRole('button', { name: 'Today', exact: true }).click()
  await expect(
    calendar.getByRole('button', { name: 'Choose calendar date' }),
  ).toHaveText('December 2026')
  await expect(
    calendar.getByRole('button', { name: 'Month', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
})

const now = new Date('2026-12-08T10:00:00Z')
const workspaceId = 'calendar-workspace'
const projectId = 'calendar-project'
const project = { id: projectId, key: 'CAL', name: 'Calendar demo' }
const path = `/app/workspaces/${workspaceId}/projects/${project.key}/calendar`
const api = `**/api/workspaces/${workspaceId}`
const task = {
  id: 'calendar-task',
  key: 'CAL-1',
  title: 'Plan the work',
  type: 'task',
  priority: 'none',
  assignees: [],
  workspaceId,
  projectId,
  status: { id: 'todo', name: 'To Do', category: 'todo', color: 'gray' },
  dueDate: '2026-12-10',
}
const members = [
  { userId: 'me', email: 'me@example.test' },
  { userId: 'teammate', email: 'team@example.test' },
]

test('opens a prefilled session from a time slot', async ({ page }) => {
  await setup(page)
  await page.route('**/work-sessions?*', (route) => route.fulfill({ json: [] }))
  await page.goto(path)
  const calendar = page.getByRole('region', { name: 'Calendar', exact: true })
  await calendar.getByRole('button', { name: 'Day', exact: true }).click()
  await expect(
    calendar.getByRole('button', { name: 'New work session' }),
  ).toBeEnabled()
  await calendar.locator('.fc-timegrid-slot-lane[data-time="09:00:00"]').click()
  const dialog = page.getByRole('dialog', { name: 'Work session' })
  await expect(dialog.getByLabel(/Start time/)).toHaveValue('2026-12-08T09:00')
  await expect(dialog.getByLabel(/End time/)).toHaveValue('2026-12-08T09:30')
})

async function setup(page: Page, role = 'owner') {
  await page.clock.setFixedTime(now)
  await page.route('**/api/auth/refresh', (route) =>
    route.fulfill({
      json: {
        accessToken: `header.${Buffer.from('{"sub":"me"}').toString('base64url')}.signature`,
        expiresIn: 900,
      },
    }),
  )
  await page.route('**/api/workspaces', (route) =>
    route.fulfill({
      json: [{ id: workspaceId, name: 'Calendar', type: 'team', role }],
    }),
  )
  await page.route(`${api}/projects`, (route) =>
    route.fulfill({ json: [project] }),
  )
  await page.route(`${api}/members`, (route) =>
    route.fulfill({ json: members }),
  )
  await page.route(`${api}/projects/${projectId}/tasks`, (route) =>
    route.fulfill({ json: [task] }),
  )
  await page.route('**/work-sessions/unscheduled-task-ids', (route) =>
    route.fulfill({ json: [] }),
  )
}

test('groups sessions by local day, filters mine, and changes weeks', async ({
  page,
}) => {
  await setup(page)
  const ranges: string[] = []
  await page.route('**/work-sessions?*', (route) => {
    const query = new URL(route.request().url()).searchParams
    const from = query.get('from') ?? ''
    const memberIds = query.getAll('memberIds')
    ranges.push(from)
    return route.fulfill({
      json: from.startsWith('2026-12-06')
        ? [
            {
              id: 'overnight',
              taskId: task.id,
              assignedUserIds: ['teammate', 'me'],
              plannedStart: '2026-12-08T22:30:00Z',
              plannedEnd: '2026-12-09T00:30:00Z',
              rowVersion: 1,
            },
            {
              id: 'team',
              taskId: task.id,
              assignedUserIds: ['teammate'],
              plannedStart: '2026-12-10T11:00:00Z',
              plannedEnd: '2026-12-10T12:00:00Z',
              rowVersion: 1,
            },
          ].filter(
            ({ assignedUserIds }) =>
              !memberIds.length ||
              assignedUserIds.some((id) => memberIds.includes(id)),
          )
        : [],
    })
  })
  await page.goto(path)
  const calendar = page.getByRole('region', { name: 'Calendar' })
  await expect(
    calendar.getByRole('link', { name: /Plan the work/ }),
  ).toHaveCount(3)
  const teamEntry = calendar.getByRole('link', { name: /Plan the work/ }).last()
  await expect(teamEntry.getByText(task.key, { exact: true })).toBeVisible()
  await expect(teamEntry.locator('.td-task-person__avatar')).toBeVisible()
  await expect(teamEntry.locator('.td-calendar__event-title')).toHaveCount(0)
  await expect(teamEntry.locator('.td-calendar__event-time')).toHaveCount(0)
  await expect(calendar.getByText(/23:30.*01:30/)).toHaveCount(1)
  await calendar.getByRole('combobox', { name: 'Event colors' }).click()
  await page.getByRole('option', { name: 'By project' }).click()
  await expect(
    calendar.getByRole('combobox', { name: 'Event colors' }),
  ).toHaveText('By project')
  await calendar.getByRole('combobox', { name: 'Show sessions' }).click()
  await page.getByRole('option', { name: 'Members' }).click()
  await calendar.getByRole('button', { name: /^Filter members:/ }).click()
  await page.getByRole('checkbox', { name: 'me@example.test' }).check()
  await expect(
    calendar.getByRole('link', { name: /Plan the work/ }),
  ).toHaveCount(2)
  await page.getByRole('checkbox', { name: 'team@example.test' }).check()
  await expect(
    calendar.getByRole('link', { name: /Plan the work/ }),
  ).toHaveCount(3)
  await page.getByRole('button', { name: 'Clear selection' }).click()
  await expect(
    calendar.getByRole('combobox', { name: 'Show sessions' }),
  ).toHaveText('Team')
  await calendar.getByRole('combobox', { name: 'Show sessions' }).click()
  await page.getByRole('option', { name: 'Mine' }).click()
  await expect(
    calendar.getByRole('link', { name: /Plan the work/ }),
  ).toHaveCount(2)
  await calendar.getByRole('button', { name: 'List', exact: true }).click()
  await expect(
    calendar.getByRole('link', { name: /Plan the work/ }),
  ).toHaveCount(1)
  await calendar.getByRole('button', { name: 'Next period' }).click()
  await expect(
    calendar.getByText('No work sessions in this period.'),
  ).toBeVisible()
  expect(ranges).toContain('2026-12-06T23:00:00.000Z')
  expect(ranges).toContain('2026-12-13T23:00:00.000Z')
})

test('creates and edits sessions, preserving drafts when a save fails', async ({
  page,
}) => {
  await setup(page)
  const sessions: (WorkSessionDraft & {
    id: string
    taskId: string
    rowVersion: number
  })[] = []
  let rejectCreate = true
  let rejectEdit = true
  const versions: string[] = []
  await page.route('**/work-sessions?*', (route) =>
    route.fulfill({ json: sessions }),
  )
  await page.route('**/work-sessions/unscheduled-task-ids', (route) =>
    route.fulfill({ json: sessions.length ? [] : [task.id] }),
  )
  await page.route(`**/tasks/${task.id}/work-sessions`, (route) => {
    if (rejectCreate) {
      rejectCreate = false
      return route.fulfill({
        status: 400,
        contentType: 'application/problem+json',
        json: { errors: { assignedUserIds: ['Choose active members.'] } },
      })
    }
    const session = {
      ...(route.request().postDataJSON() as WorkSessionDraft),
      id: `session-${sessions.length}`,
      taskId: task.id,
      rowVersion: 1,
    }
    sessions.push(session)
    return route.fulfill({ status: 201, json: session })
  })
  await page.route('**/work-sessions/session-0', (route) => {
    versions.push(route.request().headers()['if-match'])
    if (route.request().method() === 'DELETE') {
      sessions.splice(0, 1)
      return route.fulfill({ status: 204 })
    }
    if (rejectEdit) {
      rejectEdit = false
      sessions[0] = { ...sessions[0], rowVersion: 2 }
      return route.fulfill({ status: 409, json: { title: 'Conflict' } })
    }
    sessions[0] = {
      ...sessions[0],
      ...(route.request().postDataJSON() as WorkSessionDraft),
      rowVersion: 3,
    }
    return route.fulfill({ json: sessions[0] })
  })
  await page.route(/\/work-sessions\/(session-1|copied)$/, (route) => {
    const id = new URL(route.request().url()).pathname.split('/').at(-1)
    sessions.splice(
      sessions.findIndex((session) => session.id === id),
      1,
    )
    return route.fulfill({ status: 204 })
  })
  await page.route('**/work-sessions/session-0/copy', (route) => {
    versions.push(route.request().headers()['if-match'])
    const copied = {
      ...(route.request().postDataJSON() as WorkSessionDraft),
      id: 'copied',
      taskId: task.id,
      rowVersion: 1,
    }
    sessions.push(copied)
    return route.fulfill({ status: 201, json: copied })
  })
  await page.goto(path)
  const calendar = page.getByRole('region', { name: 'Calendar' })
  const dialog = page.getByRole('dialog', { name: 'Work session' })
  const save = dialog.getByRole('button', { name: 'Save session' })
  async function openNew(start: string, end: string) {
    if (!sessions.length) {
      await calendar.getByRole('button', { name: 'Schedule CAL-1' }).click()
      await expect(dialog.getByRole('combobox', { name: /Task/ })).toHaveValue(
        /Plan the work/,
      )
    } else {
      await calendar.getByRole('button', { name: 'New work session' }).click()
      await dialog.getByRole('combobox', { name: /Task/ }).fill('Plan the work')
      await page.getByRole('option', { name: /Plan the work/ }).click()
    }
    const assignees = dialog.getByRole('button', { name: /^Edit assignees:/ })
    await assignees.click()
    await page.getByRole('checkbox', { name: 'me@example.test' }).check()
    await page.getByRole('checkbox', { name: 'team@example.test' }).check()
    await assignees.click()
    await dialog.getByLabel(/Start time/).fill(start)
    await dialog.getByLabel(/End time/).fill(end)
  }

  await openNew('2026-12-08T09:00', '2026-12-08T08:00')
  await save.click()
  await expect(
    dialog.getByText('End time must be after start time.'),
  ).toBeVisible()
  await dialog.getByLabel(/Start time/).fill('2026-03-29T02:30')
  await save.click()
  await expect(
    dialog.getByText('Enter a valid local start time.'),
  ).toBeVisible()
  await dialog.getByLabel(/Start time/).fill('2026-12-08T09:00')
  await dialog.getByLabel(/End time/).fill('2026-12-08T11:00')
  await save.click()
  await expect(dialog.getByText('Choose active members.')).toBeVisible()
  await expect(dialog.getByLabel(/Start time/)).toHaveValue('2026-12-08T09:00')
  await save.click()
  await expect(dialog).toBeHidden()
  await expect(
    calendar.getByRole('button', { name: 'Schedule CAL-1' }),
  ).toHaveCount(0)
  await openNew('2026-12-08T10:30', '2026-12-08T11:30')
  await expect(
    dialog.getByText('This assignee has an overlapping session.'),
  ).toBeVisible()
  await save.click()
  await expect(dialog).toBeHidden()

  await calendar
    .getByRole('link', { name: /Plan the work/ })
    .first()
    .click()
  await dialog.getByLabel(/End time/).fill('2026-12-08T12:00')
  await save.click()
  await expect(
    dialog.getByText('This session changed while you were editing.'),
  ).toBeVisible()
  await expect(save).toBeDisabled()
  await dialog.getByRole('button', { name: 'Reload week' }).click()
  await expect(dialog.getByLabel(/End time/)).toHaveValue('2026-12-08T12:00')
  await dialog.getByRole('button', { name: 'Use updated version' }).click()
  await save.click()
  await expect(dialog).toBeHidden()
  expect(versions).toEqual(['"1"', '"2"'])
  expect(sessions[0].plannedEnd).toBe('2026-12-08T11:00:00.000Z')
  await page.reload()
  await expect(
    calendar.getByRole('link', { name: /Plan the work/ }),
  ).toHaveCount(2)
  await calendar.getByRole('button', { name: 'List', exact: true }).click()
  const entries = calendar.getByRole('link', { name: /Plan the work/ })
  await entries.first().click()
  await dialog.getByRole('button', { name: 'Duplicate', exact: true }).click()
  const copy = page.getByRole('dialog', { name: 'Duplicate work session' })
  const copyAssignees = copy.getByRole('button', { name: /^Edit assignees:/ })
  await copyAssignees.click()
  await expect(
    page.getByRole('checkbox', { name: 'team@example.test' }),
  ).toBeChecked()
  await copyAssignees.click()
  await copy.getByLabel('Estimate (minutes)').fill('45')
  await copy.getByLabel(/Start time/).fill('2026-12-08T14:00')
  await copy.getByLabel(/End time/).fill('2026-12-08T15:00')
  await copy.getByRole('button', { name: 'Create copy' }).click()
  await expect(entries).toHaveCount(3)
  await entries.first().click()
  await dialog.getByRole('button', { name: 'Remove from calendar' }).click()
  expect(sessions).toHaveLength(3)
  await dialog.getByRole('button', { name: 'Confirm removal' }).click()
  await expect(entries).toHaveCount(2)
  expect(versions).toEqual(['"1"', '"2"', '"3"', '"3"'])
  expect(sessions.find(({ id }) => id === 'copied')?.estimatedMinutes).toBe(45)
  for (const remaining of [1, 0]) {
    await entries.first().click()
    await dialog.getByRole('button', { name: 'Remove from calendar' }).click()
    await dialog.getByRole('button', { name: 'Confirm removal' }).click()
    await expect(entries).toHaveCount(remaining)
  }
  await expect(
    calendar.getByRole('button', { name: 'Schedule CAL-1' }),
  ).toBeEnabled()
})

test('viewer can see sessions without create or edit controls', async ({
  page,
}) => {
  await setup(page, 'viewer')
  const unscheduledTask = {
    ...task,
    id: 'unscheduled-task',
    key: 'CAL-2',
    title: 'Prepare the next sprint',
  }
  await page.route(`${api}/projects/${projectId}/tasks`, (route) =>
    route.fulfill({ json: [task, unscheduledTask] }),
  )
  await page.route('**/work-sessions/unscheduled-task-ids', (route) =>
    route.fulfill({ json: [unscheduledTask.id] }),
  )
  await page.route('**/work-sessions?*', (route) =>
    route.fulfill({
      json: [
        {
          id: 'viewer-session',
          taskId: task.id,
          assignedUserIds: ['me'],
          plannedStart: '2026-12-08T08:00:00Z',
          plannedEnd: '2026-12-08T09:00:00Z',
          rowVersion: 1,
        },
      ],
    }),
  )
  await page.goto(path)
  const calendar = page.getByRole('region', { name: 'Calendar', exact: true })
  const unscheduled = calendar.getByRole('region', {
    name: 'Unscheduled tasks',
  })
  await expect(
    calendar.getByRole('link', { name: /Plan the work/ }),
  ).toBeVisible()
  await expect(
    unscheduled.getByRole('link', { name: /Prepare the next sprint/ }),
  ).toBeVisible()
  await expect(
    unscheduled.getByRole('button', { name: /Schedule/ }),
  ).toHaveCount(0)
  await calendar.getByRole('combobox', { name: 'Show sessions' }).click()
  await page.getByRole('option', { name: 'Members' }).click()
  await calendar.getByRole('button', { name: /^Filter members:/ }).click()
  await page.getByRole('checkbox', { name: 'me@example.test' }).check()
  await expect(
    page.getByRole('checkbox', { name: 'me@example.test' }),
  ).toBeChecked()
  await expect(
    page.getByRole('button', { name: 'New work session' }),
  ).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Edit session/ })).toHaveCount(
    0,
  )
})
