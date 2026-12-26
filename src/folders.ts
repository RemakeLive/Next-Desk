import { capacity, type Board, type Page, type Pad } from './deck.ts'
import { catalog, handler, tr } from './registry.ts'

export const folderAction = () => [...catalog.values()].find((a) => a.handler === 'page')?.id
export const isFolder = (pad: Pad) => handler(pad) === 'page'
export const isScreen = (pad: Pad) => ['panel', 'view'].includes(handler(pad))
export const backId = '@back'
export function folder(board: Board, id: string) {
  return id === 'home' ? board : board.pages.find((page) => page.id === id)
}

// Page links can be shared. Moving a folder into its own subtree would strand it.
export function canMove(board: Board, pad: Pad, destination: string) {
  if (!isFolder(pad)) return true
  const queue = [pad.value],
    seen = new Set<string>()
  for (const id of queue) {
    if (id === destination) return false
    if (seen.has(id)) continue
    seen.add(id)
    for (const item of folder(board, id)?.pads ?? []) if (isFolder(item)) queue.push(item.value)
  }
  return true
}

export type FolderSpec = { name: string; screen: string; selected: string[]; color: string }
export function group(board: Board, page: Page | Board, spec: FolderSpec) {
  const items = spec.screen ? [] : page.pads.filter((p) => spec.selected.includes(p.id))
  const action = spec.screen || folderAction()
  if (
    !action ||
    !spec.name.trim() ||
    spec.name.trim().length > 36 ||
    (spec.screen && catalog.get(action)?.handler !== 'panel')
  )
    throw Error(tr('Revisa el nombre y el destino.', 'Check the name and destination.'))
  if (page.pads.length - items.length >= capacity)
    throw Error(tr('Selecciona botones para liberar espacio.', 'Select buttons to make room.'))
  let value = ''
  if (!spec.screen) {
    if (board.pages.length >= 15) throw Error(tr('Ya hay 16 páginas.', 'All 16 pages are in use.'))
    value = crypto.randomUUID()
    board.pages.push({ id: value, kind: 'folder', title: spec.name.trim(), pads: items })
  }
  const entry: Pad = {
    id: crypto.randomUUID(),
    label: spec.name.trim(),
    color: spec.color,
    action,
    value,
  }
  const pos = items.length ? page.pads.indexOf(items[0]) : page.pads.length
  page.pads = page.pads.filter((p) => !items.includes(p))
  page.pads.splice(pos, 0, entry)
  return entry.id
}

export function ungroup(board: Board, parent: Page | Board, pad: Pad) {
  const child = board.pages.find((p) => p.id === pad.value)
  const links = [board, ...board.pages]
    .flatMap((p) => p.pads)
    .filter((p) => isFolder(p) && p.value === pad.value)
  if (!child || child === parent || links.length !== 1 || links[0] !== pad)
    throw Error(
      tr(
        'Esta carpeta tiene otros enlaces. Elimina los enlaces adicionales primero.',
        'Remove other links to this folder first.',
      ),
    )
  if (parent.pads.length - 1 + child.pads.length > capacity)
    throw Error(tr('No hay espacio para todos los botones.', 'Not enough room for all buttons.'))
  parent.pads.splice(parent.pads.indexOf(pad), 1, ...child.pads)
  board.pages.splice(board.pages.indexOf(child), 1)
}
