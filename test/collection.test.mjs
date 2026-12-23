import { test } from 'node:test'
import assert from 'node:assert/strict'
import { capacity, dragGroup, nextFocusId, readableSize, toggle } from '../src/core/shelf.ts'
import { Collection, validGroup } from '../src/desktop/collection.ts'

function reference(id, dir = id) {
  return { path: '/files/' + dir + '/take.wav', item: { id, name: 'take.wav', bytes: 12, kind: 'audio' } }
}

function populated() {
  const shelf = new Collection()
  shelf.add(['a', 'b', 'c'].map(id => reference(id)))
  return shelf
}

const order = shelf => shelf.snapshot().items.map(item => item.id)

test('two same-named files can coexist, a repeated path adds nothing', () => {
  const shelf = new Collection()
  const added = shelf.add([reference('a'), reference('b'), reference('again', 'a')])
  assert.deepEqual(order(shelf), ['a', 'b'])
  assert.equal(added.length, 2)
  assert.deepEqual(shelf.add([reference('retry', 'b')]), [])
})

test('the renderer gets display metadata without a filesystem path', () => {
  const snapshot = populated().snapshot()
  assert.equal(JSON.stringify(snapshot).includes('/files/'), false)
  assert.deepEqual(Object.keys(snapshot.items[0]).sort(), ['bytes', 'id', 'kind', 'name'])
})

test('removal keeps relative order and undo reinstates the exact arrangement once', () => {
  const shelf = populated()
  shelf.remove(['c', 'a'])
  assert.deepEqual(order(shelf), ['b'])
  assert.equal(shelf.snapshot().canUndo, true)
  shelf.undo()
  shelf.undo()
  assert.deepEqual(order(shelf), ['a', 'b', 'c'])
  assert.equal(shelf.snapshot().canUndo, false)
})

test('clear is reversible until a new item arrives', () => {
  const shelf = populated()
  shelf.remove(order(shelf))
  assert.deepEqual(order(shelf), [])
  shelf.undo()
  assert.deepEqual(order(shelf), ['a', 'b', 'c'])
  shelf.remove(['b'])
  shelf.add([reference('d')])
  shelf.undo()
  assert.deepEqual(order(shelf), ['a', 'c', 'd'])
})

test('a duplicate drop leaves undo intact', () => {
  const shelf = populated()
  shelf.remove(['c'])
  shelf.add([reference('copy', 'b')])
  shelf.undo()
  assert.deepEqual(order(shelf), ['a', 'b', 'c'])
})

test('overflow preserves existing references and honors the cap', () => {
  const shelf = populated()
  const batch = Array.from({ length: capacity }, (_, i) => reference(String(i)))
  assert.equal(shelf.add(batch).length, capacity - 3)
  assert.equal(order(shelf).length, capacity)
  assert.deepEqual(order(shelf).slice(0, 3), ['a', 'b', 'c'])
})

test('reject malformed, duplicate or unknown IDs as an entire group', () => {
  const shelf = populated()
  for (const ids of [null, {}, 'a', [], ['a', 'a'], [''], [4], ['x'.repeat(81)],
    Array.from({length: capacity + 1}, (_, i) => String(i))]) {
    assert.equal(validGroup(ids), false)
    shelf.remove(ids)
  }
  shelf.remove(['a', 'not-an-id'])
  assert.deepEqual(shelf.resolve(['a', 'stale']), [])
  assert.deepEqual(shelf.resolve(['a', 'b', 'c']).map(ref => ref.item.id), ['a', 'b', 'c'])
  assert.deepEqual(order(shelf), ['a', 'b', 'c'])
})

test('drag selection follows shelf order, grabbing outside it drags one', () => {
  const shelf = populated()
  const rows = shelf.snapshot().items
  assert.deepEqual(dragGroup(rows, ['c', 'a'], 'a'), ['a', 'c'])
  assert.deepEqual(dragGroup(rows, ['c', 'a'], 'b'), ['b'])
  assert.deepEqual(dragGroup(rows, [], 'c'), ['c'])
  assert.deepEqual(order(shelf), ['a', 'b', 'c'])
})

test('selection toggle is reversible without changing the prior value', () => {
  const initial = ['a']
  const next = toggle(initial, 'c')
  assert.deepEqual(next, ['a', 'c'])
  assert.deepEqual(toggle(next, 'c'), initial)
  assert.deepEqual(initial, ['a'])
})

test('sizes use decimal units and tolerate empty files', () => {
  assert.equal(readableSize(0), '0 B')
  assert.equal(readableSize(1200), '1.2 KB')
  assert.equal(readableSize(20_000_000_000), '20 GB')
})

test('Windows deduplication folds case and trailing separators while keeping original case', () => {
  const shelf = new Collection('win32')
  const first = { path: 'C:\\Dir\\Notes.txt', item: { id: 'a', name: 'Notes.txt', bytes: 10, kind: 'file' } }
  const lower = { path: 'c:\\dir\\notes.txt', item: { id: 'b', name: 'notes.txt', bytes: 10, kind: 'file' } }
  const folder = { path: 'C:\\Dir\\Rushes\\', item: { id: 'c', name: 'Rushes', bytes: null, kind: 'folder' } }
  const folderNoSlash = { path: 'c:\\dir\\rushes', item: { id: 'd', name: 'rushes', bytes: null, kind: 'folder' } }
  const report = shelf.addReport([first, lower, folder, folderNoSlash])
  assert.equal(report.added.length, 2)
  assert.equal(report.duplicates, 2)
  assert.equal(report.overflow, 0)
  assert.equal(shelf.entries[0].path, 'C:\\Dir\\Notes.txt')
  assert.equal(shelf.entries[1].path, 'C:\\Dir\\Rushes\\')
})

test('addReport distinguishes duplicates from overflow at capacity', () => {
  const shelf = new Collection('posix')
  const initial = Array.from({ length: capacity - 1 }, (_, i) => reference(String(i)))
  shelf.add(initial)
  const nearFull = shelf.addReport([reference('dup', '0'), reference('last')])
  assert.equal(nearFull.added.length, 1)
  assert.equal(nearFull.duplicates, 1)
  assert.equal(nearFull.overflow, 0)
  const full = shelf.addReport([reference('extra')])
  assert.equal(full.added.length, 0)
  assert.equal(full.duplicates, 0)
  assert.equal(full.overflow, 1)
})

test('snapshot items are cloned so caller mutations cannot corrupt internal state', () => {
  const shelf = populated()
  const snap = shelf.snapshot()
  snap.items[0].name = 'mutated.wav'
  assert.equal(shelf.snapshot().items[0].name, 'take.wav')
})

test('nextFocusId recovers focus to a surviving neighbor after removal', () => {
  assert.equal(nextFocusId(['a', 'b', 'c'], ['a', 'c'], 'b'), 'c')
  assert.equal(nextFocusId(['a', 'b', 'c'], ['a', 'b'], 'c'), 'b')
  assert.equal(nextFocusId(['a', 'b', 'c', 'd'], ['a', 'd'], 'b'), 'd')
  assert.equal(nextFocusId(['a', 'b'], [], 'a'), null)
  assert.equal(nextFocusId(['a', 'b'], ['a', 'b'], 'a'), 'a')
  assert.equal(nextFocusId(['a', 'b'], ['a', 'b'], null), null)
})
