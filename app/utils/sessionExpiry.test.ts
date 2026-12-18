import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSessionExpiryHandler } from './sessionExpiry'

/** A fake router whose navigation hooks the test drives by hand. */
function fakeRouter(current = '/projects') {
  const before: Array<(to: { path: string, fullPath: string }) => void> = []
  const after: Array<() => void> = []
  const router = {
    currentRoute: { value: { fullPath: current } },
    beforeEach: (guard: (to: { path: string, fullPath: string }) => void) => before.push(guard),
    afterEach: (hook: () => void) => after.push(hook),
  }
  return {
    router,
    startNavigation(fullPath: string) {
      const path = fullPath.split('?')[0]!
      before.forEach(g => g({ path, fullPath }))
    },
    finishNavigation(fullPath: string) {
      router.currentRoute.value = { fullPath }
      after.forEach(h => h())
    },
  }
}

let nav: ReturnType<typeof fakeRouter>
let goToLogin: ReturnType<typeof vi.fn<(redirect: string) => void>>
let markSignedOut: ReturnType<typeof vi.fn<() => void>>
let gateOn: boolean
let onResponseError: (url: string, status: number) => boolean

beforeEach(() => {
  nav = fakeRouter('/projects')
  goToLogin = vi.fn<(redirect: string) => void>()
  markSignedOut = vi.fn<() => void>()
  gateOn = true
  onResponseError = createSessionExpiryHandler({
    router: nav.router,
    gateEnabled: () => gateOn,
    markSignedOut,
    goToLogin,
  })
})

describe('createSessionExpiryHandler', () => {
  it('a 401 on a settled page returns there after sign-in', () => {
    expect(onResponseError('/api/projects', 401)).toBe(true)
    expect(markSignedOut).toHaveBeenCalledOnce()
    expect(goToLogin).toHaveBeenCalledWith('/projects')
  })

  it('a 401 during a navigation returns to where the user was going, not the page being left', () => {
    nav.startNavigation('/projects/p1/skills?tab=1')
    onResponseError('/api/projects/p1', 401)
    expect(goToLogin).toHaveBeenCalledWith('/projects/p1/skills?tab=1')
  })

  it('after a navigation finishes, uses the new current page', () => {
    nav.startNavigation('/projects/p1/skills')
    nav.finishNavigation('/projects/p1/skills')
    onResponseError('/api/projects/p1/skills', 401)
    expect(goToLogin).toHaveBeenCalledWith('/projects/p1/skills')
  })

  it('after an aborted or redirected navigation, forgets the target it never reached', () => {
    nav.startNavigation('/projects/p1/skills')
    nav.finishNavigation('/projects') // a guard aborted it; the user stayed put
    onResponseError('/api/projects', 401)
    expect(goToLogin).toHaveBeenCalledWith('/projects')
  })

  it('several 401s at once redirect only once, to the first target', () => {
    nav.startNavigation('/projects/p1/skills')
    onResponseError('/api/projects/p1', 401)
    // The redirect itself starts a navigation to /login…
    nav.startNavigation('/login?redirect=%2Fprojects%2Fp1%2Fskills')
    // …and more requests fail meanwhile.
    expect(onResponseError('/api/projects/p1/skills', 401)).toBe(false)
    expect(onResponseError('/api/settings', 401)).toBe(false)
    expect(goToLogin).toHaveBeenCalledOnce()
    expect(goToLogin).toHaveBeenCalledWith('/projects/p1/skills')
  })

  it('never uses /login as the place to return to', () => {
    nav.router.currentRoute.value = { fullPath: '/projects' }
    nav.startNavigation('/login?redirect=%2Fx')
    onResponseError('/api/projects', 401)
    expect(goToLogin).toHaveBeenCalledWith('/projects')
  })

  it('treats /login-like paths as ordinary pages', () => {
    nav.startNavigation('/loginfoo')
    onResponseError('/api/x', 401)
    expect(goToLogin).toHaveBeenCalledWith('/loginfoo')
  })

  it('only follows same-site paths', () => {
    nav.router.currentRoute.value = { fullPath: '//evil.example' }
    onResponseError('/api/x', 401)
    expect(goToLogin).toHaveBeenCalledWith('/')
  })

  it('ignores errors other than 401, auth endpoints, and a gate that is off', () => {
    expect(onResponseError('/api/projects', 500)).toBe(false)
    expect(onResponseError('/api/projects', 403)).toBe(false)
    expect(onResponseError('/api/auth/login', 401)).toBe(false)
    gateOn = false
    expect(onResponseError('/api/projects', 401)).toBe(false)
    expect(goToLogin).not.toHaveBeenCalled()
    expect(markSignedOut).not.toHaveBeenCalled()
  })
})
