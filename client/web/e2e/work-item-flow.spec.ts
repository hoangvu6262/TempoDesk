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
      else await expect(childLink).toHaveCount(0)
    } finally {
      if (scope === 'team') await myWork.close()
    }
  })
}
