import { describe, expect, it } from 'vitest'
import { LOCKOUT_MS, LoginLockout, MAX_FAILURES, WINDOW_MS } from './lockout'

function clock(start = 1_000_000) {
  let t = start
  return { now: () => t, advance: (ms: number) => { t += ms } }
}

describe('LoginLockout', () => {
  it('is not locked before any failures', () => {
    const lockout = new LoginLockout(clock().now)
    expect(lockout.isLocked()).toBe(false)
    expect(lockout.retryAfterMs()).toBe(0)
  })

  it('locks on the 5th failure within 15 minutes', () => {
    const c = clock()
    const lockout = new LoginLockout(c.now)
    for (let i = 1; i < MAX_FAILURES; i++) {
      expect(lockout.recordFailure()).toBe(false)
      c.advance(60_000)
    }
    expect(lockout.isLocked()).toBe(false)
    expect(lockout.recordFailure()).toBe(true)
    expect(lockout.isLocked()).toBe(true)
    expect(lockout.retryAfterMs()).toBe(LOCKOUT_MS)
  })

  it('stays locked for 15 minutes, then unlocks', () => {
    const c = clock()
    const lockout = new LoginLockout(c.now)
    for (let i = 0; i < MAX_FAILURES; i++) lockout.recordFailure()
    c.advance(LOCKOUT_MS - 1)
    expect(lockout.isLocked()).toBe(true)
    c.advance(1)
    expect(lockout.isLocked()).toBe(false)
  })

  it('does not count failures older than the window', () => {
    const c = clock()
    const lockout = new LoginLockout(c.now)
    for (let i = 0; i < MAX_FAILURES - 1; i++) lockout.recordFailure()
    c.advance(WINDOW_MS)
    expect(lockout.recordFailure()).toBe(false)
    expect(lockout.isLocked()).toBe(false)
  })

  it('clears failures after a successful login', () => {
    const lockout = new LoginLockout(clock().now)
    for (let i = 0; i < MAX_FAILURES - 1; i++) lockout.recordFailure()
    lockout.recordSuccess()
    expect(lockout.recordFailure()).toBe(false)
  })

  it('counts attempts still in flight against the limit', () => {
    const lockout = new LoginLockout(clock().now)
    for (let i = 0; i < MAX_FAILURES; i++) expect(lockout.tryBegin()).toBe(true)
    expect(lockout.tryBegin()).toBe(false)
    lockout.finish(false)
    expect(lockout.tryBegin()).toBe(false) // 1 failure + 4 in flight
  })

  it('release() frees a slot without counting a failure', () => {
    const lockout = new LoginLockout(clock().now)
    for (let i = 0; i < MAX_FAILURES; i++) lockout.tryBegin()
    lockout.release()
    expect(lockout.tryBegin()).toBe(true)
  })

  it('a successful attempt clears earlier failures', () => {
    const lockout = new LoginLockout(clock().now)
    lockout.tryBegin()
    lockout.finish(false)
    lockout.tryBegin()
    lockout.finish(true)
    for (let i = 0; i < MAX_FAILURES; i++) expect(lockout.tryBegin()).toBe(true)
  })

  it('refuses to begin while locked', () => {
    const lockout = new LoginLockout(clock().now)
    for (let i = 0; i < MAX_FAILURES; i++) lockout.recordFailure()
    expect(lockout.tryBegin()).toBe(false)
  })

  it('reset() lifts an active lockout', () => {
    const lockout = new LoginLockout(clock().now)
    for (let i = 0; i < MAX_FAILURES; i++) lockout.recordFailure()
    lockout.reset()
    expect(lockout.isLocked()).toBe(false)
  })
})
