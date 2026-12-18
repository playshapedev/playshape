/**
 * If the session ends while the app is open (logged out on another tab,
 * expired, or a new passcode was set), API calls start returning 401. Send the
 * user to the login page instead of leaving every screen broken.
 */
export default defineNuxtPlugin(() => {
  const router = useRouter()
  const status = useAuthStatus()

  // While a navigation is in progress, currentRoute is still the page being
  // left. A 401 then must return the user to where they were *going* (e.g. a
  // deep link opened after the session ended), not to the previous page.
  let pendingPath: string | null = null
  // Several requests can fail at once; only the first one redirects.
  let redirecting = false
  router.beforeEach((to) => {
    pendingPath = to.fullPath
  })
  router.afterEach(() => {
    pendingPath = null
  })
  const original = globalThis.$fetch
  globalThis.$fetch = original.create({
    onResponseError({ request, response }) {
      const url = typeof request === 'string' ? request : request instanceof Request ? request.url : String(request)
      if (response.status !== 401 || url.includes('/api/auth/')) return
      if (status.value?.enabled && !redirecting) {
        redirecting = true
        status.value = { ...status.value, authenticated: false }
        const going = pendingPath && !pendingPath.startsWith('/login') ? pendingPath : null
        const here = going ?? router.currentRoute.value.fullPath
        hardNavigate(router, '/login', { redirect: safeRedirect(here) })
      }
    },
  }) as typeof globalThis.$fetch
})
