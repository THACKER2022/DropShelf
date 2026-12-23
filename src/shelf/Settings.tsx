import { useEffect, useState } from 'react'
import {
  cornerSteps, densitySteps, idleOpacitySteps, maxShelfWidth, minShelfWidth,
  rowSteps, scaleSteps, skinSteps, widthForSlots,
  type AccentId, type AfterDragAction, type CornerStyle, type DensityMode,
  type DoubleClickAction, type IdleClearMinutes, type IdleOpacity, type MotionMode,
  type OpenPositionMode, type Preferences, type SkinId, type SnapPreset,
  type SortMode, type ThemeMode
} from '../core/preferences.ts'
import type { ShelfTab } from '../core/shelf.ts'

type SettingsTab = 'appearance' | 'behavior' | 'shelves' | 'guide'

const skinLabels: Record<SkinId, string> = {
  studio: 'Studio',
  obsidian: 'Obsidian',
  frosted: 'Frosted',
  warm: 'Warm'
}

const accentOptions: Array<{ id: AccentId; label: string; color: string }> = [
  { id: 'ember', label: 'Ember', color: '#e8762c' },
  { id: 'slate', label: 'Slate', color: '#5878a8' },
  { id: 'sage', label: 'Sage', color: '#458a6c' },
  { id: 'violet', label: 'Violet', color: '#8a66e6' },
  { id: 'ochre', label: 'Ochre', color: '#b8832c' },
  { id: 'graphite', label: 'Graphite', color: '#6b6d67' }
]

const idleChoices: Array<{ value: IdleClearMinutes; label: string }> = [
  { value: 0, label: 'Off' },
  { value: 15, label: '15m' },
  { value: 60, label: '1h' },
  { value: 240, label: '4h' }
]

const snapChoices: Array<{ preset: SnapPreset; label: string }> = [
  { preset: 'left', label: 'Left' },
  { preset: 'top', label: 'Top' },
  { preset: 'center', label: 'Center' },
  { preset: 'right', label: 'Right' },
  { preset: 'bottom-right', label: 'Corner' }
]

const guideCards = [
  {
    num: '1',
    title: 'Add files',
    body: 'Drag files from Explorer, paste with Ctrl+V or click + to browse.'
  },
  {
    num: '2',
    title: 'Check a file',
    body: 'Select a file and press Space. Use ← and → to browse.'
  },
  {
    num: '3',
    title: 'Drag several files',
    body: 'Ctrl-click the files you want, then drag any one of them to grab the group.'
  },
  {
    num: '4',
    title: 'Save a ZIP',
    body: 'Select two or more items, click Zip and choose where to save it.'
  }
]

function displayAccelerator(accelerator: string): string {
  return accelerator
    .replace(/CommandOrControl/g, 'Ctrl')
    .replace(/Control/g, 'Ctrl')
}

function eventToAccelerator(event: KeyboardEvent): string | null {
  const mods: string[] = []
  if (event.ctrlKey) mods.push('Control')
  if (event.altKey) mods.push('Alt')
  if (event.shiftKey) mods.push('Shift')
  const rawKey = event.key
  if (rawKey === 'Control' || rawKey === 'Alt' || rawKey === 'Shift' || rawKey === 'Meta') return null
  if (mods.length === 0) return null
  let key = rawKey
  if (rawKey === ' ') key = 'Space'
  else if (rawKey.length === 1) key = rawKey.toUpperCase()
  else if (/^F([1-9]|1[0-2])$/i.test(rawKey)) key = rawKey.toUpperCase()
  else return null
  return [...mods, key].join('+')
}

export interface SettingsProps {
  preferences: Preferences
  shelves: ShelfTab[]
  activeShelfId: string
  shortcutActive: boolean
  onUpdate: (patch: Partial<Preferences>) => void
  onSnap: (preset: SnapPreset) => void
  onSwitchShelf: (id: string) => void
  onCreateShelf: () => void
  onRenameShelf: (id: string, name: string) => void
  onDeleteShelf: (id: string) => void
  onNotify: (message: string) => void
}

export function Settings({
  preferences,
  shelves,
  activeShelfId,
  shortcutActive,
  onUpdate,
  onSnap,
  onSwitchShelf,
  onCreateShelf,
  onRenameShelf,
  onDeleteShelf,
  onNotify
}: SettingsProps) {
  const [tab, setTab] = useState<SettingsTab>('appearance')
  const [recording, setRecording] = useState(false)
  const [draftNames, setDraftNames] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!recording) return
    const capture = (event: KeyboardEvent) => {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') {
        setRecording(false)
        return
      }
      const accel = eventToAccelerator(event)
      if (!accel) {
        onNotify('Hold Ctrl, Alt, or Shift with a key')
        return
      }
      setRecording(false)
      onUpdate({ shortcut: accel })
    }
    window.addEventListener('keydown', capture, true)
    return () => window.removeEventListener('keydown', capture, true)
  }, [recording, onUpdate, onNotify])

  const minWidth = Math.round(minShelfWidth * preferences.scale)
  const slotPitch = preferences.density === 'compact' ? 90 : 103
  const approxSlots = Math.max(2, Math.floor((preferences.width - 28 * preferences.scale) / (slotPitch * preferences.scale)))

  function commitRename(shelf: ShelfTab) {
    const draft = draftNames[shelf.id]
    if (draft === undefined) return
    setDraftNames(prev => {
      const next = { ...prev }
      delete next[shelf.id]
      return next
    })
    const trimmed = draft.trim()
    if (trimmed && trimmed !== shelf.name) onRenameShelf(shelf.id, trimmed)
  }

  function applyScale(step: number) {
    const nextMin = Math.round(minShelfWidth * step)
    const nextWidth = Math.round(
      Math.max(nextMin, Math.min(maxShelfWidth, preferences.width * (step / preferences.scale)))
    )
    onUpdate({ scale: step, width: nextWidth })
  }

  return <section className="settings" aria-label="Settings">
    <div className="settings-tabs" role="tablist" aria-label="Settings sections">
      <button role="tab" aria-selected={tab === 'appearance'} onClick={() => setTab('appearance')}>Appearance</button>
      <button role="tab" aria-selected={tab === 'behavior'} onClick={() => setTab('behavior')}>Behavior</button>
      <button role="tab" aria-selected={tab === 'shelves'} onClick={() => setTab('shelves')}>Shelves</button>
      <button role="tab" aria-selected={tab === 'guide'} onClick={() => setTab('guide')}>Guide</button>
    </div>

    {tab === 'appearance' && <div className="settings-body" key="appearance">
      <div className="setting-row">
        <span className="setting-label">Skin</span>
        <div className="seg" role="group" aria-label="Skin">
          {skinSteps.map(skin => (
            <button key={skin} aria-pressed={preferences.skin === skin} onClick={() => onUpdate({ skin })}>
              {skinLabels[skin]}
            </button>
          ))}
        </div>
      </div>

      <div className="setting-row">
        <span className="setting-label">Theme</span>
        <div className="seg" role="group" aria-label="Theme">
          {(['system', 'dark', 'light'] as ThemeMode[]).map(mode => (
            <button key={mode} aria-pressed={preferences.theme === mode} onClick={() => onUpdate({ theme: mode })}>
              {mode === 'system' ? 'System' : mode === 'dark' ? 'Dark' : 'Light'}
            </button>
          ))}
        </div>
      </div>

      <div className="setting-row">
        <span className="setting-label">Accent</span>
        <div className="swatches" role="group" aria-label="Accent color">
          {accentOptions.map(option => (
            <button
              key={option.id}
              className="swatch"
              style={{ '--sw': option.color } as React.CSSProperties}
              aria-label={option.label}
              title={option.label}
              aria-pressed={preferences.accent === option.id}
              onClick={() => onUpdate({ accent: option.id })}
            />
          ))}
        </div>
      </div>

      <div className="setting-row">
        <span className="setting-label">UI scale</span>
        <div className="seg" role="group" aria-label="UI scale">
          {scaleSteps.map(step => (
            <button
              key={step}
              aria-pressed={Math.abs(preferences.scale - step) < 0.01}
              onClick={() => applyScale(step)}
            >
              {Math.round(step * 100)}%
            </button>
          ))}
        </div>
      </div>

      <div className="setting-row">
        <span className="setting-label">Rows &amp; density</span>
        <div className="shortcut-box">
          <div className="seg tight" role="group" aria-label="Shelf rows">
            {rowSteps.map(rows => (
              <button key={rows} aria-pressed={preferences.rows === rows} onClick={() => onUpdate({ rows })}>
                {rows}R
              </button>
            ))}
          </div>
          <div className="seg tight" role="group" aria-label="Shelf density">
            {densitySteps.map((density: DensityMode) => (
              <button
                key={density}
                aria-pressed={preferences.density === density}
                onClick={() => onUpdate({ density })}
              >
                {density === 'comfortable' ? 'Comfy' : 'Compact'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="width-group">
        <div className="setting-row">
          <span className="setting-label">Shelf width</span>
          <span className="setting-sub">{preferences.width} px · {approxSlots} slots</span>
        </div>
        <div className="width-line">
          <input
            className="width-slider"
            type="range"
            aria-label="Shelf width"
            min={minWidth}
            max={maxShelfWidth}
            step={2}
            value={Math.max(minWidth, Math.min(maxShelfWidth, preferences.width))}
            onChange={event => onUpdate({ width: Number(event.target.value) })}
          />
          <div className="seg tight" role="group" aria-label="Slot width presets">
            {[3, 4, 6, 8].map(slots => {
              const target = widthForSlots(slots, preferences.scale, preferences.density)
              return <button
                key={slots}
                aria-pressed={Math.abs(preferences.width - target) <= 8}
                onClick={() => onUpdate({ width: target })}
              >{slots}</button>
            })}
          </div>
        </div>
      </div>

      <div className="setting-row">
        <span className="setting-label">Corners &amp; opacity</span>
        <div className="shortcut-box">
          <div className="seg tight" role="group" aria-label="Corner style">
            {cornerSteps.map((corners: CornerStyle) => (
              <button
                key={corners}
                aria-pressed={preferences.corners === corners}
                onClick={() => onUpdate({ corners })}
              >
                {corners === 'soft' ? 'Soft' : 'Sharp'}
              </button>
            ))}
          </div>
          <div className="seg tight" role="group" aria-label="Unfocused opacity">
            {idleOpacitySteps.map((op: IdleOpacity) => (
              <button
                key={op}
                aria-pressed={preferences.idleOpacity === op}
                onClick={() => onUpdate({ idleOpacity: op })}
              >
                {Math.round(op * 100)}%
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="switch-grid">
        <label className="switch-cell">
          <span>Thumbnails</span>
          <button
            className="toggle"
            role="switch"
            aria-label="Show photo thumbnails"
            aria-checked={preferences.showThumbnails}
            onClick={() => onUpdate({ showThumbnails: !preferences.showThumbnails })}
          />
        </label>
        <label className="switch-cell">
          <span>Total size</span>
          <button
            className="toggle"
            role="switch"
            aria-label="Show combined size"
            aria-checked={preferences.showSizes}
            onClick={() => onUpdate({ showSizes: !preferences.showSizes })}
          />
        </label>
        <label className="switch-cell">
          <span>Folder hints</span>
          <button
            className="toggle"
            role="switch"
            aria-label="Show duplicate folder hints"
            aria-checked={preferences.showHints}
            onClick={() => onUpdate({ showHints: !preferences.showHints })}
          />
        </label>
        <label className="switch-cell">
          <span>Type badges</span>
          <button
            className="toggle"
            role="switch"
            aria-label="Show file extension badges"
            aria-checked={preferences.showBadges}
            onClick={() => onUpdate({ showBadges: !preferences.showBadges })}
          />
        </label>
      </div>
    </div>}

    {tab === 'behavior' && <div className="settings-body" key="behavior">
      <div className="setting-row">
        <span className="setting-label">Open position</span>
        <div className="seg tight" role="group" aria-label="Open position">
          {([
            ['cursor', 'Cursor'],
            ['remember', 'Remember'],
            ['center', 'Center'],
            ['edge-right', 'Right']
          ] as Array<[OpenPositionMode, string]>).map(([value, label]) => (
            <button key={value} aria-pressed={preferences.openPosition === value} onClick={() => onUpdate({ openPosition: value })}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="setting-row">
        <span className="setting-label">Snap window</span>
        <div className="seg tight" role="group" aria-label="Snap window">
          {snapChoices.map(choice => (
            <button key={choice.preset} onClick={() => onSnap(choice.preset)}>{choice.label}</button>
          ))}
        </div>
      </div>

      <div className="setting-row">
        <span className="setting-label">Double-click</span>
        <div className="seg tight" role="group" aria-label="Double-click action">
          {([
            ['peek', 'Quick Look'],
            ['open', 'Open'],
            ['reveal', 'Reveal'],
            ['none', 'Off']
          ] as Array<[DoubleClickAction, string]>).map(([value, label]) => (
            <button key={value} aria-pressed={preferences.doubleClickAction === value} onClick={() => onUpdate({ doubleClickAction: value })}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="setting-row">
        <span className="setting-label">After drag</span>
        <div className="seg" role="group" aria-label="After drag">
          {([
            ['keep', 'Keep'],
            ['deselect', 'Deselect'],
            ['hide', 'Hide']
          ] as Array<[AfterDragAction, string]>).map(([value, label]) => (
            <button key={value} aria-pressed={preferences.afterDrag === value} onClick={() => onUpdate({ afterDrag: value })}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="setting-row">
        <span className="setting-label">Motion</span>
        <div className="seg" role="group" aria-label="Motion">
          {([
            ['system', 'System'],
            ['subtle', 'Subtle'],
            ['reduced', 'Reduced']
          ] as Array<[MotionMode, string]>).map(([value, label]) => (
            <button key={value} aria-pressed={preferences.motion === value} onClick={() => onUpdate({ motion: value })}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="setting-row">
        <span className="setting-label">Default sort</span>
        <div className="seg" role="group" aria-label="Default sort">
          {(['added', 'name', 'type', 'size'] as SortMode[]).map(mode => (
            <button key={mode} aria-pressed={preferences.sortBy === mode} onClick={() => onUpdate({ sortBy: mode })}>
              {mode === 'added' ? 'Manual' : mode === 'name' ? 'Name' : mode === 'type' ? 'Type' : 'Size'}
            </button>
          ))}
        </div>
      </div>

      <div className="setting-row">
        <span className="setting-label">Clear all shelves after inactivity</span>
        <div className="seg" role="group" aria-label="Clear all shelves after inactivity">
          {idleChoices.map(choice => (
            <button
              key={choice.value}
              aria-pressed={preferences.idleClearMinutes === choice.value}
              onClick={() => onUpdate({ idleClearMinutes: choice.value })}
            >
              {choice.label}
            </button>
          ))}
        </div>
      </div>

      <div className="switch-grid cols-3">
        <label className="switch-cell">
          <span>Always on top</span>
          <button
            className="toggle"
            role="switch"
            aria-label="Always on top"
            aria-checked={preferences.alwaysOnTop}
            onClick={() => onUpdate({ alwaysOnTop: !preferences.alwaysOnTop })}
          />
        </label>
        <label className="switch-cell">
          <span>Hide when I switch apps</span>
          <button
            className="toggle"
            role="switch"
            aria-label="Hide when unfocused"
            aria-checked={preferences.autoHideOnBlur}
            onClick={() => onUpdate({ autoHideOnBlur: !preferences.autoHideOnBlur })}
          />
        </label>
        <label className="switch-cell">
          <span>Ask before clearing</span>
          <button
            className="toggle"
            role="switch"
            aria-label="Confirm before clearing shelf"
            aria-checked={preferences.confirmClear}
            onClick={() => onUpdate({ confirmClear: !preferences.confirmClear })}
          />
        </label>
      </div>
    </div>}

    {tab === 'shelves' && <div className="settings-body" key="shelves">
      <div className="setting-row">
        <span className="setting-label">Show or hide shelf</span>
        <div className="shortcut-box">
          <button
            className="chip-btn"
            data-recording={recording}
            onClick={() => setRecording(prev => !prev)}
          >
            {recording ? 'Press keys…' : displayAccelerator(preferences.shortcut)}
          </button>
          <button
            className="chip-btn"
            onClick={() => { setRecording(false); onUpdate({ shortcut: 'Control+Alt+Space' }) }}
            disabled={preferences.shortcut === 'Control+Alt+Space'}
          >
            Default
          </button>
        </div>
      </div>
      {!shortcutActive && <p className="settings-note">That shortcut is unavailable. Try another one or click the tray icon.</p>}

      <div className="setting-row">
        <span className="setting-label">Shelves ({shelves.length}/4)</span>
        <button className="chip-btn" disabled={shelves.length >= 4} onClick={onCreateShelf}>
          New shelf
        </button>
      </div>

      <div className="shelf-list">
        {shelves.map((shelf, index) => (
          <div key={shelf.id} className="shelf-item" data-active={shelf.id === activeShelfId}>
            <input
              aria-label={`Shelf ${index + 1} name`}
              maxLength={20}
              value={draftNames[shelf.id] ?? shelf.name}
              onChange={event => setDraftNames(prev => ({ ...prev, [shelf.id]: event.target.value }))}
              onBlur={() => commitRename(shelf)}
              onKeyDown={event => {
                if (event.key === 'Enter') event.currentTarget.blur()
                else if (event.key === 'Escape') {
                  event.stopPropagation()
                  setDraftNames(prev => {
                    const next = { ...prev }
                    delete next[shelf.id]
                    return next
                  })
                  event.currentTarget.blur()
                }
              }}
            />
            <span className="shelf-item-count">{shelf.count}</span>
            {shelf.id !== activeShelfId && (
              <button onClick={() => onSwitchShelf(shelf.id)}>Open</button>
            )}
            <button
              disabled={shelves.length <= 1}
              aria-label={`Delete ${shelf.name}`}
              onClick={() => onDeleteShelf(shelf.id)}
            >
              Delete
            </button>
          </div>
        ))}
      </div>

      <div className="info-card">
        Use <strong>Ctrl+1</strong> through <strong>Ctrl+4</strong> to switch shelves. Right-click a file to move it between shelves.
      </div>
    </div>}

    {tab === 'guide' && <div className="settings-body" key="guide">
      <p className="guide-lead">
        Adding a file to the shelf leaves it in its original folder.
      </p>

      <div className="guide-grid">
        {guideCards.map(card => (
          <div key={card.num} className="guide-card">
            <div className="guide-card-head">
              <span className="guide-num">{card.num}</span>
              <span>{card.title}</span>
            </div>
            <p>{card.body}</p>
          </div>
        ))}
      </div>

      <div className="shortcut-grid" aria-label="Shortcut reference">
        <span><b>Space</b>Quick Look</span>
        <span><b>Ctrl+O / V</b>Add or paste</span>
        <span><b>Ctrl+F</b>Filter files</span>
        <span><b>Alt+←/→</b>Reorder item</span>
        <span><b>Ctrl+C</b>Copy paths</span>
        <span><b>Ctrl+Z / Y</b>Undo &amp; redo</span>
        <span><b>Ctrl+P</b>Pin on top</span>
        <span><b>Ctrl+1–4</b>Switch shelves</span>
      </div>

      <div className="info-card">
        <strong>Remove</strong> and <strong>Clear</strong> only affect the shelf. Closing the window hides it. Quitting empties every shelf.
      </div>
    </div>}
  </section>
}
