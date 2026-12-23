import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { inspect } from '../src/desktop/files.ts'
import { readItemPeek } from '../src/desktop/preview.ts'

test('readItemPeek reads truncated text excerpt, detects binary, lists folder non-recursively, and handles missing', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'dropshelf-peek-'))
  t.after(() => rm(dir, { recursive: true, force: true }))

  const textPath = join(dir, 'long.txt')
  await writeFile(textPath, 'A'.repeat(5000), 'utf8')
  const textRef = await inspect(textPath)
  const textPeek = await readItemPeek(textRef)
  assert.equal(textPeek.textExcerpt?.length, 4096)
  assert.equal(textPeek.textTruncated, true)
  assert.equal(textPeek.ext, 'TXT')
  assert.equal(textPeek.lineCount, 1)
  assert.equal(textPeek.parentName.includes('\\'), false)
  assert.ok(textPeek.modifiedAt)

  const multiPath = join(dir, 'notes.md')
  await writeFile(multiPath, 'line 1\nline 2\nline 3', 'utf8')
  const multiPeek = await readItemPeek(await inspect(multiPath))
  assert.equal(multiPeek.ext, 'MD')
  assert.equal(multiPeek.lineCount, 3)
  assert.equal(multiPeek.textTruncated, false)

  const binPath = join(dir, 'fake.txt')
  await writeFile(binPath, Buffer.from([65, 0, 66]))
  const binPeek = await readItemPeek(await inspect(binPath))
  assert.equal(binPeek.binary, true)
  assert.equal(binPeek.textExcerpt, undefined)

  const sub = join(dir, 'Folder')
  const nested = join(sub, 'Nested')
  await mkdir(nested, { recursive: true })
  await writeFile(join(sub, 'alpha.txt'), 'a')
  await writeFile(join(nested, 'deep.txt'), 'd')
  const dirPeek = await readItemPeek(await inspect(sub))
  assert.equal(dirPeek.childCount, 2)
  assert.deepEqual(dirPeek.childNames, ['alpha.txt', 'Nested'])

  await rm(textPath)
  const missPeek = await readItemPeek(textRef)
  assert.equal(missPeek.missing, true)
})
