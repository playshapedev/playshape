// Milestone 2: the template preview can't use the app's API (criteria P2, P5, P6).
// The preview runs in an opaque origin, so browsers send `Origin: null` and
// `Sec-Fetch-Site: cross-site` on its requests, and no SameSite=Strict cookie.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp, toWebHandler } from 'h3'
import { eq } from 'drizzle-orm'
import { assetImages, assets, iconCache, projects } from '~~/server/database/schema'
import { useDb } from '~~/server/utils/db'
import { getDbDir } from '~~/server/utils/dataDir'
import { saveAssetFile } from '~~/server/utils/assetStorage'
import { hashPasscode, passcodeFilePath, writePasscodeRecord } from '~~/server/utils/auth/passcode'
import { loginLockout } from '~~/server/utils/auth/lockout'
import previewRoute from '~~/server/routes/preview.get'
import { api } from '../utils/api'

const FROM_PREVIEW = { 'origin': 'null', 'sec-fetch-site': 'cross-site' }
const FROM_OTHER_SITE = { 'origin': 'https://evil.example', 'sec-fetch-site': 'cross-site' }
const FROM_APP = { 'sec-fetch-site': 'same-origin' }

const assetId = crypto.randomUUID()
const imageId = crypto.randomUUID()
const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex')

beforeAll(() => {
  const now = new Date()
  const db = useDb()
  db.insert(assets).values({ id: assetId, type: 'image', name: 'Photo', messages: [], createdAt: now, updatedAt: now }).run()
  const storagePath = `${imageId}.png`
  saveAssetFile(storagePath, PNG)
  db.insert(assetImages).values({ id: imageId, assetId, storagePath, mimeType: 'image/png', createdAt: now }).run()
  db.insert(iconCache).values({ id: crypto.randomUUID(), collection: 'lucide', name: 'check', svg: '<svg data-test="check"/>', fetchedAt: now }).run()
})

describe('P2: the API refuses the sandboxed preview and other sites', () => {
  it.each([
    ['the preview', FROM_PREVIEW],
    ['another site', FROM_OTHER_SITE],
    ['a sibling subdomain', { 'sec-fetch-site': 'same-site' }],
  ])('refuses writes from %s with 403, and nothing is created', async (_label, headers) => {
    const res = await api('/api/projects', { method: 'POST', body: { name: 'pwned' }, headers })
    expect(res.status).toBe(403)
    expect(useDb().select().from(projects).where(eq(projects.name, 'pwned')).all()).toHaveLength(0)
  })

  it('refuses reads from the preview with 403', async () => {
    expect((await api('/api/projects', { headers: FROM_PREVIEW })).status).toBe(403)
    expect((await api('/api/settings/ai-providers', { headers: { 'sec-fetch-site': 'cross-site' } })).status).toBe(403)
    expect((await api(`/api/assets/${assetId}`, { headers: FROM_PREVIEW })).status).toBe(403)
  })

  it('refuses deletes from the preview', async () => {
    const created = await api<{ id: string }>('/api/projects', { method: 'POST', body: { name: 'Keep me' }, headers: FROM_APP })
    expect(created.status).toBe(200)
    expect((await api(`/api/projects/${created.data.id}`, { method: 'DELETE', headers: FROM_PREVIEW })).status).toBe(403)
    expect((await api(`/api/projects/${created.data.id}`)).status).toBe(200)
  })

  it('still serves the app itself and non-browser clients', async () => {
    expect((await api('/api/projects', { headers: FROM_APP })).status).toBe(200)
    expect((await api('/api/projects', { headers: { 'sec-fetch-site': 'none' } })).status).toBe(200)
    expect((await api('/api/projects')).status).toBe(200)
  })

  it('lets the preview embed icons and uploaded images (read-only)', async () => {
    const icon = await api<string>('/api/icons/lucide/check', { headers: FROM_PREVIEW })
    expect(icon.status).toBe(200)
    expect(icon.headers.get('access-control-allow-origin')).toBe('*')

    const image = await api<Buffer>(`/api/assets/${assetId}/images/${imageId}/file`, { headers: FROM_PREVIEW })
    expect(image.status).toBe(200)
    // No CORS header: the preview can display the image but its code can't read it.
    expect(image.headers.get('access-control-allow-origin')).toBeNull()

    expect((await api(`/api/assets/${assetId}/images/${imageId}/file`, { method: 'DELETE', headers: FROM_PREVIEW })).status).toBe(403)
  })
})

describe('P6: with the login gate on, the preview gets only public resources', () => {
  beforeAll(async () => {
    process.env.PLAYSHAPE_AUTH = '1'
    loginLockout.reset()
    writePasscodeRecord(passcodeFilePath(getDbDir()), await hashPasscode('correct horse battery'))
  })
  afterAll(() => {
    delete process.env.PLAYSHAPE_AUTH
  })

  it('serves icons without a session (public Iconify data)', async () => {
    expect((await api('/api/icons/lucide/check', { headers: FROM_PREVIEW })).status).toBe(200)
  })

  it('does not serve asset files without a session; the app passes them to the preview as Blobs', async () => {
    expect((await api(`/api/assets/${assetId}/images/${imageId}/file`, { headers: FROM_PREVIEW })).status).toBe(401)
  })

  it('a stolen-looking cookie from the preview still cannot write', async () => {
    const login = await api('/api/auth/login', { method: 'POST', body: { passcode: 'correct horse battery' } })
    const cookie = login.headers.get('set-cookie')!.split(';')[0]!
    // Even if a session cookie were somehow attached, a cross-site request is refused.
    const res = await api('/api/projects', { method: 'POST', body: { name: 'pwned' }, headers: { ...FROM_PREVIEW, cookie } })
    expect(res.status).toBe(403)
  })
})

describe('P1: /preview is sandboxed however it is opened', () => {
  it('sends a CSP sandbox header without allow-same-origin', async () => {
    const app = createApp()
    app.use('/preview', previewRoute)
    const res = await toWebHandler(app)(new Request('http://localhost/preview'))
    expect(res.status).toBe(200)
    const csp = res.headers.get('content-security-policy')!
    expect(csp).toMatch(/^sandbox /)
    expect(csp).toContain('allow-scripts')
    expect(csp).not.toContain('allow-same-origin')
    expect(csp).not.toContain('allow-top-navigation')
    const html = await res.text()
    expect(html).toContain('memoryStorage')
    expect(html).toContain('URL.createObjectURL')
  })
})
