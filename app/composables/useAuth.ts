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
  await $fetch('/api/auth/logout', { method: 'POST' })
  const status = useAuthStatus()
  if (status.value) status.value = { ...status.value, authenticated: false }
  await navigateTo('/login', { external: true })
}
