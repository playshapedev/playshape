import { checkServerBinding } from '../utils/auth/config'

/**
 * Stops a production server from starting if it would be reachable from other
 * machines without the login gate (see checkServerBinding).
 */
export default defineNitroPlugin(() => {
  const problem = checkServerBinding(process.env, !!import.meta.dev)
  if (problem) {
    console.error(`[security] ${problem}`)
    process.exit(1)
  }
})
