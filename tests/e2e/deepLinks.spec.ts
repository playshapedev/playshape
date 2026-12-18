/**
 * Links to a page survive the login screen (REVIEWING.md, "Reporting to the
 * owner"): reports send the owner straight to pages like
 * https://<phone-server>/#/projects/<id>/skills, and that must still work when
 * the session has ended. These are end-to-end smoke tests; the timing-sensitive
 * part (a 401 arriving mid-navigation, several at once) is pinned down
 * deterministically in app/utils/sessionExpiry.test.ts.
 */
import { expect, test } from '@playwright/test'
import type { Browser, Page } from '@playwright/test'
import { E2E_PASSCODE } from './constants'

async function signIn(page: Page) {
  await page.getByLabel('Passcode').fill(E2E_PASSCODE)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

async function makeProject(browser: Browser): Promise<string> {
  const page = await (await browser.newContext()).newPage()
  await page.goto('/#/login')
  await signIn(page)
  await expect(page).toHaveURL(/#\/projects/)
  const res = await page.request.post('/api/projects', { data: { name: 'Deep link target' } })
  expect(res.ok(), `POST /api/projects → ${res.status()}`).toBe(true)
  const project = await res.json() as { id: string }
  await page.context().close()
  return project.id
}

test('a link opened while signed out lands on that page after sign-in', async ({ browser }) => {
  const id = await makeProject(browser)
  const page = await (await browser.newContext()).newPage()

  await page.goto(`/#/projects/${id}/skills`)
  await expect(page).toHaveURL(new RegExp(`#/login\\?redirect=.*${id}.*skills`))
  await signIn(page)
  await expect(page).toHaveURL(new RegExp(`#/projects/${id}/skills$`))
  await expect(page.getByRole('heading', { name: 'Skills', exact: true })).toBeVisible()
})

test('a link opened in an open app after the session ended also lands on that page', async ({ browser }) => {
  const id = await makeProject(browser)
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto('/#/login')
  await signIn(page)
  await expect(page).toHaveURL(/#\/projects/)

  // The session ends while the app is open (expired, signed out elsewhere).
  await page.request.post('/api/auth/logout')
  await context.clearCookies()

  await page.goto(`/#/projects/${id}/skills`)
  await expect(page).toHaveURL(new RegExp(`#/login\\?redirect=.*${id}.*skills`))
  await signIn(page)
  await expect(page).toHaveURL(new RegExp(`#/projects/${id}/skills$`))
})
