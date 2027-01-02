import { computed, inject, onUnmounted, ref, watch } from 'vue'
import type { OpenFeed } from './model.ts'

type Picture = { time: number; pts: number; sequence: number; image: ImageData }

const blockSize = 4112

// DecompressionStream is used only for fixed, bounded packets from the host.
async function inflate(input: ArrayBuffer) {
  const mode = new Uint8Array(input)[0]
  if (!(mode >= 3 && mode <= 6)) throw Error()
  const width = mode >= 5 ? 640 : 320
  const height = mode >= 5 ? 360 : 180
  const pixels = width * height * 4
  const reader = new Blob([new Uint8Array(input, 1)])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'))
    .getReader()
  const buffer = new ArrayBuffer(32 + 16 * blockSize + pixels)
  const bytes = new Uint8Array(buffer)
  let length = 0
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    if (length + value.length > bytes.length) {
      await reader.cancel()
      throw Error()
    }
    bytes.set(value, length)
    length += value.length
  }
  const view = new DataView(buffer, 0, length)
  const count = Number(view.getBigUint64(16, true))
  if (count > 16 || length !== 32 + count * blockSize + pixels) throw Error()
  const rgba = new Uint8ClampedArray(buffer, length - pixels, pixels)
  const stride = width * 4
  const rows = new Uint8Array(buffer, length - pixels, pixels)
  for (let i = stride; i < rows.length; i++) rows[i] += rows[i - stride]
  return { view, count, image: new ImageData(rgba, width, height), mode }
}

export function useProgramAV(epoch: () => number | undefined, rtcEnabled: () => boolean) {
  const open = inject<OpenFeed>('desk-feed')
  const transport = ref<'ws' | 'rtc'>('ws')
  const rtcAvailable = computed(
    () =>
      rtcEnabled() &&
      typeof RTCPeerConnection !== 'undefined' &&
      typeof HTMLVideoElement.prototype.requestVideoFrameCallback === 'function',
  )
  const available = computed(
    () =>
      epoch() !== undefined &&
      !!open &&
      typeof AudioContext !== 'undefined' &&
      typeof DecompressionStream !== 'undefined',
  )
  const canvas = ref<HTMLCanvasElement>()
  const resolution = ref('')
  const playing = ref(false),
    failure = ref(false),
    fps = ref(0)
  const queue: Picture[] = []
  let peer: RTCPeerConnection | undefined
  let player: HTMLVideoElement | undefined
  let context: AudioContext | undefined
  let close: (() => void) | undefined
  let animation = 0
  let timer: ReturnType<typeof setTimeout>
  function stop(error = false) {
    peer?.getReceivers().forEach((r) => r.track.stop())
    peer?.close()
    peer = undefined
    if (player) {
      player.pause()
      player.srcObject = null
      player = undefined
    }
    playing.value = false
    failure.value = error
    close?.()
    close = undefined
    cancelAnimationFrame(animation)
    clearTimeout(timer)
    queue.length = 0
    if (canvas.value)
      canvas.value.getContext('2d')?.clearRect(0, 0, canvas.value.width, canvas.value.height)
    resolution.value = ''
    if (context) void context.close().catch(() => {})
    context = undefined
    fps.value = 0
  }
  function watchdog(ms = 2000) {
    clearTimeout(timer)
    timer = setTimeout(() => stop(true), ms)
  }
  async function toggle() {
    if (playing.value) {
      stop()
      return
    }
    if (!available.value || !open || document.hidden) return
    const rtc = transport.value === 'rtc'
    if (rtc && !rtcAvailable.value) return
    const collectionEpoch = epoch()
    playing.value = true
    failure.value = false
    watchdog(rtc ? 5000 : 2000)
    try {
      const clock = (context = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' }))
      await clock.resume()
      if (context !== clock) return
      let origin: number | undefined
      let lastAudio = 0
      let previousEnd = 0
      let lateBlocks = 0
      let frames = 0,
        started = clock.currentTime,
        lastPts = 0
      const draw = () => {
        if (context !== clock) return
        const now = clock.currentTime
        // One paint per refresh. Drop superseded pictures after a busy turn.
        while (queue.length > 1 && queue[1].time <= now) queue.shift()
        if (queue.length && queue[0].time <= now && canvas.value) {
          const pic = queue.shift()!
          if (canvas.value.width !== pic.image.width) {
            canvas.value.width = pic.image.width
            canvas.value.height = pic.image.height
          }
          resolution.value = pic.image.width + ' × ' + pic.image.height
          canvas.value.dataset.pts = String(pic.pts)
          canvas.value.dataset.sequence = String(pic.sequence)
          canvas.value.getContext('2d')?.putImageData(pic.image, 0, 0)
          frames++
        }
        if (now - started >= 1) {
          fps.value = frames / (now - started)
          frames = 0
          started = now
        }
        animation = requestAnimationFrame(draw)
      }
      draw()
      close = open(
        { feed: 'program', collectionEpoch, transport: transport.value },
        async (packet) => {
          if (context !== clock) return
          if (packet === 'ready' || (rtc && packet === 'rtc')) return
          if (typeof packet === 'string' && packet.startsWith('v=0') && peer) {
            await peer.setRemoteDescription({ type: 'answer', sdp: packet })
            return
          }
          if (rtc && packet === 'create' && !peer) {
            const pc = (peer = new RTCPeerConnection({
              iceServers: [],
              bundlePolicy: 'max-bundle',
            }))
            const fail = () => {
              if (context === clock) stop(true)
            }
            pc.onconnectionstatechange = () => {
              if (['closed', 'failed', 'disconnected'].includes(pc.connectionState)) fail()
            }
            const stream = new MediaStream()
            const video = (player = document.createElement('video'))
            video.muted = true
            video.playsInline = true
            video.srcObject = stream
            pc.ontrack = ({ track, receiver }) => {
              if (context !== clock) return
              if ('jitterBufferTarget' in receiver) receiver.jitterBufferTarget = 0
              track.onended = fail
              stream.addTrack(track)
              if (track.kind === 'audio')
                clock.createMediaStreamSource(new MediaStream([track])).connect(clock.destination)
              if (track.kind === 'video') void video.play().catch(fail)
            }
            const paint = () => {
              const surface = canvas.value
              if (context !== clock || !surface) return
              if (video.videoWidth > 0) {
                if (surface.width !== video.videoWidth) {
                  surface.width = video.videoWidth
                  surface.height = video.videoHeight
                }
                resolution.value = surface.width + ' × ' + surface.height
                surface.getContext('2d')?.drawImage(video, 0, 0)
                frames++
                watchdog()
              }
              video.requestVideoFrameCallback(paint)
            }
            video.requestVideoFrameCallback(paint)
            pc.addTransceiver('video', { direction: 'recvonly' })
            pc.addTransceiver('audio', { direction: 'recvonly' })
            const offer = await pc.createOffer()
            await pc.setLocalDescription(offer)
            return offer.sdp
          }
          if (rtc || !(packet instanceof ArrayBuffer)) throw Error()
          const { view, count, image, mode } = await inflate(packet)
          if (context !== clock) return
          const u64 = (offset: number) => Number(view.getBigUint64(offset, true))
          const pts = u64(8) / 1e9
          const now = clock.currentTime
          if (pts <= lastPts) throw Error()
          lastPts = pts
          // Both streams share a single PTS origin. Never tune an A/V offset
          // from the synthetic signal or replay a backlog after suspension.
          // Keep roughly one capture interval plus a small scheduling margin.
          // A slow output clock can put every queued frame in the future.
          // Rebase both tracks before the five-frame queue evicts due frames.
          const ahead = origin === undefined ? 0 : origin + pts - now
          if (ahead > 0.55) throw Error()
          const overrun = ahead > (mode % 2 ? 0.125 : 0.18)
          if (origin === undefined || lateBlocks >= 2 || ahead < -0.1 || overrun) {
            queue.length = 0
            const lead = mode % 2 ? 0.048 : 0.082
            const earliest = count ? u64(32) / 1e9 : pts
            const lookback = Math.min(0.1, Math.max(0, pts - earliest))
            const target = now + Math.max(lead, lookback + 0.012)
            origin = (overrun ? target : Math.max(previousEnd, target)) - pts
            lateBlocks = 0
          }
          const time = origin + pts
          if (time > now + 0.55 || time < now - 0.5) throw Error()
          for (let i = 0; i < count; i++) {
            const offset = 32 + i * blockSize
            const audioPts = u64(offset) / 1e9
            if (audioPts <= lastAudio) throw Error()
            lastAudio = audioPts
            const when = origin + audioPts
            const length = u64(offset + 8)
            if (!length || length > 1024) throw Error()
            if (when > now + 0.25) throw Error()
            if (when < now) {
              lateBlocks++
              continue
            }
            // Leave already scheduled sound intact across a clock correction.
            // Discard overlapping blocks instead of playing them twice.
            if (when < previousEnd - 1 / 48000) continue
            previousEnd = when + length / 48000
            const audio = clock.createBuffer(1, length, 48000)
            audio.copyToChannel(
              new Float32Array(view.buffer as ArrayBuffer, offset + 16, length),
              0,
            )
            const source = clock.createBufferSource()
            source.buffer = audio
            source.connect(clock.destination)
            source.start(when)
          }
          if (queue.length >= 5) queue.shift()
          queue.push({ time, pts, sequence: u64(0), image })
          watchdog()
        },
        () => {
          if (context === clock) stop(true)
        },
      )
    } catch {
      if (playing.value) stop(true)
    }
  }
  watch(
    rtcAvailable,
    (ready) => {
      if (!ready && transport.value === 'rtc') {
        stop()
        transport.value = 'ws'
      }
    },
    { flush: 'sync' },
  )
  const leave = () => stop()
  const visibility = () => {
    if (document.hidden) stop()
  }
  watch(epoch, leave, { flush: 'sync' })
  window.addEventListener('pagehide', leave)
  document.addEventListener('visibilitychange', visibility)
  onUnmounted(() => {
    leave()
    window.removeEventListener('pagehide', leave)
    document.removeEventListener('visibilitychange', visibility)
  })
  return { available, rtcAvailable, transport, canvas, resolution, playing, failure, fps, toggle }
}
