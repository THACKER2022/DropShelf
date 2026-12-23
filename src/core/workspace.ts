import type { SortMode } from '../core/preferences.ts'
import type { ShelfTab } from '../core/shelf.ts'
import { Collection, type Reference } from '../desktop/collection.ts'

export const maxShelves = 4
const maxShelfNameLength = 20

const kindRank: Record<Reference['item']['kind'], number> = {
  folder: 0,
  photo: 1,
  video: 2,
  audio: 3,
  pdf: 4,
  file: 5
}

export interface NamedShelf {
  id: string
  name: string
  collection: Collection
}

function cleanName(raw: string | undefined, fallback: string): string {
  const trimmed = (raw ?? '').trim().slice(0, maxShelfNameLength)
  return trimmed.length > 0 ? trimmed : fallback
}

export function comparatorFor(mode: SortMode): ((a: Reference, b: Reference) => number) | null {
  switch (mode) {
    case 'name':
      return (a, b) => a.item.name.localeCompare(b.item.name, undefined, { numeric: true, sensitivity: 'base' })
    case 'type':
      return (a, b) =>
        (kindRank[a.item.kind] - kindRank[b.item.kind]) ||
        a.item.name.localeCompare(b.item.name, undefined, { numeric: true, sensitivity: 'base' })
    case 'size':
      return (a, b) => {
        const ab = a.item.bytes
        const bb = b.item.bytes
        if (ab === null && bb === null) return a.item.name.localeCompare(b.item.name, undefined, { numeric: true, sensitivity: 'base' })
        if (ab === null) return 1
        if (bb === null) return -1
        return (bb - ab) || a.item.name.localeCompare(b.item.name, undefined, { numeric: true, sensitivity: 'base' })
      }
    default:
      return null
  }
}

export class Workspace {
  private readonly platform: NodeJS.Platform
  private list: NamedShelf[]
  private currentId = 'main'
  private counter = 2

  constructor(platform: NodeJS.Platform = process.platform) {
    this.platform = platform
    this.list = [{ id: 'main', name: 'Main', collection: new Collection(platform) }]
  }

  get activeId(): string {
    return this.currentId
  }

  get active(): NamedShelf {
    return this.list.find(shelf => shelf.id === this.currentId) ?? this.list[0]!
  }

  tabs(): ShelfTab[] {
    return this.list.map(shelf => ({
      id: shelf.id,
      name: shelf.name,
      count: shelf.collection.entries.length
    }))
  }

  totalItems(): number {
    return this.list.reduce((total, shelf) => total + shelf.collection.entries.length, 0)
  }

  allEntries(): Reference[] {
    return this.list.flatMap(shelf => [...shelf.collection.entries])
  }

  switchTo(id: string): boolean {
    if (!this.list.some(shelf => shelf.id === id) || id === this.currentId) return false
    this.currentId = id
    return true
  }

  create(rawName?: string): ShelfTab | null {
    if (this.list.length >= maxShelves) return null
    const id = `shelf-${this.counter++}`
    const name = cleanName(rawName, `Shelf ${this.list.length + 1}`)
    const shelf: NamedShelf = { id, name, collection: new Collection(this.platform) }
    this.list = [...this.list, shelf]
    this.currentId = id
    return { id, name, count: 0 }
  }

  rename(id: string, rawName: string): boolean {
    const trimmed = rawName.trim().slice(0, maxShelfNameLength)
    if (!trimmed) return false
    const target = this.list.find(shelf => shelf.id === id)
    if (!target || target.name === trimmed) return false
    target.name = trimmed
    return true
  }

  removeShelf(id: string): boolean {
    if (this.list.length <= 1) return false
    const index = this.list.findIndex(shelf => shelf.id === id)
    if (index === -1) return false
    this.list = this.list.filter(shelf => shelf.id !== id)
    if (this.currentId === id) {
      const next = this.list[index] ?? this.list[index - 1] ?? this.list[0]
      if (next) this.currentId = next.id
    }
    return true
  }

  sortActive(mode: SortMode): boolean {
    const compare = comparatorFor(mode)
    if (!compare) return false
    return this.active.collection.sort(compare)
  }

  moveActiveItem(id: string, delta: -1 | 1): boolean {
    return this.active.collection.move(id, delta)
  }

  moveToShelf(ids: unknown, targetShelfId: string): { moved: number; targetName: string | null } {
    const target = this.list.find(shelf => shelf.id === targetShelfId)
    if (!target || target.id === this.currentId) return { moved: 0, targetName: null }
    const refs = this.active.collection.resolve(ids)
    if (refs.length === 0) return { moved: 0, targetName: target.name }
    const { added } = target.collection.addReport(refs)
    if (added.length > 0) {
      this.active.collection.remove(added.map(ref => ref.item.id))
    }
    return { moved: added.length, targetName: target.name }
  }

  clearAll(): boolean {
    let changed = false
    for (const shelf of this.list) {
      if (shelf.collection.clear()) changed = true
    }
    return changed
  }
}
