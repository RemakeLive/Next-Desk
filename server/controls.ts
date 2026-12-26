import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { Action } from '../src/deck.ts'

const exec = promisify(execFile)
const audio = {
  mic: ['set-source-mute', '@DEFAULT_SOURCE@', 'toggle'],
  mute: ['set-sink-mute', '@DEFAULT_SINK@', 'toggle'],
  down: ['set-sink-volume', '@DEFAULT_SINK@', '-5%'],
}
const playback = { previous: 'Previous', play: 'PlayPause', next: 'Next' }
const options = { timeout: 2500, maxBuffer: 128 * 1024 }

// pactl permits amplification above 100%. Preserve channel balance and avoid
// increasing an already amplified output.
export function volumeStep(output: string) {
  const channels = Array.from(output.matchAll(/(\d+)\s*%/g), (m) => Number(m[1]))
  if (!channels.length) throw Error('Volumen desconocido.')
  return Math.max(0, Math.min(5, 100 - Math.max(...channels)))
}

export async function execute(action: Action) {
  if (process.platform !== 'linux') throw Error('Esta acción de sistema requiere Linux.')
  if (action === 'up' || Object.hasOwn(audio, action)) {
    try {
      if (action === 'up') {
        const { stdout } = await exec('pactl', ['get-sink-volume', '@DEFAULT_SINK@'], options)
        const step = volumeStep(stdout)
        if (step)
          await exec('pactl', ['set-sink-volume', '@DEFAULT_SINK@', '+' + step + '%'], options)
        return
      }
      await exec('pactl', audio[action as keyof typeof audio], options)
      return
    } catch {
      throw Error('No se pudo controlar el audio. Comprueba el servicio de sonido y pactl.')
    }
  }
  if (!Object.hasOwn(playback, action)) throw Error('Acción de sistema desconocida.')
  const method = playback[action as keyof typeof playback]
  const call = (destination: string, path: string, operation: string) =>
    exec(
      'gdbus',
      ['call', '--session', '--dest', destination, '--object-path', path, '--method', operation],
      options,
    )
  try {
    const { stdout } = await call(
      'org.freedesktop.DBus',
      '/org/freedesktop/DBus',
      'org.freedesktop.DBus.ListNames',
    )
    const player = stdout.match(/'org\.mpris\.MediaPlayer2\.[\w.-]+'/)?.[0].slice(1, -1)
    if (player) {
      await call(player, '/org/mpris/MediaPlayer2', 'org.mpris.MediaPlayer2.Player.' + method)
      return
    }
  } catch {
    throw Error('No se pudo controlar el reproductor. Comprueba gdbus y tu sesión de escritorio.')
  }
  throw Error('Abre un reproductor compatible con MPRIS en el equipo.')
}
