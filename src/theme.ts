import { preferences } from './preferences.ts'
import { tr } from './i18n/index.ts'
import { ref, watch } from 'vue'
// Pick the higher contrast ink for a plugin's solid key, including custom colors.
export function ink(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000' : '#fff'
}
export const base = {
  background: '#101113',
  surface: '#282a30',
  accent: '#c0f388',
  radius: 14,
  gap: 10,
  motion: true,
  uniform: false,
}
export type Theme = typeof base
export const presets = [
  {
    name: 'Menta',
    en: 'Mint',
    value: {
      ...base,
      background: '#0a1616',
      surface: '#183336',
      accent: '#78ebcc',
      radius: 18,
      uniform: true,
    },
  },
  {
    name: 'Índigo',
    en: 'Indigo',
    value: {
      ...base,
      background: '#101020',
      surface: '#272447',
      accent: '#c3b3ff',
      radius: 12,
      gap: 8,
      uniform: true,
    },
  },
  {
    name: 'Grafito',
    en: 'Graphite',
    value: {
      ...base,
      background: '#060606',
      surface: '#1e1e1e',
      accent: '#ffcc82',
      radius: 5,
      gap: 5,
    },
  },
]
export function parseTheme(data: Theme): Theme {
  const { background, surface, accent, radius, gap, motion, uniform } = data
  if (
    ![background, surface, accent].every(
      (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c),
    ) ||
    !Number.isInteger(radius) ||
    radius < 0 ||
    radius > 36 ||
    !Number.isInteger(gap) ||
    gap < 2 ||
    gap > 24 ||
    typeof motion !== 'boolean' ||
    typeof uniform !== 'boolean'
  )
    throw Error(tr('Tema inválido', 'Invalid theme'))
  return { background, surface, accent, radius, gap, motion, uniform }
}
const key = 'next-desk-theme-v1'
function load() {
  try {
    return parseTheme(JSON.parse(preferences.getItem(key) ?? 'null'))
  } catch {
    return null
  }
}
export const theme = ref<Theme | null>(load())
export const themeVars = ref<Record<string, string>>({})
let generation = 0
// Only validated colors and lengths become candidates. Read generated declarations,
// never attach user CSS or globally scoped utility rules to the app.
async function compile(t: Theme) {
  const { createBundledWasmCompiler } = await import('@windrust/wasm')
  const wind = await createBundledWasmCompiler()
  const specs = [
    ['background', 'bg-[' + t.background + ']', 'background-color'],
    ['surface', 'bg-[' + t.surface + ']', 'background-color'],
    ['accent', 'text-[' + t.accent + ']', 'color'],
    ['radius', 'rounded-[' + t.radius + 'px]', 'border-radius'],
    ['gap', 'gap-[' + t.gap + 'px]', 'gap'],
  ]
  try {
    const classes = [...new Set(specs.map(([, raw]) => raw))]
    let offset = 0
    wind.updateSourceWithCandidates(
      'theme',
      classes.join(' '),
      'theme.html',
      classes.map((raw) => {
        const start = offset,
          end = offset + raw.length
        offset = end + 1
        return { start, end, raw, extractionMode: 'ast' as const }
      }),
    )
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(wind.build().css)
    const rules = Array.from(sheet.cssRules) as CSSStyleRule[]
    return Object.fromEntries(
      specs.map(([name, raw, property]) => {
        const value = rules
          .find((r) => r.selectorText === '.' + CSS.escape(raw))
          ?.style.getPropertyValue(property)
        if (!value) throw Error(raw)
        return ['--' + name, value]
      }),
    )
  } finally {
    wind.free()
  }
}
function apply(vars: Record<string, string>) {
  const root = document.documentElement
  for (const k in themeVars.value) root.style.removeProperty(k)
  themeVars.value = vars
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v)
}
watch(
  theme,
  async (t) => {
    const root = document.documentElement
    const id = ++generation
    root.classList.toggle('still', !!t && !t.motion)
    root.classList.toggle('uniform', !!t?.uniform)
    if (!t) {
      preferences.removeItem(key)
      root.style.removeProperty('--accent-ink')
      delete root.dataset.theme
      apply({})
      return
    }
    const settings = parseTheme(t)
    preferences.setItem(key, JSON.stringify(settings))
    root.style.setProperty('--accent-ink', ink(t.accent))
    root.dataset.theme = 'local'
    apply({
      '--background': t.background,
      '--accent': t.accent,
      '--surface': t.surface,
      '--gap': t.gap + 'px',
      '--radius': t.radius + 'px',
    })
    try {
      const vars = await compile(settings)
      if (id === generation) {
        apply(vars)
        root.dataset.theme = 'windrust'
      }
    } catch {
      /* Retain validated values if WASM is unavailable. */
    }
  },
  { deep: true, immediate: true },
)
