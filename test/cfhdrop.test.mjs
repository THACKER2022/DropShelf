import { test } from 'node:test'
import assert from 'node:assert/strict'
import { capacity } from '../src/core/shelf.ts'
import { buildCFHDrop, parseCFHDrop, parseFileNameW, parseUriList } from '../src/desktop/cfhdrop.ts'

test('parseCFHDrop decodes wide UTF-16LE paths including Unicode and stops at double null', () => {
  const paths = ['C:\\Files\\Notes.txt', 'D:\\Clips\\早晨 01.txt', 'E:\\Rushes']
  const buf = buildCFHDrop(paths, true)
  assert.deepEqual(parseCFHDrop(buf), paths)
})

test('parseCFHDrop supports ANSI fallback and ignores truncated/invalid headers', () => {
  const paths = ['C:\\A\\One.txt', 'C:\\B\\Two.wav']
  assert.deepEqual(parseCFHDrop(buildCFHDrop(paths, false)), paths)
  assert.deepEqual(parseCFHDrop(Buffer.alloc(0)), [])
  assert.deepEqual(parseCFHDrop(Buffer.alloc(12)), [])
  const badOffset = Buffer.alloc(40)
  badOffset.writeUInt32LE(4, 0)
  assert.deepEqual(parseCFHDrop(badOffset), [])
})

test('parseCFHDrop caps decoded paths at capacity + 1', () => {
  const many = Array.from({ length: capacity + 10 }, (_, i) => `C:\\Batch\\f${i}.txt`)
  assert.equal(parseCFHDrop(buildCFHDrop(many, true)).length, capacity + 1)
})

test('parseFileNameW extracts a single UTF-16LE null-terminated path', () => {
  const buf = Buffer.from('C:\\Single\\早晨.txt\0extra', 'utf16le')
  assert.deepEqual(parseFileNameW(buf), ['C:\\Single\\早晨.txt'])
  assert.deepEqual(parseFileNameW(Buffer.alloc(1)), [])
})

test('parseUriList converts file URIs including Unicode and skips comments or http links', () => {
  const text = [
    '# copied files',
    'file:///D:/Clips/Field.wav',
    'https://example.com/ignored',
    'file:///D:/Clips/%E6%97%A9%E6%99%A8%2001.txt',
    'file://[bad'
  ].join('\r\n')
  const parsed = parseUriList(text)
  assert.equal(parsed.length, 2)
  assert.ok(parsed[0].endsWith('Field.wav'))
  assert.ok(parsed[1].endsWith('早晨 01.txt'))
})
