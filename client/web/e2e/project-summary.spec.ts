import { expect, test } from '@playwright/test'

const workspaceId = 'summary-workspace'
const now = new Date('2026-12-08T10:00:00Z')
const project = {
  id: 'summary-project',
  key: 'SUM',
  name: 'Summary demo',
  description: null,
  backlogSprintEnabled: true,
  createdAt: '2026-11-10T10:00:00Z',
  updatedAt: '2026-12-07T10:00:00Z',
}
const baseTask = {
  id: 'first',
  key: 'SUM-1',
  workspaceId,
  projectId: project.id,
  parentTaskId: null,
  sprintId: null,
  title: 'Fix chart export',
  description: null,
  priority: 'high',
  type: 'bug',
  status: {
    id: 'accepted',
    name: 'Accepted',
    color: 'green',
    category: 'done',
    sortKey: 30,
    rowVersion: 1,
    isDefault: false,
  },
  assignees: [{ userId: 'qa', email: 'qa@example.test' }],
  labels: [],
  startDate: null,
  dueDate: null,
  estimatedMinutes: null,
  sourceType: 'manual',
  sortKey: 10,
  rowVersion: 1,
  createdAt: project.createdAt,
  updatedAt: project.updatedAt,
}

test('summary charts and breakdowns reflect actual work and the assignee filter', async ({
  page,
}) => {
  await page.clock.setFixedTime(now)
  await page.route('**/api/auth/refresh', (route) =>
    route.fulfill({ json: { accessToken: 'summary-test', expiresIn: 900 } }),
  )
  await page.route('**/api/workspaces', (route) =>
    route.fulfill({
      json: [{ id: workspaceId, name: 'Summary', type: 'team', role: 'owner' }],
    }),
  )
  await page.route(`**/api/workspaces/${workspaceId}/projects`, (route) =>
    route.fulfill({ json: [project] }),
  )
  await page.route(
    `**/api/workspaces/${workspaceId}/projects/${project.id}/tasks`,
    (route) =>
      route.fulfill({
        json: [
          baseTask,
          {
            ...baseTask,
            id: 'second',
            key: 'SUM-2',
            title: 'Write chart guide',
            type: 'story',
            priority: 'medium',
            dueDate: '2026-12-10',
            status: {
              ...baseTask.status,
              id: 'review',
              name: 'In review',
              category: 'in_progress',
              color: 'green',
              sortKey: 20,
            },
            assignees: [],
            createdAt: '2026-12-07T08:00:00Z',
          },
        ],
      }),
  )

  await page.goto(`/app/workspaces/${workspaceId}/projects/${project.key}`)
  const summary = page.getByRole('region', { name: 'Project summary' })
  const statuses = summary.getByRole('region', { name: 'Status overview' })
  const types = summary.getByRole('region', { name: 'Types of work' })
  await expect(
    statuses.locator('.highcharts-series.highcharts-pie-series'),
  ).toBeVisible()
  await expect(
    summary
      .getByRole('region', { name: 'Priority breakdown' })
      .locator('.highcharts-series.highcharts-column-series'),
  ).toBeVisible()
  await expect(statuses.getByText('Accepted', { exact: true })).toBeVisible()
  await expect(statuses.getByText('In review', { exact: true })).toBeVisible()
  const swatches = await statuses
    .getByRole('list', { name: 'Work items by board column' })
    .locator('i')
    .all()
  const colors = await Promise.all(
    swatches.map((swatch) => swatch.getAttribute('style')),
  )
  expect(new Set(colors).size).toBe(2)
  await expect(types.getByRole('meter', { name: 'Story' })).toHaveAttribute(
    'value',
    '50',
  )
  await expect(types.getByRole('meter', { name: 'Bug' })).toHaveAttribute(
    'value',
    '50',
  )
  await expect(summary.getByText('1 due soon', { exact: true })).toBeVisible()

  await summary.getByLabel('Filter summary by assignee').click()
  await page.getByRole('option', { name: 'qa@example.test' }).click()
  await expect(statuses.getByText('In review', { exact: true })).toHaveCount(0)
  await expect(types.getByRole('meter', { name: 'Bug' })).toHaveAttribute(
    'value',
    '100',
  )
  await expect(summary.getByText('0 due soon', { exact: true })).toBeVisible()
})
