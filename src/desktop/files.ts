import { randomUUID } from 'node:crypto'
import { lstat } from 'node:fs/promises'
import { basename, extname, isAbsolute, posix, win32 } from 'node:path'
import type { Reference } from './collection.ts'
import type { Item } from '../core/shelf.ts'

export function normalizePath(value: string, platform: NodeJS.Platform = process.platform): string {
  if (platform === 'win32') {
    const normalized = win32.normalize(value)
    if (/^[A-Za-z]:\\$/.test(normalized)) return normalized
    return normalized.replace(/[\\/]+$/, '')
  }
  const normalized = posix.normalize(value)
  if (normalized === '/') return normalized
  return normalized.replace(/\/+$/, '')
}

export function pathKey(value: string, platform: NodeJS.Platform = process.platform): string {
  const normalized = normalizePath(value, platform)
  return platform === 'win32' ? normalized.toLowerCase() : normalized
}

export function fileKind(name: string): Item['kind'] {
  switch (extname(name).toLowerCase()) {
    case '.jpg': case '.jpeg': case '.png': case '.webp':
    case '.gif': case '.bmp': case '.avif': case '.heic': return 'photo'
    case '.wav': case '.mp3': case '.ogg': case '.flac':
    case '.m4a': case '.aac': case '.opus': return 'audio'
    case '.mp4': case '.mov': case '.mkv': case '.webm':
    case '.avi': case '.m4v': return 'video'
    case '.pdf': return 'pdf'
    default: return 'file'
  }
}

export function isDrivePath(path: string): boolean {
  return /^[A-Za-z]:[\\/]/.test(path) && !path.slice(2).includes(':')
}

export async function inspect(value: unknown): Promise<Reference | null> {
  if (typeof value !== 'string' || !isAbsolute(value) || value.includes('\0')) return null
  if (process.platform === 'win32' && !isDrivePath(value)) return null
  const path = normalizePath(value)
  const name = basename(path)
  if (!name) return null
  try {
    const info = await lstat(path)
    if (!info.isFile() && !info.isDirectory()) return null
    const item: Item = {
      id: randomUUID(),
      name,
      kind: info.isDirectory() ? 'folder' : fileKind(name),
      bytes: info.isDirectory() ? null : info.size
    }
    return { path, item, mtimeMs: info.mtimeMs }
  } catch {
    return null
  }
}

export async function refresh(ref: Reference): Promise<boolean> {
  const fresh = await inspect(ref.path)
  if (!fresh || fresh.item.kind !== ref.item.kind) {
    const changed = !ref.item.missing || ref.item.preview !== undefined
    ref.item.missing = true
    delete ref.item.preview
    return changed
  }
  const wasMissing = Boolean(ref.item.missing)
  const bytesChanged = ref.item.bytes !== fresh.item.bytes
  const mtimeChanged =
    ref.mtimeMs !== undefined && fresh.mtimeMs !== undefined && ref.mtimeMs !== fresh.mtimeMs
  if (bytesChanged || mtimeChanged) delete ref.item.preview
  ref.item.bytes = fresh.item.bytes
  if (fresh.mtimeMs !== undefined) ref.mtimeMs = fresh.mtimeMs
  delete ref.item.missing
  return wasMissing || bytesChanged || mtimeChanged
}
