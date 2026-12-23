import { fileURLToPath } from 'node:url'
import { capacity } from '../core/shelf.ts'

export function parseUriList(text: string): string[] {
  const result: string[] = []
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    try {
      if (line.toLowerCase().startsWith('file://')) {
        result.push(fileURLToPath(line))
        if (result.length >= capacity + 1) break
      }
    } catch {
      // Ignore malformed URIs.
    }
  }
  return result
}

// Parses a Windows DROPFILES (CF_HDROP) clipboard buffer into path strings.
export function parseCFHDrop(buffer: Buffer): string[] {
  if (buffer.length < 20) return []
  const offset = buffer.readUInt32LE(0)
  const wide = buffer.readUInt32LE(16) !== 0
  if (offset < 20 || offset >= buffer.length) return []
  const raw = buffer.subarray(offset).toString(wide ? 'utf16le' : 'latin1')
  const parts = raw.split('\0')
  const result: string[] = []
  for (const part of parts) {
    if (part.length === 0) break
    result.push(part)
    if (result.length >= capacity + 1) break
  }
  return result
}

export function parseFileNameW(buffer: Buffer): string[] {
  if (buffer.length < 2) return []
  const text = buffer.toString('utf16le').split('\0')[0]
  return text && text.length > 0 ? [text] : []
}

export function buildCFHDrop(paths: string[], wide = true): Buffer {
  const header = Buffer.alloc(20)
  header.writeUInt32LE(20, 0)
  header.writeUInt32LE(wide ? 1 : 0, 16)
  const encoding: BufferEncoding = wide ? 'utf16le' : 'latin1'
  const body = paths.length > 0
    ? Buffer.from(paths.join('\0') + '\0\0', encoding)
    : Buffer.from('\0', encoding)
  return Buffer.concat([header, body])
}
