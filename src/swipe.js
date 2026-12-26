// Runs in both the board and the sandboxed plugin document. Coordinates stay in that document.
/** @param {() => boolean} enabled @param {(step: number) => void} navigate */
export function installSwipe(enabled, navigate) {
  const lifecycle = new AbortController()
  const { signal } = lifecycle
  let start
  document.addEventListener(
    'touchstart',
    (event) => {
      start = undefined
      if (!enabled() || event.touches.length !== 1 || !(event.target instanceof Element)) return
      if (
        event.target.closest(
          'input,textarea,select,[contenteditable],[role=slider],dialog,[data-no-swipe]',
        )
      )
        return
      for (let el = event.target; el; el = el.parentElement) {
        if (
          el.scrollWidth > el.clientWidth + 2 &&
          /auto|scroll/.test(getComputedStyle(el).overflowX)
        )
          return
      }
      const touch = event.touches[0]
      // Leave the system's edge gestures to Android.
      if (touch.clientX < 20 || touch.clientX > innerWidth - 20) return
      start = { x: touch.clientX, y: touch.clientY, id: touch.identifier, at: event.timeStamp }
    },
    { signal, passive: true, capture: true },
  )
  document.addEventListener(
    'touchcancel',
    () => {
      start = undefined
    },
    { signal, passive: true },
  )
  document.addEventListener(
    'touchmove',
    (event) => {
      if (!start) return
      const touch = event.touches[0]
      const dx = Math.abs(touch.clientX - start.x)
      const dy = Math.abs(touch.clientY - start.y)
      if (event.touches.length !== 1 || dy > 48 || (dy > 10 && dy > dx)) {
        start = undefined
        return
      }
      // Claim a horizontal drag before Chrome starts a fling. Otherwise Chrome
      // can consume a subsequent tap to stop momentum on the previous page.
      if (event.cancelable && dx > 10 && dx > dy * 2.4) event.preventDefault()
    },
    { signal, passive: false, capture: true },
  )
  document.addEventListener(
    'touchend',
    (event) => {
      const origin = start
      start = undefined
      if (
        !origin ||
        !enabled() ||
        event.touches.length ||
        event.timeStamp - origin.at > 750 ||
        event.defaultPrevented
      )
        return
      const touch = event.changedTouches[0]
      if (!touch || touch.identifier !== origin.id) return
      const dx = Math.abs(touch.clientX - origin.x)
      const dy = Math.abs(touch.clientY - origin.y)
      if (dx < Math.max(64, Math.min(innerWidth * 0.22, 125)) || dy > 48 || dx < dy * 2.4) return
      if (event.cancelable) event.preventDefault()
      navigate(touch.clientX < origin.x ? 1 : -1)
    },
    { signal, passive: false },
  )
  return () => lifecycle.abort()
}
