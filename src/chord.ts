// Modifier order from RemakeLive/plugins-example-tiktools, hotkeys (MIT, see plugins/keyboard/LICENSE).
/// Conventional chord order (ctrl+shift+alt+meta) so recorded combos match
/// what users type in filters, independent of set iteration order.
export function canonicalModifiers(modifiers: Set<string> | string[]): string {
  const ordered = [...modifiers]
  ordered.sort((a, b) => modifierRank(a) - modifierRank(b))
  return ordered.join('+')
}

function modifierRank(name: string): number {
  switch (name) {
    case 'ctrl':
      return 0
    case 'shift':
      return 1
    case 'alt':
      return 2
    case 'meta':
      return 3
    default:
      return 4
  }
}

export function record(e: KeyboardEvent) {
  const key = e.code.replace(/^(?:Key|Digit|Arrow)/, '')
  if (
    !/^(?:[A-Z0-9]|F(?:[1-9]|1[0-2])|Enter|Escape|Tab|Space|Delete|Backspace|Left|Right|Up|Down|Home|End|PageUp|PageDown)$/.test(
      key,
    )
  )
    return ''
  const modifiers = canonicalModifiers(
    [
      e.ctrlKey ? 'ctrl' : '',
      e.altKey ? 'alt' : '',
      e.metaKey ? 'meta' : '',
      e.shiftKey ? 'shift' : '',
    ].filter(Boolean),
  )
  return [modifiers, key].filter(Boolean).join('+')
}

export function validChord(value: string) {
  const keys = value
    .toLowerCase()
    .split('+')
    .map((k) => k.trim())
  const last = keys.pop() ?? ''
  const mods = keys.map((k) =>
    k
      .replace(/^control$/, 'ctrl')
      .replace(/^option$/, 'alt')
      .replace(/^(win|command|cmd|super)$/, 'meta'),
  )
  return (
    new Set(mods).size === mods.length &&
    mods.every((k) => ['ctrl', 'alt', 'shift', 'meta'].includes(k)) &&
    /^(?:[a-z0-9]|f(?:[1-9]|1[0-2])|enter|return|esc(?:ape)?|tab|space|delete|backspace|(?:arrow)?(?:left|right|up|down)|home|end|pageup|pagedown)$/.test(
      last,
    )
  )
}
