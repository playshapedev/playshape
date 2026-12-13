/**
 * Sets the passcode for the login gate (PLAYSHAPE_AUTH=1).
 *
 *   pnpm set-passcode                 # prompts twice, input hidden
 *   pnpm set-passcode --data-dir DIR  # explicit data directory
 *
 * The data directory is, in order: --data-dir, the folder of
 * $PLAYSHAPE_DB_PATH, $PLAYSHAPE_USER_DATA, PLAYSHAPE_USER_DATA from
 * ~/.config/playshape/server.env (written by scripts/phone-server/install.sh),
 * then the dev default ./data. It is printed, and you confirm, before anything
 * is written.
 *
 * Setting a passcode signs every device out. Only a scrypt hash is stored, in
 * <data dir>/auth.json with permissions 0600.
 */
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { Writable } from 'node:stream'
import { hashPasscode, passcodeFilePath, validatePasscode, writePasscodeRecord } from '../server/utils/auth/passcode'

function argValue(name: string): string | undefined {
  const i = process.argv.indexOf(name)
  return i >= 0 ? process.argv[i + 1] : undefined
}

function serviceEnvDataDir(): string | undefined {
  const file = join(homedir(), '.config', 'playshape', 'server.env')
  if (!existsSync(file)) return undefined
  const line = readFileSync(file, 'utf8').split('\n').find(l => l.startsWith('PLAYSHAPE_USER_DATA='))
  return line?.slice('PLAYSHAPE_USER_DATA='.length).trim().replace(/^["']|["']$/g, '') || undefined
}

function resolveDataDir(): string {
  return resolve(
    argValue('--data-dir')
    || (process.env.PLAYSHAPE_DB_PATH && dirname(process.env.PLAYSHAPE_DB_PATH))
    || process.env.PLAYSHAPE_USER_DATA
    || serviceEnvDataDir()
    || join(process.cwd(), 'data'),
  )
}

function promptVisible(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  return new Promise(resolvePromise => rl.question(question, (answer) => {
    rl.close()
    resolvePromise(answer)
  }))
}

/** Reads a line from the terminal without echoing it. */
function promptHidden(question: string): Promise<string> {
  let muted = false
  const output = new Writable({
    write(chunk, _encoding, callback) {
      if (!muted) process.stdout.write(chunk)
      callback()
    },
  })
  const rl = createInterface({ input: process.stdin, output, terminal: true })
  return new Promise((resolvePromise) => {
    rl.question(question, (answer) => {
      rl.close()
      process.stdout.write('\n')
      resolvePromise(answer)
    })
    muted = true
  })
}

async function main() {
  if (!process.stdin.isTTY) {
    console.error('Run this in a terminal: the passcode is read from the keyboard, not from a pipe.')
    process.exit(1)
  }

  const dataDir = resolveDataDir()
  const file = passcodeFilePath(dataDir)
  console.log(`This sets the Playshape passcode in:\n  ${file}`)
  const answer = await promptVisible('Continue? [y/N] ')
  if (!/^y(es)?$/i.test(answer.trim())) {
    console.log('Nothing was changed. Use --data-dir to choose another folder.')
    process.exit(1)
  }

  const first = await promptHidden('New passcode: ')
  const problem = validatePasscode(first)
  if (problem) {
    console.error(problem)
    process.exit(1)
  }
  const second = await promptHidden('Repeat passcode: ')
  if (first !== second) {
    console.error('The passcodes did not match. Nothing was changed.')
    process.exit(1)
  }

  writePasscodeRecord(file, await hashPasscode(first))
  console.log('Passcode saved. Every device that was signed in will need to sign in again.')
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
