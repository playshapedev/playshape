/**
 * Server-side login sessions for the passcode gate.
 *
 * The cookie carries a 256-bit random token. The database stores only its
 * SHA-256 hash, the passcode id it was issued under, and an expiry, so logging
 * out (or setting a new passcode) ends the session on the server.
 */
import { createHash, randomBytes } from 'node:crypto'
import { and, eq, gt, lte } from 'drizzle-orm'
import { deleteCookie, getCookie, getRequestProtocol, setCookie } from 'h3'
import type { H3Event } from 'h3'
import { authSessions } from '~~/server/database/schema'
import { useDb } from '../db'
import { getDbDir } from '../dataDir'
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from './config'
import { passcodeFilePath, readPasscodeRecord } from './passcode'
import type { PasscodeRecord } from './passcode'

export interface AuthSession {
  id: string
  passcodeId: string
  createdAt: Date
  expiresAt: Date
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** Reads the passcode record stored next to the database. */
export function loadPasscodeRecord(): PasscodeRecord | null {
  return readPasscodeRecord(passcodeFilePath(getDbDir()))
}

/** Creates a session and returns the raw token for the cookie. */
export function createSession(passcodeId: string, now = new Date()): { token: string, session: AuthSession } {
  const token = randomBytes(32).toString('base64url')
  const session: AuthSession = {
    id: hashToken(token),
    passcodeId,
    createdAt: now,
    expiresAt: new Date(now.getTime() + SESSION_MAX_AGE_SECONDS * 1000),
  }
  const db = useDb()
  // Opportunistically drop expired sessions so the table stays small.
  db.delete(authSessions).where(lte(authSessions.expiresAt, now)).run()
  db.insert(authSessions).values(session).run()
  return { token, session }
}

/**
 * Returns the live session for a token, or null if it is unknown, expired, or
 * was issued under a passcode that has since been replaced.
 */
export function findSession(token: string | undefined, passcode: PasscodeRecord | null, now = new Date()): AuthSession | null {
  if (!token || !passcode || token.length > 128) return null
  const session = useDb()
    .select()
    .from(authSessions)
    .where(and(eq(authSessions.id, hashToken(token)), gt(authSessions.expiresAt, now)))
    .get()
  if (!session || session.passcodeId !== passcode.id) return null
  return session
}

export function deleteSession(token: string | undefined): void {
  if (!token) return
  useDb().delete(authSessions).where(eq(authSessions.id, hashToken(token))).run()
}

/** The session for the current request, if any. */
export function getRequestSession(event: H3Event): AuthSession | null {
  return findSession(getCookie(event, SESSION_COOKIE), loadPasscodeRecord())
}

function useSecureCookie(event: H3Event): boolean {
  if (process.env.PLAYSHAPE_COOKIE_SECURE === '1') return true
  return getRequestProtocol(event, { xForwardedProto: true }) === 'https'
}

export function setSessionCookie(event: H3Event, token: string): void {
  setCookie(event, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: useSecureCookie(event),
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  })
}

export function clearSessionCookie(event: H3Event): void {
  deleteCookie(event, SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'strict',
    secure: useSecureCookie(event),
    path: '/',
  })
}
