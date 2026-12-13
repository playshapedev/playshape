import { describe, expect, it } from 'vitest'
import { PREVIEW_CSP, PREVIEW_SANDBOX, crossSiteRefusal, isEmbeddableApiRoute } from './previewIsolation'

const A = '11111111-2222-4333-8444-555555555555'
const B = '66666666-7777-4888-8999-aaaaaaaaaaaa'

describe('preview sandbox flags', () => {
  it('never grant the app origin, top navigation or an escape from the sandbox', () => {
    for (const flags of [PREVIEW_SANDBOX, PREVIEW_CSP]) {
      expect(flags).toContain('allow-scripts')
      expect(flags).not.toContain('allow-same-origin')
      expect(flags).not.toContain('allow-top-navigation')
      expect(flags).not.toContain('allow-popups-to-escape-sandbox')
    }
    expect(PREVIEW_CSP.startsWith('sandbox ')).toBe(true)
  })
})

describe('isEmbeddableApiRoute', () => {
  it.each([
    ['GET', '/api/icons/lucide/check'],
    ['HEAD', '/api/icons/heroicons/outline/star'],
    ['GET', `/api/assets/${A}/images/${B}/file`],
    ['GET', `/api/assets/${A}/videos/${B}/file`],
    ['GET', `/api/assets/${A}/videos/${B}/thumbnail`],
  ])('allows %s %s', (method, path) => {
    expect(isEmbeddableApiRoute(method, path)).toBe(true)
  })

  it.each([
    ['POST', '/api/icons/lucide/check'],
    ['DELETE', `/api/assets/${A}/images/${B}/file`],
    ['GET', `/api/assets/${A}`],
    ['GET', '/api/assets'],
    ['GET', `/api/assets/${A}/images/${B}/file/../../`],
    ['GET', '/api/icons/lucide/check?x=/api/projects'],
    ['GET', '/api/icons/../projects'],
    ['GET', '/api/projects'],
    ['GET', '/api/settings/ai-providers'],
  ])('refuses %s %s', (method, path) => {
    expect(isEmbeddableApiRoute(method, path)).toBe(false)
  })
})

describe('crossSiteRefusal', () => {
  const api = (overrides: Partial<Parameters<typeof crossSiteRefusal>[0]>) =>
    crossSiteRefusal({ method: 'POST', pathname: '/api/projects', ...overrides })

  it('refuses requests from an opaque origin (the sandboxed preview)', () => {
    expect(api({ origin: 'null' })).toBe('opaque origin')
    expect(api({ method: 'GET', origin: 'null' })).toBe('opaque origin')
  })

  it('refuses requests the browser marks as cross-site or same-site', () => {
    expect(api({ secFetchSite: 'cross-site' })).toMatch(/cross-site/)
    expect(api({ secFetchSite: 'Same-Site' })).toMatch(/same-site/)
    expect(api({ method: 'GET', secFetchSite: 'cross-site' })).toMatch(/cross-site/)
  })

  it('allows the app itself, typed URLs and non-browser clients', () => {
    expect(api({ secFetchSite: 'same-origin', origin: 'https://agent.example.ts.net' })).toBeNull()
    expect(api({ method: 'GET', secFetchSite: 'none' })).toBeNull()
    expect(api({})).toBeNull()
  })

  it('allows embedding icons and asset media from the preview', () => {
    expect(api({ method: 'GET', pathname: '/api/icons/lucide/check', origin: 'null', secFetchSite: 'cross-site' })).toBeNull()
    expect(api({ method: 'GET', pathname: `/api/assets/${A}/images/${B}/file`, secFetchSite: 'cross-site' })).toBeNull()
  })

  it('ignores non-API paths', () => {
    expect(api({ pathname: '/preview', origin: 'null' })).toBeNull()
    expect(api({ pathname: '/apiary', secFetchSite: 'cross-site' })).toBeNull()
  })
})
