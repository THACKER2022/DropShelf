import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  defaultPreferences, densityMetrics, frameSizeFor, maxShelfWidth, minShelfWidth,
  rowsForHeight, sanitizePreferences, widthForSlots
} from '../src/core/preferences.ts'

test('sanitizePreferences returns exact defaults for missing or corrupt input', () => {
  assert.deepEqual(defaultPreferences.rows, 2)
  assert.deepEqual(defaultPreferences.scale, 1.15)
  assert.deepEqual(defaultPreferences.width, 506)
  assert.equal(defaultPreferences.skin, 'studio')
  assert.deepEqual(sanitizePreferences(null), defaultPreferences)
  assert.deepEqual(sanitizePreferences('bad'), defaultPreferences)
  assert.deepEqual(sanitizePreferences({
    skin: 'neon-vapor',
    theme: 'neon',
    accent: 'purple',
    scale: Number.NaN,
    width: 'wide',
    rows: 9,
    density: 'tiny',
    corners: 'pill',
    idleOpacity: 0.3,
    alwaysOnTop: 1,
    openPosition: 'diagonal',
    autoHideOnBlur: 'yes',
    doubleClickAction: 'delete',
    afterDrag: 'explode',
    confirmClear: 'yes',
    motion: 'bouncy',
    showSizes: null,
    showThumbnails: {},
    showHints: 'yes',
    showBadges: 1,
    sortBy: 'random',
    idleClearMinutes: 99,
    shortcut: 'Space',
    lastPosition: { x: 'a', y: 20 },
    extra: 'ignored'
  }), defaultPreferences)
})

test('sanitizePreferences clamps scale and width and preserves valid extended preferences', () => {
  const clean = sanitizePreferences({
    skin: 'frosted',
    theme: 'light',
    accent: 'violet',
    scale: 2.5,
    width: 1200,
    rows: 3,
    density: 'compact',
    corners: 'sharp',
    idleOpacity: 0.7,
    alwaysOnTop: false,
    openPosition: 'edge-right',
    autoHideOnBlur: true,
    doubleClickAction: 'reveal',
    afterDrag: 'deselect',
    confirmClear: true,
    motion: 'subtle',
    showSizes: false,
    showThumbnails: false,
    showHints: false,
    showBadges: false,
    sortBy: 'size',
    idleClearMinutes: 60,
    shortcut: 'Control+Shift+S',
    lastPosition: { x: -120.4, y: 42.6 }
  })
  assert.equal(clean.skin, 'frosted')
  assert.equal(clean.theme, 'light')
  assert.equal(clean.accent, 'violet')
  assert.equal(clean.scale, 1.35)
  assert.equal(clean.width, maxShelfWidth)
  assert.equal(clean.rows, 3)
  assert.equal(clean.density, 'compact')
  assert.equal(clean.corners, 'sharp')
  assert.equal(clean.idleOpacity, 0.7)
  assert.equal(clean.alwaysOnTop, false)
  assert.equal(clean.openPosition, 'edge-right')
  assert.equal(clean.autoHideOnBlur, true)
  assert.equal(clean.doubleClickAction, 'reveal')
  assert.equal(clean.afterDrag, 'deselect')
  assert.equal(clean.confirmClear, true)
  assert.equal(clean.motion, 'subtle')
  assert.equal(clean.showSizes, false)
  assert.equal(clean.showThumbnails, false)
  assert.equal(clean.showHints, false)
  assert.equal(clean.showBadges, false)
  assert.equal(clean.sortBy, 'size')
  assert.equal(clean.idleClearMinutes, 60)
  assert.equal(clean.shortcut, 'Control+Shift+S')
  assert.deepEqual(clean.lastPosition, { x: -120, y: 43 })
})

test('slot width follows the selected density', () => {
  assert.equal(widthForSlots(4, 1), 440)
  assert.equal(widthForSlots(4, 1.15), 506)
  assert.equal(widthForSlots(6, 1), 646)
  assert.equal(widthForSlots(4, 1, 'compact'), 388)
  assert.equal(widthForSlots(1, 1), minShelfWidth)
  assert.equal(widthForSlots(20, 1.3), maxShelfWidth)
})

test('frameSizeFor and rowsForHeight scale across densities, panels, and defaults', () => {
  assert.deepEqual(frameSizeFor(defaultPreferences, false), { width: 506, height: 378 })
  assert.deepEqual(frameSizeFor(defaultPreferences, true), { width: 547, height: 580 })
  assert.deepEqual(frameSizeFor(defaultPreferences, false, true), { width: 506, height: 405 })

  const oneRow = sanitizePreferences({ width: 440, scale: 1, rows: 1 })
  assert.deepEqual(frameSizeFor(oneRow, false), { width: 440, height: 210 })
  const narrow = sanitizePreferences({ width: 340, scale: 1, rows: 1 })
  assert.deepEqual(frameSizeFor(narrow, false), { width: 340, height: 210 })
  assert.deepEqual(frameSizeFor(narrow, true), { width: 476, height: 504 })
  assert.deepEqual(frameSizeFor(narrow, false, true), { width: 440, height: 352 })

  const compactTwo = sanitizePreferences({ width: 440, scale: 1, rows: 2, density: 'compact' })
  assert.deepEqual(densityMetrics('compact'), { baseHeight: 194, rowPitch: 106, slotWidth: 90 })
  assert.deepEqual(frameSizeFor(compactTwo, false), { width: 440, height: 300 })

  assert.equal(rowsForHeight(210, 1, 'comfortable'), 1)
  assert.equal(rowsForHeight(329, 1, 'comfortable'), 2)
  assert.equal(rowsForHeight(448, 1, 'comfortable'), 3)
  assert.equal(rowsForHeight(194, 1, 'compact'), 1)
  assert.equal(rowsForHeight(300, 1, 'compact'), 2)
  assert.equal(rowsForHeight(406, 1, 'compact'), 3)

  const openCenter = sanitizePreferences({ openPosition: 'center', afterDrag: 'hide' })
  assert.equal(openCenter.openPosition, 'center')
  assert.equal(openCenter.afterDrag, 'hide')
})
