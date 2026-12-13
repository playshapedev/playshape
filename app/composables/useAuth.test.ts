// Client side of the login gate. Nuxt's auto-imports (useState, $fetch,
// useRouter) are stubbed as globals so the composable runs in plain Node.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchAuthStatus, hardNavigate, login, logout, useAuthStatus } from './useAuth'

const state = new Map<string, { value: unknown }>()
const fetchMock = vi.fn()
const location = { replace: vi.fn(), reload: vi.fn() }

function router(hashMode: boolean) {
  return {
    resolve: ({ path, query }: { path: string, query?: Record<string, string> }) => {
      const qs = query ? `?${new URLSearchParams(query)}` : ''
      return { href: `${hashMode ? '/#' : ''}${path}${qs}` }
    },
  }
}

beforeEach(() => {
  state.clear()
  fetchMock.mockReset()
  location.replace.mockReset()
  location.reload.mockReset()
  vi.stubGlobal('useState', (key: string, init: () => unknown) => {
    if (!state.has(key)) state.set(key, { value: init() })
    return state.get(key)
  })
  vi.stubGlobal('$fetch', fetchMock)
  vi.stubGlobal('useRouter', () => router(true))
  vi.stubGlobal('window', { location })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchAuthStatus', () => {
  it('stores the server status in shared state', async () => {
    fetchMock.mockResolvedValueOnce({ enabled: true, authenticated: false, passcodeSet: true })
    const status = await fetchAuthStatus()
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/status')
    expect(status.enabled).toBe(true)
    expect(useAuthStatus().value).toEqual(status)
  })
})

describe('login', () => {
  it('posts the passcode, then refreshes the status', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ enabled: true, authenticated: true, passcodeSet: true })
    await login('correct horse')
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/auth/login', { method: 'POST', body: { passcode: 'correct horse' } })
    expect(useAuthStatus().value?.authenticated).toBe(true)
  })

  it('lets the server error through for the login page to show', async () => {
    fetchMock.mockRejectedValueOnce(Object.assign(new Error('401'), { statusCode: 401 }))
    await expect(login('wrong')).rejects.toMatchObject({ statusCode: 401 })
  })
})

describe('logout', () => {
  it('ends the server session, marks the user signed out and reloads on the login screen', async () => {
    useAuthStatus().value = { enabled: true, authenticated: true, passcodeSet: true }
    fetchMock.mockResolvedValueOnce({ ok: true })
    await logout()
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' })
    expect(useAuthStatus().value?.authenticated).toBe(false)
    expect(location.replace).toHaveBeenCalledWith('/#/login')
    expect(location.reload).toHaveBeenCalled()
  })
})

describe('hardNavigate', () => {
  it('forces a reload in hash mode, where changing the hash alone would not', () => {
    hardNavigate(router(true) as never, '/login', { redirect: '/projects' })
    expect(location.replace).toHaveBeenCalledWith('/#/login?redirect=%2Fprojects')
    expect(location.reload).toHaveBeenCalled()
  })

  it('relies on the normal page load with path routing (dev)', () => {
    hardNavigate(router(false) as never, '/login')
    expect(location.replace).toHaveBeenCalledWith('/login')
    expect(location.reload).not.toHaveBeenCalled()
  })
})
