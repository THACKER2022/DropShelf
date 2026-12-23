import { useEffect, useLayoutEffect, useRef, useState, useEffectEvent } from 'react'
import { defaultPreferences } from '../core/preferences.ts'
import {
  capacity, dismissDurationMs, dragGroup, nextFocusId, readableSize, selectRange, toggle,
  type Item, type PeekResult, type ResizeEdge, type ShelfBridge, type ShelfEvent, type WorkspaceSnapshot
} from '../core/shelf.ts'
import { Artwork } from './Artwork.tsx'
import { QuickLook } from './QuickLook.tsx'
import { useReflow } from './reflow.ts'
import { Settings } from './Settings.tsx'

type TypeFilter = 'all' | 'photo' | 'doc' | 'media' | 'folder'

const filterChips: Array<{ id: TypeFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'photo', label: 'Photos' },
  { id: 'doc', label: 'Docs' },
  { id: 'media', label: 'Media' },
  { id: 'folder', label: 'Folders' }
]

const initialSnapshot: WorkspaceSnapshot = {
  items: [],
  canUndo: false,
  canRedo: false,
  activeShelfId: 'main',
  shelves: [{ id: 'main', name: 'Main', count: 0 }],
  preferences: defaultPreferences,
  shortcutActive: true
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable
}

function matchesType(item: Item, filter: TypeFilter): boolean {
  if (filter === 'all') return true
  if (filter === 'photo') return item.kind === 'photo'
  if (filter === 'doc') return item.kind === 'pdf' || item.kind === 'file'
  if (filter === 'media') return item.kind === 'audio' || item.kind === 'video'
  return item.kind === 'folder'
}

export function Shelf({ bridge }: { bridge: ShelfBridge }) {
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(initialSnapshot)
  const [selected, setSelected] = useState<string[]>([])
  const [anchorId, setAnchorId] = useState<string | null>(null)
  const [accepting, setAccepting] = useState(false)
  const [message, setMessage] = useState('')
  const [noteSeq, setNoteSeq] = useState(0)
  const [gesture, setGesture] = useState<string[]>([])
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [peekId, setPeekId] = useState<string | null>(null)
  const [peekData, setPeekData] = useState<PeekResult | null>(null)
  const [peekLoading, setPeekLoading] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const [filterQuery, setFilterQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [scrollFade, setScrollFade] = useState<{ left: boolean; right: boolean }>({ left: false, right: false })
  const [windowFocused, setWindowFocused] = useState(true)
  const [hovered, setHovered] = useState(false)
  const [confirmingClear, setConfirmingClear] = useState(false)

  const { items, canUndo, canRedo, activeShelfId, shelves, preferences, shortcutActive } = snapshot
  const normalizedQuery = filterQuery.trim().toLowerCase()
  const visibleItems = items.filter(item =>
    matchesType(item, typeFilter) &&
    (!normalizedQuery || item.name.toLowerCase().includes(normalizedQuery))
  )
  const peekItem = peekId ? (items.find(item => item.id === peekId) ?? null) : null
  const peekIndex = peekItem ? visibleItems.findIndex(item => item.id === peekItem.id) : -1
  const missingCount = items.filter(item => item.missing).length
  const multiRow = preferences.rows > 1

  const { row, remember } = useReflow(visibleItems)
  const root = useRef<HTMLElement>(null)
  const undoButton = useRef<HTMLButtonElement>(null)
  const emptyButton = useRef<HTMLButtonElement>(null)
  const filterInput = useRef<HTMLInputElement>(null)
  const noteTimer = useRef(0)
  const confirmTimer = useRef(0)
  const pendingFocus = useRef<{ prevIds: string[]; focusedId: string | null } | null>(null)
  const movingPointer = useRef<number | null>(null)
  const resizingPointer = useRef<number | null>(null)

  const prefersReduced = () =>
    preferences.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches

  function resetConfirmClear() {
    clearTimeout(confirmTimer.current)
    setConfirmingClear(false)
  }

  function updateSettings(open: boolean) {
    resetConfirmClear()
    if (open && peekId) {
      setPeekId(null)
      setPeekData(null)
      bridge.setPeekOpen?.(false)
    }
    setSettingsOpen(open)
    bridge.setSettingsOpen?.(open)
  }

  function closePeek() {
    const idToFocus = peekId
    setPeekId(null)
    setPeekData(null)
    setPeekLoading(false)
    bridge.setPeekOpen?.(false)
    if (idToFocus) {
      requestAnimationFrame(() => {
        row.current?.querySelector<HTMLButtonElement>(
          `[data-key="${CSS.escape(idToFocus)}"] .entry`
        )?.focus()
      })
    }
  }

  const openPeek = useEffectEvent(async (id: string) => {
    if (!bridge.peek) return
    resetConfirmClear()
    if (settingsOpen) {
      setSettingsOpen(false)
      bridge.setSettingsOpen?.(false)
    }
    setPeekId(id)
    setPeekData(null)
    setPeekLoading(true)
    bridge.setPeekOpen?.(true)
    try {
      const result = await bridge.peek(id)
      setPeekData(result)
    } finally {
      setPeekLoading(false)
    }
  })

  function stepPeek(delta: -1 | 1) {
    const list = visibleItems.length > 0 ? visibleItems : items
    if (list.length <= 1 || !peekId) return
    const idx = list.findIndex(item => item.id === peekId)
    const nextIdx = idx === -1 ? 0 : (idx + delta + list.length) % list.length
    const target = list[nextIdx]
    if (target) void openPeek(target.id)
  }

  function updateFade() {
    const node = row.current
    if (!node || multiRow) {
      setScrollFade(prev => (!prev.left && !prev.right ? prev : { left: false, right: false }))
      return
    }
    const left = node.scrollLeft > 2
    const right = node.scrollLeft + node.clientWidth < node.scrollWidth - 2
    setScrollFade(prev => (prev.left === left && prev.right === right ? prev : { left, right }))
  }

  const notify = useEffectEvent((text: string) => {
    setMessage(text)
    setNoteSeq(seq => seq + 1)
    clearTimeout(noteTimer.current)
    noteTimer.current = window.setTimeout(() => setMessage(''), 2500)
  })

  const receive = useEffectEvent((next: WorkspaceSnapshot) => {
    remember()
    setSnapshot(next)
    setGesture([])
    setSelected(prev => prev.filter(id => next.items.some(item => item.id === id)))
    if (next.items.length !== items.length) resetConfirmClear()
    if (peekId && !next.items.some(item => item.id === peekId)) {
      setPeekId(null)
      setPeekData(null)
      bridge.setPeekOpen?.(false)
    }
    if (next.activeShelfId !== activeShelfId) {
      resetConfirmClear()
      setAnchorId(null)
      setFilterQuery('')
      setTypeFilter('all')
      setFilterOpen(false)
      if (peekId) {
        setPeekId(null)
        setPeekData(null)
        bridge.setPeekOpen?.(false)
      }
    }
  })

  const handleEvent = useEffectEvent((kind: ShelfEvent) => {
    if (kind === 'drag-end') {
      setGesture([])
      return
    }
    if (kind === 'clear-selection') {
      setSelected([])
      setAnchorId(null)
      return
    }
    if (kind === 'open-settings') {
      updateSettings(true)
      return
    }
    setAccepting(false)
    setGesture([])
    const frame = root.current
    if (!frame) return
    if (prefersReduced()) {
      frame.getAnimations().forEach(motion => motion.cancel())
      return
    }
    const running = frame.getAnimations().some(motion => motion.playState === 'running')
    const computed = getComputedStyle(frame)
    const fromOpacity = Number(computed.opacity)
    const fromTransform = computed.transform
    frame.getAnimations().forEach(motion => motion.cancel())
    if (kind === 'hide') {
      frame.animate(
        [
          running ? { opacity: fromOpacity, transform: fromTransform } : { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'translateY(3.5px) scale(.965)' }
        ],
        { duration: dismissDurationMs, easing: 'cubic-bezier(.2,.82,.2,1)', fill: 'forwards' }
      )
    } else if (kind === 'mount') {
      frame.animate(
        [{ opacity: 0.1, transform: 'translateY(6px) scale(.97)' }, { opacity: 1, transform: 'none' }],
        { duration: 230, easing: 'cubic-bezier(.2,.82,.2,1)' }
      )
    } else {
      frame.animate(
        [
          running ? { opacity: fromOpacity, transform: fromTransform } : { opacity: 0, transform: 'translateY(5px) scale(.97)' },
          { opacity: 1, transform: 'none' }
        ],
        { duration: 180, easing: 'cubic-bezier(.2,.82,.2,1)' }
      )
    }
  })

  useEffect(() => {
    const unsubscribe = bridge.listen(
      state => receive(state),
      text => notify(text),
      kind => handleEvent(kind),
      id => void openPeek(id)
    )
    return () => {
      unsubscribe()
      clearTimeout(noteTimer.current)
      clearTimeout(confirmTimer.current)
    }
  }, [bridge])

  useLayoutEffect(() => {
    updateFade()
    const node = row.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(updateFade)
    observer.observe(node)
    return () => observer.disconnect()
  }, [visibleItems.length, preferences.width, preferences.scale, preferences.rows, preferences.density, settingsOpen, peekId])

  useEffect(() => {
    if (filterOpen) filterInput.current?.focus()
  }, [filterOpen])

  useLayoutEffect(() => {
    const request = pendingFocus.current
    if (!request) return
    pendingFocus.current = null
    const active = document.activeElement
    if (active && active !== document.body && root.current?.contains(active)) return
    const targetId = nextFocusId(request.prevIds, visibleItems.map(item => item.id), request.focusedId)
    if (targetId && row.current) {
      const target = row.current.querySelector<HTMLButtonElement>(
        `[data-key="${CSS.escape(targetId)}"] .entry`
      )
      if (target) {
        target.focus()
        return
      }
    }
    if (canUndo && undoButton.current) undoButton.current.focus()
    else emptyButton.current?.focus()
  }, [items, canUndo, row, visibleItems])

  function removeItems(ids: string[]) {
    if (!ids.length) return
    resetConfirmClear()
    const active = document.activeElement as HTMLElement | null
    const focusedId = active?.closest<HTMLElement>('[data-key]')?.dataset.key ?? null
    pendingFocus.current = { prevIds: visibleItems.map(item => item.id), focusedId }
    bridge.remove(ids)
  }

  function handleClearClick() {
    if (!selected.length && preferences.confirmClear && shown.length >= 2 && !confirmingClear) {
      setConfirmingClear(true)
      clearTimeout(confirmTimer.current)
      confirmTimer.current = window.setTimeout(() => setConfirmingClear(false), 3000)
      return
    }
    removeItems(shown.map(item => item.id))
  }

  const keyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!root.current?.getClientRects().length || event.altKey || event.defaultPrevented) return
    const key = event.key.toLowerCase()
    const command = event.ctrlKey || event.metaKey
    const typing = isTypingTarget(event.target)

    if (key === 'escape') {
      if (confirmingClear) {
        resetConfirmClear()
      } else if (peekId) {
        closePeek()
      } else if (filterOpen) {
        setFilterOpen(false)
        setFilterQuery('')
        setTypeFilter('all')
      } else if (settingsOpen) {
        updateSettings(false)
      } else if (selected.length) {
        setSelected([])
      } else {
        bridge.hide()
      }
      event.preventDefault()
      return
    }
    if (command && key === ',') {
      updateSettings(!settingsOpen)
      event.preventDefault()
      return
    }
    if (command && key === 'p') {
      bridge.updatePreferences?.({ alwaysOnTop: !preferences.alwaysOnTop })
      notify(preferences.alwaysOnTop ? 'Unpinned' : 'Pinned on top')
      event.preventDefault()
      return
    }
    if (command && key === 'f' && !settingsOpen && !peekId) {
      setFilterOpen(prev => {
        if (prev) {
          setFilterQuery('')
          setTypeFilter('all')
        }
        return !prev
      })
      event.preventDefault()
      return
    }
    if (command && /^[1-4]$/.test(key)) {
      const target = shelves[Number(key) - 1]
      if (target) {
        bridge.switchShelf?.(target.id)
        event.preventDefault()
      }
      return
    }
    if (typing) return
    if (peekId && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      stepPeek(event.key === 'ArrowLeft' ? -1 : 1)
      event.preventDefault()
      return
    }
    if (key === ' ' && !command && !settingsOpen && bridge.peek) {
      if (peekId) {
        closePeek()
        event.preventDefault()
        return
      }
      const activeId = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-key]')?.dataset.key
      const targetId = selected[0] ?? activeId
      if (targetId) {
        void openPeek(targetId)
        event.preventDefault()
      }
      return
    }
    if (command && key === 'o') bridge.choose()
    else if (command && key === 'v') bridge.pasteFiles?.()
    else if (command && key === 'c' && selected.length) bridge.copyPaths?.(selected)
    else if (command && key === 'a' && !settingsOpen && !peekId) setSelected(visibleItems.map(item => item.id))
    else if (command && key === 'y') bridge.redo?.()
    else if (command && key === 'z' && event.shiftKey) bridge.redo?.()
    else if (command && key === 'z' && !event.shiftKey) bridge.undo()
    else if (key === 'delete' && selected.length && !settingsOpen && !peekId) removeItems(selected)
    else return
    event.preventDefault()
  })

  useEffect(() => {
    const keys = (event: KeyboardEvent) => keyDown(event)
    const reset = () => { setAccepting(false); setGesture([]) }
    const onFocus = () => setWindowFocused(true)
    const onBlur = () => { reset(); setWindowFocused(false) }
    const visibility = () => {
      if (document.hidden) {
        reset()
        root.current?.getAnimations().forEach(motion => motion.cancel())
      }
    }
    window.addEventListener('keydown', keys)
    window.addEventListener('dragend', reset)
    window.addEventListener('drop', reset)
    window.addEventListener('focus', onFocus)
    window.addEventListener('blur', onBlur)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('keydown', keys)
      window.removeEventListener('dragend', reset)
      window.removeEventListener('drop', reset)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('blur', onBlur)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [])

  const count = selected.length || visibleItems.length
  const shown = selected.length ? visibleItems.filter(file => selected.includes(file.id)) : visibleItems
  const bytes = shown.reduce((total, item) => total + (item.bytes ?? 0), 0)
  const hasSize = preferences.showSizes && count > 0 && shown.every(item => item.bytes !== null && !item.missing)
  const summary = selected.length
    ? `${count} selected`
    : (normalizedQuery || typeFilter !== 'all')
      ? `${visibleItems.length} of ${items.length}`
      : `${count} ${count === 1 ? 'item' : 'items'}`

  const description = settingsOpen
    ? 'Settings save automatically'
    : peekItem
      ? 'Space to close · ←/→ browse'
      : items.length
        ? summary + (hasSize ? ' · ' + readableSize(bytes) : '')
        : canUndo ? 'Shelf cleared' : 'Files and folders'

  function handleEntryKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, itemId: string, index: number) {
    if (event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault()
      event.stopPropagation()
      bridge.reorder?.(itemId, event.key === 'ArrowLeft' ? -1 : 1)
      return
    }
    if ((event.ctrlKey || event.metaKey) && (event.key === ' ' || event.key === 'Enter')) {
      event.preventDefault()
      setAnchorId(itemId)
      setSelected(prev => toggle(prev, itemId))
      return
    }
    let nextIndex = -1
    if (event.key === 'ArrowRight') nextIndex = Math.min(visibleItems.length - 1, index + 1)
    else if (event.key === 'ArrowLeft') nextIndex = Math.max(0, index - 1)
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = visibleItems.length - 1
    else return
    event.preventDefault()
    const nextItem = visibleItems[nextIndex]
    if (!nextItem || !row.current) return
    const button = row.current.querySelector<HTMLButtonElement>(
      `[data-key="${CSS.escape(nextItem.id)}"] .entry`
    )
    button?.focus()
    button?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  function handleEntryDoubleClick(item: Item) {
    const action = preferences.doubleClickAction
    if (action === 'none') return
    if (action === 'peek') {
      void openPeek(item.id)
    } else if (action === 'open' && !item.missing) {
      bridge.openExternal?.(item.id)
    } else if (action === 'reveal' && !item.missing) {
      bridge.revealInFolder?.(item.id)
    }
  }

  function startResize(edge: ResizeEdge, event: React.PointerEvent<HTMLElement>) {
    if (event.button !== 0) return
    resizingPointer.current = event.pointerId
    event.currentTarget.setPointerCapture(event.pointerId)
    bridge.resizeStart?.(edge)
  }

  function endMove(event: React.PointerEvent<HTMLElement>) {
    if (movingPointer.current !== event.pointerId) return
    movingPointer.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    bridge.moveEnd?.()
  }

  function endResize(event: React.PointerEvent<HTMLElement>) {
    if (resizingPointer.current !== event.pointerId) return
    resizingPointer.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    bridge.resizeEnd?.()
  }

  const compact = preferences.width < Math.round(410 * preferences.scale)
  const multishelf = shelves.length > 1
  const idleFade = !windowFocused && !hovered && !accepting && !settingsOpen && !peekItem && preferences.idleOpacity < 1
  const frameStyle = {
    '--s': preferences.scale,
    ...(idleFade ? { opacity: preferences.idleOpacity } : {})
  } as React.CSSProperties

  return <main
    ref={root}
    className="shelf"
    aria-label="DropShelf"
    data-skin={preferences.skin}
    data-theme={preferences.theme}
    data-accent={preferences.accent}
    data-density={preferences.density}
    data-corners={preferences.corners}
    data-badges={preferences.showBadges}
    data-motion={preferences.motion}
    data-compact={compact}
    data-multishelf={multishelf}
    data-accepting={accepting}
    style={frameStyle}
    onPointerEnter={() => setHovered(true)}
    onPointerLeave={() => setHovered(false)}
    onDragOver={event => {
      event.preventDefault()
      const hasFiles = event.dataTransfer.types.includes('Files')
      event.dataTransfer.dropEffect = hasFiles ? 'copy' : 'none'
      setAccepting(hasFiles)
    }}
    onDragLeave={event => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setAccepting(false)
    }}
    onDrop={event => {
      event.preventDefault()
      setAccepting(false)
    }}
    onPointerMove={() => { if (gesture.length) setGesture([]) }}
  >
    <header
      className="handle"
      onPointerDown={event => {
        if (event.button !== 0 || (event.target as HTMLElement).closest('button')) return
        movingPointer.current = event.pointerId
        event.currentTarget.setPointerCapture(event.pointerId)
        bridge.moveStart?.()
      }}
      onPointerMove={event => {
        if (movingPointer.current !== event.pointerId) return
        bridge.moveStep?.()
      }}
      onPointerUp={endMove}
      onPointerCancel={endMove}
      onLostPointerCapture={endMove}
    >
      <span className="brand"><img src="tray.png" width="22" height="22" draggable={false} alt="" />DropShelf</span>
      {multishelf ? (
        <div className="shelf-tabs" role="tablist" aria-label="Shelves">
          {shelves.map(shelf => (
            <button
              key={shelf.id}
              className="shelf-tab"
              role="tab"
              aria-selected={shelf.id === activeShelfId}
              title={`${shelf.name} (${shelf.count})`}
              onClick={() => bridge.switchShelf?.(shelf.id)}
            >
              <span>{shelf.name}</span>
              {shelf.count > 0 && <span className="tab-count">{shelf.count}</span>}
            </button>
          ))}
        </div>
      ) : (
        <span className="spacer" />
      )}
      <span className="grip" aria-hidden="true" />
      <button aria-label="Add files" title="Add files (Ctrl+O)" onClick={bridge.choose}>
        <svg viewBox="0 0 20 20"><path d="M10 4v12M4 10h12" /></svg>
      </button>
      <button
        aria-label="Always on top"
        aria-pressed={preferences.alwaysOnTop}
        title={preferences.alwaysOnTop ? 'Pinned on top (Ctrl+P)' : 'Pin on top (Ctrl+P)'}
        onClick={() => {
          const next = !preferences.alwaysOnTop
          bridge.updatePreferences?.({ alwaysOnTop: next })
          notify(next ? 'Pinned on top' : 'Unpinned')
        }}
      >
        <svg viewBox="0 0 20 20">
          <path d="M7 4h6l-1 5 2 2v1H6v-1l2-2-1-5Z" />
          <path d="M10 12v5" />
        </svg>
      </button>
      <button
        aria-label="Settings"
        aria-pressed={settingsOpen}
        title="Settings & Guide (Ctrl+,)"
        onClick={() => updateSettings(!settingsOpen)}
      >
        <svg viewBox="0 0 20 20">
          <path d="M4 6h12M4 10h12M4 14h12" />
          <circle cx="7" cy="6" r="1.6" fill="currentColor" stroke="none" />
          <circle cx="13" cy="10" r="1.6" fill="currentColor" stroke="none" />
          <circle cx="8" cy="14" r="1.6" fill="currentColor" stroke="none" />
        </svg>
      </button>
      <button aria-label="Hide shelf" title="Hide shelf (Esc)" onClick={bridge.hide}>
        <svg viewBox="0 0 20 20"><path d="m5 5 10 10M15 5 5 15" /></svg>
      </button>
    </header>

    {settingsOpen ? (
      <Settings
        preferences={preferences}
        shelves={shelves}
        activeShelfId={activeShelfId}
        shortcutActive={shortcutActive}
        onUpdate={patch => bridge.updatePreferences?.(patch)}
        onSnap={preset => bridge.snapPosition?.(preset)}
        onSwitchShelf={id => bridge.switchShelf?.(id)}
        onCreateShelf={() => bridge.createShelf?.()}
        onRenameShelf={(id, name) => bridge.renameShelf?.(id, name)}
        onDeleteShelf={id => bridge.deleteShelf?.(id)}
        onNotify={text => notify(text)}
      />
    ) : peekItem ? (
      <QuickLook
        item={peekItem}
        peek={peekData}
        loading={peekLoading}
        {...(peekIndex >= 0 ? { index: peekIndex, total: visibleItems.length } : {})}
        onPrev={() => stepPeek(-1)}
        onNext={() => stepPeek(1)}
      />
    ) : (
      <div
        className="rack"
        data-multi-row={multiRow}
        data-filtered={filterOpen}
        onContextMenu={event => {
          event.preventDefault()
          bridge.openContextMenu?.()
        }}
      >
        {filterOpen && (
          <div className="filter-bar">
            <input
              ref={filterInput}
              aria-label="Filter items"
              placeholder="Filter items…"
              value={filterQuery}
              onChange={event => setFilterQuery(event.target.value)}
            />
            <div className="filter-chips" role="group" aria-label="Filter by type">
              {filterChips.map(chip => (
                <button
                  key={chip.id}
                  aria-pressed={typeFilter === chip.id}
                  onClick={() => setTypeFilter(chip.id)}
                >{chip.label}</button>
              ))}
            </div>
            <span className="filter-count">{visibleItems.length}/{items.length}</span>
            <button
              aria-label="Close filter"
              onClick={() => { setFilterOpen(false); setFilterQuery(''); setTypeFilter('all') }}
            >×</button>
          </div>
        )}
        <div
          className="rack-stage"
          data-multi-row={multiRow}
          data-filtered={filterOpen}
          data-fade-left={scrollFade.left}
          data-fade-right={scrollFade.right}
        >
          {!items.length && <button ref={emptyButton} className="empty" onClick={bridge.choose}>
            <svg viewBox="0 0 26 26" aria-hidden="true">
              <path d="M13 3v12m-5-5 5 5 5-5M4 16v3q0 3 3 3h12q3 0 3-3v-3" />
            </svg>
            <span>{accepting ? 'Release to add' : 'Drop files here'}</span>
          </button>}
          {items.length > 0 && visibleItems.length === 0 && (
            <div className="empty-filter">No matching items</div>
          )}
          <div
            className="row"
            data-multi-row={multiRow}
            ref={row}
            onScroll={updateFade}
            onWheel={event => {
              if (!multiRow && !event.deltaX) event.currentTarget.scrollLeft += event.deltaY
            }}
          >
            {visibleItems.map((item, index) => {
              const active = selected.includes(item.id)
              const showHint = preferences.showHints && Boolean(item.hint)
              const title = item.missing
                ? `${item.name} (unavailable)`
                : showHint
                  ? `${item.name} (${item.hint})`
                  : item.name
              const { preview: _preview, ...withoutPreview } = item
              const shownItem = preferences.showThumbnails ? item : withoutPreview
              return <div className="slot" key={item.id} data-key={item.id}>
                <button
                  className="entry" aria-label={title} aria-pressed={active} title={title}
                  draggable={!item.missing} data-missing={!!item.missing}
                  data-hint={showHint}
                  data-lifted={gesture.includes(item.id)}
                  onClick={event => {
                    if (event.shiftKey && anchorId) {
                      setSelected(selectRange(visibleItems, anchorId, item.id))
                    } else if (event.ctrlKey || event.metaKey) {
                      setAnchorId(item.id)
                      setSelected(prev => toggle(prev, item.id))
                    } else {
                      setAnchorId(item.id)
                      setSelected(active && selected.length === 1 ? [] : [item.id])
                    }
                  }}
                  onDoubleClick={() => handleEntryDoubleClick(item)}
                  onKeyDown={event => handleEntryKeyDown(event, item.id, index)}
                  onContextMenu={event => {
                    event.preventDefault()
                    event.stopPropagation()
                    bridge.openContextMenu?.(item.id)
                  }}
                  onDragStart={event => {
                    event.preventDefault()
                    const group = dragGroup(visibleItems, selected, item.id)
                    setGesture(group)
                    bridge.drag(group)
                  }}
                >
                  <span className="arrival" style={{ '--stagger': Math.min(index, 5) } as React.CSSProperties}>
                    <span className="art">
                      <span className="art-scale"><Artwork item={shownItem} /></span>
                    </span>
                  </span>
                  <span className="caption-wrap">
                    <span className="filename" dir="auto">{item.name}</span>
                    {showHint && <span className="hint" dir="auto">{item.hint}</span>}
                  </span>
                </button>
              </div>
            })}
          </div>
        </div>
      </div>
    )}

    <footer className="foot">
      <span key={message ? `n-${noteSeq}` : 'desc'} data-note={Boolean(message)} role="status" aria-live="polite">
        {message || (accepting ? (items.length >= capacity ? 'Shelf full' : 'Release to add') : description)}
      </span>
      {settingsOpen ? (
        <>
          <button onClick={() => bridge.resetPreferences?.()}>Reset</button>
          <button onClick={() => updateSettings(false)}>Done</button>
        </>
      ) : peekItem ? (
        <>
          {!peekItem.missing && <button onClick={() => bridge.openExternal?.(peekItem.id)}>Open</button>}
          {!peekItem.missing && <button onClick={() => bridge.revealInFolder?.(peekItem.id)}>Reveal</button>}
          <button onClick={() => bridge.copyPaths?.([peekItem.id])}>Copy path</button>
          <button onClick={closePeek}>Back</button>
        </>
      ) : (
        <>
          {missingCount > 0 && (
            <button title="Remove missing items from this shelf" onClick={() => bridge.removeMissing?.()}>
              Remove missing
            </button>
          )}
          {items.length >= 5 && !filterOpen && (
            <button
              className="icon-btn"
              aria-label="Filter items"
              title="Filter items (Ctrl+F)"
              onClick={() => setFilterOpen(true)}
            >
              <svg viewBox="0 0 20 20"><circle cx="9" cy="9" r="5" /><path d="m13 13 4 4" /></svg>
            </button>
          )}
          {selected.length >= 2 && (
            <button title="Compress selection to ZIP" onClick={() => bridge.compressZip?.(selected)}>Zip</button>
          )}
          {canUndo && <button ref={undoButton} title="Undo (Ctrl+Z)" onClick={bridge.undo}>Undo</button>}
          {canRedo && <button title="Redo (Ctrl+Y)" onClick={() => bridge.redo?.()}>Redo</button>}
          {items.length > 0 && <button
            className={confirmingClear ? 'danger-confirm' : undefined}
            title={selected.length ? 'Remove selection from shelf' : 'Clear shelf'}
            onClick={handleClearClick}
          >{selected.length ? 'Remove' : confirmingClear ? `Clear ${shown.length}?` : 'Clear'}</button>}
        </>
      )}
    </footer>

    {!settingsOpen && !peekItem && (
      <>
        {(['left', 'right', 'bottom', 'bottom-left', 'bottom-right'] as ResizeEdge[]).map(edge => (
          <div
            key={edge}
            className={`resize-edge ${edge}`}
            aria-hidden="true"
            onPointerDown={event => startResize(edge, event)}
            onPointerMove={event => {
              if (resizingPointer.current !== event.pointerId) return
              bridge.resizeStep?.()
            }}
            onPointerUp={endResize}
            onPointerCancel={endResize}
            onLostPointerCapture={endResize}
          />
        ))}
      </>
    )}
  </main>
}
