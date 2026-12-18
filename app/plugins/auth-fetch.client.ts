/**
 * If the session ends while the app is open (logged out on another tab,
 * expired, or a new passcode was set), API calls start returning 401. Send the
 * user to the login page instead of leaving every screen broken, and back to
 * the page they were on (or opening) after signing in. The logic lives in
 * app/utils/sessionExpiry.ts, where it is unit tested.
 */
export default defineNuxtPlugin(() => {
  const router = useRouter()
  const status = useAuthStatus()
  const onResponseError = createSessionExpiryHandler({
    router,
    gateEnabled: () => !!status.value?.enabled,
    markSignedOut: () => {
      if (status.value) status.value = { ...status.value, authenticated: false }
    },
    goToLogin: redirect => hardNavigate(router, '/login', { redirect }),
  })

  const original = globalThis.$fetch
  globalThis.$fetch = original.create({
    onResponseError({ request, response }) {
      const url = typeof request === 'string' ? request : request instanceof Request ? request.url : String(request)
      onResponseError(url, response.status)
    },
  }) as typeof globalThis.$fetch
})
