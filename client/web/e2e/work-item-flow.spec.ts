import { randomUUID } from 'node:crypto'
import {
  expect,
  test,
  type APIRequestContext,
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
  await page.getByLabel('Project name').fill(`Custom board ${id}`)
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
  await page.getByRole('button', { name: 'Create task', exact: true }).click()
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
  await expect(
    page.getByRole('button', { name: 'Close task details' }),
  ).toHaveCount(0)
  await expect(
    notifications.getByText('Task created.', { exact: true }),
  ).toBeVisible()
  await notifications
    .getByRole('button', { name: 'Dismiss notification' })
    .click()
  await expect(
    notifications.getByText('Task created.', { exact: true }),
  ).toHaveCount(0)
  const reviewColumn = page.getByRole('region', { name: 'Review', exact: true })
  const card = page
    .getByRole('region', { name: 'To do', exact: true })
    .getByRole('link', { name: /^Review me\b/ })
  const taskRequest = '**/api/workspaces/*/tasks/*'
  await page.route(taskRequest, (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({ status: 409 })
      : route.continue(),
  )
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'GET' &&
        /\/projects\/[^/]+\/tasks$/.test(response.url()) &&
        response.ok(),
    ),
    card.dragTo(reviewColumn, { targetPosition: { x: 16, y: 16 } }),
  ])
  await expect(
    notifications.getByText(
      'This task changed while you were moving it. Try again.',
    ),
  ).toBeVisible()
  await expect(card).toHaveAttribute('draggable', 'true')
  await page.unroute(taskRequest)
  await card.dragTo(reviewColumn, { targetPosition: { x: 16, y: 16 } })
  await expect(
    notifications.getByText('Task moved.', { exact: true }),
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
  await expect(page.getByText('Ready · To do · Default')).toBeVisible()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'New task' }).click()
  await page.getByLabel('Title').fill('Default status task')
  await page.getByRole('button', { name: 'Create task', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Task status' })).toHaveText(
    'Ready',
  )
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
    await page.getByRole('button', { name: 'Create project' }).click()
    await page.getByRole('link', { name: 'Board', exact: true }).click()
    await expect(page).toHaveURL(/\/tasks$/)
    const boardUrl = page.url()
    await page.getByRole('button', { name: 'Create task in To do' }).click()
    await page.getByLabel('Title').fill(task)
    await page.getByRole('button', { name: 'Create task', exact: true }).click()
    await page.getByRole('button', { name: 'Add subtask' }).click()
    await page.getByLabel('Title').fill(child)
    await page
      .getByRole('button', { name: 'Create subtask', exact: true })
      .click()
    await expect(
      page.getByRole('heading', { name: child, exact: true }),
    ).toBeVisible()
    await page.locator('.td-task-details__parent-link').click()
    await expect(
      page.getByRole('link', { name: child, exact: true }),
    ).toBeVisible()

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
    const taskHeading = page.getByRole('heading', { name: task, exact: true })
    await taskHeading.click()

    await page.getByRole('button', { name: 'Edit labels: No labels' }).click()
    await page.getByRole('textbox', { name: 'Label name' }).fill('Release')
    await page.getByRole('button', { name: 'Add label' }).click()
    await expect(
      page.getByRole('button', { name: 'Edit labels: Release' }),
    ).toBeVisible()
    await taskHeading.click()
    await page
      .getByRole('button', { name: 'Add a comment', exact: true })
      .click()
    await page.getByRole('textbox', { name: 'Add a comment' }).fill(comment)
    await page.getByRole('button', { name: 'Post comment' }).click()
    await expect(page.getByText(comment, { exact: true })).toBeVisible()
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
        await expect(
          workPage.getByRole('button', { name: 'Board settings' }),
        ).toHaveCount(0)
      }
    } finally {
      if (scope === 'team') await myWork.close()
    }
  })
}
