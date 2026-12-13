import { z } from 'zod'
import { isAuthEnabled } from '~~/server/utils/auth/config'
import { loginLockout } from '~~/server/utils/auth/lockout'
import { MAX_PASSCODE_LENGTH, verifyPasscode } from '~~/server/utils/auth/passcode'
import { createSession, loadPasscodeRecord, setSessionCookie } from '~~/server/utils/auth/session'

const bodySchema = z.object({
  passcode: z.string().min(1).max(MAX_PASSCODE_LENGTH),
})

/**
 * POST /api/auth/login
 *
 * Checks the passcode and starts a 30-day session. After 5 wrong passcodes in
 * 15 minutes, every attempt is refused with 429 for 15 minutes.
 */
export default defineEventHandler(async (event) => {
  if (!isAuthEnabled()) {
    throw createError({ statusCode: 404, statusMessage: 'Not Found' })
  }

  // Reserve the attempt before any await, so parallel requests can't slip
  // past the limit while their passcodes are still being hashed.
  if (!loginLockout.tryBegin()) {
    // Locked, or the limit is already taken by attempts in flight.
    const retryAfter = Math.max(1, Math.ceil(loginLockout.retryAfterMs() / 1000))
    setResponseHeader(event, 'Retry-After', retryAfter)
    throw createError({
      statusCode: 429,
      statusMessage: 'Too many attempts',
      data: { retryAfterSeconds: retryAfter },
    })
  }

  let success = false
  let counts = true
  try {
    const parsed = bodySchema.safeParse(await readBody(event).catch(() => null))
    if (!parsed.success) {
      counts = false
      throw createError({ statusCode: 400, statusMessage: 'Passcode is required' })
    }

    const record = loadPasscodeRecord()
    if (!record) {
      counts = false
      throw createError({
        statusCode: 503,
        statusMessage: 'No passcode has been set. Run `pnpm set-passcode` on the server.',
      })
    }

    if (!(await verifyPasscode(parsed.data.passcode, record))) {
      throw createError({ statusCode: 401, statusMessage: 'Incorrect passcode' })
    }
    success = true
    const { token } = createSession(record.id)
    setSessionCookie(event, token)
    return { ok: true }
  }
  finally {
    // Malformed requests and a missing passcode file aren't guesses, so they
    // release their slot without counting as a failure.
    if (counts) loginLockout.finish(success)
    else loginLockout.release()
  }
})
