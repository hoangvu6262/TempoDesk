import { expect, test } from '@playwright/test'

test('password reset request uses the shared toast in both themes', async ({
  page,
}) => {
  const message = 'If the account exists, a reset link has been sent.'
  await page.route('**/api/auth/refresh', (route) =>
    route.fulfill({ status: 401 }),
  )
  await page.route('**/api/auth/forgot-password', (route) =>
    route.fulfill({ json: { message } }),
  )
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    await page.goto('/forgot-password')
    await page.getByLabel('Email').fill('toast@example.test')
    await page.getByRole('button', { name: 'Send reset link' }).click()
    const toast = page.locator('.td-app-toast').filter({ hasText: message })
    await expect(toast).toBeVisible()
    await expect(toast).toHaveCSS('background-color', 'rgb(31, 31, 33)')
    await expect(page.getByText(message, { exact: true })).toHaveCount(1)
    await toast.getByRole('button', { name: 'Dismiss notification' }).click()
    await expect(toast).toBeHidden()
  }
})

test('form request errors use the shared toast and field errors remain inline', async ({
  page,
}) => {
  await page.route('**/api/auth/refresh', (route) =>
    route.fulfill({ status: 401 }),
  )
  let emailRejected = true
  await page.route('**/api/auth/forgot-password', (route) =>
    route.fulfill({
      status: emailRejected ? 400 : 429,
      contentType: 'application/problem+json',
      body: JSON.stringify(
        emailRejected
          ? { errors: { email: ['Use your work email.'] } }
          : { detail: 'Try again later.' },
      ),
    }),
  )
  await page.goto('/forgot-password')
  const email = page.getByLabel('Email')
  const submit = page.getByRole('button', { name: 'Send reset link' })
  await email.fill('toast@example.test')
  await submit.click()
  await expect(email).toHaveAccessibleDescription('Use your work email.')
  await expect(page.locator('.td-app-toast')).toHaveCount(0)

  emailRejected = false
  await submit.click()
  await expect(
    page.locator('.td-app-toast[data-type="error"]').filter({
      hasText: 'Try again later.',
    }),
  ).toBeVisible()
  await expect(
    page.getByRole('form').getByText('Try again later.', { exact: true }),
  ).toHaveCount(0)
})
