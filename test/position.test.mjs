import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nearPointer, shelfSize } from '../src/core/position.ts'

const frame = { width: 440, height: 210 }
const area = { x: 0, y: 0, width: 1600, height: 900 }

test('opens centered below the pointer when space permits', () => {
  assert.deepEqual(nearPointer({ x: 560, y: 180 }, area, frame), { x: 340, y: 198 })
})

test('flips up at the taskbar and keeps the right corner reachable', () => {
  assert.deepEqual(nearPointer({ x: 1598, y: 899 }, area, frame), { x: 1148, y: 671 })
})

test('respects negative monitor origins and reserved screen edges', () => {
  const work = { x: -1920, y: -240, width: 1872, height: 1020 }
  for (const x of [-1920, -1720, -600, -2]) {
    for (const y of [-240, -160, 400, 740, 813]) {
      const pos = nearPointer({ x, y }, work, frame)
      assert.ok(pos.x >= work.x + 12 && pos.x + frame.width <= work.x + work.width - 12)
      assert.ok(pos.y >= work.y + 12 && pos.y + frame.height <= work.y + work.height - 12)
    }
  }
})

test('exports constant shelfSize and clamps inside top/left/right taskbar insets and tight areas', () => {
  assert.deepEqual(shelfSize, { width: 440, height: 210 })
  const topLeftTaskbar = { x: 48, y: 40, width: 1200, height: 700 }
  assert.deepEqual(nearPointer({ x: 50, y: 42 }, topLeftTaskbar, shelfSize), { x: 60, y: 60 })
  const rightTaskbar = { x: 0, y: 0, width: 1200, height: 720 }
  assert.deepEqual(nearPointer({ x: 1190, y: 300 }, rightTaskbar, shelfSize), { x: 748, y: 318 })
  const tight = { x: 10, y: 20, width: 444, height: 214 }
  const pos = nearPointer({ x: 200, y: 200 }, tight, shelfSize)
  assert.ok(pos.x >= tight.x + 2 && pos.x + shelfSize.width <= tight.x + tight.width - 2)
  assert.ok(pos.y >= tight.y + 2 && pos.y + shelfSize.height <= tight.y + tight.height - 2)
})
