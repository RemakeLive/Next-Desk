import obs from '../plugins/obs/manifest.json'
import monitor from '../plugins/monitor/manifest.json'
import { ref, watchEffect } from 'vue'
import sonora from '../plugins/sonora/manifest.json'

export type Language = 'es' | 'en'
export type Text = Record<Language, string>
export const language = ref<Language>(localStorage.getItem('language') === 'en' ? 'en' : 'es')
watchEffect(() => {
  document.documentElement.lang = language.value
  localStorage.setItem('language', language.value)
})
export function tr(es: string, en: string) {
  return language.value === 'es' ? es : en
}

export const names = {
  mic: ['Silenciar micrófono', 'Mute microphone'],
  mute: ['Silenciar salida', 'Mute output'],
  down: ['Bajar volumen', 'Volume down'],
  up: ['Subir volumen', 'Volume up'],
  previous: ['Pista anterior', 'Previous track'],
  play: ['Reproducir o pausar', 'Play or pause'],
  next: ['Pista siguiente', 'Next track'],
  fullscreen: ['Pantalla completa', 'Fullscreen'],
  timer: ['Temporizador', 'Timer'],
  counter: ['Contador', 'Counter'],
  link: ['Abrir enlace', 'Open link'],
  copy: ['Copiar texto', 'Copy text'],
  page: ['Abrir página', 'Open page'],
  back: ['Atrás', 'Back'],
  reload: ['Recargar panel', 'Reload desk'],
  blank: ['Espacio vacío', 'Empty slot'],
  clock: ['Reloj', 'Clock'],
  disk: ['Disco de usuario', 'Home drive'],
  download: ['Datos recibidos', 'Data received'],
  upload: ['Datos enviados', 'Data sent'],
  cpu: ['Uso de CPU', 'CPU usage'],
  ram: ['Uso de memoria', 'Memory usage'],
  settings: ['Abrir ajustes', 'Open settings'],
  color: ['Selector de color', 'Color picker'],
  plugin: ['Plugin', 'Plugin'],
} as const
export type Action = keyof typeof names
export type Config = Record<string, string | number>
type Field = {
  type: string
  title: Text
  required?: boolean
  default?: string | number
  minimum?: number
  maximum?: number
  maxLength?: number
  enum?: string[]
}
type Command = { id: string; title: Text; fields?: string[]; internal?: boolean }
type Extension = {
  id: string
  panel: boolean
  version: number
  title: Text
  fields: Record<string, Field>
  messages: Record<string, Text>
  actions: Command[]
}
export type Definition = {
  id: string
  action: Action
  title: Text
  fields: Record<string, Field>
  plugin?: string
}
export const catalog = new Map<string, Definition>()
export const plugins = new Map<string, Extension>()
export const extensions = new Map<string, Extension & { source: () => Promise<string> }>()
export const locales = new Map<string, Record<string, Text>>()
export function registerAction(def: Definition) {
  if (catalog.has(def.id)) throw Error('Duplicate action ' + def.id)
  catalog.set(def.id, def)
}
const valueFields: Partial<Record<Action, Field>> = {
  timer: {
    type: 'integer',
    minimum: 1,
    maximum: 86400,
    default: 300,
    required: true,
    title: { es: 'Duración en segundos', en: 'Seconds' },
  },
  copy: {
    type: 'string',
    required: true,
    maxLength: 2048,
    title: { es: 'Texto compartido con los dispositivos', en: 'Text shared with devices' },
  },
  link: { type: 'string', required: true, maxLength: 2048, title: { es: 'Enlace', en: 'Link' } },
}
for (const id of Object.keys(names) as Action[]) {
  const [es, en] = names[id]
  if (id !== 'plugin')
    registerAction({
      id,
      action: id,
      title: { es, en },
      fields: valueFields[id] ? { value: valueFields[id] } : {},
    })
}
export function registerPlugin(plugin: Extension, source?: () => Promise<string>) {
  if (plugin.version !== 1 || plugin.panel !== !!source || locales.has(plugin.id))
    throw Error('Invalid plugin ' + plugin.id)
  const messages = { ...plugin.messages }
  plugins.set(plugin.id, plugin)
  for (const [key, field] of Object.entries(plugin.fields)) messages[key] = field.title
  if (source)
    registerAction({
      id: plugin.id,
      plugin: plugin.id,
      action: 'plugin',
      title: plugin.title,
      fields: {},
    })
  for (const command of plugin.actions) {
    if (command.fields?.some((key) => !Object.hasOwn(plugin.fields, key)))
      throw Error('Unknown field in ' + command.id)
    if (!command.id.startsWith(plugin.id + '.')) throw Error('Invalid action namespace')
    messages[command.id] = command.title
    if (command.internal) continue
    const fields = Object.fromEntries((command.fields ?? []).map((k) => [k, plugin.fields[k]]))
    registerAction({
      id: command.id,
      action: 'plugin',
      plugin: plugin.id,
      title: command.title,
      fields,
    })
  }
  locales.set(plugin.id, messages)
  if (source) extensions.set(plugin.id, { ...plugin, source })
}
registerPlugin(obs)
registerPlugin(sonora, async () => (await import('../plugins/sonora/Panel.vue?raw')).default)
registerPlugin(monitor, async () => (await import('../plugins/monitor/Panel.vue?raw')).default)
export function title(id: string) {
  return catalog.get(id)?.title[language.value] ?? id
}
export function schema(def: Definition) {
  return {
    type: 'object',
    required: Object.keys(def.fields).filter((k) => def.fields[k].required),
    properties: Object.fromEntries(
      Object.entries(def.fields).map(([key, field]) => {
        const { required, title, ...spec } = field
        return [key, { ...spec, title: title[language.value] }]
      }),
    ),
  }
}
export function defaults(def: Definition): Config {
  return Object.fromEntries(
    Object.entries(def.fields)
      .filter(([, f]) => f.default !== undefined)
      .map(([k, f]) => [k, f.default!]),
  )
}
export function params(def: Definition, data: Config) {
  const output: Config = {}
  for (const [key, field] of Object.entries(def.fields)) {
    const value = data[key]
    const error = Error(tr('Revisa el campo ', 'Check field ') + field.title[language.value])
    if (value == null || String(value).trim() === '') {
      if (field.required) throw error
      continue
    }
    if (field.type === 'integer') {
      const n = Number(value)
      if (!Number.isSafeInteger(n) || n < (field.minimum ?? 0) || n > (field.maximum ?? Infinity))
        throw error
      output[key] = n
    } else {
      if (
        typeof value !== 'string' ||
        value.length > (field.maxLength ?? 2048) ||
        (field.enum && !field.enum.includes(value))
      )
        throw error
      output[key] = value
    }
  }
  return output
}
