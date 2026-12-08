import { expect, test, type Page } from '@playwright/test'

const workspacePath = '/app/workspaces/template-workspace'
const api = '**/api/workspaces/template-workspace'
const template = {
  id: '46a00000-0000-4000-8000-000000000003',
  kind: 'system',
  name: 'Work Checklist',
  description: 'Start with an ordered checklist.',
  rowVersion: 1,
}
const systemTemplates = [
  {
    ...template,
    id: '46a00000-0000-4000-8000-000000000001',
    name: 'Simple Kanban',
    description: 'Track work on a simple board.',
  },
  {
    ...template,
    id: '46a00000-0000-4000-8000-000000000002',
    name: 'Sprint Scrum',
    description: 'Organize backlog work into sprints.',
  },
  template,
]
const saved = {
  ...template,
  id: 'saved',
  kind: 'workspace',
  name: 'Saved checklist',
  description: null,
}
const project = {
  id: 'new-project',
  key: 'CP',
  name: 'Checklist project',
  description: null,
  backlogSprintEnabled: false,
  createdAt: '2026-11-30T00:00:00Z',
  updatedAt: '2026-11-30T00:00:00Z',
}
const preview = {
  summary: template,
  payload: {
    backlogSprintEnabled: false,
    statuses: [
      { name: 'To do', category: 'todo', isDefault: true, color: 'gray' },
    ],
    tasks: [
      { key: 'prepare', title: 'Prepare the work', type: 'task', labels: [] },
      {
        key: 'review',
        parentKey: 'prepare',
        title: 'Review the checklist',
        type: 'subtask',
        labels: [],
      },
    ],
  },
}

async function mockWorkspace(page: Page, role: 'owner' | 'viewer') {
  await page.route('**/api/auth/refresh', (route) =>
    route.fulfill({ json: { accessToken: 'test', expiresIn: 900 } }),
  )
  await page.route('**/api/workspaces', (route) =>
    route.fulfill({
      json: [
        { id: 'template-workspace', name: 'Templates', type: 'team', role },
      ],
    }),
  )
  await page.route(`${api}/projects`, (route) => route.fulfill({ json: [] }))
  await page.route(`${api}/project-templates`, (route) =>
    route.fulfill({ json: [...systemTemplates, saved] }),
  )
  await page.route(`${api}/project-templates/${template.id}`, (route) =>
    route.fulfill({ json: preview }),
  )
  await page.route(`${api}/projects/new-project/**`, (route) =>
    route.fulfill({ json: [] }),
  )
}

async function selectProjectTemplate(page: Page, name: string) {
  await page.getByLabel('Start from', { exact: true }).click()
  await page
    .getByRole('option', { name: 'Project template', exact: true })
    .click()
  await page.getByLabel('Project template', { exact: true }).click()
  await page.getByRole('option', { name, exact: true }).click()
}

test('suggested template cards show illustrations in a right-hand column on desktop', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await mockWorkspace(page, 'owner')
  await page.goto(`${workspacePath}/projects`)

  const suggestions = page.getByRole('region', { name: 'Suggested templates' })
  const cards = suggestions.getByRole('listitem')
  const emptyState = page.getByRole('heading', { name: 'No projects yet' })
  await expect(cards).toHaveCount(3)
  for (const card of await cards.all()) {
    await expect(card.locator('img')).toHaveJSProperty('complete', true)
    expect(
      await card
        .locator('img')
        .evaluate((image) => Number(Reflect.get(image, 'naturalWidth'))),
    ).toBeGreaterThan(0)
  }

  const desktopCards = await Promise.all(
    (await cards.all()).map((card) => card.boundingBox()),
  )
  expect(desktopCards[0]!.x).toBeGreaterThan(
    (await emptyState.boundingBox())!.x,
  )
  expect(desktopCards[1]!.x).toBe(desktopCards[0]!.x)
  expect(desktopCards[1]!.y).toBeGreaterThan(desktopCards[0]!.y)
  expect(desktopCards[2]!.y).toBeGreaterThan(desktopCards[1]!.y)

  await page.setViewportSize({ width: 480, height: 900 })
  expect((await suggestions.boundingBox())!.y).toBeGreaterThan(
    (await emptyState.boundingBox())!.y,
  )
})

test('template clone retries an unchanged submission with the same request ID', async ({
  page,
}) => {
  await mockWorkspace(page, 'owner')
  const requests: { requestId: string; templateId: string }[] = []
  await page.route(`${api}/projects/from-template`, async (route) => {
    requests.push(route.request().postDataJSON())
    if (requests.length === 1) await route.abort()
    else await route.fulfill({ status: 201, json: project })
  })
  await page.goto(`${workspacePath}/projects`)
  const suggestions = page.getByRole('region', { name: 'Suggested templates' })
  for (const item of systemTemplates) {
    await expect(
      suggestions.getByRole('heading', { name: item.name }),
    ).toBeVisible()
  }
  await expect(suggestions.getByText(saved.name)).toHaveCount(0)
  const useChecklist = suggestions.getByRole('button', {
    name: 'Use template for Work Checklist',
  })
  await useChecklist.click()
  await expect(
    page.getByText('Review the checklist', { exact: true }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(useChecklist).toBeFocused()
  await useChecklist.click()
  await expect(
    page.getByText('Review the checklist', { exact: true }),
  ).toBeVisible()
  await page.getByLabel('Project name').fill(project.name)
  const create = page.getByRole('button', { name: 'Create project' })
  await create.click()
  await expect(page.locator('.td-app-toast[data-type="error"]')).toBeVisible()
  await create.click()
  await expect(page).toHaveURL(`${workspacePath}/projects/CP`)
  expect(requests).toHaveLength(2)
  expect(requests[0].requestId).toMatch(/^[0-9a-f-]{36}$/)
  expect(requests[1]).toEqual(requests[0])
  await expect(page.getByRole('link', { name: 'Backlog' })).toHaveCount(0)
  await page.route(`${api}/projects`, (route) =>
    route.fulfill({ json: [project] }),
  )
  await page.goto(`${workspacePath}/projects/CP/BACKLOG`)
  await expect(page).toHaveURL(`${workspacePath}/projects/CP`)
})

test('new project keeps its header and actions visible while the form scrolls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 700, height: 540 })
  await mockWorkspace(page, 'owner')
  await page.goto(`${workspacePath}/projects`)
  await page
    .getByRole('button', { name: 'Use template for Work Checklist' })
    .click()

  const dialog = page.getByRole('dialog', { name: 'New project' })
  const close = dialog.getByRole('button', { name: 'Close' })
  const cancel = dialog.getByRole('button', { name: 'Cancel' })
  await expect(
    dialog.getByText('Review the checklist', { exact: true }),
  ).toBeVisible()
  await dialog.getByLabel('Description').scrollIntoViewIfNeeded()
  await expect(close).toBeInViewport({ ratio: 1 })
  await expect(cancel).toBeInViewport({ ratio: 1 })
  await close.click({ trial: true })

  await dialog
    .getByLabel('Start from', { exact: true })
    .scrollIntoViewIfNeeded()
  await expect(close).toBeInViewport({ ratio: 1 })
  await expect(cancel).toBeInViewport({ ratio: 1 })
  await cancel.click()
  await expect(dialog).toBeHidden()
})

test('a viewer can preview templates without mutation controls', async ({
  page,
}) => {
  await mockWorkspace(page, 'viewer')
  await page.goto(`${workspacePath}/projects`)
  const suggestions = page.getByRole('region', { name: 'Suggested templates' })
  await expect(
    suggestions.getByRole('heading', { name: template.name }),
  ).toBeVisible()
  await expect(suggestions.getByRole('button', { name: /^Use / })).toHaveCount(
    0,
  )
  await expect(page.getByRole('button', { name: 'New project' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Project templates' }).click()
  await expect(page.getByText(saved.name, { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /edit|delete/i })).toHaveCount(
    0,
  )
  await page.getByRole('button', { name: `Preview ${template.name}` }).click()
  await expect(
    page.getByText('Review the checklist', { exact: true }),
  ).toBeVisible()
})

test('an owner can save, reuse, edit and delete a workspace template', async ({
  page,
}) => {
  await mockWorkspace(page, 'owner')
  let workspaceTemplate: typeof saved | undefined
  let saveAttempts = 0
  await page.route(`${api}/projects`, (route) =>
    route.fulfill({ json: [project] }),
  )
  await page.route(`${api}/project-templates`, (route) =>
    route.fulfill({
      json: workspaceTemplate ? [template, workspaceTemplate] : [template],
    }),
  )
  await page.route(`${api}/project-templates/from-project`, async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      projectId: project.id,
      name: saved.name,
      description: null,
    })
    if (++saveAttempts === 1) {
      await route.fulfill({
        status: 400,
        contentType: 'application/problem+json',
        json: {
          errors: {
            tasks: ['Templates support up to 200 tasks and subtasks.'],
          },
        },
      })
      return
    }
    workspaceTemplate = saved
    await route.fulfill({ status: 201, json: { ...preview, summary: saved } })
  })
  await page.route(`${api}/project-templates/${saved.id}`, async (route) => {
    switch (route.request().method()) {
      case 'PATCH':
        expect(route.request().postDataJSON()).toEqual({
          name: 'Renamed checklist',
          description: null,
          rowVersion: 1,
        })
        workspaceTemplate = {
          ...saved,
          name: 'Renamed checklist',
          rowVersion: 2,
        }
        await route.fulfill({ json: workspaceTemplate })
        break
      case 'DELETE':
        expect(route.request().postDataJSON()).toEqual({ rowVersion: 2 })
        workspaceTemplate = undefined
        await route.fulfill({ status: 204 })
        break
      default:
        await route.fulfill({
          json: { ...preview, summary: workspaceTemplate },
        })
    }
  })
  await page.route(`${api}/projects/from-template`, async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      templateId: saved.id,
      name: 'Cloned checklist',
    })
    await route.fulfill({
      status: 201,
      json: {
        ...project,
        id: 'cloned-project',
        key: 'CC',
        name: 'Cloned checklist',
      },
    })
  })

  await page.goto(`${workspacePath}/projects/CP`)
  await page.getByRole('button', { name: 'Save as template' }).click()
  const save = page.getByRole('dialog', { name: 'Save as template' })
  await save.getByLabel('Template name').fill(saved.name)
  await save.getByRole('button', { name: 'Save as template' }).click()
  await expect(
    save.getByText('Templates support up to 200 tasks and subtasks.'),
  ).toBeVisible()
  await save.getByRole('button', { name: 'Save as template' }).click()
  await expect(save).toBeHidden()
  await expect(page.getByText('Project saved as a template.')).toBeVisible()
  await page.goto(`${workspacePath}/projects`)
  await page.getByRole('button', { name: 'New project' }).click()
  await selectProjectTemplate(page, 'Saved checklist (Workspace)')
  await page.getByLabel('Project name').fill('Cloned checklist')
  await page.getByRole('button', { name: 'Create project' }).click()
  await expect(page).toHaveURL(`${workspacePath}/projects/CC`)

  await page.goto(`${workspacePath}/project-templates`)
  await expect(
    page.getByRole('button', { name: `Edit ${template.name}` }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: `Delete ${template.name}` }),
  ).toHaveCount(0)
  await page.getByRole('button', { name: `Edit ${saved.name}` }).click()
  const edit = page.getByRole('dialog', { name: 'Edit template' })
  await edit.getByLabel('Template name').fill('Renamed checklist')
  await edit.getByRole('button', { name: 'Save changes' }).click()
  await page.getByRole('button', { name: 'Delete Renamed checklist' }).click()
  const remove = page.getByRole('dialog', { name: 'Delete template' })
  await remove.getByRole('button', { name: 'Delete template' }).click()
  await expect(page.getByText('No workspace templates.')).toBeVisible()
})

test('blank project creation works when suggested templates are unavailable', async ({
  page,
}) => {
  await mockWorkspace(page, 'owner')
  await page.route(`${api}/project-templates`, async (route) => {
    await route.abort()
  })
  await page.route(`${api}/projects`, async (route) => {
    if (route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toEqual({
        name: project.name,
        key: project.key,
        description: '',
      })
      await route.fulfill({
        status: 201,
        json: { ...project, backlogSprintEnabled: true },
      })
    } else {
      await route.fulfill({ json: [] })
    }
  })
  await page.goto(`${workspacePath}/projects`)
  const newProject = page.getByRole('button', { name: 'New project' })
  await newProject.click()
  await page.keyboard.press('Escape')
  await expect(newProject).toBeFocused()
  await newProject.click()
  await page.getByLabel('Project name').fill(project.name)
  await page.getByRole('button', { name: 'Create project' }).click()
  await expect(page).toHaveURL(`${workspacePath}/projects/CP`)
  await expect(page.getByRole('link', { name: 'Backlog' })).toBeVisible()
})
