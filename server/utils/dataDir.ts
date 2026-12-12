import { dirname, join } from 'node:path'

/**
 * Resolves the directory that holds the database and other per-install data.
 *
 * - Development: `data/` in the project root.
 * - Production: `PLAYSHAPE_USER_DATA` (set by Electron, or by the phone server's
 *   systemd unit), falling back to `data/` in the working directory.
 *
 * Kept free of Nitro auto-imports so scripts (e.g. `pnpm set-passcode`) can use it.
 */
export function getDataDir(): string {
  if (process.env.NODE_ENV !== 'production') {
    return join(process.cwd(), 'data')
  }
  if (process.env.PLAYSHAPE_USER_DATA) {
    return process.env.PLAYSHAPE_USER_DATA
  }
  return join(process.cwd(), 'data')
}

/**
 * Path of the SQLite database file. `PLAYSHAPE_DB_PATH` overrides it (tests use
 * this to get an isolated database).
 */
export function getDbPath(): string {
  return process.env.PLAYSHAPE_DB_PATH || join(getDataDir(), 'playshape.db')
}

/** Directory that actually contains the database file. */
export function getDbDir(): string {
  return dirname(getDbPath())
}
