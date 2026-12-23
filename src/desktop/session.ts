import { clipboard, dialog, ipcMain, Menu, nativeImage, screen, shell } from 'electron'
import type { BrowserWindow, IpcMainEvent, MenuItemConstructorOptions, NativeImage } from 'electron'
import { join, dirname } from 'node:path'
import {
  densityMetrics, maxShelfWidth, minShelfWidth, rowsForHeight, skinSteps,
  type Preferences, type ShelfRows, type SkinId, type SnapPreset, type SortMode
} from '../core/preferences.ts'
import {
  capacity, computeNameHints,
  type PeekResult, type ResizeEdge, type ShelfEvent, type WorkspaceSnapshot
} from '../core/shelf.ts'
import { comparatorFor, Workspace } from '../core/workspace.ts'
import { parseCFHDrop, parseFileNameW, parseUriList } from './cfhdrop.ts'
import type { Reference } from './collection.ts'
import { stampCountBadge } from './dragicon.ts'
import { inspect, refresh } from './files.ts'
import { readItemPeek } from './preview.ts'
import { zipReferencesToFile } from './zip.ts'

export interface SessionOptions {
  startupNote?: string | undefined
  getPreferences: () => Preferences
  isShortcutActive: () => boolean
  onHide?: (() => void) | undefined
  onActivity?: (() => void) | undefined
  onSettingsOpen?: ((open: boolean) => void) | undefined
  onPeekOpen?: ((open: boolean) => void) | undefined
  onSnapPosition?: ((preset: SnapPreset) => void) | undefined
  onUpdatePreferences?: ((patch: unknown) => void) | undefined
  onResetPreferences?: (() => void) | undefined
  onMoveCommit?: ((x: number, y: number) => void) | undefined
  onSizeCommit?: ((width: number, rows: ShelfRows) => void) | undefined
}

const sortModes = new Set<string>(['added', 'name', 'type', 'size'])
const snapPresets = new Set<string>(['cursor', 'left', 'right', 'top', 'center', 'bottom-right'])
const resizeEdges = new Set<string>(['left', 'right', 'bottom', 'bottom-left', 'bottom-right'])
const skinLabels: Record<SkinId, string> = {
  studio: 'Studio',
  obsidian: 'Obsidian',
  frosted: 'Frosted',
  warm: 'Warm'
}

export function connectShelf(
  window: BrowserWindow,
  page: string,
  icon: NativeImage,
  options: SessionOptions
) {
  const workspace = new Workspace()
  const view = window.webContents
  const iconSize = icon.isEmpty() ? { width: 0, height: 0 } : icon.getSize()
  const dragIcon = !icon.isEmpty() && (iconSize.width > 64 || iconSize.height > 64)
    ? icon.resize({ width: 48, height: 48 })
    : icon
  const badgeCache = new Map<number, NativeImage>()

  function dragIconForCount(count: number): NativeImage {
    if (count <= 1 || dragIcon.isEmpty()) return dragIcon
    const key = Math.min(99, count)
    const cached = badgeCache.get(key)
    if (cached) return cached
    const { width, height } = dragIcon.getSize()
    const stamped = stampCountBadge(dragIcon.toBitmap(), width, height, key)
    const image = nativeImage.createFromBitmap(stamped, { width, height })
    const result = image.isEmpty() ? dragIcon : image
    badgeCache.set(key, result)
    return result
  }

  const send = (channel: string, value: unknown) => {
    if (!view.isDestroyed()) view.send(channel, value)
  }
  const makeSnapshot = (): WorkspaceSnapshot => {
    const active = workspace.active.collection
    const hints = computeNameHints(active.entries)
    const base = active.snapshot()
    const items = base.items.map(item => {
      const hint = hints.get(item.id)
      return hint ? { ...item, hint } : item
    })
    return {
      items,
      canUndo: base.canUndo,
      canRedo: active.canRedo,
      activeShelfId: workspace.activeId,
      shelves: workspace.tabs(),
      preferences: options.getPreferences(),
      shortcutActive: options.isShortcutActive()
    }
  }
  const publish = () => send('shelf:state', makeSnapshot())
  const note = (message: string) => send('shelf:note', message)

  let ready = false
  let pendingEvent: ShelfEvent | undefined
  let startupNotice = options.startupNote
  const emit = (event: ShelfEvent) => {
    if (ready) send('shelf:event', event)
    else pendingEvent = event
  }

  let idleTimer: ReturnType<typeof setTimeout> | undefined
  function clearIdleTimer() {
    if (idleTimer !== undefined) {
      clearTimeout(idleTimer)
      idleTimer = undefined
    }
  }
  function touchIdleTimer() {
    clearIdleTimer()
    const minutes = options.getPreferences().idleClearMinutes
    if (minutes <= 0 || workspace.totalItems() === 0 || window.isDestroyed()) return
    idleTimer = setTimeout(() => {
      idleTimer = undefined
      if (workspace.clearAll()) {
        publish()
        note('Cleared all shelves after inactivity')
      }
    }, minutes * 60_000)
  }

  const detach: Array<() => void> = []
  function validSender(event: { sender: Electron.WebContents; senderFrame: Electron.WebFrameMain | null }): boolean {
    return event.sender === view && event.senderFrame === view.mainFrame && event.senderFrame.url === page
  }
  function receive(channel: string, handle: (input: unknown) => void) {
    const listener = (event: IpcMainEvent, input: unknown) => {
      if (!validSender(event)) return
      handle(input)
    }
    ipcMain.on(channel, listener)
    detach.push(() => ipcMain.removeListener(channel, listener))
  }

  let thumbnails = Promise.resolve()
  const pending = new Set<Reference>()
  function preview(ref: Reference) {
    const { item } = ref
    if (!options.getPreferences().showThumbnails) return
    if (item.kind !== 'photo' || item.preview || item.missing || pending.has(ref)) return
    if (window.isDestroyed() || !window.isVisible()) return
    if (process.platform !== 'win32' && process.platform !== 'darwin') return
    pending.add(ref)
    thumbnails = thumbnails.then(async () => {
      try {
        if (!options.getPreferences().showThumbnails) return
        if (!workspace.active.collection.entries.includes(ref) || item.missing || window.isDestroyed()) return
        const image = await nativeImage.createThumbnailFromPath(ref.path, { width: 144, height: 144 })
        if (image.isEmpty() || item.missing || window.isDestroyed()) return
        if (!workspace.active.collection.entries.includes(ref)) return
        item.preview = image.toDataURL()
        publish()
      } catch {
        // Keep the file icon if Windows cannot supply a thumbnail.
      } finally {
        pending.delete(ref)
      }
    })
  }

  function syncThumbnails() {
    if (!options.getPreferences().showThumbnails || window.isDestroyed() || !window.isVisible()) return
    workspace.active.collection.entries.forEach(preview)
  }

  async function add(input: unknown) {
    if (!Array.isArray(input) || input.length === 0) return
    const activeCollection = workspace.active.collection
    if (activeCollection.entries.length >= capacity) return note('Shelf full')
    if (input.length > capacity) return note(`Add up to ${capacity} at once`)
    const batch = (await Promise.all(input.map(inspect))).filter((ref): ref is Reference => ref !== null)
    if (batch.length === 0) return note('Couldn’t add files')
    const { added, duplicates, overflow } = activeCollection.addReport(batch)
    if (added.length > 0) {
      const sortMode = options.getPreferences().sortBy
      const compare = comparatorFor(sortMode)
      if (compare) activeCollection.sort(compare, false)
      publish()
      touchIdleTimer()
      if (!window.isDestroyed() && window.isVisible()) added.forEach(preview)
    }
    if (batch.length !== input.length) note('Some items are unavailable')
    else if (overflow > 0) note('Shelf full')
    else if (duplicates > 0) note('Already on shelf')
  }

  let choosing = false
  let menuOpen = false
  let draggingOut = false
  const isBusy = () => choosing || menuOpen || draggingOut

  async function choose() {
    if (choosing) return
    choosing = true
    try {
      // Windows treats openDirectory as exclusive with openFile in showOpenDialog.
      const result = await dialog.showOpenDialog(window, {
        title: 'Add files', properties: ['openFile', 'multiSelections']
      })
      if (!result.canceled) await add(result.filePaths)
    } catch {
      note('Couldn’t add files')
    } finally {
      choosing = false
    }
  }

  async function pasteFiles() {
    try {
      const items = await clipboard.read()
      for (const item of items) {
        if (item.types.includes('text/uri-list')) {
          const blob = await item.getType('text/uri-list')
          const paths = parseUriList(await blob.text())
          if (paths.length > 0) return void (await add(paths))
        }
        const hdropType = 'electron application/osclipboard;format="CF_HDROP"'
        if (item.types.includes(hdropType)) {
          const blob = await item.getType(hdropType)
          const paths = parseCFHDrop(Buffer.from(await blob.arrayBuffer()))
          if (paths.length > 0) return void (await add(paths))
        }
        const wideType = 'electron application/osclipboard;format="FileNameW"'
        if (item.types.includes(wideType)) {
          const blob = await item.getType(wideType)
          const paths = parseFileNameW(Buffer.from(await blob.arrayBuffer()))
          if (paths.length > 0) return void (await add(paths))
        }
      }
    } catch {
      // Clipboard may be locked or hold unsupported data.
    }
    note('No files on clipboard')
  }

  function copyPaths(ids: unknown) {
    const refs = workspace.active.collection.resolve(ids)
    if (refs.length === 0) return
    void clipboard.writeText(refs.map(ref => ref.path).join('\r\n'))
    note(refs.length === 1 ? 'Path copied' : 'Paths copied')
  }

  function copyNames(ids: unknown) {
    const refs = workspace.active.collection.resolve(ids)
    if (refs.length === 0) return
    void clipboard.writeText(refs.map(ref => ref.item.name).join('\r\n'))
    note(refs.length === 1 ? 'Name copied' : 'Names copied')
  }

  function removeMissing() {
    const missingIds = workspace.active.collection.entries
      .filter(entry => entry.item.missing)
      .map(entry => entry.item.id)
    if (missingIds.length === 0) return
    workspace.active.collection.remove(missingIds)
    publish()
    touchIdleTimer()
    note('Removed missing items from shelf')
  }

  async function compressZip(ids: unknown) {
    if (choosing) return
    const refs = workspace.active.collection.resolve(ids)
    if (refs.length === 0) return
    if (refs.some(ref => ref.item.missing)) return note('Some files are unavailable')
    const first = refs[0]
    if (!first) return
    choosing = true
    try {
      const defaultName = refs.length === 1
        ? `${first.item.name.replace(/\.[^.]+$/, '') || 'archive'}.zip`
        : `${workspace.active.name.replace(/[<>:"/\\|?*]/g, '-') || 'DropShelf'}-${refs.length}-items.zip`
      const result = await dialog.showSaveDialog(window, {
        title: 'Save ZIP archive',
        defaultPath: join(dirname(first.path), defaultName),
        filters: [{ name: 'ZIP Archive', extensions: ['zip'] }]
      })
      if (result.canceled || !result.filePath) return
      const { fileCount } = await zipReferencesToFile(refs, result.filePath)
      await add([result.filePath])
      note(`Created ZIP (${fileCount} ${fileCount === 1 ? 'file' : 'files'})`)
    } catch (error) {
      const text = error instanceof Error ? error.message : ''
      note(text.includes('limit') || text.includes('exceeds') ? text : 'Couldn’t create ZIP')
    } finally {
      choosing = false
    }
  }

  async function peekItem(id: unknown): Promise<PeekResult | null> {
    if (typeof id !== 'string' || id.length === 0 || id.length > 80) return null
    const ref = workspace.active.collection.resolve([id])[0]
    if (!ref) return null
    let previewUrl: string | undefined = ref.item.preview
    if (
      ref.item.kind === 'photo' &&
      !ref.item.missing &&
      options.getPreferences().showThumbnails &&
      (process.platform === 'win32' || process.platform === 'darwin')
    ) {
      try {
        const hi = await nativeImage.createThumbnailFromPath(ref.path, { width: 512, height: 512 })
        if (!hi.isEmpty()) previewUrl = hi.toDataURL()
      } catch {
        // Fall back to cached preview or glyph.
      }
    }
    return readItemPeek(ref, previewUrl)
  }

  let rechecking = false
  let recheckAgain = false
  async function recheck() {
    if (rechecking) {
      recheckAgain = true
      return
    }
    rechecking = true
    try {
      do {
        recheckAgain = false
        const collection = workspace.active.collection
        const entries = [...collection.entries]
        if (entries.length === 0) break
        const results = await Promise.all(entries.map(refresh))
        if (results.some(Boolean) && workspace.active.collection === collection) publish()
        if (!window.isDestroyed() && window.isVisible() && workspace.active.collection === collection) {
          collection.entries.forEach(preview)
        }
      } while (recheckAgain && !window.isDestroyed())
    } finally {
      rechecking = false
    }
  }

  function drag(ids: unknown) {
    const refs = workspace.active.collection.resolve(ids)
    const files = refs.map(ref => ref.path)
    const first = files[0]
    if (!first || refs.some(ref => ref.item.missing)) {
      note('Some files are unavailable')
      emit('drag-end')
      void recheck()
      return
    }
    draggingOut = true
    let started = false
    try {
      // Start the drag during the gesture. The destination never confirms a drop here.
      view.startDrag({ file: first, files, icon: dragIconForCount(files.length) })
      started = true
      touchIdleTimer()
    } catch {
      note('Couldn’t start drag')
    } finally {
      draggingOut = false
      emit('drag-end')
    }
    if (started) {
      const after = options.getPreferences().afterDrag
      if (after === 'deselect') emit('clear-selection')
      else if (after === 'hide') options.onHide?.()
    }
    void recheck()
  }

  function applySort(mode: unknown) {
    if (typeof mode !== 'string' || !sortModes.has(mode)) return
    const sortMode = mode as SortMode
    options.onUpdatePreferences?.({ sortBy: sortMode })
    if (sortMode !== 'added' && workspace.sortActive(sortMode)) {
      publish()
    }
  }

  function openContextMenu(rawItemId: unknown) {
    if (window.isDestroyed()) return
    const activeCollection = workspace.active.collection
    const ref = typeof rawItemId === 'string' && rawItemId.length > 0 && rawItemId.length <= 80
      ? activeCollection.resolve([rawItemId])[0]
      : undefined
    const prefs = options.getPreferences()
    const otherShelves = workspace.tabs().filter(tab => tab.id !== workspace.activeId)

    const template: MenuItemConstructorOptions[] = ref
      ? [
          { label: 'Quick Look', accelerator: 'Space', click: () => send('shelf:peek-request', ref.item.id) },
          {
            label: 'Open',
            enabled: !ref.item.missing,
            click: () => { void shell.openPath(ref.path) }
          },
          {
            label: 'Show in File Explorer',
            enabled: !ref.item.missing,
            click: () => { shell.showItemInFolder(ref.path) }
          },
          {
            label: 'Copy path',
            click: () => {
              void clipboard.writeText(ref.path)
              note('Path copied')
            }
          },
          {
            label: 'Copy filename',
            click: () => {
              void clipboard.writeText(ref.item.name)
              note('Name copied')
            }
          },
          { type: 'separator' },
          {
            label: 'Move left',
            accelerator: 'Alt+Left',
            click: () => {
              if (workspace.moveActiveItem(ref.item.id, -1)) {
                publish()
                touchIdleTimer()
              }
            }
          },
          {
            label: 'Move right',
            accelerator: 'Alt+Right',
            click: () => {
              if (workspace.moveActiveItem(ref.item.id, 1)) {
                publish()
                touchIdleTimer()
              }
            }
          },
          ...(otherShelves.length > 0 ? [{
            label: 'Move to shelf',
            submenu: otherShelves.map(tab => ({
              label: tab.name,
              click: () => {
                const { moved, targetName } = workspace.moveToShelf([ref.item.id], tab.id)
                if (moved > 0 && targetName) {
                  publish()
                  note(`Moved to ${targetName}`)
                }
              }
            }))
          }] : []),
          {
            label: 'Compress to ZIP…',
            enabled: !ref.item.missing,
            click: () => void compressZip([ref.item.id])
          },
          { type: 'separator' },
          { label: 'Refresh status', click: () => void recheck() },
          {
            label: 'Remove from shelf',
            click: () => {
              activeCollection.remove([ref.item.id])
              publish()
              touchIdleTimer()
            }
          }
        ]
      : [
          { label: 'Add files…', accelerator: 'Ctrl+O', click: () => void choose() },
          { label: 'Paste files', accelerator: 'Ctrl+V', click: () => void pasteFiles() },
          { type: 'separator' },
          {
            label: 'Sort by',
            submenu: [
              { label: 'Manual', type: 'radio', checked: prefs.sortBy === 'added', click: () => applySort('added') },
              { label: 'Name', type: 'radio', checked: prefs.sortBy === 'name', click: () => applySort('name') },
              { label: 'Type', type: 'radio', checked: prefs.sortBy === 'type', click: () => applySort('type') },
              { label: 'Size', type: 'radio', checked: prefs.sortBy === 'size', click: () => applySort('size') }
            ]
          },
          {
            label: 'Skin',
            submenu: skinSteps.map(skin => ({
              label: skinLabels[skin],
              type: 'radio' as const,
              checked: prefs.skin === skin,
              click: () => options.onUpdatePreferences?.({ skin })
            }))
          },
          {
            label: 'Rows',
            submenu: ([1, 2, 3] as ShelfRows[]).map(r => ({
              label: r === 1 ? '1 row' : `${r} rows`,
              type: 'radio' as const,
              checked: prefs.rows === r,
              click: () => options.onUpdatePreferences?.({ rows: r })
            }))
          },
          {
            label: 'Snap window',
            submenu: [
              { label: 'Near cursor', click: () => options.onSnapPosition?.('cursor') },
              { label: 'Left edge', click: () => options.onSnapPosition?.('left') },
              { label: 'Top center', click: () => options.onSnapPosition?.('top') },
              { label: 'Center', click: () => options.onSnapPosition?.('center') },
              { label: 'Right edge', click: () => options.onSnapPosition?.('right') },
              { label: 'Bottom right', click: () => options.onSnapPosition?.('bottom-right') }
            ]
          },
          ...(activeCollection.entries.some(entry => entry.item.missing)
            ? [{ label: 'Remove missing items', click: () => removeMissing() }]
            : []),
          {
            label: 'Clear shelf',
            enabled: activeCollection.entries.length > 0,
            click: () => {
              activeCollection.clear()
              publish()
              touchIdleTimer()
            }
          },
          { type: 'separator' },
          { label: 'Settings & Guide…', accelerator: 'Ctrl+,', click: () => emit('open-settings') }
        ]

    menuOpen = true
    const menu = Menu.buildFromTemplate(template)
    menu.once('menu-will-close', () => {
      setTimeout(() => { menuOpen = false }, 50)
    })
    menu.popup({ window })
  }

  let moveOrigin: { cursorX: number; cursorY: number; winX: number; winY: number } | undefined
  let resizeOrigin: {
    edge: ResizeEdge
    cursorX: number
    cursorY: number
    winX: number
    winY: number
    winW: number
    winH: number
  } | undefined

  const clearDragBounds = () => {
    moveOrigin = undefined
    resizeOrigin = undefined
  }

  const onShow = () => { touchIdleTimer(); void recheck() }
  const onFocus = () => void recheck()

  ipcMain.handle('shelf:peek', async (event, id: unknown) => {
    if (!validSender(event)) return null
    return peekItem(id)
  })
  detach.push(() => ipcMain.removeHandler('shelf:peek'))

  receive('shelf:ready', () => {
    ready = true
    publish()
    if (startupNotice) {
      note(startupNotice)
      startupNotice = undefined
    }
    if (pendingEvent) {
      send('shelf:event', pendingEvent)
      pendingEvent = undefined
    }
  })
  receive('shelf:choose', () => { options.onActivity?.(); void choose() })
  receive('shelf:drop', input => { options.onActivity?.(); void add(input) })
  receive('shelf:paste', () => { options.onActivity?.(); void pasteFiles() })
  receive('shelf:copy-paths', copyPaths)
  receive('shelf:copy-names', copyNames)
  receive('shelf:remove-missing', removeMissing)
  receive('shelf:context-menu', openContextMenu)
  receive('shelf:sort', applySort)
  receive('shelf:reorder', input => {
    if (typeof input !== 'object' || input === null) return
    const { id, delta } = input as Record<string, unknown>
    if (typeof id === 'string' && (delta === -1 || delta === 1) && workspace.moveActiveItem(id, delta)) {
      publish()
      touchIdleTimer()
    }
  })
  receive('shelf:move-to-shelf', input => {
    if (typeof input !== 'object' || input === null) return
    const { ids, targetShelfId } = input as Record<string, unknown>
    if (typeof targetShelfId !== 'string') return
    const { moved, targetName } = workspace.moveToShelf(ids, targetShelfId)
    if (moved > 0 && targetName) {
      publish()
      touchIdleTimer()
      note(`Moved to ${targetName}`)
    }
  })
  receive('shelf:open-external', id => {
    if (typeof id !== 'string') return
    const ref = workspace.active.collection.resolve([id])[0]
    if (ref && !ref.item.missing) void shell.openPath(ref.path)
  })
  receive('shelf:reveal', id => {
    if (typeof id !== 'string') return
    const ref = workspace.active.collection.resolve([id])[0]
    if (ref && !ref.item.missing) shell.showItemInFolder(ref.path)
  })
  receive('shelf:zip', ids => { options.onActivity?.(); void compressZip(ids) })
  receive('shelf:snap', preset => {
    if (typeof preset === 'string' && snapPresets.has(preset)) {
      options.onSnapPosition?.(preset as SnapPreset)
    }
  })
  receive('shelf:remove', ids => {
    workspace.active.collection.remove(ids)
    publish()
    touchIdleTimer()
  })
  receive('shelf:undo', () => {
    workspace.active.collection.undo()
    publish()
    touchIdleTimer()
    void recheck()
  })
  receive('shelf:redo', () => {
    workspace.active.collection.redo()
    publish()
    touchIdleTimer()
    void recheck()
  })
  receive('shelf:drag', ids => { options.onActivity?.(); drag(ids) })
  receive('shelf:hide', () => {
    if (options.onHide) options.onHide()
    else window.hide()
  })
  receive('shelf:settings-open', open => {
    if (typeof open === 'boolean') options.onSettingsOpen?.(open)
  })
  receive('shelf:peek-open', open => {
    if (typeof open === 'boolean') options.onPeekOpen?.(open)
  })
  receive('shelf:prefs-update', patch => {
    if (typeof patch === 'object' && patch !== null) options.onUpdatePreferences?.(patch)
  })
  receive('shelf:prefs-reset', () => options.onResetPreferences?.())
  receive('shelf:switch', id => {
    if (typeof id === 'string' && workspace.switchTo(id)) {
      publish()
      touchIdleTimer()
      void recheck()
    }
  })
  receive('shelf:create', name => {
    const created = workspace.create(typeof name === 'string' ? name : undefined)
    if (!created) return note('Up to 4 shelves')
    publish()
  })
  receive('shelf:rename', input => {
    if (typeof input !== 'object' || input === null) return
    const { id, name } = input as Record<string, unknown>
    if (typeof id === 'string' && typeof name === 'string' && workspace.rename(id, name)) {
      publish()
    }
  })
  receive('shelf:delete', id => {
    if (typeof id === 'string' && workspace.removeShelf(id)) {
      publish()
      touchIdleTimer()
      void recheck()
    }
  })
  receive('shelf:move-start', () => {
    if (window.isDestroyed()) return
    const cursor = screen.getCursorScreenPoint()
    const bounds = window.getBounds()
    moveOrigin = { cursorX: cursor.x, cursorY: cursor.y, winX: bounds.x, winY: bounds.y }
  })
  receive('shelf:move-step', () => {
    if (!moveOrigin || window.isDestroyed()) return
    const now = screen.getCursorScreenPoint()
    const bounds = window.getBounds()
    window.setBounds({
      x: Math.round(moveOrigin.winX + (now.x - moveOrigin.cursorX)),
      y: Math.round(moveOrigin.winY + (now.y - moveOrigin.cursorY)),
      width: bounds.width,
      height: bounds.height
    })
  })
  receive('shelf:move-end', () => {
    if (!moveOrigin) return
    moveOrigin = undefined
    if (!window.isDestroyed()) {
      const bounds = window.getBounds()
      options.onMoveCommit?.(bounds.x, bounds.y)
    }
  })
  receive('shelf:resize-start', edge => {
    if (typeof edge !== 'string' || !resizeEdges.has(edge) || window.isDestroyed()) return
    const cursor = screen.getCursorScreenPoint()
    const bounds = window.getBounds()
    resizeOrigin = {
      edge: edge as ResizeEdge,
      cursorX: cursor.x,
      cursorY: cursor.y,
      winX: bounds.x,
      winY: bounds.y,
      winW: bounds.width,
      winH: bounds.height
    }
  })
  receive('shelf:resize-step', () => {
    if (!resizeOrigin || window.isDestroyed()) return
    const now = screen.getCursorScreenPoint()
    const prefs = options.getPreferences()
    const scale = prefs.scale
    const { baseHeight, rowPitch } = densityMetrics(prefs.density)
    const minW = Math.round(minShelfWidth * scale)
    const minH = Math.round(baseHeight * scale)
    const maxH = Math.round((baseHeight + 2 * rowPitch) * scale)
    const dx = now.x - resizeOrigin.cursorX
    const dy = now.y - resizeOrigin.cursorY

    let x = resizeOrigin.winX
    let width = resizeOrigin.winW
    let height = resizeOrigin.winH

    if (resizeOrigin.edge === 'right' || resizeOrigin.edge === 'bottom-right') {
      width = Math.max(minW, Math.min(maxShelfWidth, Math.round(resizeOrigin.winW + dx)))
    } else if (resizeOrigin.edge === 'left' || resizeOrigin.edge === 'bottom-left') {
      width = Math.max(minW, Math.min(maxShelfWidth, Math.round(resizeOrigin.winW - dx)))
      x = resizeOrigin.winX + (resizeOrigin.winW - width)
    }
    if (
      resizeOrigin.edge === 'bottom' ||
      resizeOrigin.edge === 'bottom-right' ||
      resizeOrigin.edge === 'bottom-left'
    ) {
      height = Math.max(minH, Math.min(maxH, Math.round(resizeOrigin.winH + dy)))
    }
    window.setBounds({ x, y: resizeOrigin.winY, width, height })
  })
  receive('shelf:resize-end', () => {
    if (!resizeOrigin) return
    resizeOrigin = undefined
    if (!window.isDestroyed()) {
      const bounds = window.getBounds()
      const prefs = options.getPreferences()
      const rows = rowsForHeight(bounds.height, prefs.scale, prefs.density)
      options.onSizeCommit?.(bounds.width, rows)
    }
  })

  window.on('show', onShow)
  window.on('focus', onFocus)
  window.on('blur', clearDragBounds)
  window.on('hide', clearDragBounds)
  window.on('closed', () => {
    clearIdleTimer()
    for (const remove of detach) remove()
    window.removeListener('show', onShow)
    window.removeListener('focus', onFocus)
    window.removeListener('blur', clearDragBounds)
    window.removeListener('hide', clearDragBounds)
  })

  return {
    emitEvent: emit,
    publish,
    note,
    isBusy,
    syncIdleTimer: touchIdleTimer,
    syncThumbnails
  }
}
