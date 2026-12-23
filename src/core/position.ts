type Point = { x: number; y: number }
type Size = { width: number; height: number }

export const shelfSize: Size = { width: 440, height: 210 }

function fit(value: number, start: number, length: number, size: number): number {
  const margin = Math.max(0, Math.min(12, Math.floor((length - size) / 2)))
  return Math.max(start + margin, Math.min(Math.round(value), start + length - size - margin))
}

export function nearPointer(cursor: Point, work: Point & Size, frame: Size): Point {
  const below = cursor.y + 18
  const top = below + frame.height <= work.y + work.height - 12
    ? below
    : cursor.y - frame.height - 18
  return {
    x: fit(cursor.x - frame.width / 2, work.x, work.width, frame.width),
    y: fit(top, work.y, work.height, frame.height)
  }
}
