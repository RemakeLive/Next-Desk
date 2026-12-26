export const actions = {
  mic: 'Silenciar micrófono',
  mute: 'Silenciar salida',
  down: 'Bajar volumen',
  up: 'Subir volumen',
  previous: 'Pista anterior',
  play: 'Reproducir o pausar',
  next: 'Pista siguiente',
  fullscreen: 'Pantalla completa',
  timer: 'Temporizador',
  counter: 'Contador',
  link: 'Abrir enlace',
  copy: 'Copiar texto',
}
export const colors = ['#96edc9', '#a4b5ff', '#ffab98', '#fbd384', '#d4a6ff', '#e8ecf4']
export type Action = keyof typeof actions
export type Pad = { id: string; action: Action; label: string; color: string; value: string }
export type Board = { title: string; pads: Pad[] }
export type Desk = {
  board: Board
  revision: number
  values: Record<string, number>
  host: boolean
  lan: boolean
  devices: number
  native: boolean
}
export const keys = '1234QWERASDF'
export const capacity = keys.length

export function defaults(): Board {
  function pad(action: Action, label: string, color: number, value = ''): Pad {
    return { id: action, action, label, color: colors[color], value }
  }
  return {
    title: 'Mi escritorio',
    pads: [
      pad('mic', 'Micrófono', 2),
      pad('mute', 'Silenciar', 3),
      pad('down', 'Volumen −', 3),
      pad('up', 'Volumen +', 3),
      pad('previous', 'Anterior', 1),
      pad('play', 'Reproducir', 1),
      pad('next', 'Siguiente', 1),
      pad('fullscreen', 'Pantalla completa', 5),
      pad('timer', 'Temporizador', 0, '300'),
      pad('counter', 'Contador', 0),
      pad('link', 'YouTube', 2, 'https://www.youtube.com/'),
    ],
  }
}

export function validate(board: Board): Board {
  if (
    typeof board?.title !== 'string' ||
    !board.title.trim() ||
    board.title.length > 48 ||
    !Array.isArray(board.pads) ||
    board.pads.length > capacity
  )
    throw Error('Revisa el nombre y la cantidad de botones.')
  const ids = new Set<string>()
  const pads = board.pads.map(({ id, label, action, color, value }) => {
    if (
      typeof id !== 'string' ||
      !/^[-a-z0-9]{1,40}$/.test(id) ||
      Object.hasOwn(Object.prototype, id) ||
      ids.has(id)
    )
      throw Error('Identificador de botón inválido.')
    ids.add(id)
    if (
      typeof label !== 'string' ||
      !label.trim() ||
      label.length > 36 ||
      typeof action !== 'string' ||
      !Object.hasOwn(actions, action) ||
      !colors.includes(color) ||
      typeof value !== 'string' ||
      value.length > 2048
    )
      throw Error('Revisa el nombre, la acción y el color del botón.')
    if (action === 'timer' && (!/^\d+$/.test(value) || +value < 1 || +value > 86400))
      throw Error('Elige entre 1 y 86 400 segundos.')
    if (
      action === 'link' &&
      (!URL.canParse(value) || !['http:', 'https:'].includes(new URL(value).protocol))
    )
      throw Error('Usa un enlace que empiece por https:// o http://.')
    if (action === 'copy' && !value.trim()) throw Error('Escribe el texto que quieres copiar.')
    return {
      id,
      label: label.trim(),
      action,
      color,
      value: ['link', 'timer', 'copy'].includes(action) ? value : '',
    }
  })
  return { title: board.title.trim(), pads }
}

export function duration(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':')
}

export function readout(pad: Pad, value: number | undefined, now: number) {
  if (pad.action === 'counter') return String(value ?? 0)
  if (pad.action === 'timer')
    return duration(value ? Math.max(0, Math.ceil((value - now) / 1000)) : +pad.value)
  return ''
}
