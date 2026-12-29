import { tr } from '../registry.ts'

export const obsScopes = {
  read: () => tr('Consultar estado y medidores', 'Read status and meters'),
  scenes: () => tr('Cambiar escenas y modo estudio', 'Switch scenes and Studio Mode'),
  items: () => tr('Controlar elementos de escenas', 'Control scene items'),
  audio: () => tr('Ajustar y monitorizar audio', 'Adjust and monitor audio'),
  media: () => tr('Controlar reproducción', 'Control media playback'),
  transitions: () => tr('Operar transiciones', 'Operate transitions'),
  record: () => tr('Controlar grabación', 'Control recording'),
  stream: () => tr('Controlar emisión pública', 'Control public streaming'),
  replay: () => tr('Controlar repeticiones', 'Control replays'),
  virtualcam: () => tr('Controlar cámara virtual', 'Control virtual camera'),
}

export const scopeKeys = Object.keys(obsScopes) as Array<keyof typeof obsScopes>
export type Data = Record<string, unknown>
export type Field = {
  name: string
  type: string
  integer: boolean
  optional: boolean
  min?: number
  max?: number
}
export type Operation = {
  name: string
  category: string
  since: string
  scope: string
  reason?: string
  compatibility: boolean
  available: boolean
  permitted: boolean
  input: Field[]
}
export type Inventory = {
  configured: boolean
  connected: boolean
  transitioning: boolean
  capabilitiesStale: boolean
  collectionEpoch: number
  connectionError?: { error: string }
  cursor: number
  obsVersion: string
  webSocketVersion: string
  imageFormats: string[]
  operations: Operation[]
  events: Array<{ name: string; category: string; scope: string; permitted: boolean }>
}
export type Call = { operation: string; args: Data }
export type BatchRow = {
  operation: string
  data?: Data
  ok: boolean
  skipped?: boolean
  status: 'succeeded' | 'failed' | 'skipped'
  obsCode?: number
}
export type Events = {
  connected: boolean
  transitioning: boolean
  capabilitiesStale: boolean
  collectionEpoch: number
  cursor: number
  gap: boolean
  meters?: { inputs: Data[] }
  events: Array<{ id: number; type: string; data: Data }>
}

export function label(name: string) {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
}

export function nameOf(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

export function records(value: unknown): Data[] {
  return Array.isArray(value)
    ? value.filter(
        (entry): entry is Data => !!entry && typeof entry === 'object' && !Array.isArray(entry),
      )
    : []
}

export function fieldValue(field: Field, input: string | number): unknown {
  const text = String(input)
  if (field.type === 'String') return text
  if (field.type === 'Number') {
    if (!text.trim() || !Number.isFinite(Number(text))) throw Error(label(field.name))
    return Number(text)
  }
  return JSON.parse(text)
}
