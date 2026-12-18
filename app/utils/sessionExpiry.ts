/**
 * What to do when an API call returns 401 because the session ended while
 * the app is open (expired, signed out elsewhere, or a new passcode was set):
 * send the user to the login screen once, remembering the page they were on
 * or opening, so they land there again after signing in.
 *
 * Kept free of Nuxt imports so it can be unit tested; the plugin
 * app/plugins/auth-fetch.client.ts wires it to the router and $fetch.
 */

import { safeRedirect } from './safeRedirect'

export interface SessionExpiryRouter {
  beforeEach(guard: (to: { path: string, fullPath: string }) => void): unknown
  afterEach(hook: () => void): unknown
  currentRoute: { value: { fullPath: string } }
}

export interface SessionExpiryOptions {
  router: SessionExpiryRouter
  /** True while the server's login gate is on. */
  gateEnabled: () => boolean
  /** Marks the user as signed out in the app's state. */
  markSignedOut: () => void
  /** Full page load to /login?redirect=<path> (see hardNavigate). */
  goToLogin: (redirect: string) => void
}

export function createSessionExpiryHandler(options: SessionExpiryOptions) {
  const { router } = options

  // While a navigation is in progress, currentRoute is still the page being
  // left. A 401 then must return the user to where they were *going* (e.g. a
  // deep link opened after the session ended), not to the previous page.
  let pendingPath: string | null = null
  router.beforeEach((to) => {
    pendingPath = to.path === '/login' ? null : to.fullPath
  })
  router.afterEach(() => {
    pendingPath = null
  })

  // Several requests can fail at once; only the first one redirects. Never
  // reset: goToLogin does a full page load, which starts from scratch.
  let redirecting = false

  /** Handle a failed response. Returns true if it started the redirect. */
  return function onResponseError(url: string, status: number): boolean {
    if (status !== 401 || url.includes('/api/auth/')) return false
    if (!options.gateEnabled() || redirecting) return false
    redirecting = true
    options.markSignedOut()
    options.goToLogin(safeRedirect(pendingPath ?? router.currentRoute.value.fullPath))
    return true
  }
}
