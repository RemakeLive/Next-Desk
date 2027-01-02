import { ref, onUnmounted, watch } from 'vue'
import type { Data } from './model.ts'

export type ProgramFeed = {
  epoch: number
  invoke: <T>(command: string, args: Data) => Promise<T>
}

// A frame is requested only after the preceding bitmap was drawn and released. The socket lease
// also expires at the native end when the panel iframe disappears abruptly.
export function useProgramPreview(feed: () => ProgramFeed | undefined) {
  const active = ref(false)
  const surface = ref<HTMLCanvasElement>()
  const failed = ref(false)
  const fps = ref(0)
  let session: string | undefined
  let generation = 0
  let windowStart = 0
  let frames = 0
  let invoke: ProgramFeed['invoke'] | undefined
  let timeout: ReturnType<typeof setTimeout>

  function release(send: ProgramFeed['invoke'], id: string) {
    void send('obs.control', { op: 'previewstop', session: id }).catch(() => {})
  }
  function stop(error = false) {
    generation++
    clearTimeout(timeout)
    active.value = false
    surface.value?.getContext('2d')?.clearRect(0, 0, 480, 270)
    fps.value = 0
    failed.value = error
    if (session && invoke) release(invoke, session)
    session = undefined
    invoke = undefined
  }
  function watchdog() {
    clearTimeout(timeout)
    timeout = setTimeout(() => stop(true), 2000)
  }
  async function pull() {
    if (!active.value || !session || !invoke) return
    const sent = generation
    watchdog()
    try {
      const reply = await invoke<{ image: string }>('obs.control', { op: 'previewframe', session })
      if (sent !== generation) return
      // Reuse one canvas. Distinct data URLs in <img> can retain a growing
      // collection of decoded resources in the browser cache.
      const raw = atob(reply.image.slice('data:image/png;base64,'.length))
      const bytes = new Uint8Array(raw.length)
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
      try {
        if (sent !== generation) return
        const context = surface.value?.getContext('2d')
        if (!context) throw Error()
        context.drawImage(bitmap, 0, 0, 480, 270)
      } finally {
        bitmap.close()
      }
      loaded()
    } catch {
      if (sent === generation) stop(true)
    }
  }
  function loaded() {
    if (!active.value) return
    const now = performance.now()
    frames++
    if (now - windowStart >= 1000) {
      fps.value = Math.round((frames * 10000) / (now - windowStart)) / 10
      frames = 0
      windowStart = now
    }
    void pull()
  }
  async function toggle() {
    if (active.value) {
      stop()
      return
    }
    const channel = feed()
    if (!channel || document.hidden) return
    const sent = ++generation
    active.value = true
    failed.value = false
    watchdog()
    try {
      const { session: id } = await channel.invoke<{ session: string }>('obs.control', {
        op: 'previewstart',
        collectionEpoch: channel.epoch,
      })
      if (sent !== generation) {
        release(channel.invoke, id)
        return
      }
      invoke = channel.invoke
      session = id
      frames = 0
      windowStart = performance.now()
      await pull()
    } catch {
      if (sent === generation) stop(true)
    }
  }
  const hide = () => {
    if (document.hidden) stop()
  }
  const leave = () => stop()
  watch(() => feed()?.epoch, leave, { flush: 'sync' })
  document.addEventListener('visibilitychange', hide)
  window.addEventListener('pagehide', leave)
  onUnmounted(() => {
    document.removeEventListener('visibilitychange', hide)
    window.removeEventListener('pagehide', leave)
    leave()
  })
  return { active, surface, toggle, failed, fps }
}
