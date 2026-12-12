/**
 * Passcode hashing and storage for the optional login gate.
 *
 * The passcode is never stored. We keep a scrypt hash with a random salt in
 * `auth.json` next to the database, readable only by the server's user. Each
 * time the passcode is set it gets a new `id`; sessions record the id they were
 * created under, so setting a new passcode signs every device out.
 *
 * No Nitro auto-imports here: `scripts/set-passcode.ts` imports this directly.
 */
import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { z } from 'zod'

export const MIN_PASSCODE_LENGTH = 8
export const MAX_PASSCODE_LENGTH = 1024

/** scrypt cost parameters (N = 2^15). ~50ms on a Raspberry Pi 5. */
const SCRYPT_PARAMS = { N: 32768, r: 8, p: 1 } as const
const KEY_LENGTH = 64
// scrypt needs 128 * N * r bytes (32 MiB here); Node's default cap is 32 MiB.
const SCRYPT_MAXMEM = 64 * 1024 * 1024

const passcodeRecordSchema = z.object({
  version: z.literal(1),
  id: z.string().uuid(),
  algorithm: z.literal('scrypt'),
  N: z.number().int().positive(),
  r: z.number().int().positive(),
  p: z.number().int().positive(),
  salt: z.string().min(1),
  hash: z.string().min(1),
  createdAt: z.number().int(),
})

export type PasscodeRecord = z.infer<typeof passcodeRecordSchema>

function deriveKey(passcode: string, salt: Buffer, params: { N: number, r: number, p: number }): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(passcode.normalize('NFKC'), salt, KEY_LENGTH, { ...params, maxmem: SCRYPT_MAXMEM }, (err, key) => {
      if (err) reject(err)
      else resolve(key)
    })
  })
}

/** Returns an error message if the passcode is unacceptable, otherwise null. */
export function validatePasscode(passcode: string): string | null {
  if (passcode.length < MIN_PASSCODE_LENGTH) {
    return `Passcode must be at least ${MIN_PASSCODE_LENGTH} characters.`
  }
  if (passcode.length > MAX_PASSCODE_LENGTH) {
    return `Passcode must be at most ${MAX_PASSCODE_LENGTH} characters.`
  }
  return null
}

/** Hashes a new passcode into a record ready to store. */
export async function hashPasscode(passcode: string): Promise<PasscodeRecord> {
  const problem = validatePasscode(passcode)
  if (problem) throw new Error(problem)

  const salt = randomBytes(16)
  const key = await deriveKey(passcode, salt, SCRYPT_PARAMS)
  return {
    version: 1,
    id: randomUUID(),
    algorithm: 'scrypt',
    ...SCRYPT_PARAMS,
    salt: salt.toString('base64'),
    hash: key.toString('base64'),
    createdAt: Date.now(),
  }
}

/** Checks a passcode against a stored record in constant time. */
export async function verifyPasscode(passcode: string, record: PasscodeRecord): Promise<boolean> {
  if (passcode.length === 0 || passcode.length > MAX_PASSCODE_LENGTH) return false
  const expected = Buffer.from(record.hash, 'base64')
  const actual = await deriveKey(passcode, Buffer.from(record.salt, 'base64'), record)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

/** Location of the passcode file inside a data directory. */
export function passcodeFilePath(dataDir: string): string {
  return join(dataDir, 'auth.json')
}

/**
 * Reads the stored passcode record. Returns null when no passcode has been set.
 * Throws if the file exists but is unreadable or malformed, so a corrupted file
 * fails closed instead of silently disabling the login.
 */
export function readPasscodeRecord(file: string): PasscodeRecord | null {
  if (!existsSync(file)) return null
  return passcodeRecordSchema.parse(JSON.parse(readFileSync(file, 'utf8')))
}

/** Atomically writes the passcode record with owner-only permissions (0600). */
export function writePasscodeRecord(file: string, record: PasscodeRecord): void {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(record, null, 2), { mode: 0o600 })
  chmodSync(tmp, 0o600)
  renameSync(tmp, file)
}
