import { computed, onMounted, onUnmounted, ref } from 'vue'
import { keys, validate, type Board, type Desk, type Pad } from './deck.ts'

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
  const shortcuts = ref(localStorage.getItem('shortcuts') !== 'off')
  const modal = ref<'pad' | 'pair' | null>(null)
  const board = computed(() => draft.value ?? desk.value?.board)
  let token = sessionStorage.getItem('next-key') ?? ''
  let generation = 0
  let polling = false
  let clock: ReturnType<typeof setInterval>,
    poll: ReturnType<typeof setInterval>,
    clear: ReturnType<typeof setTimeout>

  function report(e: unknown) {
    error.value = e instanceof Error ? e.message : 'No se pudo completar la acción.'
  }
  async function api<T>(route: string, body?: unknown, method = body ? 'POST' : 'GET'): Promise<T> {
    const response = await fetch('/api/' + route, {
      method,
      headers: {
        'X-Next-Desk': '1',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(6000),
    })
    const data = await response.json()
    if (response.status === 401) {
      desk.value = undefined
      sessionStorage.removeItem('next-key')
      token = ''
    }
    if (!response.ok) throw Error(data.error)
    return data
  }
  async function sync() {
    if (polling || working.value) return
    const current = generation
    polling = true
    try {
      const result = await api<Desk>('desk')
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
        error.value = 'Este código ya no es válido. Genera otro desde el equipo.'
        return
      }
    }
    await sync()
    poll = setInterval(sync, 2000)
  }
  function edit() {
    if (!desk.value?.host) return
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
      cancel()
      feedback.value = 'Panel guardado'
    } catch (e) {
      report(e)
    } finally {
      working.value = false
    }
  }
  function toggleShortcuts() {
    shortcuts.value = !shortcuts.value
    localStorage.setItem('shortcuts', shortcuts.value ? 'on' : 'off')
  }
  async function run(pad: Pad, reset = false) {
    if (!desk.value || working.value || editing.value || modal.value) return
    error.value = ''
    feedback.value = ''
    working.value = true
    generation++
    active.value = pad.id
    clearTimeout(clear)
    try {
      switch (pad.action) {
        case 'fullscreen':
          if (document.fullscreenElement) await document.exitFullscreen()
          else if (document.fullscreenEnabled) await document.documentElement.requestFullscreen()
          else throw Error('El navegador no admite pantalla completa.')
          break
        case 'copy':
          if (!navigator.clipboard) throw Error('Copiar requiere localhost o HTTPS.')
          await navigator.clipboard.writeText(pad.value)
          break
        case 'link':
          window.open(pad.value, '_blank', 'noopener,noreferrer')
          break
        default:
          desk.value = await api<Desk>('run', { id: pad.id, reset, revision: desk.value.revision })
      }
      feedback.value = reset ? 'Reiniciado · ' + pad.label : 'Última acción · ' + pad.label
    } catch (e) {
      report(e)
    } finally {
      working.value = false
      clear = setTimeout(() => (active.value = ''), 250)
    }
  }
  function keydown(event: KeyboardEvent) {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || modal.value) return
    if (editing.value) {
      if (event.key === 'Escape') cancel()
      return
    }
    if (!shortcuts.value || event.target instanceof HTMLInputElement) return
    const pad = board.value?.pads[keys.indexOf(event.key.toUpperCase())]
    if (pad) {
      event.preventDefault()
      void run(pad)
    }
  }
  onMounted(() => {
    void connect()
    clock = setInterval(() => (now.value = Date.now()), 250)
    window.addEventListener('keydown', keydown)
  })
  onUnmounted(() => {
    clearInterval(poll)
    clearInterval(clock)
    clearTimeout(clear)
    window.removeEventListener('keydown', keydown)
  })
  return {
    desk,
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
    toggleShortcuts,
  }
}
