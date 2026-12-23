import type { Preferences, SnapPreset, SortMode } from './preferences.ts'

export const capacity = 64
export const dismissDurationMs = 135

export interface Item {
  id: string
  name: string
  kind: 'folder' | 'photo' | 'audio' | 'video' | 'pdf' | 'file'
  bytes: number | null
  preview?: string
  missing?: boolean
  hint?: string
}

export interface Snapshot {
  items: Item[]
  canUndo: boolean
}

export interface ShelfTab {
  id: string
  name: string
  count: number
}

export interface PeekResult {
  id: string
  name: string
  kind: Item['kind']
  bytes: number | null
  parentName: string
  modifiedAt: string | null
  ext?: string
  missing?: boolean
  previewUrl?: string
  textExcerpt?: string
  textTruncated?: boolean
  lineCount?: number
  binary?: boolean
  childNames?: string[]
  childCount?: number
}

export interface WorkspaceSnapshot extends Snapshot {
  canRedo: boolean
  activeShelfId: string
  shelves: ShelfTab[]
  preferences: Preferences
  shortcutActive: boolean
}

export type ShelfEvent = 'mount' | 'show' | 'hide' | 'drag-end' | 'open-settings' | 'clear-selection'
export type ResizeEdge = 'right' | 'left' | 'bottom' | 'bottom-right' | 'bottom-left'

export type ArtworkKind =
  | 'missing'
  | 'folder'
  | 'photo'
  | 'audio'
  | 'video'
  | 'pdf'
  | 'archive'
  | 'code'
  | 'sheet'
  | 'deck'
  | 'design'
  | 'mesh'
  | 'database'
  | 'app'
  | 'font'
  | 'book'
  | 'doc'
  | 'plain'

const artworkExts: Array<[ArtworkKind, ReadonlySet<string>]> = [
  ['archive', new Set(['ZIP', '7Z', 'RAR', 'TAR', 'GZ', 'BZ2', 'XZ', 'ISO', 'CAB'])],
  ['code', new Set([
    'JS', 'TS', 'TSX', 'JSX', 'MJS', 'CJS', 'PY', 'RS', 'GO', 'C', 'CPP', 'CC',
    'H', 'HPP', 'CS', 'JAVA', 'KT', 'RB', 'PHP', 'SWIFT', 'HTML', 'HTM', 'CSS',
    'SCSS', 'JSON', 'YAML', 'YML', 'TOML', 'XML', 'SH', 'PS1', 'BAT', 'CMD', 'LUA'
  ])],
  ['sheet', new Set(['XLS', 'XLSX', 'CSV', 'TSV', 'ODS'])],
  ['deck', new Set(['PPT', 'PPTX', 'KEY', 'ODP'])],
  ['design', new Set(['SVG', 'PSD', 'AI', 'FIG', 'SKETCH', 'XD', 'EPS', 'AFDESIGN', 'AFPHOTO'])],
  ['mesh', new Set(['OBJ', 'FBX', 'GLB', 'GLTF', 'STL', 'BLEND', 'STEP', 'STP', '3MF', 'USD', 'USDZ', 'DAE'])],
  ['database', new Set(['SQL', 'SQLITE', 'SQLITE3', 'DB', 'MDB', 'PARQUET', 'DUCKDB'])],
  ['app', new Set(['EXE', 'MSI', 'MSIX', 'APPX', 'DLL', 'DMG', 'APK', 'DEB'])],
  ['font', new Set(['TTF', 'OTF', 'WOFF', 'WOFF2'])],
  ['book', new Set(['MD', 'MDX', 'EPUB', 'MOBI'])],
  ['doc', new Set(['DOC', 'DOCX', 'RTF', 'ODT'])]
]

export function extensionOf(name: string): string | undefined {
  return name.match(/\.([a-z0-9]{1,8})$/i)?.[1]?.toUpperCase()
}

export function artworkKindFor(item: Pick<Item, 'name' | 'kind' | 'missing'>): ArtworkKind {
  if (item.missing) return 'missing'
  if (item.kind === 'folder') return 'folder'
  if (item.kind === 'photo') return 'photo'
  if (item.kind === 'audio') return 'audio'
  if (item.kind === 'video') return 'video'
  const ext = extensionOf(item.name)
  if (item.kind === 'pdf' || ext === 'PDF') return 'pdf'
  if (ext) {
    for (const [kind, exts] of artworkExts) {
      if (exts.has(ext)) return kind
    }
  }
  return 'plain'
}

export interface ShelfBridge {
  listen: (
    update: (snapshot: WorkspaceSnapshot) => void,
    notify: (message: string) => void,
    onEvent?: (event: ShelfEvent) => void,
    onPeekRequest?: (id: string) => void
  ) => () => void
  choose: () => void
  remove: (ids: string[]) => void
  undo: () => void
  redo?: () => void
  hide: () => void
  drag: (ids: string[]) => void
  moveStart?: () => void
  moveStep?: () => void
  moveEnd?: () => void
  resizeStart?: (edge: ResizeEdge) => void
  resizeStep?: () => void
  resizeEnd?: () => void
  pasteFiles?: () => void
  copyPaths?: (ids: string[]) => void
  copyNames?: (ids: string[]) => void
  removeMissing?: () => void
  openContextMenu?: (itemId?: string) => void
  sort?: (mode: SortMode) => void
  reorder?: (id: string, delta: -1 | 1) => void
  moveToShelf?: (ids: string[], targetShelfId: string) => void
  peek?: (id: string) => Promise<PeekResult | null>
  openExternal?: (id: string) => void
  revealInFolder?: (id: string) => void
  compressZip?: (ids: string[]) => void
  snapPosition?: (preset: SnapPreset) => void
  setSettingsOpen?: (open: boolean) => void
  setPeekOpen?: (open: boolean) => void
  updatePreferences?: (patch: Partial<Preferences>) => void
  resetPreferences?: () => void
  switchShelf?: (id: string) => void
  createShelf?: (name?: string) => void
  renameShelf?: (id: string, name: string) => void
  deleteShelf?: (id: string) => void
}

function parentSegment(filePath: string): string {
  const parts = filePath.split(/[\\/]+/).filter(Boolean)
  return parts.length >= 2 ? (parts[parts.length - 2] ?? '') : ''
}

export function computeNameHints(
  entries: ReadonlyArray<{ path: string; item: Item }>
): Map<string, string> {
  const groups = new Map<string, Array<{ path: string; item: Item }>>()
  for (const entry of entries) {
    const key = entry.item.name.toLowerCase()
    const list = groups.get(key)
    if (list) list.push(entry)
    else groups.set(key, [entry])
  }
  const hints = new Map<string, string>()
  for (const list of groups.values()) {
    if (list.length < 2) continue
    for (const entry of list) {
      const parent = parentSegment(entry.path)
      if (parent) hints.set(entry.item.id, parent)
    }
  }
  return hints
}

export function selectRange(items: Item[], anchorId: string | null, targetId: string): string[] {
  if (!anchorId) return [targetId]
  const from = items.findIndex(item => item.id === anchorId)
  const to = items.findIndex(item => item.id === targetId)
  if (from === -1 || to === -1) return [targetId]
  const start = Math.min(from, to)
  const end = Math.max(from, to)
  return items.slice(start, end + 1).map(item => item.id)
}

export function nextFocusId(
  previousIds: string[],
  nextIds: string[],
  focusedId: string | null
): string | null {
  if (!focusedId || nextIds.length === 0) return null
  if (nextIds.includes(focusedId)) return focusedId
  const index = previousIds.indexOf(focusedId)
  if (index === -1) return nextIds[0] ?? null
  const remaining = new Set(nextIds)
  for (let i = index + 1; i < previousIds.length; i++) {
    const id = previousIds[i]
    if (id !== undefined && remaining.has(id)) return id
  }
  for (let i = index - 1; i >= 0; i--) {
    const id = previousIds[i]
    if (id !== undefined && remaining.has(id)) return id
  }
  return nextIds[0] ?? null
}

export function toggle(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter(key => key !== id) : [...ids, id]
}

export function dragGroup(items: Item[], selected: string[], grabbed: string): string[] {
  const ids = new Set(selected.includes(grabbed) ? selected : [grabbed])
  return items.filter(item => ids.has(item.id)).map(item => item.id)
}

export function readableSize(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let n = bytes
  let unit = 0
  while (n >= 1000 && unit < units.length - 1) {
    n /= 1000
    unit++
  }
  return `${Number(n.toFixed(n < 10 ? 1 : 0))} ${units[unit]}`
}
