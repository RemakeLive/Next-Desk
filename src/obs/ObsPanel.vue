<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  Aperture,
  ArrowLeft,
  ArrowRightLeft,
  ArrowUpRight,
  AudioLines,
  ChevronRight,
  CircleDot,
  CircleAlert,
  Eye,
  EyeOff,
  Headphones,
  Layers,
  ListPlus,
  LockKeyhole,
  LockKeyholeOpen,
  MonitorPlay,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Scan,
  Search,
  SlidersHorizontal,
  Square,
  SquareTerminal,
  Video,
  Volume2,
  VolumeX,
  X,
} from '@lucide/vue'
import ObsMonitors from './ObsMonitors.vue'
import ObsMeters from './ObsMeters.vue'
import { tr } from '../registry.ts'
import {
  fieldValue,
  label,
  nameOf,
  records,
  type BatchRow,
  type Call,
  type Data,
  type Events,
  type Inventory,
  type Operation,
} from './model.ts'

const props = defineProps<{ api: <T>(route: string, body: unknown) => Promise<T> }>()
const emit = defineEmits<{ close: [] }>()
const inventory = ref<Inventory>()
const error = ref('')
const busy = ref(false)
const section = ref<'scenes' | 'audio' | 'outputs' | 'catalog'>('scenes')
const tabs = [
  ['scenes', tr('Escenas', 'Scenes'), Layers],
  ['audio', tr('Audio', 'Audio'), AudioLines],
  ['outputs', tr('Salidas', 'Outputs'), Radio],
  ['catalog', tr('Operaciones', 'Operations'), SquareTerminal],
] as const
const data = ref<Record<string, Data>>({})
const editorScene = ref('')
const editorSceneItems = ref<{ scene: string; items: Data[]; failed: boolean }>()
const selectedInput = ref('')
const shots = ref(new Map<string, { url: string; received: string }>())
const imageFormat = computed(() =>
  inventory.value?.imageFormats.find((format) => ['png', 'jpeg', 'jpg', 'webp'].includes(format)),
)
const backButton = ref<HTMLButtonElement>()
const tabsBar = ref<HTMLElement>()
const operationHeading = ref<HTMLHeadingElement>()
const mixerInput = ref<HTMLSelectElement>()
const levels = ref<Record<string, number>>({})
const recentEvents = ref<Events['events']>([])
const operation = ref('')
const category = ref('')
const query = ref('')
const form = ref<Record<string, string | number>>({})
const result = ref<Data>()
const queued = ref<Call[]>([])
let timer: ReturnType<typeof setTimeout>
let stopped = false
let polling = false
let refreshNeeded = false
let lastRefresh = 0
let lastConnect = 0
let cursor = 0
let pendingTBar: { position: number; release: boolean } | undefined
let sendingTBar = false
let lastTBar = 0
let tbarTimer: ReturnType<typeof setTimeout>

const byName = computed(
  () => new Map(inventory.value?.operations.map((entry) => [entry.name, entry])),
)
const categories = computed(() => [
  ...new Set(inventory.value?.operations.map((entry) => entry.category)),
])
const filtered = computed(
  () =>
    inventory.value?.operations.filter(
      (entry) =>
        (!category.value || category.value === entry.category) &&
        entry.name.toLowerCase().includes(query.value.replace(/\s/g, '').toLowerCase()),
    ) ?? [],
)
const active = computed(() => byName.value.get(operation.value))
const studio = computed(() => data.value.GetStudioModeEnabled?.studioModeEnabled === true)
const scenes = computed(() => records(data.value.GetSceneList?.scenes))
const sceneItems = computed(() =>
  editorSceneItems.value?.scene === editorScene.value ? editorSceneItems.value.items : [],
)
const inputs = computed(() => records(data.value.GetInputList?.inputs))
const transitions = computed(() => records(data.value.GetSceneTransitionList?.transitions))
const program = computed(() => nameOf(data.value.GetSceneList?.currentProgramSceneName))
const preview = computed(() => nameOf(data.value.GetSceneList?.currentPreviewSceneName))
const inputNames = computed(() => inputs.value.map((entry) => nameOf(entry.inputName)))
const canReadMeters = computed(
  () =>
    inventory.value?.events.some(
      (event) => event.name === 'InputVolumeMeters' && event.permitted,
    ) === true,
)
const dispatchReady = computed(
  () =>
    inventory.value?.connected === true &&
    !inventory.value.transitioning &&
    !inventory.value.capabilitiesStale,
)
const ready = (name: string) => dispatchReady.value && byName.value.get(name)?.available === true

const outputs = [
  {
    label: tr('Grabación', 'Recording'),
    icon: CircleDot,
    read: 'GetRecordStatus',
    start: 'StartRecord',
    stop: 'StopRecord',
    extras: ['PauseRecord', 'ResumeRecord', 'SplitRecordFile', 'CreateRecordChapter'],
  },
  {
    label: tr('Emisión', 'Streaming'),
    icon: Radio,
    read: 'GetStreamStatus',
    start: 'StartStream',
    stop: 'StopStream',
    extras: ['SendStreamCaption'],
  },
  {
    label: tr('Repetición', 'Replay buffer'),
    icon: RotateCcw,
    read: 'GetReplayBufferStatus',
    start: 'StartReplayBuffer',
    stop: 'StopReplayBuffer',
    extras: ['SaveReplayBuffer'],
  },
  {
    label: tr('Cámara virtual', 'Virtual camera'),
    icon: Video,
    read: 'GetVirtualCamStatus',
    start: 'StartVirtualCam',
    stop: 'StopVirtualCam',
    extras: [],
  },
]
const quickReads = [
  'GetSceneList',
  'GetStudioModeEnabled',
  'GetSceneTransitionList',
  'GetCurrentSceneTransition',
  'GetInputList',
  'GetRecordStatus',
  'GetStreamStatus',
  'GetReplayBufferStatus',
  'GetVirtualCamStatus',
]
const inputReads = [
  'GetInputMute',
  'GetInputVolume',
  'GetInputAudioMonitorType',
  'GetInputAudioMonitorEnabled',
  'GetMediaInputStatus',
]
const outputState = (name: string) => (ready(name) ? data.value[name]?.outputActive : undefined)
const outputLabel = (name: string) =>
  outputState(name) === true
    ? tr('Activa', 'Active')
    : outputState(name) === false
      ? tr('Inactiva', 'Inactive')
      : '—'

function mix(name: string) {
  selectedInput.value = name
  section.value = 'audio'
  void nextTick(() => mixerInput.value?.focus())
}

function showSection(id: typeof section.value) {
  section.value = id
  window.scrollTo({ top: 0 })
  void nextTick(() =>
    tabsBar.value
      ?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
      ?.focus({ preventScroll: true }),
  )
}

function operationState(entry: Operation) {
  if (entry.reason) return tr('Restringida', 'Restricted')
  if (!entry.permitted) return tr('Sin permiso', 'No permission')
  if (!entry.available) return tr('No disponible', 'Unavailable')
  return ''
}

function message(failure: unknown) {
  return failure instanceof Error ? failure.message : String(failure)
}

// A phone may keep a write grant after losing access to status and meters.
// Drop cached data and ignore replies from the previous access or collection.
let generation = 0
async function request<T>(body: Data) {
  const sent = generation
  try {
    const reply = await props.api<T>('obs', body)
    if (sent !== generation) throw Error(tr('No disponible', 'Unavailable'))
    return reply
  } catch (failure) {
    if (sent === generation && (failure as { status?: number })?.status === 403) {
      resetCollection()
      inventory.value = undefined
      lastConnect = Date.now()
    }
    throw failure
  }
}

function resetCollection() {
  generation++
  recentEvents.value = []
  data.value = {}
  levels.value = {}
  shots.value.clear()
  editorScene.value = ''
  editorSceneItems.value = undefined
  selectedInput.value = ''
  queued.value = []
  form.value = {}
  result.value = undefined
  pendingTBar = undefined
}

async function connect() {
  lastConnect = Date.now()
  busy.value = true
  try {
    const previous = inventory.value
    const next = await request<Inventory>({ op: 'inventory' })
    inventory.value = next
    if (previous) {
      const allowed = new Set(next.operations.filter((op) => op.permitted).map((op) => op.name))
      if (
        previous.collectionEpoch !== next.collectionEpoch ||
        previous.operations.some((op) => op.permitted && !allowed.has(op.name))
      )
        resetCollection()
    }
    cursor = inventory.value.cursor
    error.value = inventory.value.connectionError?.error ?? ''
    if (dispatchReady.value) await refresh()
  } catch (failure) {
    error.value = message(failure)
  } finally {
    busy.value = false
  }
}

async function refresh() {
  const calls: Call[] = quickReads.filter(ready).map((operation) => ({ operation, args: {} }))
  const scene = editorScene.value
  if (scene && ready('GetSceneItemList')) {
    calls.push({ operation: 'GetSceneItemList', args: { sceneName: scene } })
  }
  if (calls.length) {
    const { results } = await request<{ results: BatchRow[] }>({ op: 'batch', calls })
    for (const row of results) {
      if (row.operation === 'GetSceneItemList') {
        if (editorScene.value === scene)
          editorSceneItems.value = { scene, items: records(row.data?.sceneItems), failed: !row.ok }
      } else if (row.ok && row.data) {
        data.value[row.operation] = row.data
      }
    }
  }
  if (!editorScene.value && program.value) {
    editorScene.value = program.value
    refreshNeeded = true
  }
  if (selectedInput.value) await refreshInput()
  lastRefresh = Date.now()
}

async function refreshInput() {
  if (!selectedInput.value) return
  const inputName = selectedInput.value
  const names = inputReads.filter(ready)
  await Promise.all(
    names.map(async (operation) => {
      try {
        const reply = await request<{ data: Data }>({
          op: 'call',
          operation,
          args: { inputName },
        })
        if (selectedInput.value === inputName) data.value[operation] = reply.data
      } catch {
        if (selectedInput.value === inputName) delete data.value[operation]
      }
    }),
  )
}

async function tick() {
  if (stopped) return
  if (!busy.value && !polling && inventory.value?.configured !== false) {
    polling = true
    try {
      if (!inventory.value?.connected) {
        if (Date.now() - lastConnect > 3500) await connect()
      } else if (
        inventory.value.operations.some((entry) => entry.permitted && entry.scope === 'read')
      ) {
        const reply = await request<Events>({ op: 'events', after: cursor })
        const moved = reply.collectionEpoch !== inventory.value.collectionEpoch
        inventory.value.connected = reply.connected
        inventory.value.transitioning = reply.transitioning
        inventory.value.capabilitiesStale = reply.capabilitiesStale
        inventory.value.collectionEpoch = reply.collectionEpoch
        cursor = reply.cursor
        if (moved) resetCollection()
        if (!reply.connected) levels.value = {}
        if (reply.events.length)
          recentEvents.value = [...reply.events.reverse(), ...recentEvents.value].slice(0, 15)
        if (reply.events.length || reply.gap) refreshNeeded = true
        if (reply.meters) {
          levels.value = Object.fromEntries(
            records(reply.meters.inputs).map((entry) => {
              const channels = Array.isArray(entry.inputLevelsMul) ? entry.inputLevelsMul : []
              const peak = Math.max(
                0,
                ...channels.map((channel) =>
                  Array.isArray(channel) ? Number(channel[1] ?? 0) : 0,
                ),
              )
              return [nameOf(entry.inputName), Math.min(1, peak)]
            }),
          )
        }
        if (reply.connected && !reply.transitioning && (moved || reply.capabilitiesStale)) {
          await connect()
        } else if (dispatchReady.value && refreshNeeded && Date.now() - lastRefresh > 900) {
          refreshNeeded = false
          await refresh()
        }
      } else if (Date.now() - lastConnect > 3500) {
        await connect()
      }
    } catch (failure) {
      error.value = message(failure)
    } finally {
      polling = false
    }
  }
  if (!stopped) timer = setTimeout(tick, 400)
}

async function call(name: string, args: Data = {}, update = !name.startsWith('Get')) {
  if (!ready(name) || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const submitted = section.value === 'catalog' && operation.value === name ? form.value : null
    if (submitted) result.value = undefined
    const reply = await request<{ data: Data }>({ op: 'call', operation: name, args })
    if (submitted === form.value) result.value = reply.data
    if (name === 'GetSourceScreenshot' && typeof reply.data.imageData === 'string') {
      const scene = String(args.sourceName)
      // The time is local receipt time, never an inferred OBS frame timestamp.
      shots.value.delete(scene)
      shots.value.set(scene, {
        url: reply.data.imageData,
        received: new Date().toTimeString().slice(0, 8),
      })
      if (shots.value.size > 2) shots.value.delete(shots.value.keys().next().value!)
    }
    if (update) refreshNeeded = true
  } catch (failure) {
    error.value = message(failure)
  } finally {
    busy.value = false
  }
}

function go(name: string, defaults: Data = {}) {
  const op = byName.value.get(name)
  if (!op) return
  section.value = 'catalog'
  category.value = op.category
  query.value = ''
  setOperation(name, defaults)
  void nextTick(() => operationHeading.value?.focus())
}

function setOperation(name: string, defaults: Data = {}) {
  operation.value = name
  result.value = undefined
  form.value = Object.fromEntries(
    Object.entries(defaults).map(([key, value]) => [
      key,
      typeof value === 'string' ? value : JSON.stringify(value),
    ]),
  )
}

function argumentsFor(op: Operation): Data {
  const args: Data = {}
  for (const field of op.input) {
    if (field.name.includes('.')) continue
    const text = form.value[field.name]
    if (text === undefined || text === '') continue
    args[field.name] = fieldValue(field, text)
  }
  return args
}

async function submitForm(enqueue = false) {
  if (!active.value || !ready(active.value.name)) return
  try {
    const args = argumentsFor(active.value)
    if (enqueue) queued.value.push({ operation: active.value.name, args })
    else await call(active.value.name, args)
  } catch (failure) {
    error.value = tr('Campo inválido', 'Invalid field') + ' · ' + message(failure)
  }
}

async function sendBatch() {
  if (busy.value || !dispatchReady.value || !queued.value.length) return
  const calls = queued.value
  queued.value = []
  busy.value = true
  error.value = ''
  try {
    result.value = undefined
    result.value = await request<Data>({ op: 'batch', calls })
    refreshNeeded = true
  } catch (failure) {
    error.value = message(failure)
  } finally {
    busy.value = false
  }
}

function commitLevel(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const value = input.valueAsNumber
  if (!Number.isFinite(value) || !input.validity.valid) {
    input.value = String(data.value.GetInputVolume?.inputVolumeDb ?? '')
    return
  }
  void call('SetInputVolume', { inputName: selectedInput.value, inputVolumeDb: value })
}

function commitDuration(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  if (!Number.isFinite(input.valueAsNumber) || !input.validity.valid) {
    input.value = String(data.value.GetCurrentSceneTransition?.transitionDuration ?? '')
    return
  }
  void call('SetCurrentSceneTransitionDuration', { transitionDuration: input.valueAsNumber })
}

function chooseScene() {
  editorSceneItems.value = undefined
  refreshNeeded = true
}

function setTBar(position: number, release: boolean) {
  if (!ready('SetTBarPosition') || stopped) return
  pendingTBar = { position, release }
  scheduleTBar()
}

function scheduleTBar() {
  if (sendingTBar || !pendingTBar || stopped) return
  clearTimeout(tbarTimer)
  const delay = pendingTBar.release ? 0 : Math.max(0, 100 - (Date.now() - lastTBar))
  tbarTimer = setTimeout(async () => {
    const args = pendingTBar
    pendingTBar = undefined
    if (!args || stopped) return
    sendingTBar = true
    lastTBar = Date.now()
    try {
      await request({ op: 'call', operation: 'SetTBarPosition', args })
    } catch (failure) {
      pendingTBar = undefined
      error.value = message(failure)
    } finally {
      sendingTBar = false
      scheduleTBar()
    }
  }, delay)
}

function screenshot(name: string) {
  if (!name) return
  if (imageFormat.value)
    void call(
      'GetSourceScreenshot',
      { sourceName: name, imageFormat: imageFormat.value, imageWidth: 640, imageHeight: 360 },
      false,
    )
}

watch(selectedInput, () => {
  for (const name of inputReads) delete data.value[name]
  void refreshInput()
})
watch([query, category], () => {
  if (!filtered.value.some((op) => op.name === operation.value)) setOperation('')
})
onMounted(async () => {
  backButton.value?.focus()
  await connect()
  void tick()
})
onUnmounted(() => {
  stopped = true
  clearTimeout(timer)
  clearTimeout(tbarTimer)
})
</script>

<template>
  <main class="obs-workspace">
    <header class="obs-bar">
      <div class="brand flex items-center gap-2">
        <button
          ref="backButton"
          type="button"
          class="tool"
          :title="tr('Atrás', 'Back')"
          :aria-label="tr('Atrás', 'Back')"
          @click="emit('close')"
        >
          <ArrowLeft :size="19" />
        </button>
        <Aperture :size="22" aria-hidden="true" />
        <h1>OBS Studio</h1>
      </div>
      <nav ref="tabsBar" class="obs-tabs" :aria-label="tr('Controles de OBS', 'OBS controls')">
        <button
          v-for="[id, title, icon] in tabs"
          :key="id"
          type="button"
          :aria-pressed="section === id"
          @click="showSection(id)"
        >
          <component :is="icon" :size="17" aria-hidden="true" />
          {{ title }}
        </button>
      </nav>
      <div class="connection flex items-center gap-2">
        <span
          class="obs-status flex items-center gap-2 tabular-nums"
          role="status"
          :data-connected="dispatchReady"
        >
          {{
            inventory?.transitioning
              ? tr('Cambiando colección de escenas', 'Changing scene collection')
              : inventory?.connected
                ? 'v' + inventory.obsVersion
                : tr('Desconectado', 'Disconnected')
          }}
        </span>
        <button
          type="button"
          class="tool"
          :disabled="busy"
          :title="tr('Actualizar', 'Refresh')"
          :aria-label="tr('Actualizar', 'Refresh')"
          @click="connect"
        >
          <RefreshCw :size="16" />
        </button>
      </div>
    </header>

    <div v-if="error" class="notice flex items-center gap-2" role="alert">
      <CircleAlert :size="17" aria-hidden="true" />
      <p class="flex-1">{{ error }}</p>
      <button type="button" class="tool" :aria-label="tr('Cerrar', 'Close')" @click="error = ''">
        <X :size="16" />
      </button>
    </div>
    <p v-if="inventory && !inventory.configured" class="notice">
      {{
        tr(
          'Activa OBS WebSocket en el equipo y configura NEXT_DESK_OBS_PORT.',
          'Enable OBS WebSocket on the host and set NEXT_DESK_OBS_PORT.',
        )
      }}
    </p>
    <section v-if="section === 'scenes'" class="obs-deck grid">
      <ObsMonitors
        :key="inventory?.collectionEpoch"
        :program="program"
        :preview="preview"
        :studio="studio"
        :scenes="scenes"
        :shots="shots"
        :ready="ready"
        :can-capture="!!imageFormat && ready('GetSourceScreenshot')"
        :busy="busy"
        @select="(key, name) => call(key, { sceneName: name })"
        @snapshot="screenshot"
      />

      <section class="obs-card transitions">
        <div class="bar flex items-center justify-between gap-2">
          <h2>{{ tr('Transiciones', 'Transitions') }}</h2>
          <label class="obs-switch flex items-center gap-2">
            {{ tr('Modo estudio', 'Studio Mode') }}
            <input
              type="checkbox"
              :checked="studio"
              :disabled="!ready('SetStudioModeEnabled') || busy"
              @change="
                call('SetStudioModeEnabled', {
                  studioModeEnabled: ($event.target as HTMLInputElement).checked,
                })
              "
            />
          </label>
        </div>
        <div class="obs-transition-controls grid items-end gap-3">
          <label>
            {{ tr('Transición', 'Transition') }}
            <select
              :value="data.GetSceneTransitionList?.currentSceneTransitionName"
              :disabled="!ready('SetCurrentSceneTransition') || busy"
              @change="
                call('SetCurrentSceneTransition', {
                  transitionName: ($event.target as HTMLSelectElement).value,
                })
              "
            >
              <option
                v-for="transition in transitions"
                :key="String(transition.transitionName)"
                :value="transition.transitionName"
              >
                {{ transition.transitionName }}
              </option>
            </select>
          </label>
          <label>
            {{ tr('Duración (ms)', 'Duration (ms)') }}
            <input
              type="number"
              min="50"
              max="20000"
              step="1"
              :value="data.GetCurrentSceneTransition?.transitionDuration"
              :disabled="!ready('SetCurrentSceneTransitionDuration') || busy"
              @change="commitDuration"
            />
          </label>
          <label class="lever flex items-center gap-3"
            >T-bar
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value="0"
              :disabled="!ready('SetTBarPosition') || busy || !studio"
              @input="setTBar(Number(($event.target as HTMLInputElement).value), false)"
              @change="setTBar(Number(($event.target as HTMLInputElement).value), true)"
              @pointercancel="setTBar(Number(($event.target as HTMLInputElement).value), true)"
            />
          </label>
          <button
            type="button"
            class="primary-action"
            :disabled="!ready('TriggerStudioModeTransition') || busy || !studio"
            @click="call('TriggerStudioModeTransition')"
          >
            <ArrowRightLeft :size="17" aria-hidden="true" />
            {{ tr('Aplicar transición', 'Run transition') }}
          </button>
        </div>
      </section>

      <section class="obs-card sources">
        <div class="bar flex items-center justify-between gap-3">
          <h2>{{ tr('Elementos y fuentes', 'Items and sources') }}</h2>
          <label class="scene-choice grid items-center gap-2">
            {{ tr('Escena', 'Scene') }}
            <select v-model="editorScene" :disabled="!scenes.length" @change="chooseScene">
              <option
                v-for="scene in scenes"
                :key="String(scene.sceneName)"
                :value="scene.sceneName"
              >
                {{ scene.sceneName }}
              </option>
            </select>
          </label>
        </div>
        <div
          v-for="item in sceneItems"
          :key="String(item.sceneItemId)"
          class="obs-item flex items-center"
          role="group"
          :aria-label="String(item.sourceName)"
        >
          <Layers :size="16" aria-hidden="true" />
          <strong class="flex-1" :title="String(item.sourceName)">{{ item.sourceName }}</strong>
          <label class="item-tool" :title="tr('Visible', 'Visible')">
            <input
              type="checkbox"
              :aria-label="tr('Visible', 'Visible')"
              :checked="item.sceneItemEnabled === true"
              :disabled="!ready('SetSceneItemEnabled') || busy"
              @change="
                call('SetSceneItemEnabled', {
                  sceneName: editorScene,
                  sceneItemId: item.sceneItemId,
                  sceneItemEnabled: ($event.target as HTMLInputElement).checked,
                })
              "
            />
            <Eye v-if="item.sceneItemEnabled" :size="17" aria-hidden="true" />
            <EyeOff v-else :size="17" aria-hidden="true" />
          </label>
          <label class="item-tool" :title="tr('Bloqueado', 'Locked')">
            <input
              type="checkbox"
              :aria-label="tr('Bloqueado', 'Locked')"
              :checked="item.sceneItemLocked === true"
              :disabled="!ready('SetSceneItemLocked') || busy"
              @change="
                call('SetSceneItemLocked', {
                  sceneName: editorScene,
                  sceneItemId: item.sceneItemId,
                  sceneItemLocked: ($event.target as HTMLInputElement).checked,
                })
              "
            />
            <LockKeyhole v-if="item.sceneItemLocked" :size="16" aria-hidden="true" />
            <LockKeyholeOpen v-else :size="16" aria-hidden="true" />
          </label>
          <button
            type="button"
            class="tool"
            :aria-label="tr('Transformar', 'Transform')"
            :title="tr('Transformar', 'Transform')"
            :disabled="!ready('SetSceneItemTransform')"
            @click="
              go('SetSceneItemTransform', { sceneName: editorScene, sceneItemId: item.sceneItemId })
            "
          >
            <Scan :size="17" aria-hidden="true" /><span>{{ tr('Transformar', 'Transform') }}</span>
          </button>
          <button
            type="button"
            class="tool"
            :aria-label="tr('Filtros', 'Filters')"
            :title="tr('Filtros', 'Filters')"
            :disabled="!ready('GetSourceFilterList')"
            @click="go('GetSourceFilterList', { sourceName: item.sourceName })"
          >
            <SlidersHorizontal :size="16" aria-hidden="true" /><span>{{
              tr('Filtros', 'Filters')
            }}</span>
          </button>
        </div>
        <p v-if="!sceneItems.length" class="availability">
          {{
            !ready('GetSceneItemList') || editorSceneItems?.failed
              ? tr('No disponible', 'Unavailable')
              : editorSceneItems
                ? tr('Sin fuentes en esta escena', 'No sources in this scene')
                : '—'
          }}
        </p>
        <div class="source-actions flex flex-wrap gap-2">
          <button type="button" :disabled="!ready('CreateScene')" @click="go('CreateScene')">
            <Plus :size="16" aria-hidden="true" />{{ tr('Añadir escena', 'Add scene') }}
          </button>
          <button
            type="button"
            :disabled="!ready('CreateInput')"
            @click="go('CreateInput', { sceneName: editorScene })"
          >
            <Plus :size="16" aria-hidden="true" />{{ tr('Añadir fuente', 'Add source') }}
          </button>
          <button
            type="button"
            :disabled="!ready('CreateSceneItem')"
            @click="go('CreateSceneItem', { sceneName: editorScene })"
          >
            <ListPlus :size="17" aria-hidden="true" />{{
              tr('Añadir fuente existente', 'Add existing source')
            }}
          </button>
        </div>
      </section>
      <div class="rail">
        <section class="obs-card meter-summary">
          <div class="bar flex items-center justify-between">
            <h2>{{ tr('Medidores de entrada', 'Input meters') }}</h2>
            <button
              type="button"
              class="tool"
              :aria-label="tr('Mezcla y monitorización', 'Mixer and monitoring')"
              :title="tr('Mezcla y monitorización', 'Mixer and monitoring')"
              @click="showSection('audio')"
            >
              <ArrowUpRight :size="17" />
            </button>
          </div>
          <ObsMeters
            :levels="levels"
            :inputs="inputNames"
            :permitted="canReadMeters"
            @select="mix"
          />
        </section>

        <section class="obs-card output-summary">
          <div class="bar flex items-center justify-between">
            <h2>{{ tr('Salidas', 'Outputs') }}</h2>
            <button
              type="button"
              class="tool"
              :aria-label="tr('Ir a ', 'Go to ') + tr('Salidas', 'Outputs')"
              :title="tr('Salidas', 'Outputs')"
              @click="showSection('outputs')"
            >
              <ArrowUpRight :size="17" />
            </button>
          </div>
          <div class="summaries">
            <div
              v-for="out in outputs"
              :key="out.read"
              class="output-name flex items-center gap-2"
              :data-on="outputState(out.read)"
            >
              <component :is="out.icon" :size="16" aria-hidden="true" />
              <span class="flex-1">{{ out.label }}</span>
              <span class="state">{{ outputLabel(out.read) }}</span>
            </div>
          </div>
        </section>
      </div>
    </section>

    <section v-else-if="section === 'audio'" class="obs-pair grid">
      <section class="obs-card">
        <div class="bar flex items-center gap-2">
          <AudioLines :size="17" aria-hidden="true" />
          <h2>{{ tr('Medidores de entrada', 'Input meters') }}</h2>
        </div>
        <ObsMeters
          :levels="levels"
          :inputs="inputNames"
          :selected="selectedInput"
          :permitted="canReadMeters"
          @select="mix"
        />
      </section>
      <section class="obs-card">
        <div class="bar flex items-center gap-2">
          <Headphones :size="17" aria-hidden="true" />
          <h2>{{ tr('Mezcla y monitorización', 'Mixer and monitoring') }}</h2>
        </div>
        <div class="controls grid gap-3">
          <label
            >{{ tr('Entrada', 'Input') }}
            <select ref="mixerInput" v-model="selectedInput" :disabled="!inputNames.length">
              <option value="">—</option>
              <option
                v-for="input in inputs"
                :key="String(input.inputName)"
                :value="input.inputName"
              >
                {{ input.inputName }}
              </option>
            </select>
          </label>
          <template v-if="selectedInput">
            <div class="gain grid grid-cols-2 gap-3 items-end">
              <label class="obs-switch flex items-center gap-2"
                ><input
                  type="checkbox"
                  :checked="data.GetInputMute?.inputMuted === true"
                  :disabled="!ready('SetInputMute') || busy"
                  @change="
                    call('SetInputMute', {
                      inputName: selectedInput,
                      inputMuted: ($event.target as HTMLInputElement).checked,
                    })
                  "
                />
                <VolumeX v-if="data.GetInputMute?.inputMuted" :size="17" aria-hidden="true" />
                <Volume2 v-else :size="17" aria-hidden="true" />{{ tr('Silenciar', 'Mute') }}</label
              >
              <label
                >{{ tr('Volumen (dB)', 'Volume (dB)') }}
                <input
                  type="number"
                  min="-100"
                  max="26"
                  step="any"
                  :value="data.GetInputVolume?.inputVolumeDb"
                  :disabled="!ready('SetInputVolume') || busy"
                  @change="commitLevel"
              /></label>
            </div>
            <input
              v-if="typeof data.GetInputVolume?.inputVolumeDb === 'number'"
              type="range"
              min="-100"
              max="26"
              step="0.5"
              :aria-label="tr('Volumen (dB)', 'Volume (dB)')"
              :value="data.GetInputVolume.inputVolumeDb"
              :disabled="!ready('SetInputVolume') || busy"
              @change="commitLevel"
            />
            <label
              class="obs-switch flex items-center gap-2"
              v-if="ready('SetInputAudioMonitorEnabled')"
              ><input
                type="checkbox"
                :checked="data.GetInputAudioMonitorEnabled?.monitorEnabled === true"
                :disabled="busy"
                @change="
                  call('SetInputAudioMonitorEnabled', {
                    inputName: selectedInput,
                    monitorEnabled: ($event.target as HTMLInputElement).checked,
                  })
                "
              />
              {{ tr('Monitorización', 'Monitoring') }}</label
            >
            <label v-else
              >{{ tr('Monitorización', 'Monitoring') }}
              <select
                :value="data.GetInputAudioMonitorType?.monitorType"
                :disabled="!ready('SetInputAudioMonitorType') || busy"
                @change="
                  call('SetInputAudioMonitorType', {
                    inputName: selectedInput,
                    monitorType: ($event.target as HTMLSelectElement).value,
                  })
                "
              >
                <option value="OBS_MONITORING_TYPE_NONE">{{ tr('Desactivada', 'Off') }}</option>
                <option value="OBS_MONITORING_TYPE_MONITOR_ONLY">
                  {{ tr('Solo monitor', 'Monitor only') }}
                </option>
                <option value="OBS_MONITORING_TYPE_MONITOR_AND_OUTPUT">
                  {{ tr('Monitor y salida', 'Monitor and output') }}
                </option>
              </select>
            </label>
            <div class="flex flex-wrap gap-2">
              <button
                :disabled="!ready('SetInputAudioTracks')"
                @click="go('SetInputAudioTracks', { inputName: selectedInput })"
              >
                {{ tr('Pistas', 'Tracks') }}
              </button>
              <button
                :disabled="!ready('SetInputAudioSyncOffset')"
                @click="go('SetInputAudioSyncOffset', { inputName: selectedInput })"
              >
                {{ tr('Sincronización', 'Sync offset') }}
              </button>
            </div>
          </template>
        </div>
      </section>
    </section>

    <section v-else-if="section === 'outputs'" class="obs-pair outputs grid">
      <div class="output-list">
        <section
          v-for="out in outputs"
          :key="out.read"
          class="obs-card output-row"
          role="group"
          :aria-label="out.label"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="output-name flex items-center gap-2" :data-on="outputState(out.read)">
              <component :is="out.icon" :size="17" aria-hidden="true" />
              <h2>{{ out.label }}</h2>
            </div>
            <span class="state" :data-on="outputState(out.read)">{{ outputLabel(out.read) }}</span>
          </div>
          <div class="flex flex-wrap gap-2">
            <button
              :disabled="busy || !ready(out.start) || outputState(out.read) === true"
              class="start"
              @click="go(out.start)"
            >
              <Play :size="14" aria-hidden="true" />{{ tr('Iniciar', 'Start')
              }}<ChevronRight :size="14" aria-hidden="true" />
            </button>
            <button
              :disabled="busy || !ready(out.stop) || outputState(out.read) === false"
              class="stop"
              @click="call(out.stop)"
            >
              <Square :size="13" aria-hidden="true" />{{ tr('Detener', 'Stop') }}
            </button>
            <button
              v-for="name in out.extras"
              :key="name"
              :disabled="!ready(name)"
              @click="go(name)"
            >
              {{ label(name) }}
            </button>
          </div>
        </section>
      </div>
      <section class="obs-card">
        <div class="bar flex items-center gap-2">
          <MonitorPlay :size="17" aria-hidden="true" />
          <h2>{{ tr('Reproducción', 'Media playback') }}</h2>
        </div>
        <div class="controls grid gap-3">
          <label
            >{{ tr('Entrada', 'Input') }}
            <select v-model="selectedInput" :disabled="!inputNames.length">
              <option value="">—</option>
              <option
                v-for="input in inputs"
                :key="String(input.inputName)"
                :value="input.inputName"
              >
                {{ input.inputName }}
              </option>
            </select></label
          >
          <span class="state" v-if="data.GetMediaInputStatus?.mediaState">{{
            data.GetMediaInputStatus?.mediaState
          }}</span>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="[text, action] in [
                [tr('Reproducir', 'Play'), 'PLAY'],
                [tr('Pausar', 'Pause'), 'PAUSE'],
                [tr('Detener', 'Stop'), 'STOP'],
              ]"
              :key="action"
              :disabled="!selectedInput || !ready('TriggerMediaInputAction') || busy"
              @click="
                call('TriggerMediaInputAction', {
                  inputName: selectedInput,
                  mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_' + action,
                })
              "
            >
              <Play v-if="action === 'PLAY'" :size="14" aria-hidden="true" /><Pause
                v-else-if="action === 'PAUSE'"
                :size="14"
                aria-hidden="true"
              /><Square v-else :size="14" aria-hidden="true" />{{ text }}
            </button>
            <button
              :disabled="!selectedInput || !ready('SetMediaInputCursor')"
              @click="go('SetMediaInputCursor', { inputName: selectedInput })"
            >
              {{ tr('Ir a posición', 'Seek') }}
            </button>
          </div>
        </div>
      </section>
    </section>

    <section v-else class="obs-pair catalog grid">
      <section class="obs-card inventory">
        <div class="bar flex items-center gap-2">
          <SquareTerminal :size="17" aria-hidden="true" />
          <h2 class="flex-1">{{ tr('Operaciones', 'Operations') }}</h2>
          <span class="count tabular-nums"
            >{{ filtered.length }} / {{ inventory?.operations.length ?? 0 }}</span
          >
        </div>
        <div class="controls grid gap-2">
          <div class="search-fields grid grid-cols-2 gap-2">
            <label
              >{{ tr('Categoría', 'Category') }}
              <select v-model="category">
                <option value="">{{ tr('Todas', 'All') }}</option>
                <option v-for="opt in categories" :key="opt">{{ opt }}</option>
              </select></label
            >
            <label>{{ tr('Buscar', 'Search') }} <input v-model="query" type="search" /></label>
          </div>
          <select
            v-if="filtered.length"
            size="11"
            class="obs-operations"
            :value="operation"
            :aria-label="tr('Operación', 'Operation')"
            @change="setOperation(($event.target as HTMLSelectElement).value)"
          >
            <option
              v-for="entry in filtered"
              :key="entry.name"
              :value="entry.name"
              :title="entry.name"
            >
              {{ label(entry.name)
              }}{{ operationState(entry) ? ' · ' + operationState(entry) : '' }}
            </option>
          </select>
          <p v-else class="availability">{{ tr('Sin resultados', 'No matches') }}</p>
        </div>
        <details>
          <summary>{{ tr('Eventos', 'Events') }} · {{ inventory?.events.length ?? 0 }}</summary>
          <ul>
            <li v-for="event in inventory?.events" :key="event.name">
              {{ event.name }} · {{ event.scope }}
            </li>
          </ul>
        </details>
      </section>
      <div class="obs-card executor">
        <form v-if="active" @submit.prevent="submitForm()">
          <div class="bar flex items-center justify-between gap-2">
            <h2 ref="operationHeading" tabindex="-1">{{ label(active.name) }}</h2>
            <span v-if="active.available" class="state">v{{ active.since }}</span>
          </div>
          <div class="controls grid gap-3">
            <p v-if="!active.available || active.reason" class="state">
              {{
                active.reason ||
                tr(
                  'Operación no disponible con la versión o permiso actual.',
                  'This operation is unavailable with the current version or permissions.',
                )
              }}
            </p>
            <label
              v-for="field in active.input.filter((f) => !f.name.includes('.'))"
              :key="field.name"
            >
              {{ label(field.name) }} <small>{{ field.type }}</small>
              <select
                v-if="field.type === 'Boolean'"
                v-model="form[field.name]"
                :required="!field.optional"
              >
                <option value="">—</option>
                <option value="true">true</option>
                <option value="false">false</option>
              </select>
              <textarea
                v-else-if="field.type === 'Object' || field.type === 'Any'"
                v-model="form[field.name]"
                rows="3"
                :required="!field.optional"
              />
              <input
                v-else
                v-model="form[field.name]"
                :type="field.type === 'Number' ? 'number' : 'text'"
                :min="field.min"
                :max="field.max"
                :step="field.integer ? 1 : 'any'"
                :required="!field.optional"
              />
            </label>
            <div class="flex flex-wrap gap-2">
              <button type="submit" class="primary-action" :disabled="!ready(active.name) || busy">
                {{ tr('Ejecutar', 'Run') }}
              </button>
              <button
                type="button"
                :disabled="!ready(active.name) || queued.length >= 16 || busy"
                @click="submitForm(true)"
              >
                <ListPlus :size="17" aria-hidden="true" />{{ tr('Añadir al lote', 'Add to batch') }}
              </button>
            </div>
          </div>
        </form>
        <div v-else class="choose flex items-center justify-center gap-2">
          <Search :size="17" aria-hidden="true" />{{
            tr('Elige una operación', 'Choose an operation')
          }}
        </div>
        <div v-if="queued.length" class="batch controls">
          <ol>
            <li v-for="(item, index) in queued" :key="index">
              {{ label(item.operation) }}
              <button
                type="button"
                class="tool"
                :aria-label="tr('Quitar', 'Remove')"
                @click="queued.splice(index, 1)"
              >
                <X :size="16" />
              </button>
            </li>
          </ol>
          <button :disabled="busy || !dispatchReady" @click="sendBatch">
            {{ tr('Ejecutar lote', 'Run batch') }}
          </button>
        </div>
        <pre v-if="result">{{ JSON.stringify(result, null, 2) }}</pre>
        <details v-if="recentEvents.length">
          <summary>{{ tr('Eventos recientes', 'Recent events') }}</summary>
          <pre>{{ JSON.stringify(recentEvents, null, 2) }}</pre>
        </details>
      </div>
    </section>
  </main>
</template>
<style scoped>
.obs-workspace {
  --panel: #1b1e23;
  --line: #31363d;
  --quiet: #a8b1be;
  --mint: #7de2c3;
  --program: #ff8389;
  --preview: #69dfaa;
  --seam: clamp(10px, 1.1vw, 16px);
  --edge: clamp(12px, 2.1vw, 32px);
  --pad: clamp(12px, 1.25vw, 18px);
  color: #eef1f5;
  background: #101215;
  min-height: 100dvh;
  font-size: 14px;
  line-height: 1.35;
  overflow-wrap: anywhere;
  padding: env(safe-area-inset-top) max(var(--edge), env(safe-area-inset-right))
    max(24px, env(safe-area-inset-bottom)) max(var(--edge), env(safe-area-inset-left));
}
.obs-bar,
.obs-deck,
.notice,
.obs-pair {
  width: 100%;
  max-width: 1380px;
  margin: 0 auto;
}
.obs-bar {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  margin-bottom: var(--pad);
  border-bottom: 1px solid var(--line);
}
.brand > svg {
  color: var(--mint);
  margin-left: 4px;
}
.brand h1 {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.035em;
  white-space: nowrap;
}
.connection {
  justify-self: end;
}
.obs-status {
  font-size: 12px;
  font-weight: 550;
  color: #c4ccd6;
}
.obs-status::before {
  content: '';
  flex: none;
  width: 7px;
  height: 7px;
  background: var(--quiet);
  border-radius: 50%;
}
.obs-status[data-connected='true']::before {
  background: var(--mint);
  box-shadow: 0 0 0 4px #7de2c310;
}
.notice {
  padding: 10px var(--pad);
  margin-bottom: var(--seam);
  background: #f5cc7510;
  color: #ffd694;
  border-radius: 8px;
}
.obs-workspace button,
.item-tool {
  display: inline-flex;
  gap: 7px;
  align-items: center;
  justify-content: center;
  min-width: 38px;
  min-height: 38px;
  padding: 6px 12px;
  font-size: 13px;
  font-weight: 590;
  border: 1px solid #3b414a;
  border-radius: 8px;
  color: #e7eaf0;
  background: #262a31;
  line-height: 1.25;
}
.obs-workspace button:hover:enabled,
.item-tool:hover:not(:has(input:disabled)) {
  background: #323840;
  color: #fff;
}
.obs-workspace button:active:enabled {
  transform: translateY(1px);
}
.obs-workspace .tool,
.item-tool {
  padding: 4px 8px;
  background: transparent;
  border-color: transparent;
  color: #bcc4ce;
}
.obs-bar .tool {
  border-color: var(--line);
  background: var(--panel);
}
.obs-workspace .primary-action {
  color: #0e2420;
  background: var(--mint);
  border-color: transparent;
}
.obs-workspace .primary-action:hover:enabled {
  background: #94eed3;
  color: #102722;
}
.obs-workspace .primary-action:disabled {
  opacity: 1;
  background: #2b3335;
  color: #95a1a4;
}
.obs-tabs {
  display: flex;
  gap: 2px;
}
.obs-tabs button {
  border-color: transparent;
  color: var(--quiet);
  background: transparent;
}
.obs-tabs button[aria-pressed='true'] {
  background: #20332f;
  color: var(--mint);
}
.obs-workspace :is(button, input, select, textarea, summary):focus-visible,
.item-tool:has(input:focus-visible) {
  outline: 2px solid var(--mint);
  outline-offset: 2px;
}
.obs-card,
.output-list {
  min-width: 0;
  border: 1px solid var(--line);
  background: var(--panel);
  border-radius: 10px;
}
.bar {
  min-height: 46px;
  padding: 4px var(--pad);
  border-bottom: 1px solid var(--line);
}
.bar > svg,
.obs-item > svg {
  color: var(--quiet);
}
.bar .tool {
  margin-right: -8px;
}
.obs-card h2 {
  font-size: 15px;
  font-weight: 655;
  letter-spacing: -0.015em;
}
.controls {
  padding: var(--pad);
}
.obs-card label {
  min-width: 0;
  color: #bcc5d0;
  font-size: 12px;
  font-weight: 550;
}
.obs-card :is(input, textarea, select) {
  min-width: 0;
  width: 100%;
  min-height: 38px;
  margin: 5px 0 0;
  display: block;
  border: 1px solid #393f48;
  padding: 7px 10px;
  border-radius: 7px;
  background: #111418;
  font: inherit;
  font-weight: 500;
  font-size: 14px;
  color: #edf0f3;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
}
.obs-card :is(input, textarea, select):disabled {
  color: #9da6b3;
}
.obs-card :is(input, textarea, select):enabled:hover {
  border-color: #505860;
}
.obs-card :is(select, input[type='checkbox'], input[type='range']):enabled {
  cursor: pointer;
}
.obs-card input[type='range'] {
  flex: 1;
  padding: 0;
  border: 0;
  margin: 0;
  min-height: 32px;
  accent-color: var(--mint);
  background: transparent;
}
.obs-switch {
  min-height: 38px;
}
.obs-switch input[type='checkbox'] {
  appearance: none;
  flex: none;
  width: 33px;
  height: 19px;
  min-height: 19px;
  padding: 3px;
  margin: 0;
  background: #515965;
  border: 0;
  border-radius: 99px;
}
.obs-switch input::before {
  content: '';
  display: block;
  width: 13px;
  height: 13px;
  background: #f2f5f9;
  border-radius: 50%;
}
.obs-switch input:checked {
  background: var(--mint);
}
.obs-switch input:checked::before {
  background: #152625;
  transform: translateX(14px);
}
.obs-switch input:disabled {
  opacity: 0.55;
}
.obs-deck {
  grid-template-columns: minmax(0, 1fr) clamp(306px, 25vw, 360px);
  gap: var(--seam);
  align-items: start;
}
@media (min-width: 971px) {
  .obs-deck {
    grid-template-rows: max-content auto 1fr;
  }
  .obs-deck > .obs-pictures {
    grid-area: 1 / 1 / 3 / 2;
  }
  .rail {
    grid-area: 2 / 2 / 4 / 3;
  }
  .sources {
    grid-area: 3 / 1;
  }
}
.rail {
  display: grid;
  min-width: 0;
  gap: var(--seam);
}
.obs-transition-controls {
  padding: 12px var(--pad) var(--pad);
  grid-template-columns: minmax(0, 1fr) minmax(102px, 38%);
}
.obs-transition-controls .lever,
.obs-transition-controls button {
  grid-column: 1 / -1;
}
.lever {
  white-space: nowrap;
}
.lever input {
  display: block;
}
.summaries {
  padding: 5px var(--pad);
}
.output-name {
  font-weight: 530;
  font-size: 13px;
  min-height: 36px;
}
.output-name svg,
.state,
.count,
.availability,
.choose {
  color: var(--quiet);
}
.count,
.state {
  font-size: 12px;
  font-weight: 500;
}
.output-name[data-on='true'] svg,
.output-name[data-on='true'] .state,
.state[data-on='true'] {
  color: var(--mint);
}
.sources .bar {
  padding-block: 10px;
}
.scene-choice {
  grid-template-columns: auto minmax(0, 1fr);
  flex: 0 1 50%;
}
.scene-choice select {
  margin: 0;
}
.obs-item {
  padding: 6px 8px 6px var(--pad);
  gap: 4px;
  border-bottom: 1px solid var(--line);
}
.obs-item strong {
  margin: 0 8px;
  font-size: 14px;
  font-weight: 570;
}
.item-tool {
  position: relative;
}
.item-tool input[type='checkbox'] {
  position: absolute;
  inset: 0;
  margin: 0;
  padding: 0;
  opacity: 0;
  height: 100%;
}
.item-tool:has(input:checked) {
  color: var(--mint);
}
.item-tool:has(input:disabled) {
  opacity: 0.55;
}
.source-actions,
.availability {
  padding: 12px var(--pad);
}

.obs-pair {
  max-width: 1030px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: var(--seam);
}
.outputs {
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
}
.output-row {
  padding: 12px var(--pad) var(--pad);
  border: 0;
}
.output-row + .output-row {
  border-radius: 0;
  border-top: 1px solid var(--line);
}
.output-row:last-child {
  border-radius: 0 0 10px 10px;
}
.output-row > div:first-child {
  margin-bottom: 6px;
}
.output-row .start:enabled {
  color: var(--mint);
  border-color: #3a5651;
}
.output-row .stop:enabled {
  color: var(--program);
  border-color: #644146;
}
.catalog {
  max-width: 1130px;
  grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr);
}
.inventory .obs-operations {
  margin: 0;
  padding: 4px;
  min-height: 300px;
  font-size: 13px;
}
.obs-operations option {
  padding: 8px;
  border-radius: 4px;
}
.obs-operations option:checked {
  color: var(--mint);
  background: #20332f;
}
.choose {
  padding: 42px 12px;
  font-size: 14px;
}
small {
  margin-left: 4px;
  color: var(--quiet);
}
.batch,
details {
  border-top: 1px solid var(--line);
}
.batch ol,
details ul {
  margin: 0;
  padding-left: 18px;
  font-size: 13px;
}
.batch li .tool {
  margin-left: 6px;
}
.batch ol {
  margin-bottom: 10px;
}
details ul {
  max-height: 22rem;
  margin: 0 var(--pad) var(--pad);
  overflow: auto;
  line-height: 1.8;
  color: #bdc5ce;
}
summary {
  padding: 14px var(--pad);
  cursor: pointer;
  font-size: 13px;
  font-weight: 620;
}
pre {
  margin: 0 var(--pad) var(--pad);
  padding: 12px;
  background: #111418;
  border-radius: 7px;
  font-size: 12px;
  overflow: auto;
  max-height: 22rem;
}
@media (max-width: 970px) {
  .obs-deck {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: auto;
  }
  .obs-deck > .obs-pictures,
  .sources,
  .transitions {
    grid-column: 1 / -1;
  }
  .rail {
    display: contents;
  }
  .obs-transition-controls {
    grid-template-columns: minmax(0, 1fr) minmax(102px, 16%) minmax(0, 1.2fr) auto;
  }
  .obs-transition-controls .lever,
  .obs-transition-controls button {
    grid-column: auto;
    min-height: 38px;
  }
  .obs-bar {
    grid-template-columns: auto 1fr auto;
  }
  .obs-tabs {
    justify-content: center;
  }
  .obs-tabs button {
    padding-inline: 9px;
  }
}
@media (max-width: 815px) {
  .obs-bar {
    grid-template-columns: auto 1fr;
    gap: 9px;
    padding: 9px 0;
    margin-bottom: 12px;
  }
  .obs-tabs {
    grid-row: 2;
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .obs-tabs button,
  .obs-bar .tool,
  .obs-card button,
  .obs-card .obs-switch,
  .item-tool {
    min-height: 42px;
  }
  .obs-card :is(select, input:not([type='checkbox'], [type='range'])) {
    font-size: 16px;
    min-height: 42px;
  }
  .obs-card input[type='range'] {
    min-height: 38px;
  }
  .obs-pair {
    grid-template-columns: minmax(0, 1fr);
    max-width: 660px;
  }
  .inventory .obs-operations {
    min-height: 0;
    height: 176px;
  }
  .obs-transition-controls {
    grid-template-columns: minmax(0, 1fr) minmax(110px, 38%);
    gap: 8px 12px;
  }
  .obs-transition-controls button {
    padding-inline: 7px;
    min-height: 42px;
  }
  .obs-card .tool,
  .item-tool {
    min-width: 42px;
  }
}
@media (max-width: 610px) {
  .obs-workspace {
    --edge: 10px;
    --seam: 8px;
    --pad: 12px;
  }
  .obs-tabs button {
    flex-direction: column;
    gap: 4px;
    min-height: 52px;
    font-size: 11px;
    padding: 5px 2px;
  }
  .obs-deck {
    grid-template-columns: minmax(0, 1fr);
  }
  .brand h1 {
    font-size: 16px;
  }
  .obs-status {
    font-size: 11px;
    gap: 6px;
  }
  .sources .bar {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }
  .scene-choice {
    width: 100%;
  }
  .obs-item {
    gap: 0;
    padding: 4px 5px 4px var(--pad);
  }
  .obs-item > svg,
  .obs-item .tool span {
    display: none;
  }
  .obs-item strong {
    font-size: 13px;
    margin: 0 6px 0 0;
  }
  .source-actions button {
    flex: 1 1 auto;
    padding-inline: 8px;
    font-size: 12px;
  }
  .output-row button {
    font-size: 12px;
    padding-inline: 9px;
  }
  .obs-transition-controls button {
    grid-column: 1 / -1;
  }
  .obs-transition-controls .lever {
    grid-column: 1 / -1;
  }
  .obs-transition-controls {
    padding-top: 9px;
    gap: 6px 10px;
  }
  .obs-card h2 {
    font-size: 14px;
  }
}
@media (max-width: 380px) {
  .brand > svg {
    display: none;
  }
  .obs-workspace {
    --edge: 8px;
    --pad: 10px;
  }
  .obs-tabs {
    grid-template-columns: 1fr 0.86fr 1fr 1.25fr;
  }
  .obs-tabs button {
    font-size: 10.5px;
  }
  .gain {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (forced-colors: active) {
  .obs-switch input[type='checkbox'],
  .item-tool input[type='checkbox'] {
    appearance: auto;
    position: static;
    opacity: 1;
  }
  .obs-switch input::before {
    display: none;
  }
  .obs-tabs button[aria-pressed='true'] {
    outline: 2px solid Highlight;
  }
}
</style>
