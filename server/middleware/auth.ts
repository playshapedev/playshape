/**
 * Login gate. When PLAYSHAPE_AUTH=1, every request needs a valid session except
 * the login page, auth endpoints, health check and the static SPA bundle.
 * API requests get 401; page requests are redirected to /login.
 *
 * When PLAYSHAPE_AUTH is unset (the desktop app), this does nothing.
 */
import { getRequestURL, sendRedirect } from 'h3'
import { isApiPath, isAuthEnabled, isPublicPath } from '../utils/auth/config'
import { getRequestSession } from '../utils/auth/session'

export default defineEventHandler((event) => {
  if (!isAuthEnabled()) return

  const { pathname, search } = getRequestURL(event)
  if (isPublicPath(pathname)) return

  const session = getRequestSession(event)
  if (session) {
    event.context.authSession = session
    return
  }

  if (isApiPath(pathname)) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  return sendRedirect(event, `/login?redirect=${encodeURIComponent(pathname + search)}`, 302)
})
