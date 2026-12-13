/**
 * Phone layout checks shared by the e2e tests (acceptance criterion U1).
 */
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

export const MIN_TARGET = 44

interface LayoutReport {
  pageOverflowX: number
  scrollersX: string[]
  smallTargets: string[]
}

/**
 * Measures the current page: horizontal overflow of the document, any element
 * that scrolls sideways (except tab bars marked `data-scroll-x`), and visible
 * controls smaller than 44×44px. Switches, checkboxes and radios are skipped:
 * they get an invisible 44px hit area from main.css instead.
 */
export async function measureLayout(page: Page): Promise<LayoutReport> {
  // Let open/close animations (e.g. a dialog scaling in from 95%) finish first.
  await page.evaluate(() => Promise.all(
    document.getAnimations().filter(a => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {})),
  ))
  return page.evaluate((min) => {
    const label = (el: Element) => {
      const text = (el as HTMLElement).innerText?.trim()
        || el.getAttribute('aria-label')
        || el.getAttribute('placeholder')
        || el.getAttribute('name')
        || ''
      return `${el.tagName.toLowerCase()} "${text.slice(0, 30)}"`
    }

    const doc = document.documentElement
    const pageOverflowX = Math.max(doc.scrollWidth, document.body.scrollWidth) - window.innerWidth

    const scrollersX: string[] = []
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      if (el.closest('[data-scroll-x], .monaco-editor')) continue
      const overflowX = getComputedStyle(el).overflowX
      if ((overflowX === 'auto' || overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 1) {
        scrollersX.push(`${label(el)} scrolls ${el.scrollWidth - el.clientWidth}px sideways`)
      }
    }

    const smallTargets: string[] = []
    const controls = document.querySelectorAll<HTMLElement>(
      'a[href], button, [role=button], [role=tab], [role=menuitem], [role=combobox], input, select, textarea',
    )
    for (const el of controls) {
      const box = el.getBoundingClientRect()
      if (box.width === 0 || box.height === 0) continue
      if (getComputedStyle(el).visibility === 'hidden') continue
      if (el.closest('[aria-hidden=true], .sr-only, .monaco-editor')) continue
      const type = (el as HTMLInputElement).type
      if (el.tagName === 'INPUT' && ['checkbox', 'radio', 'hidden', 'file', 'range'].includes(type)) continue
      if (['switch', 'checkbox', 'radio'].includes(el.getAttribute('role') ?? '')) continue
      // Half a pixel of slack for sub-pixel layout (e.g. 43.99px).
      if (box.height < min - 0.5 || box.width < min - 0.5) {
        smallTargets.push(`${label(el)} is ${Math.round(box.width)}×${Math.round(box.height)}`)
      }
    }

    return { pageOverflowX, scrollersX, smallTargets }
  }, MIN_TARGET)
}

/** Asserts U1 on the current page. */
export async function expectPhoneFriendly(page: Page, name: string) {
  const report = await measureLayout(page)
  expect(report.pageOverflowX, `${name}: page scrolls sideways`).toBeLessThanOrEqual(0)
  expect(report.scrollersX, `${name}: sideways scrolling inside the page`).toEqual([])
  expect(report.smallTargets, `${name}: controls under ${MIN_TARGET}px`).toEqual([])
}

function prefix(): string {
  const project = test.info().project.name
  return project === 'phone-chromium' ? '' : `${project}-`
}

/** Saves a screenshot for the PR description and manual review. */
export async function snap(page: Page, name: string) {
  // Toasts from earlier steps would cover the header; hide them in the image only.
  await page.screenshot({
    path: `tests/e2e/screenshots/${prefix()}${name}.png`,
    style: '[aria-label^="Notifications"] { display: none !important; }',
  })
}
