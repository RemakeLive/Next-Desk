import { validChord } from './chord.ts'
import { ref, watchEffect, shallowReactive } from 'vue'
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

export type Action = string
export type Config = Record<string, string | number>
export type Field = {
  widget?: 'application' | 'session' | 'percent' | 'shortcut'
  type: string
  title: Text
  required?: boolean
  default?: string | number
  minimum?: number
  maximum?: number
  maxLength?: number
  enum?: string[]
}
type Meta = { title: Text; icon?: string; description?: Text; keywords?: string; notice?: Text }
type Command = Meta & {
  id: string
  handler: string
  fields?: string[]
  internal?: boolean
  format?: string
  valueField?: string
  rpc?: string
}
type Extension = Meta & {
  id: string
  panel: boolean
  version: number
  shortcut?: Text
  fields: Record<string, Field>
  messages: Record<string, Text>
  actions: Command[]
}
export type RemoteCatalog = { plugins: Extension[]; version: string }
export type Definition = Omit<Command, 'fields'> & { plugin: string; fields: Record<string, Field> }
export const catalog = shallowReactive(new Map<string, Definition>())
export const plugins = shallowReactive(new Map<string, Extension>())
export const extensions = shallowReactive(new Map<string, Extension>())
export const locales = shallowReactive(new Map<string, Record<string, Text>>())
export function install(data: RemoteCatalog) {
  const entries = new Map<string, Definition>()
  const translations = new Map<string, Record<string, Text>>()
  for (const plugin of data.plugins) {
    const messages = { ...plugin.messages }
    for (const [key, f] of Object.entries(plugin.fields)) messages[key] = f.title
    for (const action of plugin.actions) messages[action.id] = action.title
    translations.set(plugin.id, messages)
    const list: Command[] = plugin.panel
      ? [
          {
            id: plugin.id,
            handler: 'panel',
            title: plugin.title,
            description: plugin.description,
            keywords: plugin.keywords,
          },
          ...plugin.actions,
        ]
      : plugin.actions
    for (const action of list) {
      if (action.internal) continue
      const fields = Object.fromEntries(
        (action.fields ?? []).map((key) => [key, plugin.fields[key]]),
      )
      entries.set(action.id, {
        ...action,
        plugin: plugin.id,
        icon: action.icon ?? plugin.icon,
        notice: action.notice ?? plugin.notice,
        fields,
      })
    }
  }
  catalog.clear()
  plugins.clear()
  extensions.clear()
  locales.clear()
  for (const plugin of data.plugins) {
    plugins.set(plugin.id, plugin)
    if (plugin.panel) extensions.set(plugin.id, plugin)
    locales.set(plugin.id, translations.get(plugin.id)!)
  }
  for (const [id, entry] of entries) catalog.set(id, entry)
}
export const handler = (pad: { action: string }) => catalog.get(pad.action)?.handler ?? ''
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
        (field.widget === 'shortcut' && !validChord(value)) ||
        value.length > (field.maxLength ?? 2048) ||
        (field.enum && !field.enum.includes(value))
      )
        throw error
      output[key] = value
    }
  }
  return output
}
