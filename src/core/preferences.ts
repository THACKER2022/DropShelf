export type ThemeMode = 'system' | 'dark' | 'light'
export type SkinId = 'studio' | 'obsidian' | 'frosted' | 'warm'
export type AccentId = 'ember' | 'slate' | 'sage' | 'violet' | 'ochre' | 'graphite'
export type DensityMode = 'comfortable' | 'compact'
export type CornerStyle = 'soft' | 'sharp'
export type OpenPositionMode = 'cursor' | 'remember' | 'center' | 'edge-right'
export type DoubleClickAction = 'peek' | 'open' | 'reveal' | 'none'
export type AfterDragAction = 'keep' | 'deselect' | 'hide'
export type MotionMode = 'system' | 'subtle' | 'reduced'
export type SortMode = 'added' | 'name' | 'type' | 'size'
export type IdleClearMinutes = 0 | 15 | 60 | 240
export type ShelfRows = 1 | 2 | 3
export type IdleOpacity = 1 | 0.92 | 0.82 | 0.7
export type SnapPreset = 'cursor' | 'left' | 'right' | 'top' | 'center' | 'bottom-right'

export interface Preferences {
  skin: SkinId
  theme: ThemeMode
  accent: AccentId
  scale: number
  width: number
  rows: ShelfRows
  density: DensityMode
  corners: CornerStyle
  idleOpacity: IdleOpacity
  alwaysOnTop: boolean
  openPosition: OpenPositionMode
  autoHideOnBlur: boolean
  doubleClickAction: DoubleClickAction
  afterDrag: AfterDragAction
  confirmClear: boolean
  motion: MotionMode
  showSizes: boolean
  showThumbnails: boolean
  showHints: boolean
  showBadges: boolean
  sortBy: SortMode
  idleClearMinutes: IdleClearMinutes
  shortcut: string
  lastPosition?: { x: number; y: number }
}

export const skinSteps: readonly SkinId[] = ['studio', 'obsidian', 'frosted', 'warm']
export const densitySteps: readonly DensityMode[] = ['comfortable', 'compact']
export const cornerSteps: readonly CornerStyle[] = ['soft', 'sharp']
export const scaleSteps = [0.85, 1, 1.15, 1.3] as const
export const rowSteps: readonly ShelfRows[] = [1, 2, 3]
export const idleOpacitySteps: readonly IdleOpacity[] = [1, 0.92, 0.82, 0.7]
export const minShelfWidth = 340
export const maxShelfWidth = 960
export const baseShelfHeight = 210
export const rowPitchHeight = 119
export const settingsPanelMinWidth = 476
export const settingsPanelHeight = 504
export const peekPanelHeight = 352

export interface DensityMetrics {
  baseHeight: number
  rowPitch: number
  slotWidth: number
}

export function densityMetrics(density: DensityMode): DensityMetrics {
  if (density === 'compact') {
    return { baseHeight: 194, rowPitch: 106, slotWidth: 90 }
  }
  return { baseHeight: baseShelfHeight, rowPitch: rowPitchHeight, slotWidth: 103 }
}

export const defaultPreferences: Preferences = {
  skin: 'studio',
  theme: 'system',
  accent: 'ember',
  scale: 1.15,
  width: 506,
  rows: 2,
  density: 'comfortable',
  corners: 'soft',
  idleOpacity: 1,
  alwaysOnTop: true,
  openPosition: 'cursor',
  autoHideOnBlur: false,
  doubleClickAction: 'peek',
  afterDrag: 'keep',
  confirmClear: false,
  motion: 'system',
  showSizes: true,
  showThumbnails: true,
  showHints: true,
  showBadges: true,
  sortBy: 'added',
  idleClearMinutes: 0,
  shortcut: 'Control+Alt+Space'
}

const skins = new Set<string>(['studio', 'obsidian', 'frosted', 'warm'])
const themes = new Set<string>(['system', 'dark', 'light'])
const accents = new Set<string>(['ember', 'slate', 'sage', 'violet', 'ochre', 'graphite'])
const densities = new Set<string>(['comfortable', 'compact'])
const cornerStyles = new Set<string>(['soft', 'sharp'])
const openPositions = new Set<string>(['cursor', 'remember', 'center', 'edge-right'])
const doubleClickActions = new Set<string>(['peek', 'open', 'reveal', 'none'])
const afterDragActions = new Set<string>(['keep', 'deselect', 'hide'])
const motionModes = new Set<string>(['system', 'subtle', 'reduced'])
const sortModes = new Set<string>(['added', 'name', 'type', 'size'])
const idleOptions = new Set<number>([0, 15, 60, 240])
const rowOptions = new Set<number>([1, 2, 3])
const opacityOptions = new Set<number>([1, 0.92, 0.82, 0.7])

function validShortcut(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > 40) return false
  const parts = trimmed.split('+').map(part => part.trim()).filter(Boolean)
  return parts.length >= 2 && parts.some(part =>
    part === 'Control' || part === 'CommandOrControl' || part === 'Alt' ||
    part === 'Shift' || part === 'Super'
  )
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function sanitizePreferences(input: unknown): Preferences {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>
  const skin: SkinId = typeof raw.skin === 'string' && skins.has(raw.skin)
    ? (raw.skin as SkinId)
    : defaultPreferences.skin
  const theme: ThemeMode = typeof raw.theme === 'string' && themes.has(raw.theme)
    ? (raw.theme as ThemeMode)
    : defaultPreferences.theme
  const accent: AccentId = typeof raw.accent === 'string' && accents.has(raw.accent)
    ? (raw.accent as AccentId)
    : defaultPreferences.accent
  const scale = typeof raw.scale === 'number' && Number.isFinite(raw.scale)
    ? Number(clamp(raw.scale, 0.85, 1.35).toFixed(2))
    : defaultPreferences.scale
  const width = typeof raw.width === 'number' && Number.isFinite(raw.width)
    ? Math.round(clamp(raw.width, minShelfWidth, maxShelfWidth))
    : defaultPreferences.width
  const rows: ShelfRows = typeof raw.rows === 'number' && rowOptions.has(raw.rows)
    ? (raw.rows as ShelfRows)
    : defaultPreferences.rows
  const density: DensityMode = typeof raw.density === 'string' && densities.has(raw.density)
    ? (raw.density as DensityMode)
    : defaultPreferences.density
  const corners: CornerStyle = typeof raw.corners === 'string' && cornerStyles.has(raw.corners)
    ? (raw.corners as CornerStyle)
    : defaultPreferences.corners
  const idleOpacity: IdleOpacity =
    typeof raw.idleOpacity === 'number' && opacityOptions.has(raw.idleOpacity)
      ? (raw.idleOpacity as IdleOpacity)
      : defaultPreferences.idleOpacity
  const alwaysOnTop = typeof raw.alwaysOnTop === 'boolean'
    ? raw.alwaysOnTop
    : defaultPreferences.alwaysOnTop
  const openPosition: OpenPositionMode =
    typeof raw.openPosition === 'string' && openPositions.has(raw.openPosition)
      ? (raw.openPosition as OpenPositionMode)
      : defaultPreferences.openPosition
  const autoHideOnBlur = typeof raw.autoHideOnBlur === 'boolean'
    ? raw.autoHideOnBlur
    : defaultPreferences.autoHideOnBlur
  const doubleClickAction: DoubleClickAction =
    typeof raw.doubleClickAction === 'string' && doubleClickActions.has(raw.doubleClickAction)
      ? (raw.doubleClickAction as DoubleClickAction)
      : defaultPreferences.doubleClickAction
  const afterDrag: AfterDragAction =
    typeof raw.afterDrag === 'string' && afterDragActions.has(raw.afterDrag)
      ? (raw.afterDrag as AfterDragAction)
      : defaultPreferences.afterDrag
  const confirmClear = typeof raw.confirmClear === 'boolean'
    ? raw.confirmClear
    : defaultPreferences.confirmClear
  const motion: MotionMode = typeof raw.motion === 'string' && motionModes.has(raw.motion)
    ? (raw.motion as MotionMode)
    : defaultPreferences.motion
  const showSizes = typeof raw.showSizes === 'boolean'
    ? raw.showSizes
    : defaultPreferences.showSizes
  const showThumbnails = typeof raw.showThumbnails === 'boolean'
    ? raw.showThumbnails
    : defaultPreferences.showThumbnails
  const showHints = typeof raw.showHints === 'boolean'
    ? raw.showHints
    : defaultPreferences.showHints
  const showBadges = typeof raw.showBadges === 'boolean'
    ? raw.showBadges
    : defaultPreferences.showBadges
  const sortBy: SortMode = typeof raw.sortBy === 'string' && sortModes.has(raw.sortBy)
    ? (raw.sortBy as SortMode)
    : defaultPreferences.sortBy
  const idleClearMinutes: IdleClearMinutes =
    typeof raw.idleClearMinutes === 'number' && idleOptions.has(raw.idleClearMinutes)
      ? (raw.idleClearMinutes as IdleClearMinutes)
      : defaultPreferences.idleClearMinutes
  const shortcut = validShortcut(raw.shortcut)
    ? raw.shortcut.trim()
    : defaultPreferences.shortcut

  const result: Preferences = {
    skin,
    theme,
    accent,
    scale,
    width,
    rows,
    density,
    corners,
    idleOpacity,
    alwaysOnTop,
    openPosition,
    autoHideOnBlur,
    doubleClickAction,
    afterDrag,
    confirmClear,
    motion,
    showSizes,
    showThumbnails,
    showHints,
    showBadges,
    sortBy,
    idleClearMinutes,
    shortcut
  }

  const pos = raw.lastPosition
  if (typeof pos === 'object' && pos !== null) {
    const { x, y } = pos as Record<string, unknown>
    if (typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y)) {
      result.lastPosition = { x: Math.round(x), y: Math.round(y) }
    }
  }
  return result
}

export function widthForSlots(
  slots: number,
  scale: number,
  density: DensityMode = 'comfortable'
): number {
  const safeScale = clamp(scale, 0.85, 1.35)
  const { slotWidth } = densityMetrics(density)
  const raw = Math.round((slots * slotWidth + 28) * safeScale)
  return clamp(raw, Math.round(minShelfWidth * safeScale), maxShelfWidth)
}

export function rowsForHeight(
  height: number,
  scale: number,
  density: DensityMode = 'comfortable'
): ShelfRows {
  const safeScale = clamp(scale, 0.85, 1.35)
  const { baseHeight, rowPitch } = densityMetrics(density)
  const logical = height / safeScale
  if (logical < baseHeight + rowPitch * 0.5) return 1
  if (logical < baseHeight + rowPitch * 1.5) return 2
  return 3
}

export function frameSizeFor(
  prefs: Preferences,
  settingsOpen: boolean,
  peekOpen = false
): { width: number; height: number } {
  const safeScale = clamp(prefs.scale, 0.85, 1.35)
  const { baseHeight, rowPitch } = densityMetrics(prefs.density)
  const baseMinW = settingsOpen ? Math.max(minShelfWidth, settingsPanelMinWidth) : peekOpen ? Math.max(minShelfWidth, 440) : minShelfWidth
  const minW = Math.round(baseMinW * safeScale)
  const width = Math.round(clamp(prefs.width, minW, maxShelfWidth))
  const normalHeight = baseHeight + (prefs.rows - 1) * rowPitch
  const logicalHeight = settingsOpen
    ? Math.max(normalHeight, settingsPanelHeight)
    : peekOpen
      ? Math.max(normalHeight, peekPanelHeight)
      : normalHeight
  const height = Math.round(logicalHeight * safeScale)
  return { width, height }
}
