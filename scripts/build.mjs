import { copyFile, mkdir, rm } from 'node:fs/promises'
import { build } from 'esbuild'

await rm('dist', { recursive: true, force: true })
await mkdir('dist')
await Promise.all([
  build({
    entryPoints: ['src/desktop/main.ts', 'src/desktop/preload.ts'],
    bundle: true,
    external: ['electron'],
    platform: 'node',
    format: 'cjs',
    target: 'node24',
    outdir: 'dist',
    outExtension: { '.js': '.cjs' }
  }),
  build({
    entryPoints: ['src/shelf/index.tsx'],
    bundle: true,
    platform: 'browser',
    target: 'es2023',
    define: { 'process.env.NODE_ENV': '"production"' },
    outfile: 'dist/shelf.js'
  }),
  copyFile('src/shelf/index.html', 'dist/index.html'),
  copyFile('assets/tray.png', 'dist/tray.png'),
  copyFile('assets/app.ico', 'dist/app.ico')
])
