/**
 * Phone smoke test (acceptance criteria T3, U1-U4, S1, S3, S5) against the
 * production build at 390×844, with the login gate on and a mock AI model.
 *
 * The tests run in order and share one signed-in browser, like one person
 * using the app on their phone.
 */
import { expect, test } from '@playwright/test'
import type { BrowserContext, Page } from '@playwright/test'
import { E2E_PASSCODE, MOCK_LLM_PORT } from './constants'
import { MOCK_MODEL_ID, MOCK_QUESTION, MOCK_REPLY } from './mockLlm'
import { expectPhoneFriendly, snap } from './layout'

const FAKE_OPENAI_KEY = 'sk-e2e-fake-key-must-never-come-back'

test.describe.configure({ mode: 'serial' })

let context: BrowserContext
let page: Page
const ids: { project?: string, course?: string, section?: string, template?: string, activity?: string } = {}

/** Every API response body seen, so we can prove the key never comes back. */
const apiBodies: string[] = []

async function open(path: string) {
  await page.goto(`/#${path}`)
  await page.waitForLoadState('networkidle')
}

async function api<T>(method: 'get' | 'post', path: string, data?: unknown): Promise<T> {
  const res = await page.request[method](path, data === undefined ? undefined : { data })
  expect(res.ok(), `${method.toUpperCase()} ${path} → ${res.status()}`).toBe(true)
  return res.json() as Promise<T>
}

test.beforeAll(async ({ browser }) => {
  context = await browser.newContext()
  page = await context.newPage()
  page.on('response', async (res) => {
    if (!res.url().includes('/api/')) return
    try {
      apiBodies.push(await res.text())
    }
    catch {
      // Streaming or aborted responses have no readable body; ignore.
    }
  })
})

test.afterAll(async () => {
  await context.close()
})

test('signed-out visitors see the login screen, and the API refuses them (S1, U4)', async () => {
  await page.goto('/#/projects')
  await expect(page).toHaveURL(/#\/login/)
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expectPhoneFriendly(page, 'login')
  await snap(page, '01-login')

  const res = await page.request.get('/api/projects')
  expect(res.status()).toBe(401)
})

test('a wrong passcode is refused with a clear message (S2)', async () => {
  await page.getByLabel('Passcode').fill('not the passcode')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText('That passcode is not right.')).toBeVisible()
  await snap(page, '02-login-wrong')
})

test('the right passcode signs in with an HttpOnly, SameSite=Strict cookie (S3, U4)', async () => {
  await page.getByLabel('Passcode').fill(E2E_PASSCODE)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/#\/projects/)

  const cookie = (await context.cookies()).find(c => c.name === 'playshape_session')
  expect(cookie).toBeDefined()
  expect(cookie!.httpOnly).toBe(true)
  expect(cookie!.sameSite).toBe('Strict')
  expect(await page.evaluate(() => document.cookie)).not.toContain('playshape_session')
})

test('create a project from the phone (U4)', async () => {
  await page.getByRole('button', { name: 'New Project' }).first().click()
  await page.getByPlaceholder('e.g. Customer Service Training').fill('Customer service onboarding')
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.getByText('Customer service onboarding').first()).toBeVisible()

  const projects = await api<Array<{ id: string, name: string }>>('get', '/api/projects')
  ids.project = projects.find(p => p.name === 'Customer service onboarding')!.id
  await open('/projects')
  await expectPhoneFriendly(page, 'projects')
  await snap(page, '03-projects')
})

test('the sidebar opens as a menu and closes after navigating (U2)', async () => {
  const templatesLink = page.getByRole('link', { name: 'Templates' })
  await expect(templatesLink).toBeHidden()
  await page.getByTestId('nav-toggle').click()
  await expect(templatesLink).toBeVisible()
  await page.waitForTimeout(400) // let the slide-in finish before the screenshot
  await snap(page, '04-menu-open')
  await templatesLink.click()
  await expect(page).toHaveURL(/#\/templates/)
  await expect(templatesLink).toBeHidden()
})

test('set an AI key on the phone; the key is never sent back (U4, S5)', async () => {
  await open('/settings/ai')
  await page.getByRole('button', { name: 'Add Provider' }).first().click()
  await page.getByRole('button', { name: /OpenAI/ }).first().click()
  await expect(page.getByText('OpenAI added', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'OpenAI actions' }).click()
  await page.getByRole('menuitem', { name: /Configure/ }).click()
  const keyInput = page.getByPlaceholder('sk-...')
  await keyInput.fill(FAKE_OPENAI_KEY)
  await page.getByRole('button', { name: 'Save', exact: true }).first().click()
  await expect(page.getByText('Credentials saved', { exact: true })).toBeVisible()
  await expect(page.getByPlaceholder(/Key saved/)).toBeVisible()
  await expect(page.getByPlaceholder(/Key saved/)).toHaveValue('')
  await expectPhoneFriendly(page, 'AI provider settings')
  await snap(page, '05-ai-key-saved')
  await page.keyboard.press('Escape')

  // Reload the page and list providers again: the key must not come back.
  await open('/settings/ai')
  const providers = await api<Array<{ type: string, hasApiKey: boolean }>>('get', '/api/settings/ai-providers')
  expect(providers.find(p => p.type === 'openai')?.hasApiKey).toBe(true)
  for (const body of apiBodies) expect(body).not.toContain(FAKE_OPENAI_KEY)
})

test('chat to generate a template, then see it in the Preview tab (U3, U4)', async () => {
  // Point the app at the mock model (LM Studio speaks the OpenAI API).
  const provider = await api<{ id: string }>('post', '/api/settings/ai-providers', {
    type: 'lmstudio',
    baseUrl: `http://127.0.0.1:${MOCK_LLM_PORT}`,
  })
  await api('post', '/api/settings/ai-models', {
    providerId: provider.id,
    modelId: MOCK_MODEL_ID,
    name: 'Mock model',
    purpose: 'text',
    isActive: true,
  })

  await open('/templates')
  await page.getByRole('button', { name: 'New Activity' }).first().click()
  await page.getByPlaceholder('e.g. Branching Scenario').fill('Upset caller quiz')
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page).toHaveURL(/#\/templates\/[0-9a-f-]{36}/)
  ids.template = page.url().match(/templates\/([0-9a-f-]{36})/)![1]

  // Chat and preview are tabs, chat first.
  await expect(page.getByTestId('mobile-pane-tabs')).toBeVisible()
  await expect(page.getByTestId('chat-pane')).toBeVisible()
  await expect(page.getByTestId('preview-pane')).toBeHidden()

  // Plan mode can't change anything; switch to Build, then ask.
  await page.getByTestId('chat-mode').click()
  await expect(page.getByTestId('chat-mode')).toHaveText('Build')
  await page.getByPlaceholder('Describe your activity...').fill('A one-question quiz about handling an upset caller')
  await page.getByTestId('chat-send').click()
  await expect(page.getByText(MOCK_REPLY).first()).toBeVisible({ timeout: 30_000 })
  // The reply's Markdown is rendered, not shown raw (@nuxtjs/mdc).
  const chat = page.getByTestId('chat-pane')
  await expect(chat.locator('li strong', { hasText: 'Fields:' }).first()).toBeVisible()
  await expect(chat.locator('li code', { hasText: 'v-html' }).first()).toBeVisible()
  await expect(chat.getByText('**Fields:**')).toHaveCount(0)
  await expectPhoneFriendly(page, 'template chat')
  await snap(page, '06-template-chat')

  await page.getByTestId('pane-tab-preview').click()
  await expect(page.getByTestId('chat-pane')).toBeHidden()
  await expect(page.getByTestId('preview-pane')).toBeVisible()
  const preview = page.getByTestId('preview-pane').frameLocator('iframe').first()
  await expect(preview.getByTestId('quiz-question')).toHaveText(MOCK_QUESTION, { timeout: 30_000 })
  await expectPhoneFriendly(page, 'template preview')
  await snap(page, '07-template-preview')

  await page.getByTestId('pane-tab-chat').click()
  await expect(page.getByTestId('chat-pane')).toBeVisible()
})

test('main screens fit a phone: no sideways scroll, 44px targets (U1)', async () => {
  const course = await api<{ id: string }>('post', `/api/projects/${ids.project}/courses`, { name: 'Handling difficult calls' })
  ids.course = course.id
  const section = await api<{ id: string }>('post', `/api/projects/${ids.project}/courses/${course.id}/sections`, { title: 'De-escalation' })
  const activity = await api<{ id: string }>('post', `/api/projects/${ids.project}/courses/${course.id}/sections/${section.id}/activities`, {
    name: 'Angry caller quiz',
    templateId: ids.template,
  })
  ids.activity = activity.id

  const screens: Array<[string, string]> = [
    ['08-home', '/'],
    ['09-project', `/projects/${ids.project}`],
    ['10-course', `/projects/${ids.project}/courses/${ids.course}`],
    ['11-activity-editor', `/projects/${ids.project}/courses/${ids.course}/activities/${ids.activity}`],
    ['12-templates', '/templates'],
    ['13-libraries', '/libraries'],
    ['14-settings-ai', '/settings/ai'],
  ]
  for (const [name, path] of screens) {
    await open(path)
    await page.waitForTimeout(500)
    await expectPhoneFriendly(page, path)
    await snap(page, name)
  }

  // The activity editor uses the same Chat / Preview tabs (U3).
  await open(screens[3]![1])
  await expect(page.getByTestId('mobile-pane-tabs')).toBeVisible()
  await page.getByTestId('pane-tab-preview').click()
  await expect(page.getByTestId('preview-pane')).toBeVisible()
  await snap(page, '15-activity-preview')
})

test('sign out ends the session (S3, U4)', async () => {
  await open('/projects')
  await page.getByTestId('nav-toggle').click()
  await page.getByTestId('sign-out').filter({ visible: true }).click()
  await expect(page).toHaveURL(/#\/login/)
  expect((await context.cookies()).find(c => c.name === 'playshape_session')).toBeUndefined()
  expect((await page.request.get('/api/projects')).status()).toBe(401)
})
