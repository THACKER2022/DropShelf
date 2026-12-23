import { lstat, readdir, readFile, writeFile } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { deflateRawSync } from 'node:zlib'
import type { Reference } from './collection.ts'

export interface ZipEntryInput {
  name: string
  data: Buffer
}

export interface ZipLimits {
  maxBytes?: number
  maxFiles?: number
}

const defaultMaxBytes = 128 * 1024 * 1024
const defaultMaxFiles = 500
const utf8Flag = 0x0800

const crcTable = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
    }
    table[i] = c >>> 0
  }
  return table
})()

export function crc32(data: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < data.length; i++) {
    const byte = data[i] ?? 0
    c = (crcTable[(c ^ byte) & 0xff] ?? 0) ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

export function createZipBuffer(entries: ZipEntryInput[]): Buffer {
  const localParts: Buffer[] = []
  const centralParts: Buffer[] = []
  let offset = 0

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8')
    const raw = entry.data
    const crc = crc32(raw)
    const deflated = raw.length > 0 ? deflateRawSync(raw) : raw
    const useDeflate = deflated.length < raw.length
    const payload = useDeflate ? deflated : raw
    const method = useDeflate ? 8 : 0

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(utf8Flag, 6)
    local.writeUInt16LE(method, 8)
    local.writeUInt16LE(0, 10)
    local.writeUInt16LE(0x5421, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(payload.length, 18)
    local.writeUInt32LE(raw.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    local.writeUInt16LE(0, 28)

    localParts.push(local, nameBuf, payload)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(utf8Flag, 8)
    central.writeUInt16LE(method, 10)
    central.writeUInt16LE(0, 12)
    central.writeUInt16LE(0x5421, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(payload.length, 20)
    central.writeUInt32LE(raw.length, 24)
    central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(offset, 42)

    centralParts.push(central, nameBuf)
    offset += local.length + nameBuf.length + payload.length
  }

  const centralBuf = Buffer.concat(centralParts)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)

  return Buffer.concat([...localParts, centralBuf, eocd])
}

function uniqueArchiveName(candidate: string, used: Set<string>): string {
  const normalized = candidate.replace(/\\/g, '/')
  if (!used.has(normalized.toLowerCase())) {
    used.add(normalized.toLowerCase())
    return normalized
  }
  const slash = normalized.lastIndexOf('/')
  const dir = slash === -1 ? '' : normalized.slice(0, slash + 1)
  const file = slash === -1 ? normalized : normalized.slice(slash + 1)
  const ext = extname(file)
  const stem = ext ? file.slice(0, -ext.length) : file
  let n = 2
  while (true) {
    const attempt = `${dir}${stem} (${n})${ext}`
    if (!used.has(attempt.toLowerCase())) {
      used.add(attempt.toLowerCase())
      return attempt
    }
    n++
  }
}

export async function zipReferencesToFile(
  refs: readonly Reference[],
  outputPath: string,
  limits: ZipLimits = {}
): Promise<{ fileCount: number; totalBytes: number }> {
  const maxBytes = limits.maxBytes ?? defaultMaxBytes
  const maxFiles = limits.maxFiles ?? defaultMaxFiles
  const entries: ZipEntryInput[] = []
  const used = new Set<string>()
  let totalBytes = 0

  async function collect(fullPath: string, archivePath: string) {
    if (entries.length >= maxFiles) {
      throw new Error(`Archive exceeds ${maxFiles} files`)
    }
    const info = await lstat(fullPath)
    if (info.isSymbolicLink()) return
    if (info.isDirectory()) {
      const children = await readdir(fullPath)
      children.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
      for (const child of children) {
        await collect(join(fullPath, child), `${archivePath}/${child}`)
      }
      return
    }
    if (!info.isFile()) return
    totalBytes += info.size
    if (totalBytes > maxBytes) {
      throw new Error('Archive exceeds 128 MB limit')
    }
    const data = await readFile(fullPath)
    entries.push({ name: uniqueArchiveName(archivePath, used), data })
  }

  for (const ref of refs) {
    await collect(ref.path, basename(ref.path))
  }

  const zip = createZipBuffer(entries)
  await writeFile(outputPath, zip)
  return { fileCount: entries.length, totalBytes }
}
