import { ref, type ComputedRef } from 'vue'
import type { Pad } from './deck.ts'
export function useReorder(
  pads: ComputedRef<Pad[]>,
  enabled: () => boolean,
  commit: (next: Pad[]) => void,
) {
  const start = ref(-1),
    target = ref(-1)
  let pointer = -1,
    x = 0,
    y = 0,
    dragged = false
  function move(from: number, to: number) {
    if (!enabled() || to < 0 || to >= pads.value.length || from === to || from < 0) return
    const next = pads.value.slice()
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    commit(next)
  }
  function down(e: PointerEvent, i: number) {
    if (!enabled() || !e.isPrimary || e.button !== 0) return
    pointer = e.pointerId
    x = e.clientX
    y = e.clientY
    dragged = false
    start.value = i
    ;(e.currentTarget as HTMLElement).setPointerCapture(pointer)
  }
  function over(e: PointerEvent) {
    if (e.pointerId !== pointer || start.value < 0) return
    if (!dragged && Math.hypot(e.clientX - x, e.clientY - y) < 7) return
    dragged = true
    const cell = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>('[data-index]')
    target.value = cell ? Number(cell.dataset.index) : -1
  }
  function finish(e: PointerEvent) {
    if (e.pointerId !== pointer) return
    if (e.type === 'pointerup' && dragged) move(start.value, target.value)
    start.value = -1
    target.value = -1
    pointer = -1
    if (dragged) setTimeout(() => (dragged = false), 0)
  }
  function click(e: MouseEvent) {
    if (dragged && e.detail) {
      e.stopPropagation()
      e.preventDefault()
      dragged = false
    }
  }
  return { start, target, down, over, finish, click, move }
}
