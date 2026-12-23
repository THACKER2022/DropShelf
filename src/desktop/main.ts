import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  app, BrowserWindow, globalShortcut, Menu, nativeImage, nativeTheme, screen, systemPreferences, Tray
} from 'electron'
import type { MenuItemConstructorOptions } from 'electron'
import { nearPointer } from '../core/position.ts'
import { defaultPreferences, frameSizeFor, sanitizePreferences, type Preferences, type SnapPreset } from '../core/preferences.ts'
import { dismissDurationMs } from '../core/shelf.ts'
import { VisibilityController } from '../core/visibility.ts'
import { connectShelf } from './session.ts'
import { loadPreferences, savePreferences } from './store.ts'

let tray: Tray | undefined
let visibility: VisibilityController | undefined
let quitting = false

function clampToArea(
  x: number,
  y: number,
  width: number,
  height: number,
  area: { x: number; y: number; width: number; height: number }
): { x: number; y: number } {
  const margin = Math.max(0, Math.min(12, Math.floor((area.width - width) / 2)))
  const marginY = Math.max(0, Math.min(12, Math.floor((area.height - height) / 2)))
  return {
    x: Math.max(area.x + margin, Math.min(Math.round(x), area.x + area.width - width - margin)),
    y: Math.max(area.y + marginY, Math.min(Math.round(y), area.y + area.height - height - marginY))
  }
}

function formatShortcut(accelerator: string): string {
  return accelerator.replace(/CommandOrControl/g, 'Ctrl').replace(/Control/g, 'Ctrl')
}

async function launch() {
  let prefs: Preferences = await loadPreferences()
  let settingsOpen = false
  let peekOpen = false
  let activeShortcut = prefs.shortcut
  let shortcutActive = false

  nativeTheme.themeSource = prefs.theme

  const page = pathToFileURL(join(__dirname, 'index.html')).href
  const trayIcon = nativeImage.createFromPath(join(__dirname, 'tray.png'))
  const icoCandidate = process.platform === 'win32'
    ? nativeImage.createFromPath(join(__dirname, 'app.ico'))
    : trayIcon
  const icon = !icoCandidate.isEmpty() ? icoCandidate : trayIcon
  const initialSize = frameSizeFor(prefs, false)
  const window = new BrowserWindow({
    title: 'DropShelf', width: initialSize.width, height: initialSize.height, icon,
    show: false, alwaysOnTop: prefs.alwaysOnTop, skipTaskbar: true,
    frame: false, transparent: true, resizable: false,
    maximizable: false, minimizable: false, fullscreenable: false,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false,
      devTools: !app.isPackaged
    }
  })

  window.setMenu(null)
  const view = window.webContents
  view.setWindowOpenHandler(() => ({ action: 'deny' }))
  view.on('will-navigate', event => event.preventDefault())
  view.on('will-redirect', event => event.preventDefault())
  view.on('will-attach-webview', event => event.preventDefault())
  view.session.setPermissionRequestHandler((_contents, _permission, respond) => respond(false))
  view.session.setPermissionCheckHandler(() => false)
  view.session.on('will-download', event => event.preventDefault())

  let controller: VisibilityController
  let session: ReturnType<typeof connectShelf>
  const show = () => controller.show()
  const hide = () => controller.hide()
  const toggle = () => controller.toggle()

  function refreshTray() {
    if (!tray) return
    const label = formatShortcut(activeShortcut)
    tray.setToolTip(shortcutActive ? `DropShelf  ·  ${label}` : 'DropShelf  ·  Shortcut unavailable')
    const menuItems: MenuItemConstructorOptions[] = [
      ...(shortcutActive ? [] : [
        { label: `${label} unavailable (use tray)`, enabled: false },
        { type: 'separator' as const }
      ]),
      { label: 'Show shelf', click: show },
      { label: 'Hide shelf', click: hide },
      { label: 'Settings & Guide…', click: () => { show(); session.emitEvent('open-settings') } },
      { type: 'separator' },
      { label: 'Quit DropShelf', click: () => app.quit() }
    ]
    tray.setContextMenu(Menu.buildFromTemplate(menuItems))
  }

  function registerShortcut(accelerator: string): boolean {
    globalShortcut.unregisterAll()
    const ok = globalShortcut.register(accelerator, toggle)
    if (ok) {
      activeShortcut = accelerator
      shortcutActive = true
    } else {
      shortcutActive = false
    }
    refreshTray()
    return ok
  }

  function applyWindowBounds(keepPosition: boolean) {
    if (window.isDestroyed()) return
    const size = frameSizeFor(prefs, settingsOpen, peekOpen)
    if (keepPosition && window.isVisible()) {
      const current = window.getBounds()
      const area = screen.getDisplayNearestPoint({ x: current.x, y: current.y }).workArea
      const clamped = clampToArea(current.x, current.y, size.width, size.height, area)
      window.setBounds({ x: clamped.x, y: clamped.y, width: size.width, height: size.height })
      return
    }
    const cursor = screen.getCursorScreenPoint()
    if (prefs.openPosition === 'remember' && prefs.lastPosition) {
      const area = screen.getDisplayNearestPoint(prefs.lastPosition).workArea
      const clamped = clampToArea(prefs.lastPosition.x, prefs.lastPosition.y, size.width, size.height, area)
      window.setBounds({ x: clamped.x, y: clamped.y, width: size.width, height: size.height })
      return
    }
    const area = screen.getDisplayNearestPoint(cursor).workArea
    if (prefs.openPosition === 'center') {
      const x = area.x + Math.round((area.width - size.width) / 2)
      const y = area.y + Math.round((area.height - size.height) / 2)
      const clamped = clampToArea(x, y, size.width, size.height, area)
      window.setBounds({ x: clamped.x, y: clamped.y, width: size.width, height: size.height })
      return
    }
    if (prefs.openPosition === 'edge-right') {
      const x = area.x + area.width - size.width - 16
      const y = area.y + Math.round((area.height - size.height) / 2)
      const clamped = clampToArea(x, y, size.width, size.height, area)
      window.setBounds({ x: clamped.x, y: clamped.y, width: size.width, height: size.height })
      return
    }
    const pos = nearPointer(cursor, area, size)
    window.setBounds({ x: pos.x, y: pos.y, width: size.width, height: size.height })
  }

  function snapWindow(preset: SnapPreset) {
    if (window.isDestroyed()) return
    const size = frameSizeFor(prefs, settingsOpen, peekOpen)
    const cursor = screen.getCursorScreenPoint()
    const area = screen.getDisplayNearestPoint(cursor).workArea
    let x = area.x + 16
    let y = area.y + 16
    if (preset === 'cursor') {
      const pos = nearPointer(cursor, area, size)
      x = pos.x; y = pos.y
    } else if (preset === 'left') {
      x = area.x + 16
      y = area.y + Math.round((area.height - size.height) / 2)
    } else if (preset === 'right') {
      x = area.x + area.width - size.width - 16
      y = area.y + Math.round((area.height - size.height) / 2)
    } else if (preset === 'top') {
      x = area.x + Math.round((area.width - size.width) / 2)
      y = area.y + 16
    } else if (preset === 'center') {
      x = area.x + Math.round((area.width - size.width) / 2)
      y = area.y + Math.round((area.height - size.height) / 2)
    } else if (preset === 'bottom-right') {
      x = area.x + area.width - size.width - 16
      y = area.y + area.height - size.height - 16
    }
    const clamped = clampToArea(x, y, size.width, size.height, area)
    window.setBounds({ x: clamped.x, y: clamped.y, width: size.width, height: size.height })
    prefs = sanitizePreferences({ ...prefs, lastPosition: clamped })
    persist()
  }

  function persist() {
    void savePreferences(prefs).catch(() => {})
  }

  function applyPreferences(patch: unknown) {
    const raw = (typeof patch === 'object' && patch !== null ? patch : {}) as Record<string, unknown>
    const previous = prefs
    const candidate = sanitizePreferences({ ...prefs, ...raw })
    let shortcutWarning: string | undefined
    if (candidate.shortcut !== previous.shortcut) {
      const ok = registerShortcut(candidate.shortcut)
      if (!ok) {
        registerShortcut(previous.shortcut)
        candidate.shortcut = previous.shortcut
        shortcutWarning = 'Shortcut unavailable'
      }
    }
    prefs = candidate
    nativeTheme.themeSource = prefs.theme
    if (!window.isDestroyed()) window.setAlwaysOnTop(prefs.alwaysOnTop)
    if (
      prefs.scale !== previous.scale ||
      prefs.width !== previous.width ||
      prefs.rows !== previous.rows ||
      prefs.density !== previous.density
    ) {
      applyWindowBounds(true)
    }
    session.syncIdleTimer()
    session.syncThumbnails()
    session.publish()
    if (shortcutWarning) session.note(shortcutWarning)
    persist()
  }

  function resetPreferences() {
    const previousShortcut = prefs.shortcut
    prefs = { ...defaultPreferences }
    if (prefs.shortcut !== previousShortcut) {
      registerShortcut(prefs.shortcut)
    }
    nativeTheme.themeSource = prefs.theme
    if (!window.isDestroyed()) window.setAlwaysOnTop(prefs.alwaysOnTop)
    applyWindowBounds(true)
    session.syncIdleTimer()
    session.syncThumbnails()
    session.publish()
    session.note('Defaults restored')
    persist()
  }

  window.on('close', event => {
    if (!quitting) {
      event.preventDefault()
      hide()
    }
  })

  tray = new Tray(trayIcon.resize({ width: 32, height: 32 }))
  const registered = registerShortcut(prefs.shortcut)
  tray.on('click', toggle)

  session = connectShelf(window, page, trayIcon, {
    startupNote: registered ? undefined : `${formatShortcut(activeShortcut)} unavailable · Use tray`,
    getPreferences: () => prefs,
    isShortcutActive: () => shortcutActive,
    onHide: hide,
    onActivity: () => controller.cancelHide(),
    onSettingsOpen: open => {
      if (settingsOpen === open) return
      settingsOpen = open
      applyWindowBounds(true)
    },
    onPeekOpen: open => {
      if (peekOpen === open) return
      peekOpen = open
      applyWindowBounds(true)
    },
    onSnapPosition: snapWindow,
    onUpdatePreferences: applyPreferences,
    onResetPreferences: resetPreferences,
    onMoveCommit: (x, y) => {
      prefs = sanitizePreferences({ ...prefs, lastPosition: { x, y } })
      persist()
    },
    onSizeCommit: (width, rows) => {
      prefs = sanitizePreferences({ ...prefs, width, rows })
      applyWindowBounds(true)
      session.publish()
      persist()
    }
  })

  controller = new VisibilityController({
    isVisible: () => !window.isDestroyed() && window.isVisible(),
    showNow: () => {
      applyWindowBounds(false)
      window.show()
    },
    focusNow: () => { if (!window.isDestroyed()) window.focus() },
    hideNow: () => { if (!window.isDestroyed()) window.hide() },
    emit: kind => session.emitEvent(kind),
    reduceMotion: () => prefs.motion === 'reduced' || systemPreferences.getAnimationSettings().prefersReducedMotion,
    delayMs: dismissDurationMs
  })
  visibility = controller

  window.on('hide', () => controller.onHidden())
  window.on('blur', () => {
    if (prefs.autoHideOnBlur && !settingsOpen && !peekOpen && !session.isBusy()) hide()
  })
  window.on('closed', () => controller.dispose())

  await window.loadURL(page)
  app.on('second-instance', show)
  show()
}

if (process.platform === 'win32') {
  app.setAppUserModelId('com.dropshelf.app')
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('before-quit', () => { quitting = true; visibility?.dispose() })
  app.on('will-quit', () => { globalShortcut.unregisterAll(); tray?.destroy() })
  void app.whenReady().then(launch).catch(error => {
    console.error('DropShelf could not start', error)
    app.quit()
  })
}
