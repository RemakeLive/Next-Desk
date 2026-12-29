import {
  catalog,
  handler,
  locales,
  localize,
  params,
  tr,
  type Action,
  type Config,
} from './registry.ts'
export type { Action }
export const colors = ['#96edc9', '#a4b5ff', '#ffab98', '#fbd384', '#d4a6ff', '#e8ecf4']
export type Pad = {
  id: string
  action: Action
  symbol?: string
  imageId?: string
  label: string
  color: string
  value: string
  config?: Config
}
type Layout = { title: string; pads: Pad[]; settingsIndex?: number | null }
export type Page = Layout & { id: string; kind?: 'page' | 'folder' }
export type Board = Layout & { pages: Page[]; columns: number; icons?: Record<string, string> }
export type Network = { interfaces: string[]; active: string[]; port: number; devices: number }
export type NetworkUpdate = { enabled: false } | { enabled: true; address: string; port: number }
export const settingsId = '@settings'
// Localize only unchanged starter labels. Saving and reordering always
// operate on the original strings, including custom names shared over LAN.
export function padLabel(pad: Pad) {
  const spec = catalog.get(pad.action)
  const starter = spec && locales.get(spec.plugin)?.['pad.' + pad.id]
  return starter?.es === pad.label ? localize(starter) : pad.label
}
export function pageName(id: string, name: string) {
  if (id === 'home' && name === 'Mi escritorio') return tr('Mi escritorio', 'My desk')
  if (id === 'media-controls' && name === 'Multimedia') return tr('Multimedia', 'Media')
  return name
}
export function layout(page?: Layout) {
  const tiles = page?.pads.slice() ?? []
  tiles.splice(page?.settingsIndex ?? tiles.length, 0, {
    id: settingsId,
    action: '',
    value: '',
    label: tr('Ajustes', 'Settings'),
    color: '#bce889',
  })
  return tiles
}
export type Desk = {
  catalogVersion: string
  board: Board
  revision: number
  values: Record<string, number>
  host: boolean
  lan: boolean
  devices: number
  native: boolean
  panelShortcuts?: string[]
  unavailablePanels?: string[]
  pluginGrantVersion?: number
}
export const keys = '1234QWERASDF'
export const capacity = 32
export const actionId = (pad: Pad) => (pad.action === 'plugin' ? pad.value : pad.action)
export function validatePad(pad: Pad, pages: string[]) {
  const { id, label, color } = pad
  const action = actionId(pad)
  const value = pad.action === 'plugin' ? '' : (pad.value ?? '')
  if (
    !/^[a-z0-9-]{1,40}$/.test(id) ||
    id === 'constructor' ||
    typeof id !== 'string' ||
    typeof (pad.symbol ?? '') !== 'string' ||
    (pad.symbol ?? '').length > 8 ||
    (pad.imageId !== undefined &&
      (typeof pad.imageId !== 'string' || !/^[a-f0-9]{64}$/.test(pad.imageId))) ||
    typeof label !== 'string' ||
    !label.trim() ||
    label.length > 36 ||
    typeof action !== 'string' ||
    typeof color !== 'string' ||
    !/^#[0-9a-f]{6}$/i.test(color) ||
    typeof value !== 'string' ||
    value.length > 2048
  )
    throw Error(tr('Botón inválido.', 'Invalid button.'))
  const def = catalog.get(action)
  if (!def) throw Error(tr('Acción desconocida.', 'Unknown action.'))
  if (
    def.handler === 'link' &&
    (!URL.canParse(value) || !['http:', 'https:'].includes(new URL(value).protocol))
  )
    throw Error(tr('Usa un enlace http:// o https://.', 'Use an HTTP or HTTPS link.'))
  if (def.handler === 'page' && !pages.includes(value))
    throw Error(tr('Elige una página de destino.', 'Choose a destination page.'))
  const options = params(def, def.valueField ? { [def.valueField]: value } : (pad.config ?? {}))
  return {
    id,
    label: label.trim(),
    symbol: pad.symbol ?? '',
    imageId: pad.imageId,
    action,
    color,
    value: def.valueField
      ? String(options[def.valueField] ?? '')
      : def.handler === 'page'
        ? value
        : '',
    config: def.valueField ? {} : options,
  }
}
export function validate(board: Board): Board {
  const pages = board.pages ?? [],
    columns = board.columns ?? 4
  if (
    !Array.isArray(pages) ||
    pages.length > 15 ||
    !Number.isInteger(columns) ||
    columns < 2 ||
    columns > 8
  )
    throw Error(tr('Diseño inválido.', 'Invalid layout.'))
  const targets = ['home', ...pages.map((p) => p.id)]
  if (
    new Set(targets).size !== targets.length ||
    targets.some(
      (id) => typeof id !== 'string' || id === 'constructor' || !/^[-a-z0-9]{1,40}$/.test(id),
    )
  )
    throw Error(tr('Identificador de página inválido.', 'Invalid page ID.'))
  const ids = new Set<string>()
  const icons: Record<string, string> = {}
  function page(input: Layout) {
    if (
      typeof input.title !== 'string' ||
      !input.title.trim() ||
      input.title.length > 48 ||
      !Array.isArray(input.pads) ||
      input.pads.length > capacity
    )
      throw Error(
        tr('Revisa el nombre y la cantidad de botones.', 'Check the name and number of buttons.'),
      )
    const isSettings = (p: Pad) => actionId(p) === 'settings'
    const legacy = input.pads.findIndex(isSettings)
    const pads = input.pads.filter((p) => !isSettings(p))
    const index = legacy >= 0 ? legacy : input.settingsIndex
    return {
      title: input.title.trim(),
      settingsIndex:
        index != null && Number.isInteger(index) && index >= 0
          ? Math.min(index, pads.length)
          : null,
      pads: pads.map((p) => {
        if (ids.has(p.id)) throw Error(tr('Botón duplicado.', 'Duplicate button.'))
        ids.add(p.id)
        const pad = validatePad(p, targets)
        if (pad.imageId) {
          const data = board.icons?.[pad.imageId]
          if (
            typeof data !== 'string' ||
            data.length > 98304 ||
            !/^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(data)
          )
            throw Error(tr('Imagen no válida.', 'Invalid image.'))
          icons[pad.imageId] = data
        }
        return pad
      }),
    }
  }
  const result = {
    ...page(board),
    columns,
    pages: pages.map((p) => ({ id: p.id, kind: p.kind, ...page(p) })),
  }
  // Imported drafts may predate explicit folder types.
  const linked = new Set(
    [result, ...result.pages].flatMap((p) =>
      p.pads.filter((item) => handler(item) === 'page').map((item) => item.value),
    ),
  )
  for (const p of result.pages) {
    p.kind ??= linked.has(p.id) ? 'folder' : 'page'
    if (p.kind !== 'folder' && p.kind !== 'page')
      throw Error(tr('Diseño inválido.', 'Invalid layout.'))
  }
  if (Object.values(icons).reduce((n, data) => n + data.length, 0) > 2097152)
    throw Error(tr('Los iconos superan los 2 MiB.', 'Icons exceed 2 MiB.'))
  return Object.keys(icons).length ? { ...result, icons } : result
}
export function duration(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':')
}
export function readout(pad: Pad, value: number | undefined, now: number) {
  const spec = catalog.get(pad.action)
  if (spec?.format === 'bytes') {
    if (value === undefined) return '–'
    const i = Math.min(4, Math.floor(Math.log2(Math.max(1, value)) / 10))
    return Number((value / 1024 ** i).toFixed(1)) + ['B', 'K', 'M', 'G', 'T'][i]
  }
  if (spec?.format === 'percent') return value === undefined ? '—' : value + '%'
  if (handler(pad) === 'clock') return new Date(now).toTimeString().slice(0, 5)
  if (handler(pad) === 'counter') return String(value ?? 0)
  if (handler(pad) === 'timer')
    return duration(value ? Math.max(0, Math.ceil((value - now) / 1000)) : +pad.value)
  return ''
}
