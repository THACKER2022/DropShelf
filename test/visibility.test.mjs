import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dismissDurationMs } from '../src/core/shelf.ts'
import { VisibilityController } from '../src/core/visibility.ts'

function createHarness(reduce = false) {
  let visible = false
  let nextId = 1
  const timers = new Map()
  const log = []
  const ctrl = new VisibilityController({
    isVisible: () => visible,
    showNow: () => { visible = true; log.push('showNow') },
    focusNow: () => { log.push('focusNow') },
    hideNow: () => { visible = false; log.push('hideNow') },
    emit: event => { log.push(`emit:${event}`) },
    reduceMotion: () => reduce,
    setTimer: (fn, ms) => {
      const id = nextId++
      timers.set(id, { fn, ms })
      return id
    },
    clearTimer: id => { timers.delete(id) }
  })
  return {
    ctrl,
    log,
    timers,
    get visible() { return visible },
    flush() {
      for (const [id, entry] of [...timers.entries()]) {
        timers.delete(id)
        entry.fn()
      }
    }
  }
}

test('first show emits mount, subsequent show from hidden emits show', () => {
  const h = createHarness()
  h.ctrl.show()
  assert.deepEqual(h.log, ['showNow', 'focusNow', 'emit:mount'])
  h.ctrl.hide()
  h.flush()
  h.log.length = 0
  h.ctrl.show()
  assert.deepEqual(h.log, ['showNow', 'focusNow', 'emit:show'])
})

test('hide emits hide and waits dismissDurationMs before hiding', () => {
  const h = createHarness()
  h.ctrl.show()
  h.log.length = 0
  h.ctrl.hide()
  assert.equal(h.ctrl.isHiding, true)
  assert.equal(h.visible, true)
  assert.deepEqual(h.log, ['emit:hide'])
  assert.equal(h.timers.size, 1)
  assert.equal([...h.timers.values()][0].ms, dismissDurationMs)
  h.flush()
  assert.equal(h.ctrl.isHiding, false)
  assert.equal(h.visible, false)
  assert.deepEqual(h.log, ['emit:hide', 'hideNow'])
})

test('duplicate hide during exit does not emit twice or reset timer', () => {
  const h = createHarness()
  h.ctrl.show()
  h.log.length = 0
  h.ctrl.hide()
  const [firstId] = h.timers.keys()
  h.ctrl.hide()
  assert.deepEqual(h.log, ['emit:hide'])
  assert.equal(h.timers.size, 1)
  assert.equal([...h.timers.keys()][0], firstId)
})

test('fast show or toggle mid-exit cancels pending hide without calling showNow or hideNow', () => {
  const h = createHarness()
  h.ctrl.show()
  h.ctrl.hide()
  h.log.length = 0
  h.ctrl.toggle()
  assert.equal(h.ctrl.isHiding, false)
  assert.equal(h.timers.size, 0)
  assert.equal(h.visible, true)
  assert.deepEqual(h.log, ['focusNow', 'emit:show'])
  h.flush()
  assert.equal(h.visible, true)

  h.ctrl.hide()
  h.log.length = 0
  h.ctrl.show()
  assert.equal(h.ctrl.isHiding, false)
  assert.equal(h.timers.size, 0)
  assert.deepEqual(h.log, ['focusNow', 'emit:show'])
})

test('cancelHide mid-exit reverses back to shown', () => {
  const h = createHarness()
  h.ctrl.show()
  h.ctrl.hide()
  h.log.length = 0
  h.ctrl.cancelHide()
  assert.equal(h.ctrl.isHiding, false)
  assert.equal(h.timers.size, 0)
  assert.deepEqual(h.log, ['focusNow', 'emit:show'])
})

test('reduced motion hides synchronously with zero timer and no hide animation event', () => {
  const h = createHarness(true)
  h.ctrl.show()
  h.log.length = 0
  h.ctrl.hide()
  assert.equal(h.ctrl.isHiding, false)
  assert.equal(h.timers.size, 0)
  assert.equal(h.visible, false)
  assert.deepEqual(h.log, ['hideNow'])
})

test('dispose cancels pending hide timer cleanly', () => {
  const h = createHarness()
  h.ctrl.show()
  h.ctrl.hide()
  assert.equal(h.timers.size, 1)
  h.ctrl.dispose()
  assert.equal(h.ctrl.isHiding, false)
  assert.equal(h.timers.size, 0)
  h.flush()
  assert.equal(h.visible, true)
})
