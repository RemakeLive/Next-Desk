import { preferences } from '../preferences.ts'
import { ref, watchEffect } from 'vue'
import de from './de.json'
import fr from './fr.json'
import it from './it.json'
import pt from './pt-BR.json'
import ja from './ja.json'
import zh from './zh-CN.json'

export const languages = {
  es: 'Español',
  en: 'English',
  de: 'Deutsch',
  fr: 'Français',
  it: 'Italiano',
  'pt-BR': 'Português (Brasil)',
  ja: '日本語',
  'zh-CN': '简体中文',
}
export type Language = keyof typeof languages
export type Text = { es: string; en: string } & Partial<Record<Language, string>>
const dictionaries: Record<Exclude<Language, 'es' | 'en'>, Record<string, string>> = {
  de,
  fr,
  it,
  'pt-BR': pt,
  ja,
  'zh-CN': zh,
}

const stored = preferences.getItem('language')
export const language = ref<Language>(
  stored && Object.hasOwn(languages, stored) ? (stored as Language) : 'es',
)
watchEffect(() => {
  document.documentElement.lang = language.value
  preferences.setItem('language', language.value)
})
export function tr(es: string, en: string) {
  const key = language.value
  if (key === 'es') return es
  return key === 'en' ? en : (dictionaries[key][en] ?? en)
}

// Manifest translations belong to the plugin, never interpret them as host keys.
export function localize(text?: Text, fallback = ''): string {
  if (!text) return fallback
  const value = text[language.value]
  return typeof value === 'string' && value.trim() ? value : text.en || text.es || fallback
}
