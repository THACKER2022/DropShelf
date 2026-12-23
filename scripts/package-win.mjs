import { execFileSync } from 'node:child_process'
import { cp, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const electronDist = join('node_modules', 'electron', 'dist')
const electronExe = join(electronDist, 'electron.exe')
const outDir = join('out', 'DropShelf-win32-x64')
const resourcesDir = join(outDir, 'resources')
const appDir = join(resourcesDir, 'app')
const iconPath = join('assets', 'app.ico')

async function exists(path) {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

function buildIconPayload(icoBuf) {
  if (icoBuf.length < 6) throw new Error('Invalid ICO file: header too short')
  const count = icoBuf.readUInt16LE(4)
  if (count === 0 || icoBuf.length < 6 + count * 16) {
    throw new Error('Invalid ICO file: truncated directory')
  }
  const group = Buffer.alloc(6 + count * 14)
  icoBuf.copy(group, 0, 0, 6)
  const iconsBase64 = []
  for (let i = 0; i < count; i++) {
    const entryOffset = 6 + i * 16
    const size = icoBuf.readUInt32LE(entryOffset + 8)
    const offset = icoBuf.readUInt32LE(entryOffset + 12)
    if (offset + size > icoBuf.length) {
      throw new Error(`Invalid ICO file: image ${i + 1} out of bounds`)
    }
    const groupOffset = 6 + i * 14
    icoBuf.copy(group, groupOffset, entryOffset, entryOffset + 12)
    // Windows Shell requires non-zero planes/bit count in GRPICONDIRENTRY matching native icons.
    group.writeUInt16LE(1, groupOffset + 4)
    if (group.readUInt16LE(groupOffset + 6) === 0) group.writeUInt16LE(32, groupOffset + 6)
    group.writeUInt16LE(i + 1, groupOffset + 12)
    iconsBase64.push(icoBuf.subarray(offset, offset + size).toString('base64'))
  }
  return { groupBase64: group.toString('base64'), iconsBase64 }
}

async function embedWindowsIcon(exePath, icoFile) {
  if (process.platform !== 'win32') return
  const payload = buildIconPayload(await readFile(icoFile))
  const stamp = `${process.pid}-${Date.now()}`
  const jsonFile = join(tmpdir(), `dropshelf-ico-${stamp}.json`)
  const psFile = join(tmpdir(), `dropshelf-ico-${stamp}.ps1`)
  const psScript = [
    "param([string]$ExePath, [string]$PayloadPath)",
    "$ErrorActionPreference = 'Stop'",
    "$payload = Get-Content -Path $PayloadPath -Raw | ConvertFrom-Json",
    "Add-Type @\"",
    "using System;",
    "using System.Collections.Generic;",
    "using System.Runtime.InteropServices;",
    "public static class WinIconUpdater {",
    "  public delegate bool EnumResNameProc(IntPtr hMod, IntPtr type, IntPtr name, IntPtr lParam);",
    "  [DllImport(\"kernel32.dll\", CharSet = CharSet.Unicode, SetLastError = true)]",
    "  public static extern IntPtr LoadLibraryExW(string file, IntPtr hFile, uint flags);",
    "  [DllImport(\"kernel32.dll\", SetLastError = true)]",
    "  public static extern bool FreeLibrary(IntPtr hMod);",
    "  [DllImport(\"kernel32.dll\", CharSet = CharSet.Unicode, SetLastError = true)]",
    "  public static extern bool EnumResourceNamesW(IntPtr hMod, IntPtr type, EnumResNameProc cb, IntPtr lParam);",
    "  [DllImport(\"kernel32.dll\", CharSet = CharSet.Unicode, SetLastError = true)]",
    "  public static extern IntPtr BeginUpdateResourceW(string pFileName, bool bDeleteExistingResources);",
    "  [DllImport(\"kernel32.dll\", CharSet = CharSet.Unicode, SetLastError = true)]",
    "  public static extern bool UpdateResourceW(IntPtr hUpdate, IntPtr lpType, IntPtr lpName, ushort wLanguage, byte[] lpData, uint cbData);",
    "  [DllImport(\"kernel32.dll\", CharSet = CharSet.Unicode, SetLastError = true)]",
    "  public static extern bool UpdateResourceW(IntPtr hUpdate, IntPtr lpType, IntPtr lpName, ushort wLanguage, IntPtr lpData, uint cbData);",
    "  [DllImport(\"kernel32.dll\", SetLastError = true)]",
    "  public static extern bool EndUpdateResourceW(IntPtr hUpdate, bool fDiscard);",
    "  [DllImport(\"shell32.dll\", CharSet = CharSet.Unicode)]",
    "  public static extern void SHChangeNotify(uint wEventId, uint uFlags, string dwItem1, IntPtr dwItem2);",
    "  [DllImport(\"shell32.dll\")]",
    "  public static extern void SHChangeNotify(uint wEventId, uint uFlags, IntPtr dwItem1, IntPtr dwItem2);",
    "  public static int[] GetIconIds(string file) {",
    "    IntPtr h = LoadLibraryExW(file, IntPtr.Zero, 2);",
    "    if (h == IntPtr.Zero) return new int[0];",
    "    var ids = new List<int>();",
    "    try {",
    "      EnumResourceNamesW(h, (IntPtr)3, (mod, type, name, lp) => {",
    "        long v = name.ToInt64();",
    "        if (v > 0 && v < 65536) ids.Add((int)v);",
    "        return true;",
    "      }, IntPtr.Zero);",
    "    } finally { FreeLibrary(h); }",
    "    return ids.ToArray();",
    "  }",
    "}",
    "\"@",
    "$existingIconIds = [WinIconUpdater]::GetIconIds($ExePath)",
    "$committed = $false",
    "$lastErr = $null",
    "for ($attempt = 1; $attempt -le 4 -and -not $committed; $attempt++) {",
    "  $h = [WinIconUpdater]::BeginUpdateResourceW($ExePath, $false)",
    "  if ($h -eq [IntPtr]::Zero) { $lastErr = 'BeginUpdateResourceW failed: ' + [Runtime.InteropServices.Marshal]::GetLastWin32Error(); Start-Sleep -Milliseconds 350; continue }",
    "  $attemptOk = $false",
    "  try {",
    "    for ($i = 0; $i -lt $payload.iconsBase64.Count; $i++) {",
    "      $bytes = [Convert]::FromBase64String($payload.iconsBase64[$i])",
    "      $ok = [WinIconUpdater]::UpdateResourceW($h, [IntPtr]3, [IntPtr]($i + 1), 1033, $bytes, [uint32]$bytes.Length)",
    "      if (-not $ok) { throw (\"UpdateResourceW RT_ICON #$($i + 1) ($($bytes.Length)B) failed: \" + [Runtime.InteropServices.Marshal]::GetLastWin32Error()) }",
    "    }",
    "    $groupBytes = [Convert]::FromBase64String($payload.groupBase64)",
    "    $ok = [WinIconUpdater]::UpdateResourceW($h, [IntPtr]14, [IntPtr]1, 1033, $groupBytes, [uint32]$groupBytes.Length)",
    "    if (-not $ok) { throw ('UpdateResourceW RT_GROUP_ICON failed: ' + [Runtime.InteropServices.Marshal]::GetLastWin32Error()) }",
    "    foreach ($id in $existingIconIds) {",
    "      if ($id -gt $payload.iconsBase64.Count) {",
    "        $ok = [WinIconUpdater]::UpdateResourceW($h, [IntPtr]3, [IntPtr]$id, 1033, [IntPtr]::Zero, 0)",
    "        if (-not $ok) { throw (\"UpdateResourceW delete RT_ICON #$id failed: \" + [Runtime.InteropServices.Marshal]::GetLastWin32Error()) }",
    "      }",
    "    }",
    "    if (-not [WinIconUpdater]::EndUpdateResourceW($h, $false)) {",
    "      $code = [Runtime.InteropServices.Marshal]::GetLastWin32Error()",
    "      if ($code -eq 110 -and $attempt -lt 4) { $lastErr = \"EndUpdateResourceW failed: $code\"; Start-Sleep -Milliseconds 450; continue }",
    "      throw \"EndUpdateResourceW failed: $code\"",
    "    }",
    "    $attemptOk = $true",
    "    $committed = $true",
    "  } finally {",
    "    if (-not $attemptOk -and -not $committed) { [void][WinIconUpdater]::EndUpdateResourceW($h, $true) }",
    "  }",
    "}",
    "if (-not $committed) { throw $lastErr }",
    "[WinIconUpdater]::SHChangeNotify(0x00002000, 0x0005, $ExePath, [IntPtr]::Zero)",
    "[WinIconUpdater]::SHChangeNotify(0x08000000, 0x0000, [IntPtr]::Zero, [IntPtr]::Zero)",
    "if (Test-Path 'C:\\Windows\\System32\\ie4uinit.exe') {",
    "  try { & 'C:\\Windows\\System32\\ie4uinit.exe' -show 2>$null } catch {}",
    "}"
  ].join('\n')

  try {
    await writeFile(jsonFile, JSON.stringify(payload), 'utf8')
    await writeFile(psFile, psScript, 'utf8')
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', psFile, '-ExePath', resolve(exePath), '-PayloadPath', jsonFile],
      { stdio: 'inherit' }
    )
  } finally {
    await rm(jsonFile, { force: true })
    await rm(psFile, { force: true })
  }
}

if (!(await exists(electronExe))) {
  throw new Error(
    'Electron Windows binary not found at node_modules/electron/dist/electron.exe. ' +
    'Run `node node_modules/electron/install.js` (or `npm start`) first.'
  )
}

execFileSync(process.execPath, [join('scripts', 'build.mjs')], { stdio: 'inherit' })

const pkg = JSON.parse(await readFile('package.json', 'utf8'))
await rm(outDir, { recursive: true, force: true })
await mkdir(join('out'), { recursive: true })
await cp(electronDist, outDir, { recursive: true })
const targetExe = join(outDir, 'DropShelf.exe')
await rename(join(outDir, 'electron.exe'), targetExe)
await rm(join(resourcesDir, 'default_app.asar'), { force: true })
if (await exists(iconPath)) {
  await embedWindowsIcon(targetExe, iconPath)
}

await mkdir(appDir, { recursive: true })
await cp('dist', join(appDir, 'dist'), { recursive: true })
const runtimePkg = {
  name: pkg.name,
  productName: pkg.productName,
  version: pkg.version,
  private: true,
  type: 'module',
  main: 'dist/main.cjs'
}
await writeFile(join(appDir, 'package.json'), JSON.stringify(runtimePkg, null, 2) + '\n', 'utf8')

const noticeSources = [
  ['react', join('node_modules', 'react', 'LICENSE')],
  ['react-dom', join('node_modules', 'react-dom', 'LICENSE')],
  ['scheduler', join('node_modules', 'scheduler', 'LICENSE')]
]
const parts = [
  'DropShelf bundles the following third-party JavaScript packages in dist/shelf.js.\n' +
  'See LICENSE and LICENSES.chromium.html alongside DropShelf.exe for Electron and Chromium notices.'
]
for (const [name, licensePath] of noticeSources) {
  const text = await readFile(licensePath, 'utf8')
  parts.push(`--- ${name} ---\n${text.trim()}`)
}
await writeFile(join(resourcesDir, 'THIRD_PARTY_NOTICES.txt'), parts.join('\n\n') + '\n', 'utf8')

console.log(`Packaged unsigned Windows x64 build at ${outDir}`)
