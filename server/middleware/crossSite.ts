/**
 * Refuses API requests that the browser marks as coming from another site,
 * including the sandboxed template preview (see previewIsolation.ts). Runs
 * whether or not the login gate is on, so it also protects the desktop app.
 */
import { getRequestHeader, getRequestURL } from 'h3'
import { crossSiteRefusal } from '../utils/auth/previewIsolation'

export default defineEventHandler((event) => {
  const reason = crossSiteRefusal({
    method: event.method,
    pathname: getRequestURL(event).pathname,
    origin: getRequestHeader(event, 'origin'),
    secFetchSite: getRequestHeader(event, 'sec-fetch-site'),
  })
  if (reason) {
    throw createError({ statusCode: 403, statusMessage: 'Cross-site request refused' })
  }
})
