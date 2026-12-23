<div align="center">

<img src="assets/tray.png" width="80" alt="DropShelf" />

# DropShelf

**A floating file shelf for Windows so you stop juggling five Explorer windows.**

Drop stuff from different folders onto one always-on-top ledge, check or zip what you grabbed, then drag the whole batch out at once. Your original files never get copied or moved while they sit on the shelf.

[![DropShelf demo preview](assets/demo.gif)](https://github.com/THACKER2022/DropShelf/releases/download/v0.1.0/DropShelf-Demo.mp4)

**[Watch the full 1080p 60fps demo video with sound (MP4)](https://github.com/THACKER2022/DropShelf/releases/download/v0.1.0/DropShelf-Demo.mp4)**

</div>

---

## What it does

Say you're putting a project together and you need a photo from `Downloads`, a sound file from another drive, a folder of clips, and a spreadsheet. Instead of dragging them one by one or copying them into a temp folder, hit `Ctrl+Alt+Space`. DropShelf pops up right near your cursor.

Drop everything onto it, switch to whatever app you're using, select what you want, and drag the group out in one go. Remove and Clear only take items off the shelf, never off your hard drive.

## What's inside

- **2-row Studio default** at 115% scale and 4 slots wide (`506×378`), with left, right, bottom, and corner drag resizing (`1` to `3` rows).
- **16+ distinct file icons** for folders, photos (with live thumbnails), audio, video, PDFs, Word docs, spreadsheets, slide decks, zips/archives, source code, vector/design files, 3D models, databases, executables, fonts, notebooks, and plain text.
- **Quick Look (`Space` or double-click)** to check images, text files (first 4 KB with line counts), and top-level folder contents without leaving the shelf. Use `←` and `→` to step through items.
- **ZIP export** right from the shelf. Select 2+ items (or right-click one) to pack them into a UTF-8 `.zip` file.
- **Badged group drag** with a live count pill stamped onto the drag icon when moving multiple files out.
- **4-tab Settings & Guide (`Ctrl+,`)** with larger, readable text:
  - **Appearance**: `Studio`, `Obsidian`, `Frosted`, and `Warm` skins, System/Dark/Light theme, 6 accents (`Ember`, `Slate`, `Sage`, `Violet`, `Ochre`, `Graphite`), `85%`–`130%` scale, `Comfy`/`Compact` density, `Soft`/`Sharp` corners, unfocused opacity, width slider, and toggles for thumbnails, sizes, folder hints, and badges.
  - **Behavior**: open near cursor/center/right/remembered spot, window snap presets, double-click action, after-drag action (`Keep`, `Deselect`, `Hide`), motion mode (`System`, `Subtle`, `Reduced`), default sort, idle auto-clear, pin on top, hide on blur, and clear confirmation.
  - **Shelves**: change the global hotkey and keep up to 4 separate named shelves (`Ctrl+1–4`).
  - **Guide**: quick in-app breakdown of how everything works, shortcuts, and privacy rules.
- **Everyday stuff**: `Ctrl+V` to paste copied files (no background clipboard polling), `Ctrl+C` to copy paths, `Ctrl+F` search + type chips, duplicate-filename folder hints, 10-step undo/redo, `Alt+←/→` reordering, header Pin button (`Ctrl+P`), `Clean missing`, and right-click menus.
- **Stays local**: only UI settings (and optional last window position) go into `preferences.json`. File paths, thumbnails, and preview snippets stay in memory until you quit. No telemetry, no accounts, no network calls at runtime.

## Download

Get the portable Windows x64 build from [Releases v0.1.0](https://github.com/THACKER2022/DropShelf/releases/tag/v0.1.0):

1. Download `DropShelf-win32-x64.zip`.
2. Unzip it anywhere.
3. Run `DropShelf.exe` (it's unsigned, so Windows SmartScreen may pop up the first time).

## Build from source

You'll need **Node.js 24.12+** and **npm** on Windows.

```sh
npm ci
npm run check
npm start
```

- `npm run check` runs TypeScript (`tsc --noEmit`), all `52` Node tests, and builds `dist/`.
- `npm run package:win` builds the portable folder at `out/DropShelf-win32-x64/DropShelf.exe` with the embedded multi-size Windows icon.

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
| `Ctrl+F` | Filter by name and file type |
| `Ctrl+A` | Select all visible items |
| `Ctrl+1`–`Ctrl+4` | Switch shelves |
| `Alt+←` / `Alt+→` | Move focused item left or right |
| `Ctrl+Space` / `Ctrl+Enter` | Toggle selection on focused item |
| `Shift+Click` | Select a range |
| `Delete` | Remove selection from the shelf |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo (up to 10 steps) |
| `Esc` | Step back out (confirm, Quick Look, filter, Settings, deselect, hide) |

## Folders

```text
DropShelf/
├── assets/     # App icons (app.ico, tray.png, tray.svg) and demo preview GIF
├── scripts/    # Build bundler and Windows x64 packager
├── src/
│   ├── core/      # Shared types, placement math, preferences, shelves & visibility
│   ├── desktop/   # Electron main process, preload, clipboard, Quick Look, ZIP & drag icon badge
│   └── shelf/     # React UI, skins, file artwork, Quick Look & Settings/Guide panels
├── test/       # Node test suite
└── LICENSE     # MIT
```

## Notes

- Removing or clearing items never deletes your actual files. Hiding keeps the shelf loaded; **Quit DropShelf** in the tray clears everything from memory.
- Licensed under [MIT](LICENSE).

---

This project was created with the help of AI, because I was trying to rush it out as soon as I could for everyone.
