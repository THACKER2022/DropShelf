import { lstat, open, readdir } from 'node:fs/promises'
import { basename, dirname, extname } from 'node:path'
import type { PeekResult } from '../core/shelf.ts'
import type { Reference } from './collection.ts'

const maxTextBytes = 4096
const maxFolderChildren = 20

const textExtensions = new Set([
  '.txt', '.md', '.json', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.css', '.html', '.htm', '.xml', '.svg', '.yaml', '.yml', '.toml',
  '.ini', '.cfg', '.conf', '.log', '.csv', '.tsv', '.py', '.sh', '.ps1',
  '.bat', '.cmd', '.sql', '.env', '.gitignore', '.editorconfig'
])

function formatDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export async function readItemPeek(ref: Reference, previewUrl?: string): Promise<PeekResult> {
  const parentName = basename(dirname(ref.path)) || dirname(ref.path)
  const base: PeekResult = {
    id: ref.item.id,
    name: ref.item.name,
    kind: ref.item.kind,
    bytes: ref.item.bytes,
    parentName,
    modifiedAt: null
  }
  try {
    const info = await lstat(ref.path)
    base.modifiedAt = formatDate(info.mtime)
    if (previewUrl) base.previewUrl = previewUrl

    if (info.isDirectory()) {
      base.bytes = null
      const entries = await readdir(ref.path)
      entries.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
      base.childCount = entries.length
      base.childNames = entries.slice(0, maxFolderChildren)
      return base
    }

    if (!info.isFile()) {
      base.missing = true
      return base
    }

    base.bytes = info.size
    const ext = extname(ref.item.name).toLowerCase()
    if (ext.length > 1) base.ext = ext.slice(1).toUpperCase()
    const isText = textExtensions.has(ext) || ref.item.name.toLowerCase() === 'license' || ref.item.name.toLowerCase() === 'readme'
    if (isText && info.size > 0) {
      const len = Math.min(maxTextBytes, info.size)
      const buf = Buffer.alloc(len)
      const handle = await open(ref.path, 'r')
      try {
        const { bytesRead } = await handle.read(buf, 0, len, 0)
        const slice = buf.subarray(0, bytesRead)
        if (slice.includes(0)) {
          base.binary = true
        } else {
          const text = slice.toString('utf8')
          base.textExcerpt = text
          base.textTruncated = info.size > maxTextBytes
          base.lineCount = text.length === 0 ? 0 : text.split(/\r\n|\r|\n/).length
        }
      } finally {
        await handle.close()
      }
    } else if (isText && info.size === 0) {
      base.textExcerpt = ''
      base.textTruncated = false
      base.lineCount = 0
    }
    return base
  } catch {
    base.missing = true
    return base
  }
}
