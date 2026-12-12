/**
 * If the session ends while the app is open (logged out on another tab,
 * expired, or a new passcode was set), API calls start returning 401. Send the
 * user to the login page instead of leaving every screen broken.
 */
export default defineNuxtPlugin(() => {
  const original = globalThis.$fetch
  globalThis.$fetch = original.create({
    onResponseError({ request, response }) {
      const url = typeof request === 'string' ? request : request instanceof Request ? request.url : String(request)
      if (response.status !== 401 || url.includes('/api/auth/')) return
      const status = useAuthStatus()
      if (status.value?.enabled) {
        status.value = { ...status.value, authenticated: false }
        const here = window.location.pathname + window.location.search
        window.location.assign(`/login?redirect=${encodeURIComponent(safeRedirect(here))}`)
      }
    },
  }) as typeof globalThis.$fetch
})
