import { catalog, tr } from './registry.ts'
import { validate, validatePad, type Pad } from './deck.ts'

type OldKey = {
  label: string
  color?: string
  icon?: string
  action: {
    type: string
    folder_id?: string
    metric?: string
    target?: string
    command?: {
      type: string
      target?: string
      keys?: string[]
      application?: string
      change?: { type: string; percent: number }
    }
  }
}
type OldFolder = { id: string; label: string; buttons: OldKey[] }
export type WebDeck = { schema_version: 2; layout: { columns: number; folders: OldFolder[] } }
const effects = new Map([
  ['folder', 'page'],
  ['fullscreen', 'fullscreen'],
  ['reload', 'reload'],
  ['back', 'back'],
  ['none', 'blank'],
  ['metric.cpu', 'metric.cpu'],
  ['metric.gpu', 'metric.gpu'],
  ['metric.gpu_memory', 'metric.vram'],
  ['metric.memory', 'metric.ram'],
  ['metric.clock', 'clock'],
  ['metric.disk', 'metric.disk'],
  ['command.play_pause', 'native.play'],
  ['command.previous', 'native.previous'],
  ['command.next', 'native.next'],
  ['command.mute', 'native.mute'],
  ['command.open', 'link'],
  ['command.volume.5', 'native.up'],
  ['command.volume.-5', 'native.down'],
])

// Import layout data only. Ignore WebDeck settings and scripts. Only explicitly mapped commands can be imported.
export function importWebDeck({ layout }: WebDeck) {
  const source = layout.folders
  if (!Array.isArray(source) || !source.length || source.length > 16)
    throw Error(tr('Revisa las carpetas.', 'Check folders.'))
  const destinations = new Map(source.map((f, i) => [f.id, i ? crypto.randomUUID() : 'home']))
  if (
    destinations.size !== source.length ||
    source.some((f) => !f.id || typeof f.id !== 'string' || !Array.isArray(f.buttons))
  )
    throw Error(tr('Carpetas inválidas.', 'Invalid folders.'))
  const pages = [...destinations.values()]
  const skipped: string[] = []
  const definitions = [...catalog.values()]
  function convert(f: OldFolder, i: number) {
    const pads: Pad[] = []
    let settingsIndex: number | null = null
    for (const button of f.buttons) {
      const a = button.action
      if (a?.type === 'settings') {
        settingsIndex ??= pads.length
        continue
      }
      let match = a?.type
      if (match === 'metric' && !a.target) match += '.' + a.metric
      if (match === 'command') {
        match += '.' + a.command?.type
        const change = a.command?.change
        if (match === 'command.volume' && change?.type === 'adjust') match += '.' + change.percent
      }
      let h = effects.get(match)
      const config: Record<string, string | number> = {}
      const cmd = a?.command
      if (
        match === 'command.key' &&
        Array.isArray(cmd?.keys) &&
        cmd.keys.every((k) => typeof k === 'string')
      ) {
        h = 'desktop.key'
        config.chord = cmd.keys.join('+')
      }
      if (
        match === 'command.app_volume' &&
        cmd?.application &&
        cmd.change &&
        Number.isInteger(cmd.change.percent)
      ) {
        const { type, percent } = cmd.change
        if (type === 'adjust' || (type === 'set' && percent >= 0)) {
          h = type === 'set' ? 'mixer.set' : percent < 0 ? 'mixer.down' : 'mixer.up'
          config.app = cmd.application
          config.level = Math.abs(percent)
        }
      }
      const target = definitions.find((def) => def.handler === h)
      const value =
        match === 'folder'
          ? destinations.get(a.folder_id ?? '')
          : match === 'command.open'
            ? a.command?.target
            : ''
      if (target && value !== undefined) {
        const pad: Pad = {
          id: crypto.randomUUID(),
          action: target.id,
          config,
          value,
          label: button.label,
          symbol: button.icon && button.icon.length <= 8 ? button.icon : '',
          color:
            button.color &&
            /^#[0-9a-f]{6}$/i.test(button.color) &&
            parseInt(button.color.slice(1, 3), 16) +
              parseInt(button.color.slice(3, 5), 16) +
              parseInt(button.color.slice(5), 16) >
              280
              ? button.color
              : '#a4b5ff',
        }
        try {
          pads.push(validatePad(pad, pages))
          continue
        } catch {
          /* Invalid values are listed for review just like missing plugins. */
        }
      }
      skipped.push(f.label + ' / ' + button.label)
    }
    return { id: pages[i], title: f.label, pads, settingsIndex }
  }
  const [root, ...other] = source.map(convert)
  const board = validate({ ...root, columns: layout.columns, pages: other })
  return {
    board,
    skipped,
    count: board.pads.length + board.pages.reduce((n, p) => n + p.pads.length, 0),
  }
}
