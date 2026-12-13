import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let plugin: () => void

beforeEach(async () => {
  vi.stubGlobal('defineNitroPlugin', (fn: () => void) => fn)
  vi.resetModules()
  plugin = (await import('./serverBinding')).default as unknown as () => void
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('serverBinding plugin', () => {
  it('stops a production server that would listen beyond loopback without the gate', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NITRO_HOST', '0.0.0.0')
    vi.stubEnv('PLAYSHAPE_AUTH', '')
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never)
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    plugin()
    expect(exit).toHaveBeenCalledWith(1)
    expect(error.mock.calls[0]?.[0]).toMatch(/Refusing to listen/)
  })

  it('lets a loopback-only server start', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NITRO_HOST', '127.0.0.1')
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never)
    plugin()
    expect(exit).not.toHaveBeenCalled()
  })
})
