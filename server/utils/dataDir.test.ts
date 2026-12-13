import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getDataDir, getDbDir, getDbPath } from './dataDir'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('getDataDir', () => {
  it('uses ./data in development, even if PLAYSHAPE_USER_DATA is set', () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('PLAYSHAPE_USER_DATA', '/srv/playshape')
    expect(getDataDir()).toBe(join(process.cwd(), 'data'))
  })

  it('uses PLAYSHAPE_USER_DATA in production', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('PLAYSHAPE_USER_DATA', '/srv/playshape')
    expect(getDataDir()).toBe('/srv/playshape')
  })

  it('falls back to ./data in production without PLAYSHAPE_USER_DATA', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('PLAYSHAPE_USER_DATA', '')
    expect(getDataDir()).toBe(join(process.cwd(), 'data'))
  })
})

describe('getDbPath / getDbDir', () => {
  it('puts the database in the data directory by default', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('PLAYSHAPE_USER_DATA', '/srv/playshape')
    vi.stubEnv('PLAYSHAPE_DB_PATH', '')
    expect(getDbPath()).toBe('/srv/playshape/playshape.db')
    expect(getDbDir()).toBe('/srv/playshape')
  })

  it('honours PLAYSHAPE_DB_PATH, and the passcode lives next to that file', () => {
    vi.stubEnv('PLAYSHAPE_DB_PATH', '/tmp/test-db/playshape.db')
    expect(getDbPath()).toBe('/tmp/test-db/playshape.db')
    expect(getDbDir()).toBe('/tmp/test-db')
  })
})
