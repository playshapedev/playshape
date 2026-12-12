import { describe, expect, it } from 'vitest'
import { safeRedirect } from './safeRedirect'

describe('safeRedirect', () => {
  it('keeps same-site paths', () => {
    expect(safeRedirect('/projects/abc?tab=1')).toBe('/projects/abc?tab=1')
  })

  it.each([undefined, null, 42, ['/x'], 'https://evil.example', '//evil.example', '/\\evil.example', 'projects', '/login', '/login?redirect=/x'])(
    'falls back to / for %s',
    (target) => {
      expect(safeRedirect(target)).toBe('/')
    },
  )
})
