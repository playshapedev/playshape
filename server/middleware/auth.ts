/**
 * Login gate. When PLAYSHAPE_AUTH=1, every request needs a valid session except
 * the SPA shell, auth endpoints, health check and the static bundle (see
 * isPublicPath). API requests get 401; any other server route (e.g. /preview)
 * redirects to the app shell, whose route guard shows the login screen.
 *
 * When PLAYSHAPE_AUTH is unset (the desktop app), this does nothing.
 */
import { getRequestURL, sendRedirect } from 'h3'
import { isApiPath, isAuthEnabled, isPublicPath } from '../utils/auth/config'
import { getRequestSession } from '../utils/auth/session'

export default defineEventHandler((event) => {
  if (!isAuthEnabled()) return

  const { pathname } = getRequestURL(event)
  if (isPublicPath(pathname, event.method)) return

  let session
  try {
    session = getRequestSession(event)
  }
  catch (error) {
    // auth.json exists but can't be read or parsed: let nobody in.
    console.error('[auth] Could not read the passcode file:', error)
    throw createError({ statusCode: 503, statusMessage: 'Login is misconfigured. Run `pnpm set-passcode` on the server.' })
  }
  if (session) {
    event.context.authSession = session
    return
  }

  if (isApiPath(pathname)) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  return sendRedirect(event, '/', 302)
})
