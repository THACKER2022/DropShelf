import { useLayoutEffect, useRef } from 'react'
import type { Item } from '../core/shelf.ts'

const reduceMotion = (node: HTMLElement | null) =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ||
  node?.closest('.shelf')?.getAttribute('data-motion') === 'reduced'

// Read current visual positions before React moves the slots, including interrupted slides.
export function useReflow(items: Item[]) {
  const row = useRef<HTMLDivElement>(null)
  const before = useRef(new Map<string, number>())
  const signature = items.map(item => item.id).join('\0')

  function remember() {
    before.current.clear()
    if (!row.current || reduceMotion(row.current)) return
    for (const slot of row.current.querySelectorAll<HTMLElement>('[data-key]')) {
      before.current.set(slot.dataset.key!, slot.getBoundingClientRect().left)
    }
  }

  useLayoutEffect(() => {
    const node = row.current
    if (!node) return
    const slots = Array.from(node.querySelectorAll<HTMLElement>('[data-key]'))
    const last = slots.at(-1)
    if (last && !before.current.has(last.dataset.key!) && node.scrollWidth > node.clientWidth) {
      node.scrollLeft = node.scrollWidth
    }
    if (reduceMotion(node)) {
      before.current.clear()
      return
    }
    for (const slot of slots) slot.getAnimations().forEach(motion => motion.cancel())
    for (const slot of slots) {
      const left = before.current.get(slot.dataset.key!)
      if (left === undefined) continue
      const rect = slot.getBoundingClientRect()
      if (!rect.width) continue
      const dx = (left - rect.left) * slot.offsetWidth / rect.width
      if (Math.abs(dx) < 1) continue
      slot.animate(
        [{ transform: `translateX(${dx}px)` }, { transform: 'translateX(0)' }],
        { duration: 245, easing: 'cubic-bezier(.2,.87,.24,1.06)' }
      )
    }
    before.current.clear()
  }, [signature])

  return { row, remember }
}
