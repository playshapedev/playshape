// Acceptance criterion S6: dev-only routes are closed outside the Nuxt dev server.
import { describe, expect, it } from 'vitest'
import { api } from '../utils/api'

describe('S6: dev-only routes', () => {
  it('DELETE /api/admin/reset returns 404 and deletes nothing', async () => {
    const created = await api<{ id: string }>('/api/projects', { method: 'POST', body: { name: 'Keep me' } })
    expect(created.status).toBe(200)

    const res = await api('/api/admin/reset', { method: 'DELETE' })
    expect(res.status).toBe(404)

    const project = await api(`/api/projects/${created.data.id}`)
    expect(project.status).toBe(200)
  })

  it('POST /api/dev/export-default/:id returns 404 even without NODE_ENV=production', async () => {
    const previous = process.env.NODE_ENV
    process.env.NODE_ENV = 'development'
    try {
      const res = await api('/api/dev/export-default/some-template', { method: 'POST' })
      expect(res.status).toBe(404)
    }
    finally {
      process.env.NODE_ENV = previous
    }
  })
})
