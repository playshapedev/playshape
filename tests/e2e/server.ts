/**
 * Starts everything the phone smoke test needs, as Playwright's webServer:
 *
 * - the mock OpenAI-compatible model (tests/e2e/mockLlm.ts)
 * - the production build (.output) with the login gate on, a throwaway data
 *   directory and a known passcode, listening on 127.0.0.1 only
 *
 * Run `pnpm build` first.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hashPasscode, passcodeFilePath, writePasscodeRecord } from '../../server/utils/auth/passcode'
import { startMockLlm } from './mockLlm'
import { E2E_PASSCODE, E2E_PORT, MOCK_LLM_PORT } from './constants'

async function main() {
  const root = process.cwd()
  const entry = join(root, '.output', 'server', 'index.mjs')
  if (!existsSync(entry)) {
    console.error('No production build found. Run `pnpm build` before `pnpm test:e2e`.')
    process.exit(1)
  }

  const dataDir = mkdtempSync(join(tmpdir(), 'playshape-e2e-'))
  writePasscodeRecord(passcodeFilePath(dataDir), await hashPasscode(E2E_PASSCODE))

  const mock = await startMockLlm(MOCK_LLM_PORT)

  const app = spawn(process.execPath, [entry], {
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PLAYSHAPE_AUTH: '1',
      PLAYSHAPE_USER_DATA: dataDir,
      PLAYSHAPE_MIGRATIONS_PATH: join(root, 'server', 'database', 'migrations'),
      PLAYSHAPE_DEFAULTS_PATH: join(root, 'server', 'database', 'defaults'),
      NITRO_HOST: '127.0.0.1',
      NITRO_PORT: String(E2E_PORT),
    },
  })

  const stop = () => {
    app.kill('SIGTERM')
    mock.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
  process.on('SIGTERM', () => { stop(); process.exit(0) })
  process.on('SIGINT', () => { stop(); process.exit(0) })
  app.on('exit', (code) => {
    mock.close()
    rmSync(dataDir, { recursive: true, force: true })
    process.exit(code ?? 1)
  })
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
