import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { inflateRawSync } from 'node:zlib'
import { crc32, createZipBuffer, zipReferencesToFile } from '../src/desktop/zip.ts'
import { inspect } from '../src/desktop/files.ts'

function readLocalEntries(zip) {
  const entries = []
  let pos = 0
  while (pos + 30 <= zip.length && zip.readUInt32LE(pos) === 0x04034b50) {
    const flags = zip.readUInt16LE(pos + 6)
    const method = zip.readUInt16LE(pos + 8)
    const compSize = zip.readUInt32LE(pos + 18)
    const nameLen = zip.readUInt16LE(pos + 26)
    const extraLen = zip.readUInt16LE(pos + 28)
    const name = zip.subarray(pos + 30, pos + 30 + nameLen).toString('utf8')
    const rawComp = zip.subarray(pos + 30 + nameLen + extraLen, pos + 30 + nameLen + extraLen + compSize)
    const data = method === 8 ? inflateRawSync(rawComp) : rawComp
    entries.push({ name, flags, method, data })
    pos += 30 + nameLen + extraLen + compSize
  }
  return entries
}

test('crc32 matches standard IEEE test vector', () => {
  assert.equal(crc32(Buffer.from('123456789', 'ascii')), 0xcbf43926)
})

test('createZipBuffer encodes UTF-8 filenames and round-trips deflated and empty payloads', () => {
  const buf = createZipBuffer([
    { name: 'Notes.txt', data: Buffer.from('hello world '.repeat(50), 'utf8') },
    { name: '早晨 01.txt', data: Buffer.from('unicode', 'utf8') },
    { name: 'Empty.txt', data: Buffer.alloc(0) }
  ])
  const parsed = readLocalEntries(buf)
  assert.equal(parsed.length, 3)
  assert.equal(parsed[0].name, 'Notes.txt')
  assert.equal(parsed[0].method, 8)
  assert.equal(parsed[0].data.toString('utf8'), 'hello world '.repeat(50))
  assert.equal(parsed[1].name, '早晨 01.txt')
  assert.equal((parsed[1].flags & 0x0800) !== 0, true)
  assert.equal(parsed[1].data.toString('utf8'), 'unicode')
  assert.equal(parsed[2].name, 'Empty.txt')
  assert.equal(parsed[2].data.length, 0)
})

test('zipReferencesToFile bundles folders, disambiguates duplicate names, and honors limits', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'dropshelf-zip-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const a = join(dir, 'A')
  const b = join(dir, 'B')
  const sub = join(a, 'Rushes')
  await mkdir(sub, { recursive: true })
  await mkdir(b, { recursive: true })
  await writeFile(join(a, 'Notes.txt'), 'from A')
  await writeFile(join(b, 'Notes.txt'), 'from B')
  await writeFile(join(sub, 'Inside.txt'), 'clip')

  const refs = [await inspect(join(a, 'Notes.txt')), await inspect(join(b, 'Notes.txt')), await inspect(sub)]
  const out = join(dir, 'bundle.zip')
  const stats = await zipReferencesToFile(refs, out)
  assert.equal(stats.fileCount, 3)
  const parsed = readLocalEntries(await readFile(out))
  assert.deepEqual(parsed.map(e => e.name), ['Notes.txt', 'Notes (2).txt', 'Rushes/Inside.txt'])
  assert.equal(parsed[0].data.toString('utf8'), 'from A')
  assert.equal(parsed[1].data.toString('utf8'), 'from B')

  await assert.rejects(() => zipReferencesToFile(refs, join(dir, 'fail.zip'), { maxBytes: 4 }))
  await assert.rejects(() => zipReferencesToFile(refs, join(dir, 'fail2.zip'), { maxFiles: 2 }))
})
