/**
 * Starts everything the phone smoke test needs, as Playwright's webServer:
 *
 * - the mock OpenAI-compatible model (tests/e2e/mockLlm.ts), unless E2E_MOCK=0
 * - the production build (.output) with a throwaway data directory, listening
 *   on 127.0.0.1 only: with the login gate on and a known passcode, or with
 *   E2E_GATE=off, without it (like the desktop app). E2E_PORT sets the port.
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

const gateOn = process.env.E2E_GATE !== 'off'
const port = Number(process.env.E2E_PORT || E2E_PORT)
const withMock = process.env.E2E_MOCK !== '0'

async function main() {
  const root = process.cwd()
  const entry = join(root, '.output', 'server', 'index.mjs')
  if (!existsSync(entry)) {
    console.error('No production build found. Run `pnpm build` before `pnpm test:e2e`.')
    process.exit(1)
  }

  const dataDir = mkdtempSync(join(tmpdir(), 'playshape-e2e-'))
  writePasscodeRecord(passcodeFilePath(dataDir), await hashPasscode(E2E_PASSCODE))

  const mock = withMock ? await startMockLlm(MOCK_LLM_PORT) : null

  const app = spawn(process.execPath, [entry], {
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PLAYSHAPE_AUTH: gateOn ? '1' : '',
      PLAYSHAPE_USER_DATA: dataDir,
      PLAYSHAPE_MIGRATIONS_PATH: join(root, 'server', 'database', 'migrations'),
      PLAYSHAPE_DEFAULTS_PATH: join(root, 'server', 'database', 'defaults'),
      NITRO_HOST: '127.0.0.1',
      NITRO_PORT: String(port),
    },
  })

  const stop = () => {
    app.kill('SIGTERM')
    mock?.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
  process.on('SIGTERM', () => { stop(); process.exit(0) })
  process.on('SIGINT', () => { stop(); process.exit(0) })
  app.on('exit', (code) => {
    mock?.close()
    rmSync(dataDir, { recursive: true, force: true })
    process.exit(code ?? 1)
  })
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
