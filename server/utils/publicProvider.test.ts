import { describe, expect, it } from 'vitest'
import { toPublicProvider } from './publicProvider'

const base = {
  id: 'p1',
  type: 'openai' as const,
  name: 'OpenAI',
  baseUrl: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
}

describe('toPublicProvider', () => {
  it('drops the API key and reports that one is stored', () => {
    const result = toPublicProvider({ ...base, apiKey: 'sk-secret' })
    expect(result).not.toHaveProperty('apiKey')
    expect(result.hasApiKey).toBe(true)
    expect(JSON.stringify(result)).not.toContain('sk-secret')
  })

  it('reports hasApiKey false when no key is stored', () => {
    expect(toPublicProvider({ ...base, apiKey: null }).hasApiKey).toBe(false)
    expect(toPublicProvider({ ...base, apiKey: '' }).hasApiKey).toBe(false)
  })
})
