import { describe, expect, it, vi } from 'vitest'
import { collectMediaUrls, fetchBlob, imageFileUrl, loadPreviewMedia, videoFileUrl, videoThumbnailUrl } from './previewMedia'

const A = '11111111-2222-4333-8444-555555555555'
const B = '66666666-7777-4888-8999-aaaaaaaaaaaa'
const C = 'cccccccc-dddd-4eee-8fff-000000000000'

describe('collectMediaUrls', () => {
  it('finds image and uploaded-video references at any depth, without duplicates', () => {
    const data = {
      title: 'Quiz',
      hero: { assetId: A, imageId: B },
      steps: [
        { photo: { assetId: A, imageId: B } },
        { clip: { source: 'upload', url: '', assetId: A, videoId: C } },
      ],
    }
    expect(collectMediaUrls(data).sort()).toEqual([
      imageFileUrl(A, B),
      videoFileUrl(A, C),
      videoThumbnailUrl(A, C),
    ].sort())
  })

  it('combines several data objects (main and slot content)', () => {
    expect(collectMediaUrls({ a: { assetId: A, imageId: B } }, null, undefined, { b: { assetId: A, imageId: C } }))
      .toEqual([imageFileUrl(A, B), imageFileUrl(A, C)])
  })

  it('ignores YouTube/Vimeo videos and anything that is not a well-formed asset id', () => {
    expect(collectMediaUrls({
      yt: { source: 'youtube', url: 'https://youtu.be/x' },
      bad1: { assetId: '../../projects', imageId: B },
      bad2: { assetId: A, imageId: 'x/../../api/settings' },
      bad3: { assetId: 42, imageId: B },
      text: `/api/assets/${A}/images/${B}/file`,
    })).toEqual([])
  })

  it('survives cycles and very deep data', () => {
    const loop: Record<string, unknown> = { photo: { assetId: A, imageId: B } }
    loop.self = loop
    let deep: Record<string, unknown> = { assetId: A, imageId: C }
    for (let i = 0; i < 50; i++) deep = { child: deep }
    expect(collectMediaUrls(loop, deep)).toEqual([imageFileUrl(A, B)])
  })
})

describe('loadPreviewMedia', () => {
  it('returns Blobs keyed by URL and reuses earlier downloads', async () => {
    const cache = new Map<string, Promise<Blob | null>>()
    const fetcher = vi.fn(async (url: string) => new Blob([url]))
    const urls = [imageFileUrl(A, B), imageFileUrl(A, C)]

    const first = await loadPreviewMedia(urls, cache, fetcher)
    expect(Object.keys(first)).toEqual(urls)
    expect(await first[urls[0]!]!.text()).toBe(urls[0])

    await loadPreviewMedia(urls, cache, fetcher)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('leaves out files that fail, and retries them next time', async () => {
    const cache = new Map<string, Promise<Blob | null>>()
    const fetcher = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(new Blob(['ok']))
    const url = imageFileUrl(A, B)
    expect(await loadPreviewMedia([url], cache, fetcher)).toEqual({})
    expect(Object.keys(await loadPreviewMedia([url], cache, fetcher))).toEqual([url])
  })
})

describe('fetchBlob', () => {
  it('fetches same-origin with the session and returns null on errors', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('png', { status: 200 }))
      .mockResolvedValueOnce(new Response('nope', { status: 401 }))
      .mockRejectedValueOnce(new Error('offline'))
    vi.stubGlobal('fetch', fetchMock)
    try {
      expect(await (await fetchBlob('/x'))!.text()).toBe('png')
      expect(fetchMock).toHaveBeenCalledWith('/x', { credentials: 'same-origin' })
      expect(await fetchBlob('/y')).toBeNull()
      expect(await fetchBlob('/z')).toBeNull()
    }
    finally {
      vi.unstubAllGlobals()
    }
  })
})
