import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeNameHints, selectRange } from '../src/core/shelf.ts'
import { maxShelves, Workspace } from '../src/core/workspace.ts'

function ref(id, name, kind = 'file', bytes = 100) {
  return { path: `/${id}/${name}`, item: { id, name, kind, bytes } }
}

test('workspace creates, switches, renames, caps at maxShelves, and keeps last shelf', () => {
  const ws = new Workspace('posix')
  assert.equal(ws.tabs().length, 1)
  assert.equal(ws.removeShelf('main'), false)

  const second = ws.create('Audio')
  assert.ok(second)
  assert.equal(ws.activeId, second.id)
  assert.equal(ws.rename(second.id, 'Takes'), true)
  assert.equal(ws.rename(second.id, '   '), false)
  assert.equal(ws.tabs().find(tab => tab.id === second.id)?.name, 'Takes')

  ws.create('Stills')
  ws.create('Docs')
  assert.equal(ws.create('Overflow'), null)
  assert.equal(ws.tabs().length, maxShelves)

  assert.equal(ws.switchTo('main'), true)
  assert.equal(ws.activeId, 'main')
  assert.equal(ws.removeShelf(second.id), true)
  assert.equal(ws.tabs().length, maxShelves - 1)
})

test('each shelf maintains its own items and undo history', () => {
  const ws = new Workspace('posix')
  ws.active.collection.add([ref('a', 'Alpha.txt')])
  const second = ws.create('Edit')
  ws.active.collection.add([ref('b', 'Beta.wav', 'audio', 200)])
  ws.active.collection.remove(['b'])
  ws.switchTo('main')
  assert.equal(ws.active.collection.snapshot().canUndo, false)
  assert.deepEqual(ws.active.collection.snapshot().items.map(i => i.id), ['a'])
  ws.switchTo(second.id)
  ws.active.collection.undo()
  assert.deepEqual(ws.active.collection.snapshot().items.map(i => i.id), ['b'])
})

test('sortActive supports name, type, and size while keeping undo reversible', () => {
  const ws = new Workspace('posix')
  ws.active.collection.add([
    ref('1', 'notes.txt', 'file', 10),
    ref('2', 'Rushes', 'folder', null),
    ref('3', 'clip.mp4', 'video', 500),
    ref('4', 'alpha.jpg', 'photo', 200)
  ])
  assert.equal(ws.sortActive('name'), true)
  assert.deepEqual(ws.active.collection.snapshot().items.map(i => i.name), [
    'alpha.jpg', 'clip.mp4', 'notes.txt', 'Rushes'
  ])
  ws.active.collection.undo()
  assert.deepEqual(ws.active.collection.snapshot().items.map(i => i.id), ['1', '2', '3', '4'])

  assert.equal(ws.sortActive('type'), true)
  assert.deepEqual(ws.active.collection.snapshot().items.map(i => i.kind), [
    'folder', 'photo', 'video', 'file'
  ])
  assert.equal(ws.sortActive('size'), true)
  assert.deepEqual(ws.active.collection.snapshot().items.map(i => i.bytes), [
    500, 200, 10, null
  ])
})

test('selectRange handles forward, reverse, and missing anchor selections', () => {
  const items = [ref('a', 'a'), ref('b', 'b'), ref('c', 'c'), ref('d', 'd')].map(r => r.item)
  assert.deepEqual(selectRange(items, 'b', 'd'), ['b', 'c', 'd'])
  assert.deepEqual(selectRange(items, 'd', 'b'), ['b', 'c', 'd'])
  assert.deepEqual(selectRange(items, null, 'c'), ['c'])
  assert.deepEqual(selectRange(items, 'missing', 'c'), ['c'])
})

function sampleWorkspace() {
  const ws = new Workspace('posix')
  ws.active.collection.add([
    { path: '/A/Notes.txt', item: { id: 'a', name: 'Notes.txt', kind: 'file', bytes: 10 } },
    { path: '/B/Notes.txt', item: { id: 'b', name: 'Notes.txt', kind: 'file', bytes: 20 } },
    { path: '/C/Clip.mp4', item: { id: 'c', name: 'Clip.mp4', kind: 'video', bytes: 30 } }
  ])
  return ws
}

test('only repeated filenames get parent folder labels', () => {
  const ws = sampleWorkspace()
  const hints = computeNameHints(ws.active.collection.entries)
  assert.equal(hints.get('a'), 'A')
  assert.equal(hints.get('b'), 'B')
  assert.equal(hints.get('c'), undefined)
})

test('undo and redo restore the order before and after a move', () => {
  const ws = sampleWorkspace()
  assert.equal(ws.moveActiveItem('b', -1), true)
  assert.deepEqual(ws.active.collection.snapshot().items.map(i => i.id), ['b', 'a', 'c'])
  ws.active.collection.remove(['c'])
  assert.equal(ws.active.collection.canRedo, false)
  ws.active.collection.undo()
  assert.equal(ws.active.collection.canRedo, true)
  assert.deepEqual(ws.active.collection.snapshot().items.map(i => i.id), ['b', 'a', 'c'])
  ws.active.collection.undo()
  assert.deepEqual(ws.active.collection.snapshot().items.map(i => i.id), ['a', 'b', 'c'])
  ws.active.collection.redo()
  assert.deepEqual(ws.active.collection.snapshot().items.map(i => i.id), ['b', 'a', 'c'])
})

test('moving a file to another shelf preserves the order of the remaining files', () => {
  const ws = sampleWorkspace()
  ws.moveActiveItem('b', -1)
  const dest = ws.create('Export')
  ws.switchTo('main')
  const result = ws.moveToShelf(['c'], dest.id)
  assert.equal(result.moved, 1)
  assert.equal(result.targetName, 'Export')
  assert.deepEqual(ws.active.collection.snapshot().items.map(i => i.id), ['b', 'a'])
  ws.switchTo(dest.id)
  assert.deepEqual(ws.active.collection.snapshot().items.map(i => i.id), ['c'])
})
