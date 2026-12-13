// Login gate (PLAYSHAPE_AUTH=1): acceptance criteria S1-S4 and S8.
import { rmSync, readFileSync, writeFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { authSessions } from '~~/server/database/schema'
import { useDb } from '~~/server/utils/db'
import { getDbDir } from '~~/server/utils/dataDir'
import { loginLockout } from '~~/server/utils/auth/lockout'
import { hashPasscode, passcodeFilePath, writePasscodeRecord } from '~~/server/utils/auth/passcode'
import { api } from '../utils/api'

const PASSCODE = 'correct horse battery'
const passcodeFile = () => passcodeFilePath(getDbDir())

async function setPasscode(passcode = PASSCODE) {
  writePasscodeRecord(passcodeFile(), await hashPasscode(passcode))
}

function sessionCookie(setCookie: string | null): string {
  const match = setCookie?.match(/playshape_session=([^;]+)/)
  expect(match, 'expected a playshape_session cookie').toBeTruthy()
  return `playshape_session=${match![1]}`
}

async function signIn(headers: Record<string, string> = {}) {
  const res = await api('/api/auth/login', { method: 'POST', body: { passcode: PASSCODE }, headers })
  expect(res.status).toBe(200)
  return { res, cookie: sessionCookie(res.headers.get('set-cookie')) }
}

beforeAll(async () => {
  process.env.PLAYSHAPE_AUTH = '1'
  await setPasscode()
})

afterAll(() => {
  delete process.env.PLAYSHAPE_AUTH
})

beforeEach(() => {
  loginLockout.reset()
})

describe('S1: everything needs a session', () => {
  it.each([
    ['GET', '/api/projects'],
    ['POST', '/api/projects'],
    ['GET', '/api/settings/ai-providers'],
    ['GET', '/api/settings'],
    ['DELETE', '/api/projects/abc'],
  ])('%s %s returns 401 without a session', async (method, path) => {
    const res = await api(path, { method, body: method === 'POST' ? { name: 'x' } : undefined })
    expect(res.status).toBe(401)
  })

  it('redirects other server routes to the app shell, which shows the login screen', async () => {
    const res = await api('/projects/abc?tab=courses')
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe('/')
  })

  it('protects the template preview shell', async () => {
    const res = await api('/preview')
    expect(res.status).toBe(302)
  })

  it('leaves the health check and auth status public', async () => {
    expect((await api('/api/health')).status).toBe(200)
    const status = await api('/api/auth/status')
    expect(status.status).toBe(200)
    expect(status.data).toEqual({ enabled: true, authenticated: false, passcodeSet: true })
  })

  it('does not treat path tricks under /_nuxt/ as public', async () => {
    const res = await api('/_nuxt/%2e%2e/api/projects')
    expect(res.status).not.toBe(200)
  })

  it('rejects a made-up session cookie', async () => {
    const res = await api('/api/projects', { headers: { cookie: 'playshape_session=not-a-real-token' } })
    expect(res.status).toBe(401)
  })

  it('allows API calls with a valid session', async () => {
    const { cookie } = await signIn()
    const res = await api('/api/projects', { headers: { cookie } })
    expect(res.status).toBe(200)
    const status = await api('/api/auth/status', { headers: { cookie } })
    expect(status.data).toMatchObject({ authenticated: true })
  })
})

describe('S2: passcode storage', () => {
  it('keeps only a scrypt hash on disk', () => {
    const contents = readFileSync(passcodeFile(), 'utf8')
    expect(contents).not.toContain(PASSCODE)
    expect(JSON.parse(contents)).toMatchObject({ algorithm: 'scrypt', salt: expect.any(String), hash: expect.any(String) })
  })

  it('rejects a wrong passcode with 401 and sets no cookie', async () => {
    const res = await api('/api/auth/login', { method: 'POST', body: { passcode: 'wrong passcode' } })
    expect(res.status).toBe(401)
    expect(res.headers.get('set-cookie')).toBeNull()
  })

  it('rejects an empty or missing passcode with 400', async () => {
    expect((await api('/api/auth/login', { method: 'POST', body: { passcode: '' } })).status).toBe(400)
    expect((await api('/api/auth/login', { method: 'POST', body: {} })).status).toBe(400)
  })

  it('returns 503 when no passcode has been set, and lets nobody in', async () => {
    rmSync(passcodeFile())
    try {
      const res = await api('/api/auth/login', { method: 'POST', body: { passcode: PASSCODE } })
      expect(res.status).toBe(503)
      expect((await api('/api/auth/status')).data).toMatchObject({ passcodeSet: false, authenticated: false })
      expect((await api('/api/projects')).status).toBe(401)
    }
    finally {
      await setPasscode()
    }
  })

  it('fails closed when the passcode file is corrupted', async () => {
    const { cookie } = await signIn()
    const original = readFileSync(passcodeFile(), 'utf8')
    writeFileSync(passcodeFile(), '{"broken":true}')
    try {
      const res = await api('/api/projects', { headers: { cookie } })
      expect(res.status).toBe(503)
    }
    finally {
      writeFileSync(passcodeFile(), original)
    }
  })
})

describe('S3: session cookie', () => {
  it('is HttpOnly, SameSite=Strict, path / and lasts 30 days', async () => {
    const { res } = await signIn()
    const header = res.headers.get('set-cookie')!
    expect(header).toMatch(/HttpOnly/i)
    expect(header).toMatch(/SameSite=Strict/i)
    expect(header).toMatch(/Path=\//)
    expect(header).toMatch(/Max-Age=2592000/)
    expect(header).not.toMatch(/Secure/)
  })

  it('is marked Secure when served over HTTPS (tailscale serve)', async () => {
    const { res } = await signIn({ 'x-forwarded-proto': 'https' })
    expect(res.headers.get('set-cookie')).toMatch(/Secure/)
  })

  it('stores only a hash of the token', async () => {
    const { cookie } = await signIn()
    const token = cookie.split('=')[1]!
    const rows = useDb().select().from(authSessions).all()
    expect(rows.some(r => r.id === token)).toBe(false)
    expect(rows.every(r => /^[0-9a-f]{64}$/.test(r.id))).toBe(true)
  })

  it('logout ends the session on the server, not just in the browser', async () => {
    const { cookie } = await signIn()
    const out = await api('/api/auth/logout', { method: 'POST', headers: { cookie } })
    expect(out.status).toBe(200)
    expect(out.headers.get('set-cookie')).toMatch(/playshape_session=;|Max-Age=0/)
    // Replaying the old cookie no longer works.
    expect((await api('/api/projects', { headers: { cookie } })).status).toBe(401)
  })

  it('rejects an expired session', async () => {
    const { cookie } = await signIn()
    useDb().update(authSessions).set({ expiresAt: new Date(Date.now() - 1000) }).run()
    expect((await api('/api/projects', { headers: { cookie } })).status).toBe(401)
  })

  it('setting a new passcode signs every device out', async () => {
    const { cookie } = await signIn()
    await setPasscode()
    expect((await api('/api/projects', { headers: { cookie } })).status).toBe(401)
  })

  it('cleans up expired sessions when a new one is created', async () => {
    const { cookie } = await signIn()
    const token = cookie.split('=')[1]!
    useDb().update(authSessions).set({ expiresAt: new Date(0) }).run()
    await signIn()
    const { createHash } = await import('node:crypto')
    const oldId = createHash('sha256').update(token).digest('hex')
    expect(useDb().select().from(authSessions).where(eq(authSessions.id, oldId)).get()).toBeUndefined()
  })
})

describe('S4: lockout', () => {
  it('locks login for 15 minutes after 5 wrong passcodes, even for the right one', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await api('/api/auth/login', { method: 'POST', body: { passcode: `wrong ${i}` } })
      expect(res.status).toBe(401)
    }
    const res = await api('/api/auth/login', { method: 'POST', body: { passcode: PASSCODE } })
    expect(res.status).toBe(429)
    expect(Number(res.headers.get('retry-after'))).toBe(15 * 60)
    expect(res.headers.get('set-cookie')).toBeNull()
  })

  it('a burst of parallel guesses gets at most 5 evaluated', async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => api('/api/auth/login', { method: 'POST', body: { passcode: `parallel ${i}` } })),
    )
    const statuses = results.map(r => r.status)
    expect(statuses.filter(s => s === 401)).toHaveLength(5)
    expect(statuses.filter(s => s === 429)).toHaveLength(15)
    // And the lock now holds for the right passcode too.
    expect((await api('/api/auth/login', { method: 'POST', body: { passcode: PASSCODE } })).status).toBe(429)
  })

  it('a correct passcode in a parallel burst cannot sneak past a full window', async () => {
    const guesses = Array.from({ length: 10 }, (_, i) => `wrong ${i}`)
    guesses.push(PASSCODE)
    const results = await Promise.all(guesses.map(passcode => api('/api/auth/login', { method: 'POST', body: { passcode } })))
    expect(results.at(-1)!.status).toBe(429)
    expect(results.filter(r => r.status === 200)).toHaveLength(0)
  })

  it('malformed requests do not use up attempts', async () => {
    for (let i = 0; i < 10; i++) {
      expect((await api('/api/auth/login', { method: 'POST', body: {} })).status).toBe(400)
    }
    await signIn()
  })

  it('a successful login resets the failure count', async () => {
    for (let i = 0; i < 4; i++) {
      await api('/api/auth/login', { method: 'POST', body: { passcode: `wrong ${i}` } })
    }
    await signIn()
    const res = await api('/api/auth/login', { method: 'POST', body: { passcode: 'wrong again' } })
    expect(res.status).toBe(401)
  })
})

describe('S8: gate off (desktop app)', () => {
  it('serves everything without a session and reports the gate as off', async () => {
    delete process.env.PLAYSHAPE_AUTH
    try {
      expect((await api('/api/projects')).status).toBe(200)
      expect((await api('/api/auth/status')).data).toEqual({ enabled: false, authenticated: true, passcodeSet: false })
      expect((await api('/api/auth/login', { method: 'POST', body: { passcode: PASSCODE } })).status).toBe(404)
    }
    finally {
      process.env.PLAYSHAPE_AUTH = '1'
    }
  })
})
