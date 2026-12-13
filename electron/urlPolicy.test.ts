import { describe, expect, it } from 'vitest'
import { isAppPreviewUrl, isAppUrl, windowOpenAction } from './urlPolicy'

const BASE = 'http://127.0.0.1:41234'

describe('isAppUrl', () => {
  it('matches only the app origin', () => {
    expect(isAppUrl(`${BASE}/#/projects`, BASE)).toBe(true)
    expect(isAppUrl('http://127.0.0.1:9999/', BASE)).toBe(false)
    expect(isAppUrl('http://localhost:41234/', BASE)).toBe(false)
    expect(isAppUrl('not a url', BASE)).toBe(false)
    expect(isAppUrl(`${BASE}/`, null)).toBe(false)
  })
})

describe('isAppPreviewUrl', () => {
  it('accepts only the app\'s /preview page', () => {
    expect(isAppPreviewUrl(`${BASE}/preview`, BASE)).toBe(true)
    expect(isAppPreviewUrl(`${BASE}/preview?x=1`, BASE)).toBe(true)
    expect(isAppPreviewUrl(`${BASE}/`, BASE)).toBe(false)
    expect(isAppPreviewUrl(`${BASE}/#/settings`, BASE)).toBe(false)
    expect(isAppPreviewUrl(`${BASE}/preview#/settings`, BASE)).toBe(false)
    expect(isAppPreviewUrl(`${BASE}/api/projects`, BASE)).toBe(false)
    expect(isAppPreviewUrl('file:///etc/passwd', BASE)).toBe(false)
    expect(isAppPreviewUrl('https://evil.example/preview', BASE)).toBe(false)
  })
})

describe('windowOpenAction', () => {
  it('allows the preview popup, sends web links to the browser, refuses the rest', () => {
    expect(windowOpenAction(`${BASE}/preview`, BASE)).toBe('allow-preview')
    expect(windowOpenAction('https://example.com/docs', BASE)).toBe('external')
    expect(windowOpenAction(`${BASE}/api/settings/ai-providers`, BASE)).toBe('deny')
    expect(windowOpenAction(`${BASE}/`, BASE)).toBe('deny')
    expect(windowOpenAction('file:///etc/passwd', BASE)).toBe('deny')
    expect(windowOpenAction('javascript:alert(1)', BASE)).toBe('deny')
  })
})
