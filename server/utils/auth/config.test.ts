import { describe, expect, it } from 'vitest'
import { checkServerBinding, isApiPath, isAuthEnabled, isLoopbackHost, isPublicPath } from './config'

describe('isAuthEnabled', () => {
  it('is off unless PLAYSHAPE_AUTH is 1 or true', () => {
    expect(isAuthEnabled({})).toBe(false)
    expect(isAuthEnabled({ PLAYSHAPE_AUTH: '0' })).toBe(false)
    expect(isAuthEnabled({ PLAYSHAPE_AUTH: '1' })).toBe(true)
    expect(isAuthEnabled({ PLAYSHAPE_AUTH: 'true' })).toBe(true)
  })
})

describe('isPublicPath', () => {
  it.each([
    '/',
    '/index.html',
    '/login',
    '/login/',
    '/api/auth/login',
    '/api/auth/status',
    '/api/auth/logout',
    '/api/health',
    '/_nuxt/entry.abc123.js',
    '/_fonts/inter.woff2',
    '/favicon.ico',
    '/apple-touch-icon.png',
    '/nuxt-ui/shared.js',
    '/nuxt-ui/components/Button.js',
    '/api/icons/lucide/check',
  ])('allows %s', (path) => {
    expect(isPublicPath(path)).toBe(true)
  })

  it('makes icons public for reading only', () => {
    expect(isPublicPath('/api/icons/lucide/check', 'HEAD')).toBe(true)
    expect(isPublicPath('/api/icons/lucide/check', 'POST')).toBe(false)
    expect(isPublicPath('/api/icons/lucide/check', 'DELETE')).toBe(false)
  })

  it.each([
    '/projects',
    '/preview',
    '/api/projects',
    '/api/settings/ai-providers',
    '/api/auth',
    '/api/healthz',
    '/loginx',
    '/_nuxt/../api/projects',
    '/_nuxt/%2e%2e/api/projects',
    '/_nuxt/..%2fapi/projects',
    '/_nuxt\\..\\api',
  ])('protects %s', (path) => {
    expect(isPublicPath(path)).toBe(false)
  })
})

describe('isApiPath', () => {
  it('matches /api and anything under it only', () => {
    expect(isApiPath('/api')).toBe(true)
    expect(isApiPath('/api/projects')).toBe(true)
    expect(isApiPath('/apiary')).toBe(false)
    expect(isApiPath('/projects')).toBe(false)
  })
})

describe('isLoopbackHost', () => {
  it.each(['127.0.0.1', '127.1.2.3', 'localhost', '::1', '[::1]', ' LOCALHOST '])('treats %s as loopback', (host) => {
    expect(isLoopbackHost(host)).toBe(true)
  })

  it.each([undefined, '', '0.0.0.0', '::', '192.168.1.10', '100.64.0.1', 'example.com'])('treats %s as reachable from outside', (host) => {
    expect(isLoopbackHost(host)).toBe(false)
  })
})

describe('checkServerBinding', () => {
  it('ignores the Nuxt dev server', () => {
    expect(checkServerBinding({ HOST: '0.0.0.0' }, true)).toBeNull()
  })

  it('still checks a built server started without NODE_ENV', () => {
    expect(checkServerBinding({})).toMatch(/all interfaces/)
    expect(checkServerBinding({ NODE_ENV: 'development', HOST: '0.0.0.0' })).toMatch(/0\.0\.0\.0/)
  })

  it('allows a loopback-only production server without the gate (the desktop app)', () => {
    expect(checkServerBinding({ NODE_ENV: 'production', NITRO_HOST: '127.0.0.1' })).toBeNull()
  })

  it('refuses all interfaces without the gate, including a missing host', () => {
    expect(checkServerBinding({ NODE_ENV: 'production' })).toMatch(/all interfaces/)
    expect(checkServerBinding({ NODE_ENV: 'production', HOST: '0.0.0.0' })).toMatch(/0\.0\.0\.0/)
  })

  it('allows a non-loopback host only when the gate is on', () => {
    expect(checkServerBinding({ NODE_ENV: 'production', HOST: '0.0.0.0', PLAYSHAPE_AUTH: '1' })).toBeNull()
  })
})
