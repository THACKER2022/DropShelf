import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { Collection } from '../src/desktop/collection.ts'
import { fileKind, inspect, isDrivePath, normalizePath, pathKey, refresh } from '../src/desktop/files.ts'

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'dropshelf-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const name = '落日 01.WAV'
  const file = join(dir, name)
  await writeFile(file, 'untouched')
  return { dir, file, name }
}

test('non-absolute and missing input never creates a reference', async t => {
  const { dir } = await fixture(t)
  for (const path of [undefined, 0, {}, '', './test', '../file', join(dir, 'gone')]) {
    assert.equal(await inspect(path), null)
  }
})

test('Windows path filter excludes UNC, device and alternate-stream syntax', () => {
  for (const bad of ['//server/share/a', '//?/C:/a', '//./C:/a', 'C:file', 'D:/a:stream']) {
    assert.equal(isDrivePath(bad), false)
  }
  assert.equal(isDrivePath('D:/files/clip.png'), true)
  assert.equal(isDrivePath('C:\\data\\take.wav'), true)
})

test('classification uses the last extension and has an ordinary file fallback', () => {
  assert.equal(fileKind('Scene.JpG'), 'photo')
  assert.equal(fileKind('cut.MP4'), 'video')
  assert.equal(fileKind('Final.Pdf'), 'pdf')
  assert.equal(fileKind('clip.png.txt'), 'file')
  assert.equal(fileKind('LICENSE'), 'file')
})

test('folder size stays unknown and Unicode names survive removal and undo', async t => {
  const { dir, file, name } = await fixture(t)
  const folder = await inspect(dir)
  const record = await inspect(file)
  assert.equal(folder.item.kind, 'folder')
  assert.equal(folder.item.bytes, null)
  assert.equal(record.item.name, name)
  assert.equal(record.item.kind, 'audio')
  assert.equal(record.item.bytes, 9)
  const shelf = new Collection()
  shelf.add([folder, record])
  shelf.remove([record.item.id, folder.item.id])
  assert.deepEqual(shelf.snapshot().items, [])
  assert.equal(await readFile(file, 'utf8'), 'untouched')
  shelf.undo()
  assert.equal(shelf.snapshot().items[1].name, name)
})

test('a missing item stays removable and recovers when its path returns', async t => {
  const { file } = await fixture(t)
  const record = await inspect(file)
  const moved = file + '.away'
  await rename(file, moved)
  assert.equal(await refresh(record), true)
  assert.equal(record.item.missing, true)
  assert.equal(await refresh(record), false)
  await rename(moved, file)
  assert.equal(await refresh(record), true)
  assert.equal(record.item.missing, undefined)
  assert.equal(record.path, file)
})

test('Windows path keys ignore case while display paths preserve it', () => {
  assert.equal(normalizePath('C:/Dir/Rushes/', 'win32'), 'C:\\Dir\\Rushes')
  assert.equal(normalizePath('C:\\', 'win32'), 'C:\\')
  assert.equal(pathKey('C:\\Dir\\Notes.TXT', 'win32'), 'c:\\dir\\notes.txt')
  assert.equal(normalizePath('/dir/Rushes/', 'posix'), '/dir/Rushes')
  assert.equal(normalizePath('/', 'posix'), '/')
  assert.equal(pathKey('/Dir/Notes.TXT', 'posix'), '/Dir/Notes.TXT')
})

test('zero-byte files report size 0 and refresh invalidates preview on content or mtime change', async t => {
  const { dir } = await fixture(t)
  const emptyPath = join(dir, 'Empty.txt')
  await writeFile(emptyPath, '')
  const empty = await inspect(emptyPath)
  assert.equal(empty.item.bytes, 0)
  assert.equal(await refresh(empty), false)

  empty.item.preview = 'data:image/png;base64,abc'
  await writeFile(emptyPath, 'updated')
  assert.equal(await refresh(empty), true)
  assert.equal(empty.item.bytes, 7)
  assert.equal(empty.item.preview, undefined)

  empty.item.preview = 'data:image/png;base64,def'
  empty.mtimeMs = (empty.mtimeMs ?? 0) - 5000
  assert.equal(await refresh(empty), true)
  assert.equal(empty.item.preview, undefined)

  const folder = await inspect(dir)
  assert.equal(folder.item.bytes, null)
  assert.equal(await refresh(folder), false)
})
