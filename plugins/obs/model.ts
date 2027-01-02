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
export type OpenFeed = (
  args: Data,
  receive: (data: string | ArrayBuffer) => Promise<void | string>,
  failed: () => void,
) => () => void
export type Inventory = {
  eventSocket?: boolean
  programAV?: boolean
  programRTC?: boolean
  programPreview?: boolean
  configured: boolean
  connected: boolean
  transitioning: boolean
  capabilitiesStale: boolean
  collectionEpoch: number
  grantRevision: number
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
  grantRevision: number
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
