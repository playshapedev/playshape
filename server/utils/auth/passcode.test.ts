import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  MAX_PASSCODE_LENGTH,
  MIN_PASSCODE_LENGTH,
  hashPasscode,
  passcodeFilePath,
  readPasscodeRecord,
  validatePasscode,
  verifyPasscode,
  writePasscodeRecord,
} from './passcode'

describe('validatePasscode', () => {
  it('rejects passcodes shorter than the minimum', () => {
    expect(validatePasscode('a'.repeat(MIN_PASSCODE_LENGTH - 1))).toMatch(/at least 8/)
  })

  it('rejects passcodes longer than the maximum', () => {
    expect(validatePasscode('a'.repeat(MAX_PASSCODE_LENGTH + 1))).toMatch(/at most/)
  })

  it('accepts a passcode of exactly the minimum length', () => {
    expect(validatePasscode('a'.repeat(MIN_PASSCODE_LENGTH))).toBeNull()
  })
})

describe('hashPasscode / verifyPasscode', () => {
  it('stores a scrypt hash and salt, never the passcode', async () => {
    const record = await hashPasscode('correct horse')
    expect(record.algorithm).toBe('scrypt')
    expect(JSON.stringify(record)).not.toContain('correct horse')
    expect(Buffer.from(record.salt, 'base64')).toHaveLength(16)
    expect(Buffer.from(record.hash, 'base64')).toHaveLength(64)
  })

  it('uses a fresh salt and id each time', async () => {
    const a = await hashPasscode('correct horse')
    const b = await hashPasscode('correct horse')
    expect(a.salt).not.toBe(b.salt)
    expect(a.hash).not.toBe(b.hash)
    expect(a.id).not.toBe(b.id)
  })

  it('verifies the right passcode and rejects wrong ones', async () => {
    const record = await hashPasscode('correct horse')
    expect(await verifyPasscode('correct horse', record)).toBe(true)
    expect(await verifyPasscode('correct horsE', record)).toBe(false)
    expect(await verifyPasscode('', record)).toBe(false)
    expect(await verifyPasscode('x'.repeat(MAX_PASSCODE_LENGTH + 1), record)).toBe(false)
  })

  it('refuses to hash a passcode that is too short', async () => {
    await expect(hashPasscode('short')).rejects.toThrow(/at least/)
  })

  it('rejects a record whose hash length does not match', async () => {
    const record = await hashPasscode('correct horse')
    expect(await verifyPasscode('correct horse', { ...record, hash: Buffer.alloc(8).toString('base64') })).toBe(false)
  })
})

describe('passcode file', () => {
  let dir: string | undefined
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true })
    dir = undefined
  })

  it('returns null when no passcode has been set', () => {
    dir = mkdtempSync(join(tmpdir(), 'playshape-passcode-'))
    expect(readPasscodeRecord(passcodeFilePath(dir))).toBeNull()
  })

  it('round-trips a record and writes it owner-only (0600)', async () => {
    dir = mkdtempSync(join(tmpdir(), 'playshape-passcode-'))
    const file = passcodeFilePath(join(dir, 'nested'))
    const record = await hashPasscode('correct horse')
    writePasscodeRecord(file, record)
    expect(readPasscodeRecord(file)).toEqual(record)
    expect(statSync(file).mode & 0o777).toBe(0o600)
    expect(readFileSync(file, 'utf8')).not.toContain('correct horse')
  })

  it('throws on a malformed file instead of treating it as unset', () => {
    dir = mkdtempSync(join(tmpdir(), 'playshape-passcode-'))
    const file = passcodeFilePath(dir)
    writeFileSync(file, '{"version":1}')
    expect(() => readPasscodeRecord(file)).toThrow()
  })
})
