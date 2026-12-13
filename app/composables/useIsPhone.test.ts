import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PHONE_MAX_WIDTH, useIsPhone } from './useIsPhone'

const listeners = new Set<() => void>()
let matches = false
const unmountHooks: Array<() => void> = []

beforeEach(() => {
  listeners.clear()
  unmountHooks.length = 0
  matches = false
  const state = new Map<string, { value: unknown }>()
  vi.stubGlobal('useState', (key: string, init: () => unknown) => {
    if (!state.has(key)) state.set(key, { value: init() })
    return state.get(key)
  })
  vi.stubGlobal('onMounted', (fn: () => void) => fn())
  vi.stubGlobal('onUnmounted', (fn: () => void) => unmountHooks.push(fn))
  vi.stubGlobal('window', {
    matchMedia: (query: string) => {
      expect(query).toBe(`(max-width: ${PHONE_MAX_WIDTH}px)`)
      return {
        get matches() { return matches },
        addEventListener: (_: string, fn: () => void) => listeners.add(fn),
        removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
      }
    },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useIsPhone', () => {
  it('reflects the viewport width and follows changes', () => {
    matches = true
    const isPhone = useIsPhone()
    expect(isPhone.value).toBe(true)

    matches = false
    listeners.forEach(fn => fn())
    expect(isPhone.value).toBe(false)
  })

  it('stops listening when the component unmounts', () => {
    useIsPhone()
    expect(listeners.size).toBe(1)
    unmountHooks.forEach(fn => fn())
    expect(listeners.size).toBe(0)
  })
})
