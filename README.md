<div align="center">

<img src="assets/tray.png" width="84" alt="DropShelf icon" />

# DropShelf

**A tactile floating shelf for files in transit on Windows.**

Gather scattered files and folders from anywhere on your PC, preview or zip them on a floating always-on-top shelf, and drag the entire group out in one gesture — without copying or moving a single original.

![Windows 10 / 11](https://img.shields.io/badge/Windows-10%20%2F%2011-0078D4?style=flat-square&logo=windows)
![Zero-Copy](https://img.shields.io/badge/Staging-Zero--Copy-e8762c?style=flat-square)
![Local Only](https://img.shields.io/badge/Privacy-100%25%20Local-337d5c?style=flat-square)
![MIT License](https://img.shields.io/badge/License-MIT-585c63?style=flat-square)

<br />

![DropShelf live demo](assets/demo.gif)

</div>

---

## What It Is

**`DropShelf`** is a lightweight Windows desktop utility built with Electron, React, TypeScript, and zero runtime bloat. Think of it as a physical desktop ledge that floats above your apps whenever you press `Ctrl+Alt+Space`:

- Pulling photos from `Downloads`, audio from a project drive, a brief from `Documents`, and a folder of clips? Drop them onto DropShelf once, navigate to your destination app, select what you need, and drag them all over in a single handoff.
- Original files stay right where you left them. **Remove** and **Clear** only clear the shelf — never your disk.

## Highlights

- **Tactile default look** — Opens at **2 rows**, **115% UI scale**, and **4 slots wide** (`506×378` DIP) in the refined **Studio** skin with seamless full-width recessed ledges and a quiet pill drag handle.
- **16+ bespoke file-type icons** — Distinct physical artwork for folders, photos (live thumbnails), audio, video, PDFs, Word docs, spreadsheets, slide decks, archives (`ZIP`/`7Z`/`RAR`), source code (`TSX`/`PY`/`JSON`), vector/design (`SVG`/`FIG`/`PSD`), 3D models (`GLB`/`OBJ`/`BLEND`), databases (`SQL`/`SQLITE`), executables (`EXE`/`MSI`), fonts (`TTF`/`OTF`), notebooks (`MD`/`EPUB`), plain text, and unavailable items.
- **Inline Quick Look (`Space` or double-click)** — Preview images (up to 512 px), text excerpts (first 4 KB with line counts), and top-level folder contents without leaving the shelf. Step through items with `←` / `→` or the built-in pager.
- **Zero-dependency ZIP export** — Select 2+ items (or right-click any item) to bundle files and folders into a standard UTF-8 DEFLATE `.zip` archive with duplicate-name protection.
- **Badged multi-drag** — Grab any selected item to hand off the full group in shelf order, complete with a live count pill stamped onto the native drag icon.
- **Deep customization & built-in Guide** — 4-tab **Settings & Guide** (`Ctrl+,`):
  - **Appearance**: 4 skins (`Studio`, `Obsidian`, `Frosted`, `Warm`), System/Dark/Light theme, 6 accents (`Ember`, `Slate`, `Sage`, `Violet`, `Ochre`, `Graphite`), UI scale (`85%`–`130%`), `1`–`3` stacked rows, `Comfy`/`Compact` density, `Soft`/`Sharp` corners, unfocused opacity (`100%`–`70%`), width slider (`340`–`960` DIP), and toggles for thumbnails, total size, folder hints, and type badges.
  - **Behavior**: Open position (`Cursor`, `Remember`, `Center`, `Right`), one-click window snap, double-click action (`Quick Look`, `Open`, `Reveal`, `Off`), after-drag behavior (`Keep`, `Deselect`, `Hide`), motion (`System`, `Subtle`, `Reduced`), default sort, idle auto-clear, always-on-top pinning, hide on blur, and confirm clear.
  - **Shelves**: Custom global toggle shortcut recorder and up to **4 named in-memory shelves** (`Ctrl+1–4`).
  - **Guide**: Built-in visual walkthrough, shortcut reference, and privacy summary right inside the app.
- **Smart everyday helpers** — Explicit `Ctrl+V` clipboard file paste (zero polling), `Ctrl+C` copy paths, `Ctrl+F` search with type filter chips, duplicate-filename parent-folder hints, 10-step undo/redo (`Ctrl+Z` / `Ctrl+Y`), `Alt+←/→` reordering, header Pin toggle (`Ctrl+P`), `Clean missing`, and rich right-click menus.
- **Private by design** — Only UI preferences (and optional last window coordinates) are written locally to `preferences.json`. File paths, thumbnails, and preview snippets stay strictly in memory until you quit, with zero telemetry or network runtime calls.

## Download (Windows x64)

Grab the latest portable build from [**Releases → v0.1.0**](https://github.com/THACKER2022/DropShelf/releases/tag/v0.1.0):

1. Download **`DropShelf-win32-x64.zip`**.
2. Extract the folder anywhere you like.
3. Run **`DropShelf.exe`** (unsigned Windows x64 build — press `Ctrl+Alt+Space` or click the tray icon to toggle).

## Run from Source

Requires **Node.js 24.12+** and **npm** on Windows.

```sh
npm ci
npm run check
npm start
```

| Script | What it does |
| --- | --- |
| `npm run typecheck` | Runs strict TypeScript checks (`tsc --noEmit`) |
| `npm test` | Runs the Node test suite (`52` unit and integration tests) |
| `npm run build` | Bundles `main`, `preload`, and the shelf UI into `dist/` |
| `npm run check` | Runs `typecheck`, `test`, and `build` together |
| `npm start` | Builds and launches DropShelf via Electron |
| `npm run package:win` | Creates an unsigned portable build at `out/DropShelf-win32-x64/DropShelf.exe` with the embedded multi-resolution DIB + PNG icon |

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+Alt+Space` | Show or hide the shelf (customizable in Settings) |
| `Space` / Double-click | Open or close Quick Look preview |
| `←` / `→` (in Quick Look) | Step to previous or next item |
| `Ctrl+,` | Open or close Settings & Guide |
| `Ctrl+P` | Toggle always-on-top pin |
| `Ctrl+O` | Add files via picker |
| `Ctrl+V` | Paste files from clipboard |
| `Ctrl+C` | Copy selected item paths |
| `Ctrl+F` | Filter by name and type chips (`All`, `Photos`, `Docs`, `Media`, `Folders`) |
| `Ctrl+A` | Select all visible items |
| `Ctrl+1`–`Ctrl+4` | Switch between named shelves |
| `Arrow keys` / `Home` / `End` | Navigate focus across items |
| `Alt+←` / `Alt+→` | Reorder focused item |
| `Ctrl+Space` / `Ctrl+Enter` | Toggle focused item selection |
| `Shift+Click` | Select a contiguous range |
| `Delete` | Remove selected items from the shelf |
| `Ctrl+Z` | Undo (up to 10 steps) |
| `Ctrl+Y` / `Ctrl+Shift+Z` | Redo |
| `Esc` | Cancel confirm, close Quick Look, filter, Settings, deselect, then hide |

## Folder Structure

```text
DropShelf/
├── assets/          # App icon (app.ico, tray.png, tray.svg) and demo GIF
├── scripts/         # esbuild bundler and Windows x64 packager with PE icon updater
├── src/
│   ├── core/        # Shared types, placement math, preferences, workspace & visibility state
│   ├── desktop/     # Electron main process, preload bridge, clipboard parser, Quick Look reader, ZIP writer & drag-icon badge stamper
│   └── shelf/       # React UI, skins, tactile file artwork, Quick Look panel, and 4-tab Settings & Guide
├── test/            # Pure Node unit and integration tests
├── package.json     # Scripts and dependencies
├── tsconfig.json    # Strict TypeScript config
└── LICENSE          # MIT License
```

## Notes & Boundaries

- **Remove** and **Clear** never delete files from disk. The destination app decides whether a drag copies, moves, or rejects files, and entries stay on the shelf afterward even if a transfer is canceled.
- Hiding keeps your session alive in memory; **Quit DropShelf** in the system tray clears it.
- DropShelf is a portable unsigned Windows x64 build. SmartScreen may show an unknown-publisher notice on first launch.

## License

Released under the [MIT License](LICENSE).

---

This project is created with the help of AI.
