import { dismissDurationMs } from './shelf.ts'

export type VisibilityEvent = 'mount' | 'show' | 'hide'

export interface VisibilityHost {
  isVisible: () => boolean
  showNow: () => void
  focusNow: () => void
  hideNow: () => void
  emit: (event: VisibilityEvent) => void
  reduceMotion: () => boolean
  delayMs?: number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (id: unknown) => void
}

export class VisibilityController {
  private readonly host: VisibilityHost
  private readonly delayMs: number
  private readonly setTimer: (fn: () => void, ms: number) => unknown
  private readonly clearTimer: (id: unknown) => void
  private revealed = false
  private hiding = false
  private timer: unknown = undefined
  private disposed = false

  constructor(host: VisibilityHost) {
    this.host = host
    this.delayMs = host.delayMs ?? dismissDurationMs
    this.setTimer = host.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
    this.clearTimer = host.clearTimer ?? (id => clearTimeout(id as ReturnType<typeof setTimeout>))
  }

  get isHiding(): boolean {
    return this.hiding
  }

  private cancelTimer(): void {
    if (this.timer !== undefined) {
      this.clearTimer(this.timer)
      this.timer = undefined
    }
  }

  show(): void {
    if (this.disposed) return
    if (this.hiding) {
      this.cancelTimer()
      this.hiding = false
      this.host.focusNow()
      this.host.emit('show')
      return
    }
    if (!this.host.isVisible()) {
      const kind: VisibilityEvent = this.revealed ? 'show' : 'mount'
      this.revealed = true
      this.host.showNow()
      this.host.focusNow()
      this.host.emit(kind)
      return
    }
    this.host.focusNow()
  }

  hide(): void {
    if (this.disposed || !this.host.isVisible() || this.hiding) return
    if (this.host.reduceMotion()) {
      this.host.hideNow()
      return
    }
    this.hiding = true
    this.host.emit('hide')
    this.timer = this.setTimer(() => {
      this.timer = undefined
      this.hiding = false
      if (!this.disposed) this.host.hideNow()
    }, this.delayMs)
  }

  toggle(): void {
    if (this.host.isVisible() && !this.hiding) this.hide()
    else this.show()
  }

  cancelHide(): void {
    if (this.hiding) this.show()
  }

  onHidden(): void {
    this.cancelTimer()
    this.hiding = false
  }

  dispose(): void {
    this.disposed = true
    this.cancelTimer()
    this.hiding = false
  }
}
