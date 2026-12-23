import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stampCountBadge } from '../src/desktop/dragicon.ts'

test('stampCountBadge leaves count <= 1 untouched and stamps badge pixels without mutating source', () => {
  const w = 48
  const h = 48
  const src = Buffer.alloc(w * h * 4, 0)
  const single = stampCountBadge(src, w, h, 1, false)
  assert.deepEqual(single, src)

  const two = stampCountBadge(src, w, h, 2, false)
  assert.equal(two.length, src.length)
  assert.equal(src.every(byte => byte === 0), true)

  let changedTopRight = 0
  for (let y = 0; y < 20; y++) {
    for (let x = 28; x < w; x++) {
      if (two[(y * w + x) * 4 + 3] === 255) changedTopRight++
    }
  }
  assert.ok(changedTopRight > 40)

  const sixtyFour = stampCountBadge(src, w, h, 64, true)
  assert.equal(sixtyFour.length, src.length)
  assert.notDeepEqual(sixtyFour, two)
})
