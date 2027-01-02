import { preferences, showcase, scene } from './preferences.ts'
import {
  catalog,
  extensions,
  localize,
  tr,
  handler,
  install,
  type RemoteCatalog,
} from './registry.ts'
import { computed, watch, onMounted, onUnmounted, ref } from 'vue'
import {
  layout,
  padLabel,
  settingsId,
  keys,
  validate,
  type Network,
  type NetworkUpdate,
  type Board,
  type Desk,
  type Pad,
} from './deck.ts'

import { installSwipe } from './swipe.js'
import { backId, folder, isScreen } from './folders.ts'
export function useDesk() {
  const desk = ref<Desk>()
  const now = ref(Date.now())
  const feedback = ref('')
  const error = ref('')
  const offline = ref(false)
  const editing = ref(false)
  const draft = ref<Board>()
  const revision = ref(0)
  const working = ref(false)
  const active = ref('')
  const swipe = ref(preferences.getItem('swipe') !== 'off')
  const showBack = ref(!swipe.value || preferences.getItem('show-back') !== 'off')
  function toggleSwipe() {
    swipe.value = !swipe.value
    if (!swipe.value) showBack.value = true
  }
  watch(swipe, (v) => preferences.setItem('swipe', v ? 'on' : 'off'))
  watch(showBack, (v) => preferences.setItem('show-back', v ? 'on' : 'off'))
  const shortcuts = ref(preferences.getItem('shortcuts') !== 'off')
  const modal = ref<'pad' | 'folder' | 'pair' | 'settings' | 'find' | null>(null)
  const board = computed(() => draft.value ?? desk.value?.board)
  const pageId = ref('home')
  const roots = computed(() => [
    'home',
    ...(board.value?.pages ?? []).filter((p) => p.kind !== 'folder').map((p) => p.id),
  ])
  const rootIndex = computed(() => roots.value.indexOf(pageId.value))
  const paging = computed(
    () => rootIndex.value >= 0 && roots.value.length > 1 && !view.value && !editing.value,
  )
  const current = computed(() => board.value && (folder(board.value, pageId.value) ?? board.value))
  const tiles = computed(() => {
    const list = layout(current.value)
    if (
      !editing.value &&
      showBack.value &&
      rootIndex.value < 0 &&
      !list.some((p) => handler(p) === 'back')
    ) {
      list.unshift({
        id: backId,
        action: '',
        value: '',
        label: tr('Atrás', 'Back'),
        color: '#e8ecf4',
      })
    }
    return list
  })
  function unavailable(pad: Pad) {
    const action = catalog.get(pad.action)
    return !!action && isScreen(pad) && !!desk.value?.unavailablePanels?.includes(action.plugin)
  }
  // A host shortcut is temporary. Keep it out of the board, the key order and exported data.
  const panelShortcuts = computed<Pad[]>(() => {
    const ids = desk.value?.panelShortcuts
    const b = board.value
    if (!ids?.length || !b) return []
    const saved = new Set([b, ...b.pages].flatMap((p) => p.pads.map((item) => item.action)))
    return [...new Set(ids)].flatMap((action) => {
      const plugin = extensions.get(action)
      if (!plugin || saved.has(action) || desk.value?.unavailablePanels?.includes(action)) return []
      return [
        {
          id: '@panel:' + action,
          action,
          label: localize(plugin.shortcut ?? plugin.title),
          color: '',
          value: '',
        },
      ]
    })
  })
  function findScreen(id: string | null) {
    if (!id) return
    const pad =
      current.value?.pads.find((p) => p.id === id) ?? panelShortcuts.value.find((p) => p.id === id)
    return pad && isScreen(pad) && !unavailable(pad) ? pad : undefined
  }
  const view = ref<{ name: string; id: string; action: string; config?: Pad['config'] }>()
  function showScreen(pad: Pad) {
    view.value = {
      name: catalog.get(pad.action)!.plugin,
      id: pad.id,
      action: pad.action,
      config: pad.config,
    }
  }
  function writeRoute(replace = false) {
    const route = new URLSearchParams()
    if (pageId.value !== 'home') route.set('folder', pageId.value)
    if (view.value) route.set('screen', view.value.id)
    const url = location.pathname + location.search + (route.size ? '#' + route : '')
    if (replace) history.replaceState(history.state, '', url)
    else history.pushState({ nextDesk: true }, '', url)
  }
  function readRoute() {
    goingBack = false
    if (!board.value) return
    if (editing.value) return
    const route = new URLSearchParams(location.hash.slice(1))
    const id = route.get('folder') ?? 'home'
    pageId.value = folder(board.value, id) ? id : 'home'
    const screen = findScreen(route.get('screen'))
    view.value = undefined
    if (screen) showScreen(screen)
    modal.value = null
    feedback.value = ''
    writeRoute(true)
  }
  function turnPage(step: number) {
    if (!paging.value || modal.value || goingBack) return
    const id = roots.value[rootIndex.value + step]
    if (id) navigate(id)
  }
  function navigate(id: string) {
    if (id === pageId.value || !board.value || !folder(board.value, id)) return
    const lateral = rootIndex.value >= 0 && roots.value.includes(id)
    pageId.value = id
    if (!editing.value) writeRoute(lateral)
    feedback.value = ''
  }
  // A deep link can open a nested folder with no prior Next Desk history.
  function parentPage() {
    if (!board.value) return 'home'
    if (rootIndex.value >= 0) return 'home'
    const seen = new Set(roots.value)
    for (const id of seen) {
      for (const pad of folder(board.value, id)?.pads ?? []) {
        if (handler(pad) !== 'page') continue
        if (pad.value === pageId.value) return id
        seen.add(pad.value)
      }
    }
    return 'home'
  }
  let goingBack = false
  function back() {
    if (goingBack || modal.value || editing.value || (!view.value && pageId.value === 'home'))
      return
    if (history.state?.nextDesk) {
      goingBack = true
      history.back()
      return
    }
    if (view.value) view.value = undefined
    else pageId.value = parentPage()
    writeRoute(true)
  }
  function invalidateScreen() {
    if (!view.value) return
    if (board.value) back()
    // Unmount immediately, even while browser history is returning to the board.
    view.value = undefined
  }
  watch(board, (b) => {
    if (!b?.pages.some((p) => p.id === pageId.value)) pageId.value = 'home'
    const screen = view.value
    if (!screen) return
    const pad = b && findScreen(screen.id)
    if (
      !pad ||
      pad.action !== screen.action ||
      JSON.stringify(pad.config) !== JSON.stringify(screen.config)
    )
      invalidateScreen()
  })
  // Bind both ends of a call to the screen that made it. A stale frame must
  // never borrow a newly opened screen's identity or receive its results.
  const grantVersion = computed(() => {
    const plugin = view.value && extensions.get(view.value.name)
    return plugin?.deviceScopes?.length ? (desk.value?.pluginGrantVersion ?? 0) : 0
  })
  const panel = computed(() => {
    const screen = view.value
    if (!screen) return
    const grant = grantVersion.value
    function assertCurrent(route: 'panel' | 'plugin', received = false) {
      if (
        screen !== view.value ||
        !desk.value ||
        (route === 'plugin' && grant !== grantVersion.value)
      ) {
        // Suppress stale data even after a successful call. A completed write may
        // already have taken effect, so do not describe it as a preflight denial.
        const message = received
          ? tr(
              'Los permisos cambiaron. Comprueba el resultado antes de volver a intentarlo.',
              'Permissions changed. Check the result before trying again.',
            )
          : tr('Acción no autorizada', 'Action not authorized')
        throw Object.assign(Error(message), { status: 403, uncertain: received })
      }
    }
    async function send<T>(route: 'panel' | 'plugin', body: unknown) {
      assertCurrent(route)
      const value = await api<T>(route, body)
      assertCurrent(route, true)
      return value
    }
    return {
      ...screen,
      api: <T>() => send<T>('panel', { plugin: screen.name }),
      issue: async (args: Record<string, unknown>) => {
        assertCurrent('plugin')
        const result = await api<{ ticket: string }>('channel', {
          feed: args.feed,
          transport: args.transport,
          after: args.after,
          collectionEpoch: args.collectionEpoch,
          plugin: screen.name,
          id: screen.id,
          revision: desk.value?.revision,
        })
        assertCurrent('plugin')
        return result
      },
      invoke: (command: string, args: unknown) =>
        send('plugin', {
          plugin: screen.name,
          id: screen.id,
          command,
          args,
          revision: desk.value?.revision,
        }),
    }
  })
  let token = showcase ? '' : (sessionStorage.getItem('next-key') ?? '')
  let generation = 0
  let polling = false
  let clock: ReturnType<typeof setInterval>,
    poll: ReturnType<typeof setInterval>,
    clear: ReturnType<typeof setTimeout>

  function report(e: unknown) {
    error.value =
      e instanceof Error
        ? e.message
        : tr('No se pudo completar la acción.', 'Could not complete the action.')
  }
  async function api<T>(route: string, body?: unknown, method = body ? 'POST' : 'GET'): Promise<T> {
    if (import.meta.env.MODE === 'showcase') {
      const { simulate } = await import('./simulate.ts')
      return simulate(route, body, method) as T
    }
    const response = await fetch('/api/' + route, {
      method,
      headers: {
        'X-Next-Desk': '1',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(
        route === 'plugin'
          ? 55000
          : route === 'apps' || route === 'manage' || method === 'PUT'
            ? 15000
            : 6000,
      ),
    })
    const data = await response.json()
    if (response.status === 401) {
      desk.value = undefined
      sessionStorage.removeItem('next-key')
      token = ''
    }
    if (!response.ok)
      throw Object.assign(Error(data.error), {
        status: response.status,
        uncertain: data.uncertain,
      })
    // Reuse immutable, content-addressed icons on polls, actions and saves.
    if (data?.board && Array.isArray(data.board.pads)) {
      const b: Board = data.board
      const ids = new Set(
        [b, ...(b.pages ?? [])]
          .flatMap((page) => page.pads.map((p) => p.imageId))
          .filter((id): id is string => !!id),
      )
      if (ids.size) {
        const cache = desk.value?.board.icons ?? {}
        const missing = [...ids].some((id) => !cache[id])
        const images = missing ? await api<Record<string, string>>('icons') : cache
        b.icons = Object.fromEntries(
          [...ids].filter((id) => images[id]).map((id) => [id, images[id]]),
        )
      }
    }
    return data
  }
  let catalogVersion = ''
  async function refreshCatalog(result: Desk) {
    if (result.catalogVersion !== catalogVersion) {
      if (catalogVersion) {
        // Discard tickets and permission drafts before awaiting the new scope definitions.
        if (modal.value === 'pair') modal.value = null
        invalidateScreen()
        if (editing.value)
          throw Error(
            tr(
              'El catálogo cambió. Cancela para actualizarlo.',
              'Catalog changed. Cancel to refresh.',
            ),
          )
      }
      const data = await api<RemoteCatalog>('catalog')
      if (data.version !== result.catalogVersion)
        throw Error(tr('El catálogo cambió.', 'Catalog changed.'))
      install(data)
      catalogVersion = data.version
    }
  }
  async function network(body?: NetworkUpdate) {
    if (body) generation++
    const info = await api<Network>('lan', body, body ? 'PUT' : 'GET')
    if (desk.value) {
      desk.value.lan = info.active.length > 0
      desk.value.devices = info.devices
    }
    return info
  }
  async function reloadPlugins(change?: Record<string, unknown>) {
    working.value = true
    try {
      generation++
      const data = await api<Desk>(
        change ? 'manage' : 'reload',
        change ? { ...change, version: catalogVersion } : {},
      )
      await refreshCatalog(data)
      desk.value = data
    } finally {
      working.value = false
    }
  }
  async function sync() {
    if (polling || working.value) return
    const current = generation
    polling = true
    try {
      const result = await api<Desk>('desk')
      if (current !== generation) return
      await refreshCatalog(result)
      if (current !== generation) return
      desk.value = result
      if (offline.value) error.value = ''
      offline.value = false
    } catch (e) {
      if (current === generation) {
        offline.value = true
        report(e)
      }
    } finally {
      polling = false
    }
  }
  async function connect() {
    const code = new URLSearchParams(location.hash.slice(1)).get('pair')
    if (code) {
      history.replaceState(null, '', location.pathname)
      try {
        token = (await api<{ token: string }>('pair', { code })).token
        sessionStorage.setItem('next-key', token)
      } catch {
        error.value = tr(
          'Este código ya no es válido. Genera otro desde el equipo.',
          'This code expired. Create a new one on the host.',
        )
        return
      }
    }
    await sync()
    readRoute()
    window.addEventListener('popstate', readRoute)
    if (!showcase) {
      // The owner only needs board/catalog reconciliation while a panel is open.
      // Paired views retain the short grant/revocation check.
      let skipped = 0
      poll = setInterval(() => {
        if (view.value && desk.value?.host && !offline.value && ++skipped < 2) return
        skipped = 0
        void sync()
      }, 2000)
    }
    if (scene === 'settings' || scene === 'theme' || scene === 'plugins') modal.value = 'settings'
    if (scene === 'editor') edit()
    if (scene === 'search') {
      edit()
      modal.value = 'pad'
    }
  }
  function edit() {
    if (!desk.value?.host || working.value) return
    draft.value = JSON.parse(JSON.stringify(desk.value.board))
    revision.value = desk.value.revision
    editing.value = true
    error.value = ''
  }
  function cancel() {
    draft.value = undefined
    editing.value = false
    error.value = ''
    modal.value = null
    readRoute()
  }
  async function save() {
    if (!draft.value || working.value) return
    working.value = true
    generation++
    try {
      desk.value = await api<Desk>(
        'desk',
        { board: validate(draft.value), revision: revision.value },
        'PUT',
      )
      writeRoute(true)
      cancel()
      feedback.value = tr('Panel guardado', 'Board saved')
    } catch (e) {
      report(e)
    } finally {
      working.value = false
    }
  }
  function toggleShortcuts() {
    shortcuts.value = !shortcuts.value
    preferences.setItem('shortcuts', shortcuts.value ? 'on' : 'off')
  }
  async function run(pad: Pad, reset = false) {
    if (
      !desk.value ||
      working.value ||
      editing.value ||
      modal.value ||
      view.value ||
      goingBack ||
      unavailable(pad)
    )
      return
    error.value = ''
    feedback.value = ''
    if (pad.id === backId) return back()
    if (pad.id === settingsId) {
      modal.value = 'settings'
      return
    }
    working.value = true
    generation++
    active.value = pad.id
    clearTimeout(clear)
    try {
      const effect = handler(pad)
      if (!effect || effect.startsWith('metric.')) return
      if (showcase && ['link', 'copy', 'fullscreen'].includes(effect)) {
        feedback.value = padLabel(pad)
        return
      }
      switch (effect) {
        case 'page':
          navigate(pad.value)
          return
        case 'back':
          back()
          return
        case 'reload':
          location.reload()
          return
        case 'blank':
        case 'clock':
          return
        case 'view':
        case 'panel':
          showScreen(pad)
          writeRoute()
          return
        case 'fullscreen':
          if (document.fullscreenElement) await document.exitFullscreen()
          else if (document.fullscreenEnabled) await document.documentElement.requestFullscreen()
          else
            throw Error(
              tr(
                'El navegador no admite pantalla completa.',
                'Fullscreen is unavailable in this browser.',
              ),
            )
          break
        case 'copy':
          if (!navigator.clipboard)
            throw Error(
              tr('Copiar requiere localhost o HTTPS.', 'Copy requires localhost or HTTPS.'),
            )
          await navigator.clipboard.writeText(pad.value)
          break
        case 'link':
          window.open(pad.value, '_blank', 'noopener,noreferrer')
          break
        default:
          if (effect.startsWith('native.') || ['timer', 'counter'].includes(effect))
            desk.value = await api<Desk>('run', {
              id: pad.id,
              reset,
              revision: desk.value.revision,
            })
          else await api('plugin', { id: pad.id, revision: desk.value.revision })
      }
      feedback.value =
        (reset ? tr('Reiniciado', 'Reset') : tr('Última acción', 'Last action')) +
        ' · ' +
        padLabel(pad)
    } catch (e) {
      report(e)
    } finally {
      working.value = false
      clear = setTimeout(() => (active.value = ''), 250)
    }
  }
  function keydown(event: KeyboardEvent) {
    if (goingBack || event.defaultPrevented || event.isComposing) return
    if (
      !event.repeat &&
      !modal.value &&
      !view.value &&
      !editing.value &&
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === 'e' &&
      desk.value?.host
    ) {
      event.preventDefault()
      edit()
      return
    }
    if (
      !event.repeat &&
      !view.value &&
      !modal.value &&
      !editing.value &&
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === 'k'
    ) {
      event.preventDefault()
      modal.value = 'find'
      return
    }
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || modal.value) return
    if (view.value) {
      if (event.key === 'Escape') back()
      return
    }
    if (editing.value) {
      if (event.key === 'Escape') cancel()
      return
    }
    if (event.key === 'Escape') {
      back()
      return
    }
    if (
      !shortcuts.value ||
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLSelectElement
    )
      return
    if (paging.value && !event.shiftKey) {
      if (
        event.target instanceof Element &&
        event.target.closest('textarea,[contenteditable],[role=slider]')
      )
        return
      const step = ['ArrowLeft', 'PageUp'].includes(event.key)
        ? -1
        : ['ArrowRight', 'PageDown'].includes(event.key)
          ? 1
          : 0
      if (step) {
        event.preventDefault()
        turnPage(step)
        return
      }
    }
    const pad = tiles.value[keys.indexOf(event.key.toUpperCase())]
    if (pad) {
      event.preventDefault()
      void run(pad)
    }
  }
  let lastWheel = -Infinity
  let travel = 0
  let wheeled = false
  function wheel(event: WheelEvent) {
    if (
      !paging.value ||
      modal.value ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.defaultPrevented
    )
      return
    // Let vertical scrolling through a tall board and browser zoom work normally.
    const dx = event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX
    if (!dx || (!event.shiftKey && Math.abs(dx) < Math.abs(event.deltaY) * 1.5)) return
    event.preventDefault()
    if (event.timeStamp - lastWheel > 200 || Math.sign(dx) !== Math.sign(travel)) {
      travel = 0
      wheeled = false
    }
    lastWheel = event.timeStamp
    travel += dx * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerWidth : 1)
    if (!wheeled && Math.abs(travel) >= 44) {
      wheeled = true
      turnPage(Math.sign(travel))
    }
  }
  let unbindSwipe: (() => void) | undefined
  onMounted(() => {
    unbindSwipe = installSwipe(
      () =>
        swipe.value &&
        !modal.value &&
        !editing.value &&
        (paging.value || !!view.value || rootIndex.value < 0),
      (step) => (paging.value ? turnPage(step) : back()),
    )
    void connect()
    clock = setInterval(() => (now.value = Date.now()), 250)
    window.addEventListener('keydown', keydown)
  })
  onUnmounted(() => {
    unbindSwipe?.()
    clearInterval(poll)
    clearInterval(clock)
    clearTimeout(clear)
    window.removeEventListener('keydown', keydown)
    window.removeEventListener('popstate', readRoute)
  })
  return {
    desk,
    current,
    paging,
    roots,
    rootIndex,
    turnPage,
    wheel,
    pageId,
    navigate,
    back,
    view: panel,
    panelShortcuts,
    unavailable,
    reloadPlugins,
    network,
    tiles,
    board,
    draft,
    editing,
    working,
    feedback,
    error,
    active,
    now,
    shortcuts,
    modal,
    offline,
    api,
    edit,
    cancel,
    save,
    run,
    swipe,
    showBack,
    toggleSwipe,
    toggleShortcuts,
  }
}
