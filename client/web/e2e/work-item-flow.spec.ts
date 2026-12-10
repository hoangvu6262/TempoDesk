import { randomUUID } from 'node:crypto'
import {
  expect,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
} from '@playwright/test'

const mailpit = 'http://localhost:18025'
const password = 'E2e-Only-Password-784!'

async function mailToken(
  request: APIRequestContext,
  email: string,
  route: string,
) {
  let token = ''
  await expect
    .poll(
      async () => {
        const response = await request.get(`${mailpit}/api/v1/search`, {
          params: { query: `to:${email}` },
        })
        await expect(response).toBeOK()
        const { messages } = (await response.json()) as {
          messages: { ID: string }[] | null
        }
        for (const { ID } of messages ?? []) {
          const message = await request.get(`${mailpit}/api/v1/message/${ID}`)
          await expect(message).toBeOK()
          const { Text } = (await message.json()) as { Text: string }
          const link = Text.match(/https?:\/\/[^\s<>]+/g)?.find(
            (url) => new URL(url).pathname === `/${route}`,
          )
          if (link) {
            token = new URL(link).searchParams.get('token') ?? ''
            if (token) return true
          }
        }
        return false
      },
      { timeout: 15_000 },
    )
    .toBe(true)
  return token
}

async function register(request: APIRequestContext, email: string) {
  await expect(
    await request.post('/api/auth/register', { data: { email, password } }),
  ).toBeOK()
  await expect(
    await request.post('/api/auth/verify-email', {
      data: { token: await mailToken(request, email, 'verify-email') },
    }),
  ).toBeOK()
}

async function authorization(request: APIRequestContext, email: string) {
  const response = await request.post('/api/auth/login', {
    data: { email, password },
  })
  await expect(response).toBeOK()
  const { accessToken } = (await response.json()) as { accessToken: string }
  return { Authorization: `Bearer ${accessToken}` }
}

async function signIn(page: Page, email: string) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel(/^Password\b/).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Projects', exact: true }),
  ).toBeVisible()
}

async function dragCard(
  page: Page,
  card: Locator,
  column: Locator,
  target = column,
) {
  await card.scrollIntoViewIfNeeded()
  const sourceBox = (await card.boundingBox())!
  const targetBox = (await target.boundingBox())!
  const x = sourceBox.x + sourceBox.width / 2
  const y = sourceBox.y + sourceBox.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 12, y)
  await expect(card.locator('..')).toHaveAttribute('data-dragging', 'true')
  await page.mouse.move(
    targetBox.x + targetBox.width / 2,
    targetBox.y + targetBox.height / 2,
    { steps: 12 },
  )
  await expect(column.locator('[data-drop-before]')).toBeVisible()
  await page.mouse.up()
}

async function selectBoardScope(page: Page, name: string) {
  await page.getByRole('button', { name: /^Board scope:/ }).click()
  const picker = page.getByRole('dialog', { name: 'Sprints' })
  await picker.getByRole('button', { name, exact: true }).click()
  await expect(picker).toBeHidden()
}

test('A workspace invitation guides new recipients through account creation', async ({
  page,
  request,
}) => {
  const unique = randomUUID()
  const owner = `inviter-${unique}@example.test`
  const recipient = `invited-${unique}@example.test`
  await register(request, owner)
  const headers = await authorization(request, owner)
  const created = await request.post('/api/workspaces', {
    headers,
    data: { name: 'Invitation onboarding' },
  })
  await expect(created).toBeOK()
  const { id: workspaceId } = await created.json()
  await expect(
    await request.post(`/api/workspaces/${workspaceId}/invitations`, {
      headers,
      data: { email: recipient, role: 'member' },
    }),
  ).toBeOK()
  const token = await mailToken(request, recipient, 'accept-invitation')
  await signIn(page, owner)
  await page.goto(`/accept-invitation?token=${encodeURIComponent(token)}`)
  const switchButton = page.getByRole('button', { name: 'Switch accounts' })
  await expect(switchButton).toBeVisible()
  await expect(page).toHaveURL(/\/accept-invitation$/)
  await switchButton.click()

  const form = page.getByRole('form', { name: 'Create your account' })
  await expect(form.getByLabel('Email')).toHaveValue(recipient)
  await expect(form.getByLabel('Email')).not.toBeEditable()
  await form.getByLabel(/^Password\b/).fill(password)
  await form.getByLabel(/^Confirm password\b/).fill('incorrect')
  await form.getByRole('button', { name: 'Create account' }).click()
  await expect(form.getByText('Passwords do not match.')).toBeVisible()
  await form.getByLabel(/^Confirm password\b/).fill(password)
  await form.getByRole('button', { name: 'Create account' }).click()
  await expect(
    page.getByRole('heading', { name: 'Verify your email' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Resend verification' }),
  ).toBeVisible()

  const verification = await mailToken(request, recipient, 'verify-email')
  const verifyPage = await page.context().newPage()
  await verifyPage.goto(
    `/verify-email?token=${encodeURIComponent(verification)}`,
  )
  await verifyPage.getByRole('link', { name: 'Sign in' }).click()
  await expect(verifyPage).toHaveURL(/\/login\?returnTo=%2Faccept-invitation$/)
  const loginForm = verifyPage.getByRole('form', { name: 'Sign in' })
  await loginForm.getByLabel('Email').fill(recipient)
  await loginForm.getByLabel(/^Password\b/).fill(password)
  await loginForm.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(verifyPage).toHaveURL(/\/accept-invitation$/)

  const memberEmails = async () => {
    const response = await request.get(
      `/api/workspaces/${workspaceId}/members`,
      { headers },
    )
    await expect(response).toBeOK()
    return ((await response.json()) as { email: string }[]).map(
      ({ email }) => email,
    )
  }
  expect(await memberEmails()).not.toContain(recipient)
  await verifyPage.getByRole('button', { name: 'Accept invitation' }).click()
  await expect(
    verifyPage.getByRole('heading', { name: 'Projects', exact: true }),
  ).toBeVisible()
  expect(await memberEmails()).toContain(recipient)
})

test('Backlog carries unfinished work to a draft sprint', async ({
  page,
  request,
  browser,
}) => {
  const owner = `sprint-${randomUUID()}@example.test`
  await register(request, owner)
  const headers = await authorization(request, owner)
  const workspaceResponse = await request.post('/api/workspaces', {
    headers,
    data: { name: 'Sprint team' },
  })
  await expect(workspaceResponse).toBeOK()
  const { id: workspaceId } = await workspaceResponse.json()
  await signIn(page, owner)
  await page.goto(`/app/workspaces/${workspaceId}/projects`)
  await page.getByRole('button', { name: 'New project' }).click()
  await page.getByLabel('Project name').fill('Sprint planning')
  await page.getByRole('button', { name: 'Create project' }).click()
  await expect(
    page.locator('.td-app-toast[data-type="success"]').filter({
      hasText: 'Project created.',
    }),
  ).toBeVisible()
  let releaseSprintRequest = () => {}
  const sprintRequest = new Promise<void>((resolve) => {
    releaseSprintRequest = resolve
  })
  await page.route(
    '**/sprints',
    async (route) => {
      await sprintRequest
      await route.continue()
    },
    { times: 1 },
  )
  try {
    await page.getByRole('link', { name: 'Backlog', exact: true }).click()
    await expect(
      page.getByRole('status', { name: 'Loading backlog' }),
    ).toHaveClass(/td-skeleton/)
  } finally {
    releaseSprintRequest()
  }
  const backlogUrl = page.url()

  for (const name of ['First sprint', 'Next sprint']) {
    await page
      .getByRole('button', { name: 'Create sprint', exact: true })
      .click()
    const dialog = page.getByRole('dialog', { name: 'Create sprint' })
    await dialog.getByLabel('Sprint name').fill(name)
    if (name === 'First sprint') {
      await dialog.getByLabel('Goal').fill('Ship the first release')
      await dialog.getByLabel('Start date').fill('2026-11-10')
      await dialog.getByLabel('End date').fill('2026-12-10')
      await page.route('**/sprints', (route) =>
        route.request().method() === 'POST'
          ? route.fulfill({ status: 403 })
          : route.continue(),
      )
      await dialog.getByRole('button', { name: 'Save sprint' }).click()
      await expect(
        page
          .locator('.td-app-toast[data-type="error"]')
          .filter({ hasText: 'permission' }),
      ).toBeVisible()
      await expect(dialog.getByLabel('Sprint name')).toHaveValue(name)
      await page.unroute('**/sprints')
    }
    await dialog.getByRole('button', { name: 'Save sprint' }).click()
    await expect(dialog).toBeHidden()
  }

  await page
    .getByRole('region', { name: 'Backlog', exact: true })
    .getByRole('button', { name: 'New task' })
    .click()
  const taskDialog = page.getByRole('dialog', { name: 'New task' })
  await taskDialog.getByLabel('Title').fill('Carry this task')
  await taskDialog.getByLabel('Due date').fill('2026-12-10')
  await taskDialog.getByRole('button', { name: 'Create task' }).click()
  await expect(taskDialog).toBeHidden()
  await page
    .getByRole('link', { name: 'Carry this task' })
    .locator('..')
    .getByRole('button', { name: /^Actions for / })
    .click()
  await page.getByRole('menuitem', { name: 'Move work item' }).hover()
  await page
    .getByRole('menuitem', { name: 'First sprint', exact: true })
    .click()

  const first = page.getByRole('region', { name: 'First sprint' })
  await expect(
    first.getByRole('link', { name: 'Carry this task' }),
  ).toBeVisible()
  const next = page.getByRole('region', { name: 'Next sprint' })
  await next.getByRole('button', { name: 'New task' }).click()
  await taskDialog.getByLabel('Title').fill('Created in sprint')
  await taskDialog.getByRole('button', { name: 'Create task' }).click()
  await expect(
    next.getByRole('link', { name: 'Created in sprint' }),
  ).toBeVisible()
  const search = page.getByRole('searchbox', { name: 'Search backlog' })
  await search.fill('Carry this task')
  await expect(
    next.getByRole('link', { name: 'Created in sprint' }),
  ).toBeHidden()
  await expect(
    first.getByRole('link', { name: 'Carry this task' }),
  ).toBeVisible()
  await search.clear()
  const toggle = first.getByRole('button', { name: 'Toggle First sprint' })
  await toggle.click()
  await expect(
    first.getByRole('link', { name: 'Carry this task' }),
  ).toBeHidden()
  await toggle.click()
  await expect(
    first.getByRole('link', { name: 'Carry this task' }),
  ).toBeVisible()
  await first.getByRole('button', { name: 'Start sprint' }).click()
  for (const tab of ['Summary', 'Calendar', 'Timeline']) {
    await page.getByRole('link', { name: tab, exact: true }).click()
    if (tab === 'Calendar') {
      await page.getByRole('button', { name: 'New work session' }).click()
      const session = page.getByRole('dialog', { name: 'Work session' })
      await session
        .getByRole('combobox', { name: /Task/ })
        .fill('Carry this task')
      await page.getByRole('option', { name: /Carry this task/ }).click()
      const assignees = session.getByRole('button', {
        name: /^Edit assignees:/,
      })
      await assignees.click()
      await page.getByRole('checkbox', { name: owner, exact: true }).check()
      await assignees.click()
      await session.getByRole('button', { name: 'Save session' }).click()
      await expect(session).toBeHidden()
      const calendar = page.getByRole('region', { name: 'Calendar' })
      await calendar.getByRole('button', { name: 'List', exact: true }).click()
      const entries = calendar
        .locator('.td-calendar__grid')
        .getByRole('link', { name: /Carry this task/ })
      await entries.click()
      await session
        .getByRole('button', { name: 'Duplicate', exact: true })
        .click()
      const duplicate = page.getByRole('dialog', {
        name: 'Duplicate work session',
      })
      const day = (await duplicate.getByLabel(/Start time/).inputValue()).slice(
        0,
        10,
      )
      await duplicate.getByLabel(/Start time/).fill(`${day}T11:00`)
      await duplicate.getByLabel(/End time/).fill(`${day}T12:00`)
      await duplicate.getByRole('button', { name: 'Create copy' }).click()
      await expect(entries).toHaveCount(2)
      await entries.last().click()
      await session
        .getByRole('button', { name: 'Remove from calendar' })
        .click()
      await session.getByRole('button', { name: 'Confirm removal' }).click()
      await expect(entries).toHaveCount(1)
      await entries.click()
      await session.getByRole('link', { name: 'Open task' }).click()
    } else {
      await page
        .getByRole('link', { name: 'Carry this task', exact: true })
        .click()
    }
    await expect(
      page.getByRole('dialog', { name: 'Carry this task' }),
    ).toContainText(`/ ${tab}`)
    await page.getByRole('button', { name: 'Close task details' }).click()
    await expect(
      page.getByRole('link', { name: tab, exact: true }),
    ).toHaveAttribute('aria-current', 'page')
  }
  await page.getByRole('link', { name: 'Board', exact: true }).click()
  const boardScope = page.getByRole('button', { name: /^Board scope:/ })
  await expect(boardScope).toHaveText('First sprint')
  const filterBox = await page
    .getByRole('button', { name: 'Filter', exact: true })
    .boundingBox()
  const scopeBox = await boardScope.boundingBox()
  const settingsBox = await page
    .getByRole('button', { name: 'Board settings' })
    .boundingBox()
  expect(scopeBox!.x).toBeGreaterThan(filterBox!.x + filterBox!.width)
  expect(scopeBox!.x + scopeBox!.width).toBeLessThan(settingsBox!.x)
  await boardScope.click()
  const sprintsPicker = page.getByRole('dialog', { name: 'Sprints' })
  await expect(
    sprintsPicker.getByRole('button', { name: 'First sprint', exact: true }),
  ).toContainText('Ship the first release')
  await expect(
    sprintsPicker.getByRole('button', { name: 'First sprint', exact: true }),
  ).toContainText(/Nov 10, 2026.*Dec 10, 2026/)
  await expect(
    sprintsPicker.getByRole('button', { name: 'Active sprint' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(
    sprintsPicker.getByRole('button', { name: 'Next sprint' }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(sprintsPicker).toBeHidden()
  await expect(boardScope).toBeFocused()
  await expect(
    page.getByRole('link', { name: /^Carry this task/ }),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: /^Created in sprint/ }),
  ).toHaveCount(0)
  const carriedCard = page.getByRole('link', { name: /^Carry this task/ })
  const sprintColumn = page.getByRole('region', {
    name: 'In progress',
    exact: true,
  })
  const boardTaskRequest = '**/api/workspaces/*/tasks/*'
  await sprintColumn
    .getByRole('button', { name: 'Create task in In progress' })
    .click()
  await page.getByLabel('Title').fill('Sprint order anchor')
  await page.getByRole('button', { name: 'Create task', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Sprint order anchor' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Close task details' }).click()
  const anchor = sprintColumn.getByRole('link', {
    name: /^Sprint order anchor/,
  })
  await expect(anchor).toBeVisible()
  for (const failure of [500, 409]) {
    await page.route(boardTaskRequest, (route) =>
      route.request().method() === 'PATCH'
        ? route.fulfill({ status: failure })
        : route.continue(),
    )
    await dragCard(page, carriedCard, sprintColumn)
    await expect(
      page
        .locator(
          `.td-app-toast[data-type="${failure === 409 ? 'warning' : 'error'}"]`,
        )
        .filter({
          hasText:
            failure === 409 ? 'This task changed' : 'Unable to move the task',
        }),
    ).toBeVisible()
    await expect(carriedCard).toHaveAttribute('data-drag-enabled', 'true')
    await page.unroute(boardTaskRequest)
  }
  await dragCard(page, carriedCard, sprintColumn, anchor.locator('..'))
  await expect(
    sprintColumn.getByRole('link', { name: /^Carry this task/ }),
  ).toBeVisible()
  await page.reload()
  await expect(
    sprintColumn.getByRole('link', { name: /^Carry this task/ }),
  ).toBeVisible()
  await expect(sprintColumn.getByRole('link')).toHaveText([
    /Carry this task/,
    /Sprint order anchor/,
  ])
  await anchor.click()
  await page.getByRole('combobox', { name: 'Task status' }).click()
  await page.getByRole('option', { name: 'Done', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Task status' })).toHaveText(
    'Done',
  )
  await page.getByRole('button', { name: 'Close task details' }).click()
  await selectBoardScope(page, 'Backlog')
  await expect(
    page.getByRole('link', { name: /^Carry this task/ }),
  ).toHaveCount(0)
  await page.reload()
  await expect(boardScope).toHaveText('Backlog')
  await page.getByRole('link', { name: 'Backlog', exact: true }).click()
  await first
    .getByRole('link', { name: 'Carry this task', exact: false })
    .click()
  await expect(
    page.getByRole('dialog', { name: 'Carry this task' }),
  ).toBeVisible()
  await expect(page).toHaveURL(/\/backlog\?/)
  await page.goBack()
  await expect(
    page.getByRole('dialog', { name: 'Carry this task' }),
  ).toHaveCount(0)
  await page.getByRole('link', { name: 'Board', exact: true }).click()
  await expect(
    page.getByRole('region', { name: 'Sprint details' }),
  ).toHaveCount(0)
  await page.getByRole('button', { name: /^Board scope:/ }).click()
  await page
    .getByRole('button', { name: 'Complete sprint: First sprint' })
    .click()
  const completion = page.getByRole('dialog', { name: 'Complete sprint' })
  await expect(
    completion.getByText('1 done · 1 unfinished · 1 to carry over'),
  ).toBeVisible()
  await completion
    .getByLabel('Carry unfinished work to')
    .selectOption({ label: 'Next sprint' })
  await page.route(
    '**/sprints/*/complete',
    (route) => route.fulfill({ status: 409 }),
    { times: 1 },
  )
  const refreshedPreview = page.waitForResponse(
    (response) =>
      response.url().endsWith('/completion-preview') && response.ok(),
  )
  await completion.getByRole('button', { name: 'Complete sprint' }).click()
  await refreshedPreview
  await expect(
    page.locator('.td-app-toast[data-type="warning"]').filter({
      hasText: 'Project work changed',
    }),
  ).toBeVisible()
  await expect(
    completion.getByLabel('Carry unfinished work to').locator('option:checked'),
  ).toHaveText('Next sprint')
  await completion.getByRole('button', { name: 'Complete sprint' }).click()
  await expect(completion).toBeHidden()
  await page.getByRole('link', { name: 'Backlog', exact: true }).click()
  await expect(
    page
      .getByRole('region', { name: 'Next sprint' })
      .getByRole('link', { name: 'Carry this task' }),
  ).toBeVisible()
  await page
    .getByRole('button', { name: 'View history for First sprint' })
    .click()
  await expect(
    page
      .getByRole('dialog', { name: 'First sprint' })
      .getByText('Carried to Next sprint'),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('link', { name: 'Board', exact: true }).click()
  await selectBoardScope(page, 'First sprint')
  await expect(
    page.getByRole('searchbox', { name: 'Search sprint history' }),
  ).toBeVisible()
  const historyCard = sprintColumn.getByRole('button', {
    name: /^Carry this task/,
  })
  await historyCard.click()
  await expect(
    page.getByRole('dialog', { name: 'Carry this task' }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit task' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Close task details' }).click()
  await selectBoardScope(page, 'Next sprint')
  await expect(carriedCard).toBeVisible()
  await page.getByRole('link', { name: 'Backlog', exact: true }).click()
  await page.getByRole('button', { name: 'Create sprint', exact: true }).click()
  const sprintDialog = page.getByRole('dialog', { name: 'Create sprint' })
  await sprintDialog.getByLabel('Sprint name').fill('Unsaved sprint')
  await page.goBack()
  await expect(sprintDialog).toBeHidden()
  await page.getByRole('link', { name: '← Projects' }).click()
  await page.getByRole('button', { name: 'New project' }).click()
  await page.getByLabel('Project name').fill('Other project')
  await page.getByRole('button', { name: 'Create project' }).click()
  await page.getByRole('link', { name: 'Backlog', exact: true }).click()
  await expect(
    page.getByRole('region', { name: 'Backlog', exact: true }),
  ).toContainText('No work items')
  await expect(page.getByText('Carry this task')).toHaveCount(0)
  await page.getByRole('button', { name: 'Create sprint', exact: true }).click()
  await expect(sprintDialog.getByLabel('Sprint name')).toBeEmpty()
  const otherWorkspace = await request.post('/api/workspaces', {
    headers,
    data: { name: 'Second sprint workspace' },
  })
  await expect(otherWorkspace).toBeOK()
  const { id: otherWorkspaceId } = await otherWorkspace.json()
  await page.goto(`/app/workspaces/${otherWorkspaceId}/projects`)
  await page.getByRole('button', { name: 'New project' }).click()
  await page.getByLabel('Project name').fill('Separate board')
  await page.getByRole('button', { name: 'Create project' }).click()
  await page.getByRole('link', { name: 'Board', exact: true }).click()
  await expect(boardScope).toHaveText('Backlog')
  await boardScope.click()
  await expect(
    sprintsPicker.getByRole('button', { name: 'First sprint' }),
  ).toHaveCount(0)
  await expect(
    sprintsPicker.getByRole('button', { name: 'Active sprint' }),
  ).toBeDisabled()
  await sprintsPicker
    .getByRole('button', { name: 'Close sprint picker' })
    .click()
  await expect(carriedCard).toHaveCount(0)

  const viewer = `viewer-${randomUUID()}@example.test`
  await register(request, viewer)
  await expect(
    await request.post(`/api/workspaces/${workspaceId}/invitations`, {
      headers,
      data: { email: viewer, role: 'viewer' },
    }),
  ).toBeOK()
  await expect(
    await request.post('/api/workspace-invitations/accept', {
      headers: await authorization(request, viewer),
      data: { token: await mailToken(request, viewer, 'accept-invitation') },
    }),
  ).toBeOK()
  const viewerPage = await browser.newPage({
    baseURL: new URL(backlogUrl).origin,
  })
  try {
    await signIn(viewerPage, viewer)
    await viewerPage.goto(backlogUrl)
    await viewerPage
      .getByRole('button', { name: 'View history for First sprint' })
      .click()
    await expect(
      viewerPage.getByRole('dialog').getByText('Carried to Next sprint'),
    ).toBeVisible()
    await viewerPage.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(
      viewerPage.getByRole('button', {
        name: /^(Create sprint|Edit sprint|Start sprint|Complete sprint|Delete sprint|New task)$/,
      }),
    ).toHaveCount(0)
    const viewerActions = viewerPage
      .getByRole('button', { name: /^Actions for / })
      .first()
    await expect(viewerActions).toBeVisible()
    await viewerActions.click()
    await expect(
      viewerPage.getByRole('menuitem', { name: 'Copy key' }),
    ).toBeVisible()
    await expect(
      viewerPage.getByRole('menuitem', { name: 'Move work item' }),
    ).toHaveCount(0)
    await expect(
      viewerPage.getByRole('menuitem', { name: 'Delete', exact: true }),
    ).toHaveCount(0)
    await viewerPage.keyboard.press('Escape')
    await viewerPage.getByRole('link', { name: 'Board', exact: true }).click()
    await selectBoardScope(viewerPage, 'Next sprint')
    const viewerCard = viewerPage.getByRole('link', {
      name: /^Carry this task/,
    })
    await expect(viewerCard).toBeVisible()
    await expect(viewerCard).not.toHaveAttribute('data-drag-enabled')
    await expect(
      viewerPage.getByRole('button', { name: 'New task' }),
    ).toHaveCount(0)
  } finally {
    await viewerPage.close()
  }
})

test('Backlog row actions apply to a task and its subtasks', async ({
  page,
  request,
}) => {
  const owner = `backlog-actions-${randomUUID()}@example.test`
  await register(request, owner)
  const headers = await authorization(request, owner)
  const workspace = await request.post('/api/workspaces', {
    headers,
    data: { name: 'Action team' },
  })
  await expect(workspace).toBeOK()
  const { id: workspaceId } = await workspace.json()
  const projects = `/api/workspaces/${workspaceId}/projects`
  const project = await request.post(projects, {
    headers,
    data: { name: 'Action project', key: 'ACT' },
  })
  await expect(project).toBeOK()
  const { id: projectId } = await project.json()
  const projectApi = `${projects}/${projectId}`
  const root = await request.post(`${projectApi}/tasks`, {
    headers,
    data: { title: 'Parent item', priority: 'none' },
  })
  await expect(root).toBeOK()
  const { id: rootId, key: rootKey } = await root.json()
  const child = await request.post(`${projectApi}/tasks`, {
    headers,
    data: { title: 'Child item', priority: 'none', parentTaskId: rootId },
  })
  await expect(child).toBeOK()
  const { id: childId, key: childKey } = await child.json()

  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) =>
          sessionStorage.setItem('copied', text),
      },
    })
  })
  await signIn(page, owner)
  await page.goto(
    `/app/workspaces/${workspaceId}/projects/${projectId}/backlog`,
  )
  const backlog = page.getByRole('region', { name: 'Backlog', exact: true })
  const actions = (key: string) =>
    page.getByRole('button', { name: `Actions for ${key}`, exact: true })
  const item = (name: string) =>
    page.getByRole('menuitem', { name, exact: true })
  const taskData = async (id: string) => {
    const response = await request.get(
      `/api/workspaces/${workspaceId}/tasks/${id}`,
      { headers },
    )
    await expect(response).toBeOK()
    return response.json()
  }
  await expect(backlog.getByRole('link', { name: 'Parent item' })).toBeVisible()
  await expect(actions(rootKey)).toBeVisible()
  await expect(actions(childKey)).toBeVisible()
  await actions(rootKey).click()
  await expect(item('Move work item')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await item('Copy key').click()
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem('copied')))
    .toBe(rootKey)
  await actions(childKey).click()
  await item('Copy link').click()
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem('copied')))
    .toMatch(new RegExp(`/projects/ACT/tasks/${childKey}$`))
  await actions(childKey).click()
  await item('Open details').click()
  await expect(page).toHaveURL(/\/backlog\?/)
  await page.getByRole('button', { name: 'Close task details' }).click()

  const draft = await request.post(`${projectApi}/sprints`, {
    headers,
    data: { name: 'Move family' },
  })
  await expect(draft).toBeOK()
  const { id: sprintId } = await draft.json()
  await page.reload()
  await actions(childKey).click()
  await expect(item('Move work item')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(actions(childKey)).toBeFocused()
  for (const [destination, id] of [
    ['Move family', sprintId],
    ['Backlog', null],
  ]) {
    await actions(rootKey).click()
    const move = item('Move work item')
    if (id === null) {
      await move.focus()
      await page.keyboard.press('ArrowRight')
    } else {
      await move.hover()
    }
    await item(destination).click()
    const region = page.getByRole('region', { name: destination, exact: true })
    await expect(
      region.getByRole('link', { name: 'Parent item' }),
    ).toBeVisible()
    await expect(region.getByRole('link', { name: 'Child item' })).toBeVisible()
    expect((await taskData(childId)).sprintId).toBe(id)
  }

  await actions(childKey).click()
  await item('Change status').hover()
  await item('In progress').click()
  await expect
    .poll(async () => (await taskData(childId)).status.name)
    .toBe('In progress')
  const search = page.getByRole('searchbox', { name: 'Search backlog' })
  await search.fill('Child item')
  await page.route(
    `**/tasks/${childId}`,
    (route) => route.fulfill({ status: 409 }),
    { times: 1 },
  )
  await actions(childKey).click()
  await item('Change priority').hover()
  await item('High').click()
  await expect(page.locator('.td-app-toast[data-type="warning"]')).toBeVisible()
  await expect(search).toHaveValue('Child item')
  await actions(childKey).click()
  await item('Change priority').hover()
  await item('High').click()
  await expect.poll(async () => (await taskData(childId)).priority).toBe('high')
  await search.clear()

  await actions(childKey).click()
  await item('Assignees').click()
  let dialog = page.getByRole('dialog', {
    name: `Assignees · ${childKey}`,
    exact: true,
  })
  await dialog
    .locator('label', { has: page.getByTitle(owner, { exact: true }) })
    .getByRole('checkbox')
    .click()
  await expect
    .poll(async () =>
      (await taskData(childId)).assignees.map(
        ({ email }: { email: string }) => email,
      ),
    )
    .toEqual([owner])
  await dialog.getByRole('button', { name: 'Unassigned', exact: true }).click()
  await expect.poll(async () => (await taskData(childId)).assignees).toEqual([])
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(actions(childKey)).toBeFocused()

  for (const estimate of [45, null]) {
    await actions(childKey).click()
    await item('Estimate').click()
    dialog = page.getByRole('dialog', {
      name: `Estimate · ${childKey}`,
      exact: true,
    })
    await dialog
      .getByLabel('Estimate (minutes)')
      .fill(estimate?.toString() ?? '')
    await dialog.getByRole('button', { name: 'Save estimate' }).click()
    await expect(dialog).toBeHidden()
    await expect
      .poll(async () => (await taskData(childId)).estimatedMinutes)
      .toBe(estimate)
  }

  await page.setViewportSize({ width: 430, height: 850 })
  await expect(actions(childKey)).toBeVisible()
  await actions(rootKey).click()
  await item('Delete').click()
  dialog = page.getByRole('dialog', {
    name: `Delete · ${rootKey}`,
    exact: true,
  })
  await expect(dialog.getByText(/also deletes its subtasks/i)).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(actions(rootKey)).toBeFocused()
  await actions(rootKey).click()
  await item('Delete').click()
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(backlog.getByRole('link', { name: 'Parent item' })).toHaveCount(
    0,
  )
  await expect(backlog.getByRole('link', { name: 'Child item' })).toHaveCount(0)
})

test('Custom Board status and replacement survive reload', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 })
  const id = randomUUID().slice(0, 12)
  const owner = `board-${id}@example.test`
  await register(request, owner)
  await signIn(page, owner)
  await page.getByRole('button', { name: 'New project' }).click()
  await page.getByLabel('Project name').fill('Quản lý vận hành hệ thống nội bộ')
  await expect(page.getByLabel('Project key')).toHaveValue('QLVH')
  await page.getByLabel('Project key').fill('REVIEW')
  await page.getByRole('button', { name: 'Create project' }).click()
  await page.getByRole('link', { name: 'Board', exact: true }).click()
  const toolbar = page.locator('.td-board-options')
  const settingsButton = toolbar.getByRole('button', { name: 'Board settings' })
  const newTaskButton = toolbar.getByRole('button', { name: 'New task' })
  await expect(settingsButton).toHaveText('')
  await expect(newTaskButton).toHaveText('')
  const [toolbarBox, searchBox, buttonBox] = await Promise.all([
    toolbar.boundingBox(),
    toolbar.getByRole('searchbox', { name: 'Search board' }).boundingBox(),
    settingsButton.boundingBox(),
  ])
  expect(buttonBox!.x + buttonBox!.width).toBeCloseTo(
    toolbarBox!.x + toolbarBox!.width,
    0,
  )
  expect(buttonBox!.y + buttonBox!.height / 2).toBeCloseTo(
    searchBox!.y + searchBox!.height / 2,
    0,
  )
  const board = page.locator('.td-task-board')
  const addStatus = board.getByRole('button', {
    name: 'Add status',
    exact: true,
  })
  await expect(addStatus).toBeVisible()
  await expect(addStatus).toHaveText('')
  await expect(board.locator(':scope > :last-child')).toHaveAccessibleName(
    'Add status',
  )
  await page.setViewportSize({ width: 900, height: 900 })
  await addStatus.hover()
  expect(await board.evaluate((element) => element.scrollLeft)).toBeGreaterThan(
    0,
  )
  await expect(
    page.getByRole('tooltip').filter({ hasText: 'Add status' }),
  ).toBeVisible()
  await page.setViewportSize({ width: 1600, height: 900 })
  await addStatus.click()
  await page.getByLabel('Status name').fill('Review')
  const color = page.getByRole('combobox', { name: 'Color' })
  await color.click()
  const blue = page.getByRole('option', { name: 'Blue', exact: true })
  const blueSwatch = blue.locator('[data-color="blue"]')
  await expect(blueSwatch).toBeVisible()
  await expect(blueSwatch).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await blue.click()
  await expect(color.locator('[data-color="blue"]')).toBeVisible()
  await page.getByRole('combobox', { name: 'Category' }).click()
  await page.getByRole('option', { name: 'In progress', exact: true }).click()
  await page.getByRole('button', { name: 'Create status' }).click()
  await expect(
    page.getByRole('region', { name: 'Review', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Create task in To do' }).click()
  await page.getByLabel('Title').fill('Review me')
  await page.getByRole('combobox', { name: 'Type' }).click()
  await page.getByRole('option', { name: 'Story', exact: true }).click()
  await page
    .getByRole('textbox', { name: 'Description', exact: true })
    .fill(
      'Review the implementation details and acceptance criteria. '.repeat(25),
    )
  await page.getByRole('button', { name: 'Create task', exact: true }).click()
  const descriptionPreview = page.locator('#task-description-text')
  const showDescription = page.getByRole('button', {
    name: 'Show full description',
  })
  await expect(descriptionPreview).toHaveCSS('mask-image', /linear-gradient/)
  await expect(page.locator('#task-description-text + button')).toHaveText(
    'Show full description',
  )
  await showDescription.click()
  await expect(descriptionPreview).toHaveCSS('mask-image', 'none')
  await page.getByRole('button', { name: 'Show less' }).click()
  await expect(descriptionPreview).toHaveCSS('mask-image', /linear-gradient/)
  await expect(page.locator('.td-task-details__topbar')).toContainText(
    'REVIEW-1',
  )
  await expect(
    page.locator('.td-task-details__topbar [title="Story"]'),
  ).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Task status' })).toHaveText(
    'To do',
  )
  const notifications = page.getByRole('region', {
    name: 'Notifications',
    includeHidden: true,
  })
  await expect(
    notifications.getByText('Task created.', { exact: true }),
  ).toHaveCount(1)
  await page.getByRole('button', { name: 'Close task details' }).click()
  const keySearch = page.getByRole('searchbox', { name: 'Search board' })
  await keySearch.fill('review-1')
  await expect(board.getByRole('link', { name: /Review me/ })).toBeVisible()
  await keySearch.clear()
  await expect(
    page.getByRole('button', { name: 'Close task details' }),
  ).toHaveCount(0)
  await expect(
    notifications.getByText('Task created.', { exact: true }),
  ).toBeVisible()
  await notifications
    .locator('.td-app-toast')
    .filter({ hasText: 'Task created.' })
    .getByRole('button', { name: 'Dismiss notification' })
    .click()
  await expect(
    notifications.getByText('Task created.', { exact: true }),
  ).toHaveCount(0)
  const reviewColumn = page.getByRole('region', { name: 'Review', exact: true })
  const card = page
    .getByRole('region', { name: 'To do', exact: true })
    .getByRole('link', { name: /^Review me\b/ })
  await card.press('Space')
  await expect(card.locator('..')).toHaveAttribute('data-dragging', 'true')
  await page.keyboard.press('Escape')
  await expect(card.locator('..')).not.toHaveAttribute('data-dragging', 'true')
  await card.press('Enter')
  await expect(
    page.getByRole('heading', { name: 'Review me', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Edit task', exact: true }).click()
  await page.getByRole('combobox', { name: 'Type', exact: true }).click()
  await page.getByRole('option', { name: 'Bug', exact: true }).click()
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.locator('.td-task-details__topbar')).toContainText(
    'REVIEW-1',
  )
  await expect(
    page.locator('.td-task-details__topbar [title="Bug"]'),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Close task details' }).click()
  const taskRequest = '**/api/workspaces/*/tasks/*'
  let moveFailure = 409
  await page.route(taskRequest, (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({ status: moveFailure })
      : route.continue(),
  )
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'GET' &&
        /\/projects\/[^/]+\/tasks$/.test(response.url()) &&
        response.ok(),
    ),
    dragCard(page, card, reviewColumn),
  ])
  await expect(
    notifications
      .locator('.td-app-toast[data-type="warning"]')
      .filter({
        hasText: 'This task changed while you were moving it. Try again.',
      })
      .locator('.td-app-toast__icon'),
  ).toBeVisible()
  await expect(card).toHaveAttribute('data-drag-enabled', 'true')
  moveFailure = 500
  await dragCard(page, card, reviewColumn)
  await expect(
    notifications
      .locator('.td-app-toast[data-type="error"]')
      .filter({ hasText: 'Unable to move the task. Please try again.' })
      .locator('.td-app-toast__icon'),
  ).toBeVisible()
  await expect(card).toHaveAttribute('data-drag-enabled', 'true')
  await page.unroute(taskRequest)
  await dragCard(page, card, reviewColumn)
  await expect(
    notifications
      .locator('.td-app-toast[data-type="success"]')
      .filter({ hasText: 'Task moved.' })
      .locator('.td-app-toast__icon'),
  ).toBeVisible()
  await expect(
    reviewColumn.getByRole('link', { name: /^Review me\b/ }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Board settings' }).click()
  const settings = page.getByRole('dialog', {
    name: 'Board settings',
    exact: true,
  })
  await expect(settings).toBeVisible()
  const settingsBox = await settings.boundingBox()
  expect(settingsBox!.x + settingsBox!.width).toBeCloseTo(
    page.viewportSize()!.width,
    0,
  )
  await page.getByRole('button', { name: 'Edit Review' }).click()
  await page.getByLabel('Status name').fill('Peer review')
  await color.click()
  await page.getByRole('option', { name: 'Purple', exact: true }).click()
  await expect(color.locator('[data-color="purple"]')).toBeVisible()
  await page.getByRole('button', { name: 'Save status' }).click()
  await page.getByRole('button', { name: 'Move Peer review left' }).click()
  await expect(page.locator('.td-task-board__column').nth(2)).toHaveAttribute(
    'aria-label',
    'Peer review',
  )
  await page.reload()
  const review = page.getByRole('region', { name: 'Peer review', exact: true })
  await expect(review.getByRole('link', { name: /^Review me\b/ })).toBeVisible()
  await expect(review).toHaveAttribute('data-color', 'purple')
  await expect(page.locator('.td-task-board__column').nth(2)).toHaveAttribute(
    'aria-label',
    'Peer review',
  )
  await page.getByRole('button', { name: 'Board settings' }).click()
  await page.getByRole('button', { name: 'Delete Peer review' }).click()
  await expect(page.getByText('1 task affected')).toBeVisible()
  await page.getByRole('combobox', { name: 'Replacement status' }).click()
  await page.getByRole('option', { name: 'Done', exact: true }).click()
  await page.getByText('I understand that the category will change').click()
  await page.getByRole('button', { name: 'Delete status', exact: true }).click()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(
    page
      .getByRole('region', { name: 'Done', exact: true })
      .getByRole('link', { name: /^Review me\b/ }),
  ).toBeVisible()
  await expect(review).toHaveCount(0)

  await page.getByRole('button', { name: 'Add status', exact: true }).click()
  await page.getByLabel('Status name').fill('Ready')
  await page.getByRole('button', { name: 'Create status' }).click()
  await page.getByRole('button', { name: 'Board settings' }).click()
  await page.getByRole('button', { name: 'Set Ready as default' }).click()
  const readyStatus = settings.getByRole('listitem').filter({
    has: page.getByText('Ready', { exact: true }),
  })
  await expect(readyStatus.getByText('To do', { exact: true })).toBeVisible()
  await expect(readyStatus.getByText('Default', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'New task' }).click()
  await page.getByLabel('Title').fill('Default status task')
  await page.getByRole('button', { name: 'Create task', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Task status' })).toHaveText(
    'Ready',
  )
})

test('Board drag keeps filtered order and supports keyboard and touch', async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 })
  const owner = `drag-${randomUUID().slice(0, 12)}@example.test`
  await register(request, owner)
  await signIn(page, owner)
  await page.getByRole('button', { name: 'New project' }).click()
  await page.getByLabel('Project name').fill('Drag and drop')
  await page.getByRole('button', { name: 'Create project' }).click()
  const taskListResponse = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      /\/api\/workspaces\/[^/]+\/projects\/[^/]+\/tasks$/.test(
        response.url(),
      ) &&
      response.ok(),
  )
  await page.getByRole('link', { name: 'Board', exact: true }).click()
  await expect(page).toHaveURL(/\/tasks$/)
  const boardUrl = page.url()
  const tasksPath = new URL((await taskListResponse).url()).pathname
  const headers = await authorization(request, owner)
  for (const title of [
    'Visible First',
    'Hidden Middle',
    'Visible Last',
    'Hidden Tail',
  ]) {
    await expect(
      await request.post(tasksPath, { headers, data: { title } }),
    ).toBeOK()
  }
  await page.reload()
  const todo = page.getByRole('region', { name: 'To do', exact: true })
  const titles = todo.locator('.td-task-list__title strong')
  const first = todo.getByRole('link', { name: /^Visible First\b/ })
  const last = todo.getByRole('link', { name: /^Visible Last\b/ })
  const search = page.getByRole('searchbox', { name: 'Search board' })
  await search.fill('Visible')
  await expect(titles).toHaveText(['Visible First', 'Visible Last'])
  await dragCard(page, first, todo, last)
  await expect(titles).toHaveText(['Visible Last', 'Visible First'])
  await page.reload()
  await expect(titles).toHaveText([
    'Hidden Middle',
    'Visible Last',
    'Visible First',
    'Hidden Tail',
  ])

  await first.press('Space')
  await expect(first.locator('..')).toHaveAttribute('data-dragging', 'true')
  await page.keyboard.press('ArrowUp')
  await expect(last.locator('..')).toHaveAttribute('data-drop-before', 'true')
  await page.keyboard.press('Space')
  await expect(titles).toHaveText([
    'Hidden Middle',
    'Visible First',
    'Visible Last',
    'Hidden Tail',
  ])
  await expect(first).toBeFocused()
  await expect(first.locator('..')).toHaveRole('listitem')
  await page
    .getByRole('button', { name: 'Actions for Visible First', exact: true })
    .click()
  await expect(
    page.getByRole('menuitem', { name: 'Move to Done' }),
  ).toBeVisible()
  await page.keyboard.press('Escape')

  const touch = await browser.newContext({
    baseURL,
    hasTouch: true,
    viewport: { width: 900, height: 900 },
  })
  try {
    const touchPage = await touch.newPage()
    await signIn(touchPage, owner)
    await touchPage.emulateMedia({ colorScheme: 'dark' })
    await touchPage.goto(boardUrl)
    await touchPage.getByRole('button', { name: /^Board scope:/ }).tap()
    const sprintPicker = touchPage.getByRole('dialog', { name: 'Sprints' })
    await expect(sprintPicker).toBeInViewport()
    await sprintPicker
      .getByRole('button', { name: 'Close sprint picker' })
      .tap()
    await expect(sprintPicker).toBeHidden()
    const board = touchPage.locator('.td-task-board')
    const card = touchPage.getByRole('link', { name: /^Visible First\b/ })
    await card.tap()
    await expect(
      touchPage.getByRole('heading', { name: 'Visible First', exact: true }),
    ).toBeVisible()
    await touchPage.getByRole('button', { name: 'Close task details' }).tap()
    const cdp = await touch.newCDPSession(touchPage)
    const origin = (await card.boundingBox())!
    const x = origin.x + origin.width / 2
    const y = origin.y + origin.height / 2
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y }],
    })
    for (const step of [30, 70, 110]) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x - step, y }],
      })
    }
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect
      .poll(() => board.evaluate((element) => element.scrollLeft))
      .toBeGreaterThan(0)
    await expect(card.locator('..')).not.toHaveAttribute(
      'data-dragging',
      'true',
    )

    await touchPage.setViewportSize({ width: 1600, height: 900 })
    const destination = touchPage.getByRole('region', {
      name: 'In progress',
      exact: true,
    })
    const from = (await card.boundingBox())!
    const to = (await destination.boundingBox())!
    const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 }
    const end = { x: to.x + to.width / 2, y: to.y + to.height / 2 }
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [start],
    })
    await expect(card.locator('..')).toHaveAttribute('data-dragging', 'true')
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [end],
    })
    await expect(destination.locator('[data-drop-before]')).toBeVisible()
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect(
      destination.getByRole('link', { name: /^Visible First\b/ }),
    ).toBeVisible()
  } finally {
    await touch.close()
  }
})

for (const scope of ['personal', 'team'] as const) {
  test(`Sprint 3 work items in a ${scope} workspace`, async ({
    page,
    context,
    browser,
    baseURL,
    request,
  }) => {
    await expect(await request.get('/health/ready')).toBeOK()
    const id = randomUUID().slice(0, 12)
    const owner = `owner-${id}@example.test`
    const assignee = scope === 'team' ? `member-${id}@example.test` : owner
    await register(request, owner)
    await signIn(page, owner)

    if (scope === 'team') {
      await register(request, assignee)
      const headers = await authorization(request, owner)
      const workspace = await request.post('/api/workspaces', {
        headers,
        data: { name: `E2E team ${id}` },
      })
      await expect(workspace).toBeOK()
      const { id: workspaceId } = (await workspace.json()) as { id: string }
      await expect(
        await request.post(`/api/workspaces/${workspaceId}/invitations`, {
          headers,
          data: { email: assignee, role: 'member' },
        }),
      ).toBeOK()
      await expect(
        await request.post('/api/workspace-invitations/accept', {
          headers: await authorization(request, assignee),
          data: {
            token: await mailToken(request, assignee, 'accept-invitation'),
          },
        }),
      ).toBeOK()
      await page.goto(`/app/workspaces/${workspaceId}/projects`)
    }

    const task = `Plan release ${id}`
    const child = `Check release ${id}`
    const comment = 'Ready for review'
    await page.getByRole('button', { name: 'New project' }).click()
    await page.getByLabel('Project name').fill(`Release ${id}`)
    await page.getByLabel('Project key').fill('RELEASE')
    await page.getByRole('button', { name: 'Create project' }).click()
    await page.getByRole('link', { name: 'Board', exact: true }).click()
    await expect(page).toHaveURL(/\/tasks$/)
    const boardUrl = page.url()
    await page.getByRole('button', { name: 'Create task in To do' }).click()
    await page.getByLabel('Title').fill(task)
    const taskCreated = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        /\/api\/workspaces\/[^/]+\/projects\/[^/]+\/tasks$/.test(
          response.url(),
        ) &&
        response.ok(),
    )
    await page.getByRole('button', { name: 'Create task', exact: true }).click()
    await expect(page).toHaveURL(
      /\/workspaces\/[A-Za-z0-9_-]{22}\/projects\/RELEASE\/tasks\/RELEASE-1$/,
    )
    if (scope === 'personal') {
      const { workspaceId, projectId, id } = await (await taskCreated).json()
      await page.goto(
        `/app/workspaces/${workspaceId}/projects/${projectId}/tasks/${id}`,
      )
      await expect(page).toHaveURL(`${boardUrl}/RELEASE-1`)
      await page.reload()
      await expect(
        page.getByRole('heading', { name: task, exact: true }),
      ).toBeVisible()
      await expect(
        page.locator(
          '.td-workspace-shell__workspace-options a[aria-current="page"]',
        ),
      ).toHaveText('Projects')
    }
    await page.getByRole('button', { name: 'Add subtask' }).click()
    await page.getByLabel('Title').fill(child)
    await page
      .getByRole('button', { name: 'Create subtask', exact: true })
      .click()
    await expect(
      page.getByRole('heading', { name: child, exact: true }),
    ).toBeVisible()
    await expect(
      page.locator('.td-task-details__topbar [title="Subtask"]'),
    ).toBeVisible()
    await expect(page.locator('.td-task-details__topbar')).toContainText(
      'RELEASE-2',
    )
    const parentLink = page.locator('.td-task-details__parent-link')
    await expect(parentLink).toHaveText('RELEASE-1')
    await expect(parentLink).toHaveAttribute('title', task)
    await expect(parentLink).toHaveCSS('font-size', '13px')
    await expect(
      page
        .locator('.td-task-details__fields')
        .getByText('Parent', { exact: true }),
    ).toHaveCSS('font-size', '12px')
    await expect(
      parentLink.getByRole('img', { name: 'Task', exact: true }),
    ).toBeVisible()
    await expect(parentLink.locator('svg')).toHaveCount(1)
    const emptyAssignees = page.getByRole('button', {
      name: 'Edit assignees: Unassigned',
    })
    await expect(
      emptyAssignees.locator('.td-task-person__avatar--unassigned'),
    ).toBeVisible()
    await expect(emptyAssignees).toHaveCSS('font-size', '13px')
    await expect(emptyAssignees).toHaveCSS('font-weight', '400')
    if (scope === 'personal') {
      await page.getByRole('combobox', { name: 'Task status' }).click()
      await page
        .getByRole('option', { name: 'In progress', exact: true })
        .click()
      await expect(
        page.getByRole('combobox', { name: 'Task status' }),
      ).toHaveText('In progress')
    }
    await page.locator('.td-task-details__parent-link').click()
    const subtaskRow = page
      .getByRole('table', { name: 'Subtasks', exact: true })
      .getByRole('row')
      .filter({
        has: page.getByRole('link', { name: new RegExp(child + '$') }),
      })
    await expect(subtaskRow).toBeVisible()
    await expect(subtaskRow.getByRole('checkbox')).toHaveCount(0)
    await expect(
      subtaskRow.getByText('Unassigned', { exact: true }),
    ).toBeVisible()
    const unassignedAvatar = subtaskRow.locator(
      '.td-task-person__avatar--unassigned',
    )
    await expect(unassignedAvatar).toBeVisible()
    await expect(subtaskRow.getByTitle('No priority')).toBeVisible()
    const rowBox = (await subtaskRow.boundingBox())!
    const avatarBox = (await unassignedAvatar.boundingBox())!
    expect(avatarBox.y + avatarBox.height / 2).toBeCloseTo(
      rowBox.y + rowBox.height / 2,
      0,
    )
    await page.getByRole('button', { name: 'Close task details' }).click()
    if (scope === 'personal') {
      await page.getByRole('button', { name: 'New task' }).click()
      await page.getByLabel('Title').fill('Standalone task')
      await page
        .getByRole('button', { name: 'Create task', exact: true })
        .click()
      await page.getByRole('button', { name: 'Close task details' }).click()
      await page.getByRole('button', { name: 'Board settings' }).click()
      await page.getByRole('checkbox', { name: 'Group by parent' }).click()
      await page.getByRole('button', { name: 'Close', exact: true }).click()
      await page.reload()
      const group = page.getByRole('region', { name: `Subtasks for ${task}` })
      await expect(
        group.getByRole('link', { name: new RegExp(task) }),
      ).toBeVisible()
      await expect(
        group
          .getByRole('list', { name: 'In progress' })
          .getByRole('link', { name: new RegExp(child) }),
      ).toBeVisible()
      const createInDone = group.getByRole('button', {
        name: 'Create subtask in Done',
      })
      await createInDone.click()
      const form = page.getByRole('dialog', { name: 'New subtask' })
      await expect(form.getByRole('combobox', { name: 'Status' })).toHaveText(
        'Done',
      )
      await form.getByRole('button', { name: 'Cancel' }).click()
      await page.getByRole('button', { name: 'Close task details' }).click()
      const childCard = group.getByRole('link', { name: new RegExp(child) })
      const doneColumn = createInDone.locator('../..')
      await dragCard(page, childCard, doneColumn)
      await expect(
        group
          .getByRole('list', { name: 'Done' })
          .getByRole('link', { name: new RegExp(child) }),
      ).toBeVisible()
      await page.reload()
      await expect(
        group
          .getByRole('list', { name: 'Done' })
          .getByRole('link', { name: new RegExp(child) }),
      ).toBeVisible()
      await dragCard(
        page,
        childCard,
        group
          .getByRole('button', {
            name: 'Create subtask in In progress',
          })
          .locator('../..'),
      )
      await expect(
        group
          .getByRole('list', { name: 'In progress' })
          .getByRole('link', { name: new RegExp(child) }),
      ).toBeVisible()
      await expect(
        page
          .locator('.td-task-board')
          .getByRole('link', { name: new RegExp(task) }),
      ).toHaveCount(0)
      await expect(
        page
          .getByRole('region', { name: 'To do', exact: true })
          .getByRole('link', { name: /^Standalone task/ })
          .getByRole('img', { name: 'Unassigned' }),
      ).toBeVisible()
      await page.getByRole('button', { name: 'Board settings' }).click()
      await page.getByRole('checkbox', { name: 'Group by parent' }).click()
      await page.getByRole('button', { name: 'Close', exact: true }).click()
      await expect(group).toHaveCount(0)
    }
    const keySearch = page.getByRole('searchbox', { name: 'Search board' })
    await keySearch.fill('release-2')
    const matchingChild = page.locator('.td-task-board').getByRole('link', {
      name: new RegExp(child),
    })
    await expect(matchingChild).toBeVisible()
    await matchingChild.click()
    await page.locator('.td-task-details__parent-link').click()

    await page
      .getByRole('button', { name: 'Edit assignees: Unassigned' })
      .click()
    await page.getByRole('searchbox', { name: 'Search members' }).fill(assignee)
    await page
      .locator(`label:has([title="${assignee}"])`)
      .getByRole('checkbox')
      .click()
    const assigned = page.getByRole('button', {
      name: `Edit assignees: ${assignee}`,
    })
    await expect(assigned).toBeVisible()
    if (scope === 'team') {
      await page.getByRole('button', { name: 'Close task details' }).click()
      await keySearch.clear()
      await expect(
        page
          .locator('.td-task-board')
          .getByRole('link', { name: new RegExp(task) })
          .getByTitle(assignee, { exact: true }),
      ).toBeVisible()
      await page.getByRole('button', { name: 'Filter', exact: true }).click()
      const filters = page.getByRole('dialog', { name: 'Filter board' })
      await expect(
        filters.getByRole('button', { name: 'Status' }),
      ).toHaveAttribute('aria-pressed', 'true')
      await filters.getByRole('button', { name: 'Priority' }).click()
      await expect(
        filters.getByRole('checkbox', { name: 'Urgent' }),
      ).toBeVisible()
      await filters.getByRole('button', { name: 'Assignees' }).click()
      const assigneeFilter = filters.locator('label', {
        has: page.getByTitle(assignee, { exact: true }),
      })
      const filterOption = assigneeFilter.getByRole('checkbox')
      await expect(
        assigneeFilter.locator('.td-task-person__avatar'),
      ).toBeVisible()
      expect((await filterOption.boundingBox())?.width).toBe(16)
      await filterOption.click()
      await expect(filterOption).toBeChecked()
      await filters.getByRole('button', { name: 'Reset filters' }).click()
      await expect(filterOption).not.toBeChecked()
      await page.keyboard.press('Escape')
      await page
        .locator('.td-task-board')
        .getByRole('link', { name: new RegExp(task) })
        .click()
    }
    const taskHeading = page.getByRole('heading', { name: task, exact: true })
    await taskHeading.click()

    await page.getByRole('button', { name: 'Edit labels: No labels' }).click()
    await page.getByRole('textbox', { name: 'Label name' }).fill('Release')
    await page.getByRole('button', { name: 'Add label' }).click()
    await expect(
      page.getByRole('button', { name: 'Edit labels: Release' }),
    ).toBeVisible()
    await taskHeading.click()
    const activity = page.getByRole('region', { name: 'Activity', exact: true })
    const comments = activity.getByRole('button', { name: 'Comments' })
    await expect(comments).toHaveAttribute('aria-pressed', 'true')
    await page
      .getByRole('button', { name: 'Add a comment', exact: true })
      .click()
    await page.getByRole('textbox', { name: 'Add a comment' }).fill(comment)
    await page.getByRole('button', { name: 'Post comment' }).click()
    await expect(page.getByText(comment, { exact: true })).toBeVisible()
    await expect(activity.getByRole('listitem')).toHaveCount(1)
    await expect(activity.getByRole('listitem')).toHaveCSS(
      'border-top-width',
      '0px',
    )
    await activity.getByRole('button', { name: 'Edit comment' }).click()
    const commentEditor = activity.getByRole('textbox', {
      name: 'Edit comment',
    })
    await expect(commentEditor).toHaveText(comment)
    await commentEditor.fill(comment + ' updated')
    await activity.getByRole('button', { name: 'Save comment' }).click()
    await expect(
      activity.getByText(comment + ' updated', { exact: true }),
    ).toBeVisible()
    await activity.getByRole('button', { name: 'History' }).click()
    await expect(
      activity.getByText(comment + ' updated', { exact: true }),
    ).toHaveCount(0)
    await expect(activity.getByText('Edited a comment')).toBeVisible()
    await expect(activity.getByText('Created this task')).toBeVisible()
    await activity.getByRole('button', { name: 'All', exact: true }).click()
    await expect(
      activity.getByText(comment + ' updated', { exact: true }),
    ).toBeVisible()
    await comments.click()
    await page.getByRole('combobox', { name: 'Task status' }).click()
    await page.getByRole('option', { name: 'Done', exact: true }).click()
    await expect(
      page.getByRole('combobox', { name: 'Task status' }),
    ).toHaveText('Done')
    await expect(
      page
        .getByRole('region', { name: 'Notifications', includeHidden: true })
        .getByText('Status updated.', { exact: true }),
    ).toBeVisible()

    const myWork =
      scope === 'team' ? await browser.newContext({ baseURL }) : context
    try {
      const workPage = scope === 'team' ? await myWork.newPage() : page
      if (scope === 'team') await signIn(workPage, assignee)
      await workPage.goto('/app/my-work')
      const recentlyCompleted = workPage.getByRole('region', {
        name: /^Recently completed/,
      })
      await expect(
        recentlyCompleted.getByRole('link', { name: task, exact: true }),
      ).toBeVisible()
      await recentlyCompleted
        .getByRole('link', { name: task, exact: true })
        .click()
      await expect(
        workPage.getByRole('dialog', { name: task, exact: true }),
      ).toBeVisible()
      await expect(workPage).toHaveURL(/\/app\/my-work\?preview=/)
      await workPage.getByRole('button', { name: 'Close task details' }).click()
      await expect(workPage).toHaveURL(/\/app\/my-work$/)
      const childLink = workPage.getByRole('link', { name: child, exact: true })
      if (scope === 'personal') await expect(childLink).toBeVisible()
      else {
        await expect(childLink).toHaveCount(0)
        await workPage.goto(boardUrl)
        await expect(
          workPage.getByRole('button', { name: 'New task' }),
        ).toBeVisible()
        await expect(
          workPage.getByRole('button', { name: 'Add status' }),
        ).toHaveCount(0)
        await workPage.getByRole('button', { name: 'Board settings' }).click()
        await expect(
          workPage.getByRole('checkbox', { name: 'Group by parent' }),
        ).toBeVisible()
        await expect(
          workPage.getByRole('button', { name: 'Edit To do' }),
        ).toHaveCount(0)
      }
    } finally {
      if (scope === 'team') await myWork.close()
    }
  })
}
