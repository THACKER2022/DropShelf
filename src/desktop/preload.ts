import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { capacity, type PeekResult, type ShelfBridge, type ShelfEvent, type WorkspaceSnapshot } from '../core/shelf.ts'

// Prevent navigating to dropped files before the renderer mounts while letting the shelf set dropEffect.
window.addEventListener('dragover', event => {
  event.preventDefault()
})

// The page never supplies a path. Only an operating system drop can introduce one here.
window.addEventListener('drop', event => {
  event.preventDefault()
  if (!event.isTrusted || !event.dataTransfer) return
  const files = Array.from(event.dataTransfer.files).slice(0, capacity + 1)
  if (files.length) {
    const paths = files.map(file => {
      try {
        return webUtils.getPathForFile(file)
      } catch {
        return ''
      }
    })
    ipcRenderer.send('shelf:drop', paths)
  }
}, true)

const shelf: ShelfBridge = {
  listen(update, notify, onEvent, onPeekRequest) {
    const onState = (_: unknown, state: WorkspaceSnapshot) => update(state)
    const onNote = (_: unknown, message: string) => notify(message)
    const handleEvent = onEvent
      ? (_: unknown, kind: ShelfEvent) => onEvent(kind)
      : undefined
    const handlePeek = onPeekRequest
      ? (_: unknown, id: string) => onPeekRequest(id)
      : undefined
    ipcRenderer.on('shelf:state', onState)
    ipcRenderer.on('shelf:note', onNote)
    if (handleEvent) ipcRenderer.on('shelf:event', handleEvent)
    if (handlePeek) ipcRenderer.on('shelf:peek-request', handlePeek)
    ipcRenderer.send('shelf:ready')
    return () => {
      ipcRenderer.off('shelf:state', onState)
      ipcRenderer.off('shelf:note', onNote)
      if (handleEvent) ipcRenderer.off('shelf:event', handleEvent)
      if (handlePeek) ipcRenderer.off('shelf:peek-request', handlePeek)
    }
  },
  choose: () => ipcRenderer.send('shelf:choose'),
  remove: ids => ipcRenderer.send('shelf:remove', ids),
  undo: () => ipcRenderer.send('shelf:undo'),
  redo: () => ipcRenderer.send('shelf:redo'),
  hide: () => ipcRenderer.send('shelf:hide'),
  drag: ids => ipcRenderer.send('shelf:drag', ids),
  moveStart: () => ipcRenderer.send('shelf:move-start'),
  moveStep: () => ipcRenderer.send('shelf:move-step'),
  moveEnd: () => ipcRenderer.send('shelf:move-end'),
  resizeStart: edge => ipcRenderer.send('shelf:resize-start', edge),
  resizeStep: () => ipcRenderer.send('shelf:resize-step'),
  resizeEnd: () => ipcRenderer.send('shelf:resize-end'),
  pasteFiles: () => ipcRenderer.send('shelf:paste'),
  copyPaths: ids => ipcRenderer.send('shelf:copy-paths', ids),
  copyNames: ids => ipcRenderer.send('shelf:copy-names', ids),
  removeMissing: () => ipcRenderer.send('shelf:remove-missing'),
  openContextMenu: itemId => ipcRenderer.send('shelf:context-menu', itemId),
  sort: mode => ipcRenderer.send('shelf:sort', mode),
  reorder: (id, delta) => ipcRenderer.send('shelf:reorder', { id, delta }),
  moveToShelf: (ids, targetShelfId) => ipcRenderer.send('shelf:move-to-shelf', { ids, targetShelfId }),
  peek: id => ipcRenderer.invoke('shelf:peek', id) as Promise<PeekResult | null>,
  openExternal: id => ipcRenderer.send('shelf:open-external', id),
  revealInFolder: id => ipcRenderer.send('shelf:reveal', id),
  compressZip: ids => ipcRenderer.send('shelf:zip', ids),
  snapPosition: preset => ipcRenderer.send('shelf:snap', preset),
  setSettingsOpen: open => ipcRenderer.send('shelf:settings-open', open),
  setPeekOpen: open => ipcRenderer.send('shelf:peek-open', open),
  updatePreferences: patch => ipcRenderer.send('shelf:prefs-update', patch),
  resetPreferences: () => ipcRenderer.send('shelf:prefs-reset'),
  switchShelf: id => ipcRenderer.send('shelf:switch', id),
  createShelf: name => ipcRenderer.send('shelf:create', name),
  renameShelf: (id, name) => ipcRenderer.send('shelf:rename', { id, name }),
  deleteShelf: id => ipcRenderer.send('shelf:delete', id)
}

contextBridge.exposeInMainWorld('shelf', shelf)
