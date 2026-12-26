import { catalog, plugins, localize, type Text, type Definition } from './registry.ts'

export const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

// Permit a single substitution, insertion, deletion or adjacent transposition on long tokens.
function near(a: string, b: string) {
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (a.length !== b.length)
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i)
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  )
}
// Index the active language plus both base languages. A near match in an
// unrelated translation should not outrank a local keyword.
function terms(text?: Text) {
  return text ? [...new Set([localize(text), text.es, text.en])] : []
}
export function indexCatalog(entries = [...catalog.values()]) {
  return entries.map((action) => {
    const group = plugins.get(action.plugin)
    const label = normalize(localize(action.title))
    const primary = normalize([action.id, action.rpc, ...terms(action.title)].join(' '))
    const extra = normalize(
      [
        action.plugin,
        ...terms(group?.title),
        action.keywords,
        ...terms(action.description),
        ...Object.values(action.fields).flatMap((f) => terms(f.title)),
      ].join(' '),
    )
    const initials = terms(action.title).map((s) =>
      normalize(s)
        .split(' ')
        .map((w) => w[0])
        .join(''),
    )
    return { action, label, primary, extra, initials, words: (primary + ' ' + extra).split(' ') }
  })
}
export function search(
  index: ReturnType<typeof indexCatalog>,
  query: string,
  group: string,
  favorites: string[],
  recent: string[],
) {
  const tokens: string[] = [],
    excluded: string[] = [],
    scopes: string[] = [],
    phrases: string[] = []
  for (const match of query.replace(/[“”]/g, '"').matchAll(/([@-]?)(?:"([^"]*)"|(\S+))/g)) {
    const word = normalize(match[2] ?? match[3])
    if (!word) continue
    if (match[1] === '@') scopes.push(word)
    else if (match[1] === '-') excluded.push(word)
    else if (match[2] !== undefined) phrases.push(word)
    else tokens.push(...word.split(' '))
  }
  const q = [...tokens, ...phrases].join(' ')
  const scored: { action: Definition; score: number }[] = []
  for (const { action, label, primary, extra, initials, words } of index) {
    if (scopes.length && !scopes.some((s) => normalize(action.plugin).startsWith(s))) continue
    const full = primary + ' ' + extra
    if (excluded.some((s) => primary.includes(s)) || phrases.some((s) => !full.includes(s)))
      continue
    const starred = favorites.includes(action.id)
    if (group === '*' ? !starred : group && action.plugin !== group) continue
    let score = starred ? 12 : 0
    const i = recent.indexOf(action.id)
    if (i >= 0) score += 9 - i
    if (q && label === q) score += 150
    else if (q && label.startsWith(q)) score += 70
    let matched = true
    for (const token of tokens) {
      if (label.split(' ').includes(token)) score += 60
      else if (label.includes(token)) score += 45
      else if (primary.includes(token)) score += 35
      else if (token.length >= 2 && initials.includes(token)) score += 27
      else if (extra.includes(token)) score += 20
      else if (words.some((word) => near(token, word))) score += 4
      else {
        matched = false
        break
      }
    }
    if (matched) scored.push({ action, score })
  }
  return scored.sort((a, b) => b.score - a.score).map((row) => row.action)
}
