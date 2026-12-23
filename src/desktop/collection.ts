import { capacity, type Item, type Snapshot } from '../core/shelf.ts'
import { pathKey } from './files.ts'

export type Reference = { path: string; item: Item; mtimeMs?: number }
export type AddReport = { added: Reference[]; duplicates: number; overflow: number }

const maxHistory = 10

export function validGroup(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.length <= capacity &&
    value.every(id => typeof id === 'string' && id.length > 0 && id.length <= 80) &&
    new Set(value).size === value.length
}

export class Collection {
  private readonly platform: NodeJS.Platform
  private current: Reference[] = []
  private undoStack: Reference[][] = []
  private redoStack: Reference[][] = []

  constructor(platform: NodeJS.Platform = process.platform) {
    this.platform = platform
  }

  private pushUndo(): void {
    this.undoStack.push(this.current)
    if (this.undoStack.length > maxHistory) this.undoStack.shift()
    this.redoStack = []
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0
  }

  snapshot(): Snapshot {
    return { items: this.current.map(ref => ({ ...ref.item })), canUndo: this.undoStack.length > 0 }
  }

  get entries(): readonly Reference[] {
    return this.current
  }

  addReport(batch: Reference[]): AddReport {
    const seen = new Set(this.current.map(ref => pathKey(ref.path, this.platform)))
    const added: Reference[] = []
    let duplicates = 0
    let overflow = 0
    for (const ref of batch) {
      const key = pathKey(ref.path, this.platform)
      if (seen.has(key)) {
        duplicates++
        continue
      }
      if (seen.size >= capacity) {
        overflow++
        continue
      }
      seen.add(key)
      added.push(ref)
    }
    if (added.length > 0) {
      this.undoStack = []
      this.redoStack = []
      this.current = [...this.current, ...added]
    }
    return { added, duplicates, overflow }
  }

  add(batch: Reference[]): Reference[] {
    return this.addReport(batch).added
  }

  resolve(ids: unknown): Reference[] {
    if (!validGroup(ids)) return []
    const wanted = new Set(ids)
    const found = this.current.filter(ref => wanted.has(ref.item.id))
    return found.length === wanted.size ? found : []
  }

  remove(ids: unknown): void {
    const removed = new Set(this.resolve(ids))
    if (!removed.size) return
    this.pushUndo()
    this.current = this.current.filter(ref => !removed.has(ref))
  }

  undo(): void {
    const prev = this.undoStack.pop()
    if (!prev) return
    this.redoStack.push(this.current)
    this.current = prev
  }

  redo(): void {
    const next = this.redoStack.pop()
    if (!next) return
    this.undoStack.push(this.current)
    this.current = next
  }

  move(id: string, delta: -1 | 1): boolean {
    const index = this.current.findIndex(ref => ref.item.id === id)
    if (index === -1) return false
    const target = index + delta
    if (target < 0 || target >= this.current.length) return false
    const a = this.current[index]
    const b = this.current[target]
    if (!a || !b) return false
    const next = [...this.current]
    next[index] = b
    next[target] = a
    this.pushUndo()
    this.current = next
    return true
  }

  sort(compare: (a: Reference, b: Reference) => number, recordUndo = true): boolean {
    if (this.current.length < 2) return false
    const sorted = [...this.current].sort(compare)
    const changed = sorted.some((ref, index) => ref !== this.current[index])
    if (!changed) return false
    if (recordUndo) this.pushUndo()
    this.current = sorted
    return true
  }

  clear(): boolean {
    if (this.current.length === 0) return false
    this.pushUndo()
    this.current = []
    return true
  }
}
