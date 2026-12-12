/**
 * Login lockout: after MAX_FAILURES wrong passcodes inside WINDOW_MS, refuse
 * every login attempt (right or wrong) for LOCKOUT_MS.
 *
 * The limit is global rather than per IP. There is one passcode and one user,
 * and behind `tailscale serve` every request arrives from 127.0.0.1 anyway.
 * State lives in memory, so a server restart clears it.
 */
export const MAX_FAILURES = 5
export const WINDOW_MS = 15 * 60 * 1000
export const LOCKOUT_MS = 15 * 60 * 1000

export class LoginLockout {
  private failures: number[] = []
  private lockedUntil = 0

  constructor(private readonly now: () => number = Date.now) {}

  /** Milliseconds until logins are allowed again; 0 when not locked. */
  retryAfterMs(): number {
    return Math.max(0, this.lockedUntil - this.now())
  }

  isLocked(): boolean {
    return this.retryAfterMs() > 0
  }

  /** Records a wrong passcode. Returns true if this failure triggered a lockout. */
  recordFailure(): boolean {
    const now = this.now()
    this.failures = this.failures.filter(t => now - t < WINDOW_MS)
    this.failures.push(now)
    if (this.failures.length >= MAX_FAILURES) {
      this.lockedUntil = now + LOCKOUT_MS
      this.failures = []
      return true
    }
    return false
  }

  /** Clears failures after a successful login. */
  recordSuccess(): void {
    this.failures = []
  }

  reset(): void {
    this.failures = []
    this.lockedUntil = 0
  }
}

/** The server's single lockout instance. */
export const loginLockout = new LoginLockout()
