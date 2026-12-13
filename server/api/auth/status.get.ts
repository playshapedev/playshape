import { isAuthEnabled } from '~~/server/utils/auth/config'
import { getRequestSession, loadPasscodeRecord } from '~~/server/utils/auth/session'

/**
 * GET /api/auth/status
 *
 * Tells the app whether the login gate is on and whether this browser is
 * signed in. Public, so the login page can call it.
 */
export default defineEventHandler((event) => {
  if (!isAuthEnabled()) {
    return { enabled: false, authenticated: true, passcodeSet: false }
  }
  let passcodeSet = false
  try {
    passcodeSet = loadPasscodeRecord() !== null
  }
  catch {
    passcodeSet = false
  }
  return {
    enabled: true,
    authenticated: passcodeSet && getRequestSession(event) !== null,
    passcodeSet,
  }
})
