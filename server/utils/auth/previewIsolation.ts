/**
 * Template preview isolation.
 *
 * Template components are written by the AI (or imported), so the preview treats
 * them as untrusted code. The preview page (/preview) is sandboxed into an
 * opaque origin, both by the iframe's sandbox attribute and by a CSP `sandbox`
 * response header that also covers the "open in new window" popup and the
 * desktop thumbnail window. From an opaque origin the browser sends no
 * SameSite=Strict session cookie, can't read API responses (no CORS), and
 * marks every request to the app as cross-site.
 *
 * On top of that, the API refuses requests the browser marks as coming from
 * another site. That also covers the desktop app, which has no login. The only
 * exceptions are the read-only resources a preview legitimately embeds.
 */

/**
 * Sandbox flags for the preview page. Deliberately no `allow-same-origin`
 * (that would give template code the app's origin, cookies and storage), no
 * `allow-top-navigation` and no `allow-popups-to-escape-sandbox`.
 */
export const PREVIEW_SANDBOX = 'allow-scripts allow-forms allow-modals allow-popups'

/** Response header that sandboxes /preview however it is opened. */
export const PREVIEW_CSP = `sandbox ${PREVIEW_SANDBOX}`

/**
 * API routes a sandboxed preview may load cross-site, read-only:
 * icon SVGs and uploaded asset media used in <img>/<video>.
 * They are only fetched for embedding; without CORS headers the preview's
 * code can't read asset bytes, and icons are public Iconify data.
 */
const EMBEDDABLE_API_ROUTES = [
  /^\/api\/icons\/[a-z0-9-]+(?:\/[a-z0-9-]+)+$/i,
  /^\/api\/assets\/[0-9a-f-]{36}\/images\/[0-9a-f-]{36}\/file$/i,
  /^\/api\/assets\/[0-9a-f-]{36}\/videos\/[0-9a-f-]{36}\/(?:file|thumbnail)$/i,
]

export function isEmbeddableApiRoute(method: string, pathname: string): boolean {
  if (method !== 'GET' && method !== 'HEAD') return false
  return EMBEDDABLE_API_ROUTES.some(re => re.test(pathname))
}

export interface CrossSiteRequest {
  method: string
  pathname: string
  /** The Origin request header, if any. */
  origin?: string | null
  /** The Sec-Fetch-Site request header, if any (set by browsers, not page code). */
  secFetchSite?: string | null
}

/**
 * Returns why an /api request must be refused as cross-site, or null to allow it.
 *
 * - `Origin: null` comes from sandboxed (opaque-origin) documents such as the
 *   template preview, and never from the app itself.
 * - `Sec-Fetch-Site: cross-site | same-site` means another site, or the
 *   sandboxed preview, made the request. The app's own requests are
 *   `same-origin`; typing a URL or opening a bookmark is `none`. Clients that
 *   don't send the header (curl, scripts) aren't browsers and still need a
 *   session when the login gate is on.
 */
export function crossSiteRefusal(req: CrossSiteRequest): string | null {
  if (!(req.pathname === '/api' || req.pathname.startsWith('/api/'))) return null
  if (isEmbeddableApiRoute(req.method, req.pathname)) return null
  if (req.origin === 'null') return 'opaque origin'
  const site = req.secFetchSite?.toLowerCase()
  if (site === 'cross-site' || site === 'same-site') return `Sec-Fetch-Site: ${site}`
  return null
}
