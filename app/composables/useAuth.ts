/**
 * Client side of the optional login gate (PLAYSHAPE_AUTH=1 on the server).
 * In the desktop app the gate is off and `enabled` is false.
 */
export interface AuthStatus {
  enabled: boolean
  authenticated: boolean
  passcodeSet: boolean
}

export function useAuthStatus() {
  return useState<AuthStatus | null>('auth-status', () => null)
}

export async function fetchAuthStatus(): Promise<AuthStatus> {
  const status = useAuthStatus()
  status.value = await $fetch<AuthStatus>('/api/auth/status')
  return status.value
}

export async function login(passcode: string): Promise<void> {
  await $fetch('/api/auth/login', { method: 'POST', body: { passcode } })
  await fetchAuthStatus()
}

export async function logout(): Promise<void> {
  // Grab composables before awaiting: Nuxt's context is lost after an await.
  const router = useRouter()
  const status = useAuthStatus()
  await $fetch('/api/auth/logout', { method: 'POST' })
  if (status.value) status.value = { ...status.value, authenticated: false }
  hardNavigate(router, '/login')
}

/**
 * Full page load to an app route, dropping everything held in memory.
 * Resolving through the router gives `#/login` in hash mode (production
 * builds) and `/login` in dev.
 */
export function hardNavigate(router: ReturnType<typeof useRouter>, path: string, query?: Record<string, string>): void {
  const href = router.resolve({ path, query }).href
  window.location.replace(href)
  // Changing only the hash doesn't reload the page, so force it.
  if (href.startsWith('#') || href.includes('/#/')) window.location.reload()
}
