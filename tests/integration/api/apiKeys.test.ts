// Acceptance criterion S5: no API response ever contains an API key.
import { describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { aiProviders, imageProviders, llmProviders } from '~~/server/database/schema'
import { useDb } from '~~/server/utils/db'
import { api, routeFromFile } from '../utils/api'

const SECRET = 'sk-test-SECRET-do-not-leak-123'
const SECRET_2 = 'sk-test-SECOND-do-not-leak-456'
const LEGACY_SECRET = 'sk-legacy-SECRET-789'

interface Provider { id: string, hasApiKey: boolean, apiKey?: unknown }

function storedKey(id: string) {
  return useDb().select().from(aiProviders).where(eq(aiProviders.id, id)).get()?.apiKey
}

function expectNoSecrets(body: unknown) {
  const text = typeof body === 'string' ? body : Buffer.isBuffer(body) ? body.toString('utf8') : JSON.stringify(body)
  expect(text).not.toContain(SECRET)
  expect(text).not.toContain(SECRET_2)
  expect(text).not.toContain(LEGACY_SECRET)
}

describe('S5: API keys are write-only', () => {
  let provider: Provider

  it('POST returns hasApiKey instead of the key', async () => {
    const res = await api<Provider>('/api/settings/ai-providers', { method: 'POST', body: { type: 'openai', apiKey: SECRET } })
    expect(res.status).toBe(200)
    expect(res.data).not.toHaveProperty('apiKey')
    expect(res.data.hasApiKey).toBe(true)
    expectNoSecrets(res.data)
    provider = res.data
    expect(storedKey(provider.id)).toBe(SECRET)
  })

  it('GET lists providers without keys', async () => {
    const res = await api<Provider[]>('/api/settings/ai-providers')
    expect(res.status).toBe(200)
    expect(res.data[0]).not.toHaveProperty('apiKey')
    expect(res.data[0]!.hasApiKey).toBe(true)
    expectNoSecrets(res.data)
  })

  it.each([
    ['a missing key', { name: 'Renamed' }],
    ['a blank key', { apiKey: '' }],
    ['a null key', { apiKey: null }],
  ])('PATCH with %s keeps the stored key', async (_label, body) => {
    const res = await api<Provider>(`/api/settings/ai-providers/${provider.id}`, { method: 'PATCH', body })
    expect(res.status).toBe(200)
    expect(res.data).not.toHaveProperty('apiKey')
    expect(res.data.hasApiKey).toBe(true)
    expect(storedKey(provider.id)).toBe(SECRET)
  })

  it('PATCH with a new key replaces it without echoing it', async () => {
    const res = await api<Provider>(`/api/settings/ai-providers/${provider.id}`, { method: 'PATCH', body: { apiKey: SECRET_2 } })
    expect(res.status).toBe(200)
    expectNoSecrets(res.data)
    expect(storedKey(provider.id)).toBe(SECRET_2)
  })

  it('every GET endpoint without parameters is free of stored keys', async () => {
    // Seed the legacy provider tables too, so a route reading them would show up here.
    const now = new Date()
    useDb().insert(llmProviders).values({ id: crypto.randomUUID(), name: 'Legacy', type: 'openai', apiKey: LEGACY_SECRET, model: 'gpt', createdAt: now, updatedAt: now }).run()
    useDb().insert(imageProviders).values({ id: crypto.randomUUID(), name: 'Legacy', type: 'openai', apiKey: LEGACY_SECRET, model: 'dall-e', createdAt: now, updatedAt: now }).run()

    const files = Object.keys(import.meta.glob('../../../server/api/**/*.get.ts'))
    const paths = files.map(f => routeFromFile(f).path).filter(p => !p.includes(':'))
    expect(paths.length).toBeGreaterThan(5)
    for (const path of paths) {
      // Only the body matters here; some routes 400/500 without query params.
      const res = await api(path)
      expectNoSecrets(res.data)
    }
  })

  it('clearApiKey removes the stored key', async () => {
    const res = await api<Provider>(`/api/settings/ai-providers/${provider.id}`, { method: 'PATCH', body: { clearApiKey: true } })
    expect(res.status).toBe(200)
    expect(res.data.hasApiKey).toBe(false)
    expect(storedKey(provider.id)).toBeNull()
  })
})
