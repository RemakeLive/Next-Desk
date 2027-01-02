// Loaded only by the static showcase build. Never forward requests to a live host.
import starter from '../plugins/default.json'
import type { Board, Desk } from './deck.ts'
import type { RemoteCatalog } from './registry.ts'
import { tr } from './registry.ts'
type Manifest = RemoteCatalog['plugins'][number]
const manifests = import.meta.glob<Manifest>('../plugins/*/manifest.json', {
  eager: true,
  import: 'default',
})
const plugins = Object.values(manifests)
const desk: Desk = {
  catalogVersion: 'demo',
  board: { ...structuredClone(starter), columns: 4 } as Board,
  host: true,
  values: {},
  revision: 0,
  lan: false,
  devices: 0,
  native: false,
}
desk.board.pages[0].kind = 'folder'
const sessions = ['Sonora', 'Serein', 'Studio'].map((name, i) => ({
  id: String(i),
  name,
  level: [65, 80, 35][i],
  muted: false,
}))
const call = { online: true, call: true, muted: false, deaf: false }
const tracks = [
  'Daybreak',
  'Paper Satellites',
  'The Long Way Home',
  'Soft Focus',
  'Late Train',
].map((title, i) => ({
  title,
  artist: ['Luna Park', 'Mira', 'Atelier'][i % 3],
  duration: 165 + i * 12,
  ticket: String(i),
  kind: 'song',
}))
let playing = false,
  selected = 0
const queue = tracks.slice(1)
function plugin(command: string, args: Record<string, string>) {
  const row = sessions.find((item) => item.id === args.app)
  switch (command) {
    case 'obs.control':
      if (args.op !== 'inventory') throw Error(tr('Acción no autorizada', 'Action not authorized'))
      return {
        configured: false,
        connected: false,
        operations: [],
        events: [],
        imageFormats: [],
        transitioning: false,
        capabilitiesStale: false,
        collectionEpoch: 0,
        cursor: 0,
        grantRevision: 0,
      }
    case 'mixer.mute':
      if (row) row.muted = !row.muted
      break
    case 'mixer.set':
      if (row) row.level = Number(args.level)
      break
    case 'mixer.up':
    case 'mixer.down':
      if (row)
        row.level = Math.min(
          100,
          Math.max(0, row.level + Number(args.level) * (command.endsWith('up') ? 1 : -1)),
        )
      break
    case 'serein.mic':
      call.muted = !call.muted
      break
    case 'serein.deafen':
      call.deaf = !call.deaf
      break
    case 'serein.status':
      return call
    case 'monitor.read':
      return {
        cpu: Math.round(28 + 12 * Math.sin(Date.now() / 2300)),
        ram: 53,
        gpu: 24,
        vram: 47,
        total: 32,
        used: 17,
        disk: 54,
        free: 460e9,
        capacity: 1e12,
        download: 7e6,
        upload: 2e6,
        uptime: 17800,
      }
    case 'sonora.home':
      return [{ title: 'Sonora', items: tracks }]
    case 'sonora.search':
      return tracks
        .filter((t) => (t.title + ' ' + t.artist).toLowerCase().includes(args.text.toLowerCase()))
        .map((t) => ({ ...t, kind: args.filter || 'song' }))
    case 'sonora.play-hit':
      selected = Number(args.ticket)
      playing = true
      break
    case 'sonora.next-hit':
      queue.unshift(tracks[Number(args.ticket)])
      break
    case 'sonora.add-hit':
      queue.push(tracks[Number(args.ticket)])
      break
    case 'sonora.next':
      selected = (selected + 1) % tracks.length
      break
    case 'sonora.previous':
      selected = (selected + tracks.length - 1) % tracks.length
      break
    case 'sonora.play':
      playing = true
      break
    case 'sonora.pause':
      playing = false
      break
    case 'sonora.queue':
      return {
        current: tracks[selected],
        state: playing ? 'playing' : 'paused',
        position: playing ? Math.floor(Date.now() / 1000) % 150 : 0,
        upcoming: queue,
      }
  }
  return command.startsWith('mixer.') ? sessions : null
}
type Payload = {
  board: Board
  plugin: string
  command: string
  args: Record<string, string>
  id: string
  reset: boolean
}
export function simulate(route: string, body: unknown, method: string): unknown {
  const data = body as Payload
  switch (route) {
    case 'catalog':
      return { plugins, version: 'demo' }
    case 'panel':
      return { source: data.plugin }
    case 'plugin':
      return data.command ? structuredClone(plugin(data.command, data.args ?? {})) : null
    case 'manage':
      if (method === 'GET')
        return plugins.map((p) => ({
          ...p,
          actions: p.actions.length,
          installed: false,
          disabled: false,
        }))
      break
    case 'apps':
    case 'mixer':
      return sessions
    case 'lan':
      if (method === 'GET') return { interfaces: [], port: 5178, devices: 0, active: [] }
      break
    case 'reload':
      return structuredClone(desk)
    case 'desk':
      if (method === 'PUT') {
        desk.board = structuredClone(data.board)
        desk.revision++
      }
      return structuredClone(desk)
    case 'run': {
      const pad = [desk.board, ...desk.board.pages]
        .flatMap((page) => page.pads)
        .find((p) => p.id === data.id)
      const previous = desk.values[data.id] ?? 0
      if (pad?.action === 'counter') desk.values[data.id] = data.reset ? 0 : previous + 1
      if (pad?.action === 'timer')
        desk.values[data.id] = previous > Date.now() ? 0 : Date.now() + Number(pad.value) * 1000
      return structuredClone(desk)
    }
  }
  throw Error(tr('Acción no autorizada', 'Action not authorized'))
}
