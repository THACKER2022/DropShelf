<img src="assets/tray.png" width="72" alt="DropShelf" />

# DropShelf

Collect files from different folders and drag them into another app together.

[Download for Windows x64](https://github.com/THACKER2022/DropShelf/releases/download/v0.1.1/DropShelf-win32-x64.zip) · [Release notes](https://github.com/THACKER2022/DropShelf/releases/tag/v0.1.1) · [MIT license](LICENSE)

![Files from several folders land on the shelf. Three selected files are dragged into a video editor.](assets/demo.gif)

## Try it

Extract the ZIP and run `DropShelf.exe`. The build is unsigned, so Windows may show a SmartScreen warning.

Press **Ctrl+Alt+Space** to bring the shelf to your cursor. Drop a photo from Downloads onto it, then go find the voiceover. Once both are on the shelf, press **Ctrl+A** and drag either one into your editor.

DropShelf remembers where each file is. Adding a file doesn't make a copy, and clearing the shelf never deletes the original. When you drag out, the receiving app decides whether to copy or move the files.

**X** hides the shelf. **Quit DropShelf** in the tray menu empties all shelves. Your settings carry over to the next session. DropShelf works offline and needs no account.

## A few useful details

- If two files have the same name, DropShelf shows their parent folders under the filenames.
- Select an item and press **Space** to preview a photo, read the start of a text file or look inside a folder. Use **←** and **→** to browse.
- Select two or more items and click **Zip**. Choose where to save the archive. DropShelf adds it to the shelf if there's room. ZIP export supports up to 500 files and 128 MiB of input.
- Keep separate shelves for different projects. Open **Settings → Shelves** to create up to four, with 64 items each. You can also change the shortcut there.

<details>
<summary>Keyboard shortcuts</summary>

| Keys | Action |
| --- | --- |
| `Ctrl+Alt+Space` | Show or hide DropShelf |
| `Ctrl+,` | Open or close Settings |
| `Ctrl+P` | Toggle always on top |
| `Ctrl+1` to `Ctrl+4` | Switch shelves |
| `Ctrl+O` | Browse for files |
| `Ctrl+V` | Paste files copied in Explorer |
| `Ctrl+C` | Copy selected paths |
| `Ctrl+F` | Filter by name or type |
| `Ctrl+A` | Select all visible items |
| `Ctrl+Click` | Add or remove one item from the selection |
| `Shift+Click` | Select a range |
| `Ctrl+Space` or `Ctrl+Enter` | Toggle the focused item |
| `Alt+←` or `Alt+→` | Reorder the focused item |
| `Space` | Open or close Quick Look |
| `←` or `→` | Browse items in Quick Look |
| `Delete` | Remove selected items from the shelf |
| `Ctrl+Z` or `Ctrl+Y` | Undo or redo |
| `Esc` | Back out of the current view, deselect or hide |

</details>

## Build from source

Use Node.js 24.12 or later on Windows.

```sh
npm ci
npm run check
npm start
```

`npm run check` checks types, runs the tests and builds the app.
After the first launch, quit from the tray and run `npm run package:win` on Windows x64 to create the portable build in `out/DropShelf-win32-x64/`.

This project was created with the help of AI, because I was trying to rush it out as soon as I could for everyone.
