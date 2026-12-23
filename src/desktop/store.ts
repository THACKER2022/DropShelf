import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app } from 'electron'
import { defaultPreferences, sanitizePreferences, type Preferences } from '../core/preferences.ts'

function prefsPath(): string {
  return join(app.getPath('userData'), 'preferences.json')
}

export async function loadPreferences(): Promise<Preferences> {
  try {
    const raw = await readFile(prefsPath(), 'utf8')
    return sanitizePreferences(JSON.parse(raw))
  } catch {
    return { ...defaultPreferences }
  }
}

// Persists UI preferences only; user file paths and shelf items stay strictly in memory.
export async function savePreferences(prefs: Preferences): Promise<void> {
  const clean = sanitizePreferences(prefs)
  const dir = app.getPath('userData')
  const file = prefsPath()
  const tmp = `${file}.tmp`
  const data = JSON.stringify(clean, null, 2) + '\n'
  await mkdir(dir, { recursive: true })
  try {
    await writeFile(tmp, data, 'utf8')
    await rename(tmp, file)
  } catch {
    await writeFile(file, data, 'utf8')
  }
}
