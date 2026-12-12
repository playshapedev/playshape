import { getCookie } from 'h3'
import { SESSION_COOKIE } from '~~/server/utils/auth/config'
import { clearSessionCookie, deleteSession } from '~~/server/utils/auth/session'

/**
 * POST /api/auth/logout
 *
 * Deletes the session on the server and clears the cookie.
 */
export default defineEventHandler((event) => {
  deleteSession(getCookie(event, SESSION_COOKIE))
  clearSessionCookie(event)
  return { ok: true }
})
