/**
 * Settings and pure rules for the optional login gate.
 *
 * The gate is off unless PLAYSHAPE_AUTH=1, so the desktop (Electron) app, which
 * only listens on 127.0.0.1 inside one process, behaves exactly as before. The
 * phone server's systemd unit turns it on.
 */

export const SESSION_COOKIE = 'playshape_session'
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60

export function isAuthEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.PLAYSHAPE_AUTH === '1' || env.PLAYSHAPE_AUTH === 'true'
}

/**
 * Exact paths reachable without a session.
 *
 * `/` (and `/login` in dev) serve the SPA shell: static HTML with no user data.
 * Production builds use hash routing (modules/electron.ts), so every app page
 * is `/` plus a `#/route` the server never sees; the client-side guard shows
 * the login screen. All data stays behind /api, which is gated.
 */
const PUBLIC_PATHS = new Set([
  '/',
  '/index.html',
  '/login',
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/status',
  '/api/health',
  '/favicon.ico',
  '/favicon.svg',
  '/favicon-16x16.png',
  '/favicon-32x32.png',
  '/apple-touch-icon.png',
])

/**
 * Path prefixes reachable without a session: the compiled SPA bundle and
 * self-hosted fonts, which the login page needs to render, and what the
 * sandboxed template preview loads (it has no session cookie): the prebuilt
 * Nuxt UI component modules and icon SVGs from Iconify. None contain user data.
 */
const PUBLIC_PREFIXES = ['/_nuxt/', '/_fonts/', '/nuxt-ui/']

/** Public GET-only API prefixes (see PUBLIC_PREFIXES). */
const PUBLIC_API_GET_PREFIXES = ['/api/icons/']

/** True if a request path may be served without a session. */
export function isPublicPath(pathname: string, method = 'GET'): boolean {
  // Refuse anything that could be normalized differently downstream.
  if (pathname.includes('..') || pathname.includes('\\') || /%2e|%2f|%5c/i.test(pathname)) {
    return false
  }
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (PUBLIC_PATHS.has(path)) return true
  if (PUBLIC_PREFIXES.some(prefix => pathname.startsWith(prefix))) return true
  return (method === 'GET' || method === 'HEAD') && PUBLIC_API_GET_PREFIXES.some(prefix => pathname.startsWith(prefix))
}

/** True for API requests, which get 401 instead of a redirect to the app shell. */
export function isApiPath(pathname: string): boolean {
  return pathname === '/api' || pathname.startsWith('/api/')
}

export function isLoopbackHost(host: string | undefined): boolean {
  if (!host) return false
  const h = host.trim().toLowerCase().replace(/^\[|\]$/g, '')
  return h === 'localhost' || h === '::1' || /^127(?:\.\d{1,3}){3}$/.test(h)
}

/**
 * Refuses to start a production server that would be reachable from other
 * machines without the login gate. Returns an error message, or null if OK.
 *
 * Nitro's node server listens on every interface when no host is given, so a
 * missing host counts as non-loopback.
 */
export function checkServerBinding(env: NodeJS.ProcessEnv = process.env, isDevServer = false): string | null {
  // Only the Nuxt dev server is exempt. NODE_ENV can't be trusted for this:
  // `node .output/server/index.mjs` started without it is still a production build.
  if (isDevServer) return null
  const host = env.NITRO_HOST || env.HOST
  if (isLoopbackHost(host)) return null
  if (isAuthEnabled(env)) return null
  return `Refusing to listen on ${host ? `"${host}"` : 'all interfaces'} without the login gate. `
    + 'Set NITRO_HOST=127.0.0.1, or set PLAYSHAPE_AUTH=1 and run `pnpm set-passcode`.'
}
