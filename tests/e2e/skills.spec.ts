/**
 * Milestone 4: skills and objectives on a phone (390×844).
 *
 * Define a skill, break it into measurable objectives, link it to an
 * activity, and see where it is practiced, all from a phone-sized screen.
 */
import { expect, test } from '@playwright/test'
import type { BrowserContext, Page } from '@playwright/test'
import { E2E_PASSCODE } from './constants'
import { expectPhoneFriendly, snap } from './layout'

test.describe.configure({ mode: 'serial' })

let context: BrowserContext
let page: Page
const ids: { project?: string, course?: string, activity?: string } = {}

async function api<T>(method: 'get' | 'post' | 'patch', path: string, data?: unknown): Promise<T> {
  const res = await page.request[method](path, data === undefined ? undefined : { data })
  expect(res.ok(), `${method.toUpperCase()} ${path} → ${res.status()}`).toBe(true)
  return res.json() as Promise<T>
}

async function open(path: string) {
  await page.goto(`/#${path}`)
  await page.waitForLoadState('networkidle')
  // Playwright's mouse can brush the left edge, which opens the sidebar on hover.
  await page.mouse.move(195, 600)
}

const skillsPath = () => `/projects/${ids.project}/skills`
const activityPath = () => `/projects/${ids.project}/courses/${ids.course}/activities/${ids.activity}`

test.beforeAll(async ({ browser }) => {
  context = await browser.newContext()
  page = await context.newPage()
  await page.goto('/#/login')
  await page.getByLabel('Passcode').fill(E2E_PASSCODE)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/#\/projects/)

  // A project with one course activity to link skills to.
  const project = await api<{ id: string }>('post', '/api/projects', { name: 'Support onboarding' })
  ids.project = project.id
  const course = await api<{ id: string }>('post', `/api/projects/${project.id}/courses`, { name: 'Difficult calls' })
  ids.course = course.id
  const section = await api<{ id: string }>('post', `/api/projects/${project.id}/courses/${course.id}/sections`, { title: 'Week 1' })
  const template = await api<{ id: string }>('post', '/api/templates', { name: 'Skills quiz' })
  const activity = await api<{ id: string }>('post', `/api/projects/${project.id}/courses/${course.id}/sections/${section.id}/activities`, {
    name: 'Angry caller role-play',
    templateId: template.id,
  })
  ids.activity = activity.id
})

test.afterAll(async () => {
  await context.close()
})

test('the empty Skills tab explains what to do and fits a phone (K1, K6)', async () => {
  await open(skillsPath())
  await expect(page.getByRole('link', { name: 'Skills' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add Skill' }).first()).toBeVisible()
  await expectPhoneFriendly(page, 'skills (empty)')
  await snap(page, '30-skills-empty')
})

test('create a skill from the phone (K1)', async () => {
  await page.getByRole('button', { name: 'Add Skill' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByPlaceholder('e.g. De-escalate an upset customer').fill('De-escalate an upset customer')
  await dialog.getByPlaceholder(/Why this skill matters/).fill('Keeps calls calm and customers loyal.')
  await expectPhoneFriendly(page, 'new skill dialog')
  await snap(page, '31-skill-dialog')
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(page.getByText('De-escalate an upset customer')).toBeVisible()
  await expect(page.getByText('Keeps calls calm and customers loyal.')).toBeVisible()
})

test('add a measurable objective: performance, conditions, criteria (K2)', async () => {
  await page.getByRole('button', { name: 'Add Objective' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByPlaceholder(/Acknowledge the customer/).fill('Acknowledge the frustration and restate the issue')
  await dialog.getByPlaceholder(/Given a live call/).fill('Given a live call with an angry customer')
  await dialog.getByPlaceholder(/Within the first 60 seconds/).fill('Within 60 seconds, without interrupting')
  await expectPhoneFriendly(page, 'new objective dialog')
  await dialog.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByText('Acknowledge the frustration and restate the issue')).toBeVisible()
  await expect(page.getByText('Given a live call with an angry customer')).toBeVisible()
  await expect(page.getByText('Within 60 seconds, without interrupting')).toBeVisible()
})

test('objective actions are visible and usable on a touch screen (K3)', async () => {
  const edit = page.getByRole('button', { name: 'Edit objective' })
  const remove = page.getByRole('button', { name: 'Delete objective' })
  // No hover on a phone: the buttons must be visible without it.
  await expect(edit).toBeVisible()
  await expect.poll(() => edit.evaluate(el => Number(getComputedStyle(el.parentElement!).opacity))).toBe(1)

  await edit.click()
  const dialog = page.getByRole('dialog')
  await dialog.getByPlaceholder(/Within the first 60 seconds/).fill('Within 30 seconds, without interrupting')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Within 30 seconds, without interrupting')).toBeVisible()

  await expectPhoneFriendly(page, 'skills with an objective')
  await snap(page, '32-skills-with-objective')

  // Deleting asks first, so a stray tap can't lose work.
  await remove.click()
  const confirm = page.getByRole('dialog')
  await expect(confirm.getByText(/Delete the objective/)).toBeVisible()
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  await expect(confirm).toBeHidden()
  await expect(page.getByText('Acknowledge the frustration and restate the issue')).toBeVisible()
})

test('link the skill to an activity from the activity page (K4)', async () => {
  await open(activityPath())
  const button = page.getByTestId('activity-skills').filter({ visible: true })
  await button.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Skills Practiced')).toBeVisible()
  await dialog.getByText('De-escalate an upset customer').click()
  await expectPhoneFriendly(page, 'skills practiced dialog')
  await snap(page, '33-activity-skills-dialog')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByTestId('activity-skills').filter({ visible: true })).toHaveAccessibleName('Skills practiced (1)')
})

test('the skill shows where it is practiced, and the link opens the activity (K5)', async () => {
  await open(skillsPath())
  const link = page.getByRole('link', { name: /Angry caller role-play/ })
  await expect(link).toBeVisible()
  await expectPhoneFriendly(page, 'skills with linked activity')
  await snap(page, '34-skills-practiced-in')
  await link.click()
  await expect(page).toHaveURL(new RegExp(`activities/${ids.activity}`))
})

test('deleting a skill asks first and removes it everywhere (K1, K4)', async () => {
  await open(skillsPath())
  await page.getByRole('button', { name: 'Delete skill De-escalate an upset customer' }).click()
  const confirm = page.getByRole('dialog')
  await expect(confirm.getByText(/will be unlinked from all activities/)).toBeVisible()
  await confirm.getByRole('button', { name: 'Delete' }).click()
  await expect(confirm).toBeHidden()
  await expect(page.getByText('De-escalate an upset customer')).toBeHidden()

  const activity = await api<{ skillIds: string[] }>('get', `/api${activityPath()}`)
  expect(activity.skillIds).toEqual([])
})
