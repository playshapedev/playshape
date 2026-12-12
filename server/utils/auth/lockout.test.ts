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

  it('reset() lifts an active lockout', () => {
    const lockout = new LoginLockout(clock().now)
    for (let i = 0; i < MAX_FAILURES; i++) lockout.recordFailure()
    lockout.reset()
    expect(lockout.isLocked()).toBe(false)
  })
})
