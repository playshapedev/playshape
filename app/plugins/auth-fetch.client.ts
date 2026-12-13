/**
 * If the session ends while the app is open (logged out on another tab,
 * expired, or a new passcode was set), API calls start returning 401. Send the
 * user to the login page instead of leaving every screen broken.
 */
export default defineNuxtPlugin(() => {
  const router = useRouter()
  const status = useAuthStatus()
  const original = globalThis.$fetch
  globalThis.$fetch = original.create({
    onResponseError({ request, response }) {
      const url = typeof request === 'string' ? request : request instanceof Request ? request.url : String(request)
      if (response.status !== 401 || url.includes('/api/auth/')) return
      if (status.value?.enabled) {
        status.value = { ...status.value, authenticated: false }
        const here = router.currentRoute.value.fullPath
        hardNavigate(router, '/login', { redirect: safeRedirect(here) })
      }
    },
  }) as typeof globalThis.$fetch
})
