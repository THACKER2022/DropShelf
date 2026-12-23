// Crisp 3x5 bitmap numerals for stamping transfer counts onto the native drag icon.
const digits: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111']
}

function setPixel(
  buf: Buffer,
  width: number,
  height: number,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  a: number,
  bgra: boolean
) {
  if (x < 0 || y < 0 || x >= width || y >= height) return
  const idx = (y * width + x) * 4
  if (bgra) {
    buf[idx] = b
    buf[idx + 1] = g
    buf[idx + 2] = r
  } else {
    buf[idx] = r
    buf[idx + 1] = g
    buf[idx + 2] = b
  }
  buf[idx + 3] = a
}

export function stampCountBadge(
  source: Buffer,
  width: number,
  height: number,
  count: number,
  bgra = process.platform === 'win32'
): Buffer {
  const out = Buffer.from(source)
  if (count <= 1 || width < 24 || height < 24 || out.length < width * height * 4) return out

  const label = String(Math.min(99, Math.max(2, Math.floor(count))))
  const scale = width >= 40 ? 2 : 1
  const textW = label.length * 3 * scale + (label.length - 1) * scale
  const textH = 5 * scale
  const padX = Math.max(3, Math.round(scale * 2.5))
  const padY = Math.max(2, scale * 2)
  const pillW = textW + padX * 2
  const pillH = textH + padY * 2
  const left = width - pillW - 1
  const top = 1
  const radius = Math.floor(pillH / 2)

  // Draw 1px dark outline + ember pill fill.
  for (let y = top - 1; y <= top + pillH; y++) {
    for (let x = left - 1; x <= left + pillW; x++) {
      const cx = Math.max(left + radius, Math.min(x, left + pillW - 1 - radius))
      const cy = Math.max(top + radius, Math.min(y, top + pillH - 1 - radius))
      const dist = Math.hypot(x - cx, y - cy)
      if (dist <= radius - 0.1) {
        setPixel(out, width, height, x, y, 232, 118, 44, 255, bgra)
      } else if (dist <= radius + 1.0) {
        setPixel(out, width, height, x, y, 28, 22, 18, 235, bgra)
      }
    }
  }

  // Draw white crisp pixel numerals.
  let cursorX = left + padX
  const cursorY = top + padY
  for (const ch of label) {
    const glyph = digits[ch]
    if (!glyph) continue
    for (let gy = 0; gy < 5; gy++) {
      const row = glyph[gy] ?? ''
      for (let gx = 0; gx < 3; gx++) {
        if (row[gx] !== '1') continue
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            setPixel(out, width, height, cursorX + gx * scale + sx, cursorY + gy * scale + sy, 255, 255, 255, 255, bgra)
          }
        }
      }
    }
    cursorX += 3 * scale + scale
  }

  return out
}
