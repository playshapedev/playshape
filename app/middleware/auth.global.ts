/**
 * Sends signed-out visitors to /login when the server's login gate is on.
 * The server enforces the gate on every request; this only keeps navigation
 * inside the app from landing on pages whose API calls would all return 401.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  const status = useAuthStatus()
  if (!status.value) {
    try {
      await fetchAuthStatus()
    }
    catch {
      return
    }
  }
  if (!status.value?.enabled) return

  if (to.path === '/login') {
    if (status.value.authenticated) return navigateTo(safeRedirect(to.query.redirect))
    return
  }
  if (!status.value.authenticated) {
    return navigateTo({ path: '/login', query: { redirect: to.fullPath } })
  }
})
