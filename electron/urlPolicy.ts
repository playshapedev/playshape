/**
 * Which URLs the desktop app may open in its own windows. Kept free of
 * Electron imports so it can be unit tested.
 */

/** True for URLs on the app's own server (dev server or embedded Nitro). */
export function isAppUrl(url: string, appBaseUrl: string | null): boolean {
  if (!appBaseUrl) return false
  try {
    return new URL(url).origin === new URL(appBaseUrl).origin
  }
  catch {
    return false
  }
}

/** True only for the app's template preview page, /preview. */
export function isAppPreviewUrl(url: string, appBaseUrl: string | null): boolean {
  if (!isAppUrl(url, appBaseUrl)) return false
  const { pathname, hash } = new URL(url)
  return pathname === '/preview' && !hash
}

/** What to do with a window.open() / target=_blank request. */
export function windowOpenAction(url: string, appBaseUrl: string | null): 'allow-preview' | 'external' | 'deny' {
  if (isAppPreviewUrl(url, appBaseUrl)) return 'allow-preview'
  if (/^https?:\/\//i.test(url) && !isAppUrl(url, appBaseUrl)) return 'external'
  return 'deny'
}
