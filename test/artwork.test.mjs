import { test } from 'node:test'
import assert from 'node:assert/strict'
import { artworkKindFor } from '../src/core/shelf.ts'

test('artworkKindFor maps every distinct file category accurately', () => {
  assert.equal(artworkKindFor({ name: 'Gone.zip', kind: 'file', missing: true }), 'missing')
  assert.equal(artworkKindFor({ name: 'Projects', kind: 'folder' }), 'folder')
  assert.equal(artworkKindFor({ name: 'Ridge.jpg', kind: 'photo' }), 'photo')
  assert.equal(artworkKindFor({ name: 'Field.wav', kind: 'audio' }), 'audio')
  assert.equal(artworkKindFor({ name: 'Clip.mp4', kind: 'video' }), 'video')
  assert.equal(artworkKindFor({ name: 'Report.pdf', kind: 'pdf' }), 'pdf')
  assert.equal(artworkKindFor({ name: 'Archive.7z', kind: 'file' }), 'archive')
  assert.equal(artworkKindFor({ name: 'App.tsx', kind: 'file' }), 'code')
  assert.equal(artworkKindFor({ name: 'Budget.xlsx', kind: 'file' }), 'sheet')
  assert.equal(artworkKindFor({ name: 'Pitch.pptx', kind: 'file' }), 'deck')
  assert.equal(artworkKindFor({ name: 'Logo.svg', kind: 'file' }), 'design')
  assert.equal(artworkKindFor({ name: 'Robot.glb', kind: 'file' }), 'mesh')
  assert.equal(artworkKindFor({ name: 'Store.sqlite', kind: 'file' }), 'database')
  assert.equal(artworkKindFor({ name: 'Setup.exe', kind: 'file' }), 'app')
  assert.equal(artworkKindFor({ name: 'Inter.woff2', kind: 'file' }), 'font')
  assert.equal(artworkKindFor({ name: 'Guide.md', kind: 'file' }), 'book')
  assert.equal(artworkKindFor({ name: 'Brief.docx', kind: 'file' }), 'doc')
  assert.equal(artworkKindFor({ name: 'Notes.txt', kind: 'file' }), 'plain')
  assert.equal(artworkKindFor({ name: 'LICENSE', kind: 'file' }), 'plain')
})
