/**
 * Uploaded images and videos for the sandboxed template preview.
 *
 * The preview has no session (see server/utils/auth/previewIsolation.ts), so it
 * can't load /api/assets/... itself on the phone server. The app fetches those
 * files with its own session and hands them to the preview as Blobs, which the
 * preview shows through blob: URLs.
 *
 * Only well-formed asset references are fetched: the data comes from template
 * sample data, which the AI writes, so it must not be able to make the app
 * fetch arbitrary URLs.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function imageFileUrl(assetId: string, imageId: string): string {
  return `/api/assets/${assetId}/images/${imageId}/file`
}

export function videoFileUrl(assetId: string, videoId: string): string {
  return `/api/assets/${assetId}/videos/${videoId}/file`
}

export function videoThumbnailUrl(assetId: string, videoId: string): string {
  return `/api/assets/${assetId}/videos/${videoId}/thumbnail`
}

/** Asset file URLs referenced by image and uploaded-video values anywhere in the data. */
export function collectMediaUrls(...values: unknown[]): string[] {
  const urls = new Set<string>()
  const seen = new Set<object>()

  const visit = (value: unknown, depth: number) => {
    if (!value || typeof value !== 'object' || depth > 20 || seen.has(value)) return
    seen.add(value)
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1)
      return
    }
    const record = value as Record<string, unknown>
    const assetId = record.assetId
    if (typeof assetId === 'string' && UUID.test(assetId)) {
      if (typeof record.imageId === 'string' && UUID.test(record.imageId)) {
        urls.add(imageFileUrl(assetId, record.imageId))
      }
      if (typeof record.videoId === 'string' && UUID.test(record.videoId)) {
        urls.add(videoFileUrl(assetId, record.videoId))
        urls.add(videoThumbnailUrl(assetId, record.videoId))
      }
    }
    for (const child of Object.values(record)) visit(child, depth + 1)
  }

  for (const value of values) visit(value, 0)
  return [...urls]
}

export type BlobFetcher = (url: string) => Promise<Blob | null>

/** Fetches a same-origin file with the app's session; null if it isn't available. */
export const fetchBlob: BlobFetcher = async (url) => {
  try {
    const res = await fetch(url, { credentials: 'same-origin' })
    return res.ok ? await res.blob() : null
  }
  catch {
    return null
  }
}

/**
 * Loads the media the data refers to, reusing earlier downloads from `cache`
 * so editing a template doesn't download the same files on every keystroke.
 * Files that fail to load are left out; the preview then falls back to the URL.
 */
export async function loadPreviewMedia(
  urls: string[],
  cache: Map<string, Promise<Blob | null>>,
  fetcher: BlobFetcher = fetchBlob,
): Promise<Record<string, Blob>> {
  const entries = await Promise.all(urls.map(async (url) => {
    let pending = cache.get(url)
    if (!pending) {
      pending = fetcher(url)
      cache.set(url, pending)
    }
    const blob = await pending
    if (!blob) cache.delete(url) // retry next time
    return [url, blob] as const
  }))
  const media: Record<string, Blob> = {}
  for (const [url, blob] of entries) if (blob) media[url] = blob
  return media
}
