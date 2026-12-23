<div align="center">

<img src="assets/tray.png" width="80" alt="DropShelf" />

# DropShelf

**A floating file shelf for Windows so you don't have to juggle five Explorer windows.**

Drop files from different folders onto one always-on-top shelf, check or zip what you grabbed, then drag them all out together. Your original files stay right where they are.

![DropShelf demo](assets/demo.gif)

</div>

---

## What it does

Say you're pulling stuff together from a few different places: a photo from `Downloads`, an audio clip from another drive, a folder of videos, and a spreadsheet. Instead of dragging them one at a time or copying everything into a throwaway folder, hit `Ctrl+Alt+Space` and DropShelf pops up near your mouse.

Drop everything onto it, switch to whatever app you're working in, pick what you want, and drag the batch straight in. Removing or clearing items only takes them off the shelf, never off your hard drive.

## What's inside

- **Resizable layout**: starts with 2 rows and 4 slots wide. You can drag the edges or corners to resize it (1 to 3 rows), or change the scale and width in Settings.
- **Easy to scan**: photos show real thumbnails, and other file types (folders, audio, video, docs, spreadsheets, zips, code, design files, etc.) get their own icons so you can tell them apart fast.
- **Quick Look (`Space` or double-click)**: preview images, read text files, or peek inside folders without leaving the shelf. Use `←` and `→` to step through items.
- **Zip on the spot**: select a few items (or right-click one) to pack them into a `.zip` file right from the shelf.
- **Group drag**: select multiple files and drag them out together; the drag icon shows how many you're moving.
- **Settings & built-in Guide (`Ctrl+,`)**: change skins (`Studio`, `Obsidian`, `Frosted`, `Warm`), theme, accent color, scale, density, corner style, opacity, and how the window opens or behaves. You can also change the global hotkey, keep up to 4 separate shelves (`Ctrl+1`–`Ctrl+4`), and check the Guide tab anytime if you forget a shortcut.
- **Everyday tools**: paste copied files (`Ctrl+V`), copy paths (`Ctrl+C`), filter by name or type (`Ctrl+F`), reorder items (`Alt+←`/`Alt+→`), undo/redo (`Ctrl+Z`/`Ctrl+Y`), pin on top (`Ctrl+P`), and clean up missing files if something was moved.
- **Completely local**: no accounts, no telemetry, and no network calls. Only your preferences are saved to disk; everything on the shelf stays in memory until you quit.

## Download

Grab `DropShelf-win32-x64.zip` from [Releases v0.1.0](https://github.com/THACKER2022/DropShelf/releases/tag/v0.1.0), unzip it anywhere, and run `DropShelf.exe`.

Since the build isn't code-signed, Windows SmartScreen will probably show a warning the first time you open it.

## Build from source

Requires **Node.js 24+** on Windows.

```sh
npm ci
npm run check
npm start
```

- `npm run check` runs TypeScript checks, unit tests, and builds `dist/`.
- `npm run package:win` packages the portable Windows build into `out/DropShelf-win32-x64/DropShelf.exe`.

## Shortcuts

| Keys | What it does |
| --- | --- |
| `Ctrl+Alt+Space` | Show or hide DropShelf (changeable in Settings) |
| `Space` / Double-click | Open or close Quick Look |
| `←` / `→` in Quick Look | Previous or next item |
| `Ctrl+,` | Open or close Settings & Guide |
| `Ctrl+P` | Pin or unpin always on top |
| `Ctrl+O` | Pick files |
| `Ctrl+V` | Paste copied files |
| `Ctrl+C` | Copy selected paths |
| `Ctrl+F` | Filter by name or file type |
| `Ctrl+A` | Select all visible items |
| `Ctrl+1`–`Ctrl+4` | Switch shelves |
| `Alt+←` / `Alt+→` | Move focused item left or right |
| `Ctrl+Space` / `Ctrl+Enter` | Toggle selection on focused item |
| `Shift+Click` | Select a range |
| `Delete` | Remove selection from the shelf |
| `Ctrl+Z` / `Ctrl+Y` | Undo or redo |
| `Esc` | Close the active panel, clear selection, or hide |

## Folders

```text
DropShelf/
├── assets/     # App icons and the demo preview
├── scripts/    # Build and Windows packaging scripts
├── src/
│   ├── core/      # Shelf logic, window placement, and settings
│   ├── desktop/   # Electron main process, clipboard, Quick Look, and ZIP export
│   └── shelf/     # UI, skins, file icons, Quick Look, and Settings/Guide
├── test/       # Unit tests
└── LICENSE     # MIT
```

## Notes

- Removing or clearing items never deletes your actual files. Hiding the window keeps your shelf loaded; quitting from the tray clears everything from memory.
- Licensed under [MIT](LICENSE).

---

This project was created with the help of AI, because I was trying to rush it out as soon as I could for everyone.
