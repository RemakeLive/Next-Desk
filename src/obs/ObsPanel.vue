<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Button } from '@remakelive/ui'
import { ArrowLeft, RefreshCw } from '@lucide/vue'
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
  ['scenes', tr('Escenas', 'Scenes')],
  ['audio', tr('Audio', 'Audio')],
  ['outputs', tr('Salidas', 'Outputs')],
  ['catalog', tr('Operaciones', 'Operations')],
] as const
const data = ref<Record<string, Data>>({})
const editorScene = ref('')
const editorSceneItems = ref<{ scene: string; items: Data[] }>()
const selectedInput = ref('')
const shots = ref<Record<string, string>>({})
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
        label(entry.name).toLowerCase().includes(query.value.toLowerCase()),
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
const programLabel = computed(() => tr('Programa', 'Program'))
const previewLabel = computed(() => tr('Previsualización', 'Preview'))
const dispatchReady = computed(
  () =>
    inventory.value?.connected &&
    !inventory.value.transitioning &&
    !inventory.value.capabilitiesStale,
)
const ready = (name: string) => dispatchReady.value && byName.value.get(name)?.available === true

const outputs = [
  {
    label: tr('Grabación', 'Recording'),
    read: 'GetRecordStatus',
    start: 'StartRecord',
    stop: 'StopRecord',
    extras: ['PauseRecord', 'ResumeRecord', 'SplitRecordFile', 'CreateRecordChapter'],
  },
  {
    label: tr('Emisión', 'Streaming'),
    read: 'GetStreamStatus',
    start: 'StartStream',
    stop: 'StopStream',
    extras: ['SendStreamCaption'],
  },
  {
    label: tr('Repetición', 'Replay buffer'),
    read: 'GetReplayBufferStatus',
    start: 'StartReplayBuffer',
    stop: 'StopReplayBuffer',
    extras: ['SaveReplayBuffer'],
  },
  {
    label: tr('Cámara virtual', 'Virtual camera'),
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
const outputState = (name: string) => data.value[name]?.outputActive

function message(failure: unknown) {
  return failure instanceof Error ? failure.message : String(failure)
}

function resetCollection() {
  data.value = {}
  levels.value = {}
  shots.value = {}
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
    const previousEpoch = inventory.value?.collectionEpoch
    inventory.value = await props.api<Inventory>('obs', { op: 'inventory' })
    if (previousEpoch !== undefined && previousEpoch !== inventory.value.collectionEpoch)
      resetCollection()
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
    const { results } = await props.api<{ results: BatchRow[] }>('obs', { op: 'batch', calls })
    for (const row of results) {
      if (row.operation === 'GetSceneItemList') {
        if (editorScene.value === scene)
          editorSceneItems.value = { scene, items: records(row.data?.sceneItems) }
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
        const reply = await props.api<{ data: Data }>('obs', {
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
  if (!busy.value && !polling && inventory.value?.configured) {
    polling = true
    try {
      if (!inventory.value.connected && Date.now() - lastConnect > 3500) {
        await connect()
      } else if (
        inventory.value.operations.some((entry) => entry.permitted && entry.scope === 'read')
      ) {
        const reply = await props.api<Events>('obs', { op: 'events', after: cursor })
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
    const reply = await props.api<{ data: Data }>('obs', { op: 'call', operation: name, args })
    result.value = reply.data
    if (name === 'GetSourceScreenshot' && typeof reply.data.imageData === 'string') {
      const name = String(args.sourceName)
      const other = Object.entries(shots.value)
        .filter(([scene]) => scene !== name)
        .slice(-1)
      shots.value = { ...Object.fromEntries(other), [name]: reply.data.imageData }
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
    result.value = await props.api<Data>('obs', { op: 'batch', calls })
    refreshNeeded = true
  } catch (failure) {
    error.value = message(failure)
  } finally {
    busy.value = false
  }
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
      await props.api('obs', { op: 'call', operation: 'SetTBarPosition', args })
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
  const imageFormat = inventory.value?.imageFormats.find((format) =>
    ['png', 'jpeg', 'jpg', 'webp'].includes(format),
  )
  if (imageFormat)
    void call(
      'GetSourceScreenshot',
      { sourceName: name, imageFormat, imageWidth: 640, imageHeight: 360 },
      false,
    )
}

watch(selectedInput, () => void refreshInput())
onMounted(async () => {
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
      <Button class="subtle" @click="emit('close')">
        <template #icon><ArrowLeft :size="18" /></template>{{ tr('Atrás', 'Back') }}
      </Button>
      <h1>OBS Studio</h1>
      <span class="obs-status" role="status">
        {{
          inventory?.transitioning
            ? tr('Cambiando colección de escenas', 'Changing scene collection')
            : inventory?.connected
              ? 'v' + inventory.obsVersion
              : tr('Desconectado', 'Disconnected')
        }}
      </span>
      <Button class="subtle" :disabled="busy" @click="connect">
        <template #icon><RefreshCw :size="16" /></template>{{ tr('Actualizar', 'Refresh') }}
      </Button>
    </header>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="inventory && !inventory.configured">
      {{
        tr(
          'Activa OBS WebSocket en el equipo y configura NEXT_DESK_OBS_PORT.',
          'Enable OBS WebSocket on the host and set NEXT_DESK_OBS_PORT.',
        )
      }}
    </p>
    <nav class="obs-tabs" :aria-label="tr('Controles de OBS', 'OBS controls')">
      <button
        v-for="[id, title] in tabs"
        :key="id"
        type="button"
        :aria-pressed="section === id"
        @click="section = id"
      >
        {{ title }}
      </button>
    </nav>

    <section v-if="section === 'scenes'" class="obs-grid">
      <div class="obs-card">
        <h2>{{ tr('Escenas', 'Scenes') }}</h2>
        <div class="obs-pictures">
          <div
            v-for="[title, name] in [
              [programLabel, program],
              [previewLabel, preview],
            ]"
            :key="title"
          >
            <strong>{{ title }}</strong>
            <span>{{ name || '—' }}</span>
            <img v-if="shots[name]" :src="shots[name]" :alt="name" />
            <Button
              class="subtle"
              :disabled="!name || !ready('GetSourceScreenshot') || busy"
              @click="screenshot(name)"
              >{{ tr('Captura', 'Snapshot') }}</Button
            >
          </div>
        </div>
        <label
          v-for="[title, key, value] in [
            [programLabel, 'SetCurrentProgramScene', program],
            [previewLabel, 'SetCurrentPreviewScene', preview],
          ]"
          :key="key"
        >
          {{ title }}
          <select
            :value="value"
            :disabled="!ready(key) || busy || (key === 'SetCurrentPreviewScene' && !studio)"
            @change="call(key, { sceneName: ($event.target as HTMLSelectElement).value })"
          >
            <option value="" disabled>—</option>
            <option v-for="scene in scenes" :key="String(scene.sceneName)" :value="scene.sceneName">
              {{ scene.sceneName }}
            </option>
          </select>
        </label>
        <label
          ><input
            type="checkbox"
            :checked="studio"
            :disabled="!ready('SetStudioModeEnabled') || busy"
            @change="
              call('SetStudioModeEnabled', {
                studioModeEnabled: ($event.target as HTMLInputElement).checked,
              })
            "
          />
          {{ tr('Modo estudio', 'Studio Mode') }}</label
        >
      </div>
      <div class="obs-card">
        <h2>{{ tr('Transiciones', 'Transitions') }}</h2>
        <label
          >{{ tr('Transición', 'Transition') }}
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
        <label
          >{{ tr('Duración (ms)', 'Duration (ms)') }}
          <input
            type="number"
            min="50"
            max="20000"
            step="1"
            :value="data.GetCurrentSceneTransition?.transitionDuration"
            :disabled="!ready('SetCurrentSceneTransitionDuration') || busy"
            @change="
              call('SetCurrentSceneTransitionDuration', {
                transitionDuration: Number(($event.target as HTMLInputElement).value),
              })
            "
        /></label>
        <label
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
        /></label>
        <Button
          :disabled="!ready('TriggerStudioModeTransition') || busy || !studio"
          @click="call('TriggerStudioModeTransition')"
          >{{ tr('Aplicar transición', 'Run transition') }}</Button
        >
      </div>
      <div class="obs-card obs-span">
        <h2>{{ tr('Elementos y fuentes', 'Items and sources') }}</h2>
        <label
          >{{ tr('Escena', 'Scene') }}
          <select v-model="editorScene" @change="chooseScene">
            <option v-for="scene in scenes" :key="String(scene.sceneName)" :value="scene.sceneName">
              {{ scene.sceneName }}
            </option>
          </select>
        </label>
        <div class="obs-actions">
          <Button class="subtle" :disabled="!ready('CreateScene')" @click="go('CreateScene')">{{
            tr('Añadir escena', 'Add scene')
          }}</Button>
          <Button
            class="subtle"
            :disabled="!ready('CreateInput')"
            @click="go('CreateInput', { sceneName: editorScene })"
            >{{ tr('Añadir fuente', 'Add source') }}</Button
          >
          <Button
            class="subtle"
            :disabled="!ready('CreateSceneItem')"
            @click="go('CreateSceneItem', { sceneName: editorScene })"
            >{{ tr('Añadir fuente existente', 'Add existing source') }}</Button
          >
        </div>
        <div v-for="item in sceneItems" :key="String(item.sceneItemId)" class="obs-item">
          <strong>{{ item.sourceName }}</strong>
          <label
            ><input
              type="checkbox"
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
            {{ tr('Visible', 'Visible') }}</label
          >
          <label
            ><input
              type="checkbox"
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
            {{ tr('Bloqueado', 'Locked') }}</label
          >
          <Button
            class="subtle"
            :disabled="!ready('SetSceneItemTransform')"
            @click="
              go('SetSceneItemTransform', { sceneName: editorScene, sceneItemId: item.sceneItemId })
            "
            >{{ tr('Transformar', 'Transform') }}</Button
          >
          <Button
            class="subtle"
            :disabled="!ready('GetSourceFilterList')"
            @click="go('GetSourceFilterList', { sourceName: item.sourceName })"
            >{{ tr('Filtros', 'Filters') }}</Button
          >
        </div>
      </div>
    </section>

    <section v-else-if="section === 'audio'" class="obs-grid">
      <div class="obs-card">
        <h2>{{ tr('Medidores de entrada', 'Input meters') }}</h2>
        <div v-for="[name, level] in Object.entries(levels)" :key="name" class="obs-meter">
          <label :for="'obs-meter-' + name">{{ name }}</label>
          <meter
            :id="'obs-meter-' + name"
            :value="level"
            min="0"
            max="1"
            low="0.45"
            high="0.88"
            optimum="0.25"
          />
        </div>
      </div>
      <div class="obs-card">
        <h2>{{ tr('Mezcla y monitorización', 'Mixer and monitoring') }}</h2>
        <label
          >{{ tr('Entrada', 'Input') }}
          <select v-model="selectedInput">
            <option value="">—</option>
            <option v-for="input in inputs" :key="String(input.inputName)" :value="input.inputName">
              {{ input.inputName }}
            </option>
          </select>
        </label>
        <template v-if="selectedInput">
          <label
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
            {{ tr('Silenciar', 'Mute') }}</label
          >
          <label
            >{{ tr('Volumen (dB)', 'Volume (dB)') }}
            <input
              type="number"
              min="-100"
              max="26"
              step="0.5"
              :value="data.GetInputVolume?.inputVolumeDb"
              :disabled="!ready('SetInputVolume') || busy"
              @change="
                call('SetInputVolume', {
                  inputName: selectedInput,
                  inputVolumeDb: Number(($event.target as HTMLInputElement).value),
                })
              "
          /></label>
          <label v-if="ready('SetInputAudioMonitorEnabled')"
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
          <div class="obs-actions">
            <Button
              class="subtle"
              :disabled="!ready('SetInputAudioTracks')"
              @click="go('SetInputAudioTracks', { inputName: selectedInput })"
              >{{ tr('Pistas', 'Tracks') }}</Button
            >
            <Button
              class="subtle"
              :disabled="!ready('SetInputAudioSyncOffset')"
              @click="go('SetInputAudioSyncOffset', { inputName: selectedInput })"
              >{{ tr('Sincronización', 'Sync offset') }}</Button
            >
          </div>
        </template>
      </div>
    </section>

    <section v-else-if="section === 'outputs'" class="obs-grid">
      <div v-for="out in outputs" :key="out.read" class="obs-card">
        <h2>{{ out.label }}</h2>
        <span>{{
          outputState(out.read) === true
            ? tr('Activa', 'Active')
            : outputState(out.read) === false
              ? tr('Inactiva', 'Inactive')
              : '—'
        }}</span>
        <div class="obs-actions">
          <Button
            :disabled="busy || !ready(out.start) || outputState(out.read) === true"
            @click="go(out.start)"
            >{{ tr('Iniciar', 'Start') }}</Button
          >
          <Button
            class="subtle"
            :disabled="busy || !ready(out.stop) || outputState(out.read) === false"
            @click="call(out.stop)"
            >{{ tr('Detener', 'Stop') }}</Button
          >
          <Button
            v-for="name in out.extras"
            :key="name"
            class="subtle"
            :disabled="!ready(name)"
            @click="go(name)"
            >{{ label(name) }}</Button
          >
        </div>
      </div>
      <div class="obs-card obs-span">
        <h2>{{ tr('Reproducción', 'Media playback') }}</h2>
        <select v-model="selectedInput" :aria-label="tr('Entrada', 'Input')">
          <option value="">—</option>
          <option v-for="input in inputs" :key="String(input.inputName)" :value="input.inputName">
            {{ input.inputName }}
          </option>
        </select>
        <span>{{ data.GetMediaInputStatus?.mediaState }}</span>
        <div class="obs-actions">
          <Button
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
            >{{ text }}</Button
          >
          <Button
            class="subtle"
            :disabled="!selectedInput || !ready('SetMediaInputCursor')"
            @click="go('SetMediaInputCursor', { inputName: selectedInput })"
            >{{ tr('Ir a posición', 'Seek') }}</Button
          >
        </div>
      </div>
    </section>

    <section v-else class="obs-grid">
      <div class="obs-card">
        <h2>{{ tr('Operaciones', 'Operations') }}</h2>
        <label
          >{{ tr('Categoría', 'Category') }}
          <select v-model="category">
            <option value="">{{ tr('Todas', 'All') }}</option>
            <option v-for="opt in categories" :key="opt">{{ opt }}</option>
          </select></label
        >
        <label>{{ tr('Buscar', 'Search') }} <input v-model="query" type="search" /></label>
        <select
          size="11"
          class="obs-operations"
          :value="operation"
          :aria-label="tr('Operación', 'Operation')"
          @change="setOperation(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="entry in filtered" :key="entry.name" :value="entry.name">
            {{ label(entry.name)
            }}{{
              entry.available
                ? ''
                : ' · ' +
                  (entry.reason
                    ? tr('Restringida', 'Restricted')
                    : !entry.permitted
                      ? tr('Sin permiso', 'No permission')
                      : tr('No disponible', 'Unavailable'))
            }}
          </option>
        </select>
        <details>
          <summary>{{ tr('Eventos', 'Events') }} · {{ inventory?.events.length ?? 0 }}</summary>
          <ul>
            <li v-for="event in inventory?.events" :key="event.name">
              {{ event.name }} · {{ event.scope }}
            </li>
          </ul>
        </details>
      </div>
      <div class="obs-card">
        <form v-if="active" class="obs-form" @submit.prevent="submitForm()">
          <h2>{{ label(active.name) }}</h2>
          <p>
            {{
              active.reason ||
              (active.available
                ? 'v' + active.since
                : tr(
                    'Operación no disponible con la versión o permiso actual.',
                    'This operation is unavailable with the current version or permissions.',
                  ))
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
          <div class="obs-actions">
            <Button type="submit" :disabled="!ready(active.name) || busy">{{
              tr('Ejecutar', 'Run')
            }}</Button>
            <Button
              type="button"
              class="subtle"
              :disabled="!ready(active.name) || queued.length >= 16 || busy"
              @click="submitForm(true)"
              >{{ tr('Añadir al lote', 'Add to batch') }}</Button
            >
          </div>
        </form>
        <div v-if="queued.length" class="obs-form">
          <ol>
            <li v-for="(item, index) in queued" :key="index">
              {{ label(item.operation) }}
              <button
                type="button"
                class="subtle"
                :aria-label="tr('Quitar', 'Remove')"
                @click="queued.splice(index, 1)"
              >
                ×
              </button>
            </li>
          </ol>
          <Button :disabled="busy || !dispatchReady" @click="sendBatch">{{
            tr('Ejecutar lote', 'Run batch')
          }}</Button>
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
  width: min(100%, 1080px);
  margin: 0 auto;
  padding: 16px;
  display: grid;
  gap: 14px;
}
.obs-bar,
.obs-tabs,
.obs-actions,
.obs-item {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}
.obs-bar h1 {
  flex: 1;
  margin: 0;
  font-size: 1.35rem;
}
.obs-status,
small {
  opacity: 0.78;
}
.obs-tabs button,
.obs-card select,
.obs-card input:not([type='checkbox'], [type='range']),
.obs-card textarea {
  border: 1px solid #8886;
  border-radius: 7px;
  background: var(--background, #171a1f);
  color: inherit;
  padding: 7px 10px;
}
.obs-tabs button[aria-pressed='true'] {
  outline: 2px solid var(--accent, #88d8b3);
  outline-offset: 1px;
}
.obs-grid,
.obs-pictures {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.obs-card {
  display: grid;
  gap: 9px;
  align-content: start;
  border: 1px solid #8885;
  border-radius: 10px;
  padding: 12px;
  min-width: 0;
}
.obs-card h2 {
  margin: 0;
  font-size: 1.1rem;
}
.obs-pictures > div,
.obs-card label:has(select, textarea, input:not([type='checkbox'])) {
  display: grid;
  gap: 3px;
}
.obs-pictures img {
  width: 100%;
  display: block;
  background: #111;
  aspect-ratio: 16 / 9;
  object-fit: contain;
}
.obs-item {
  padding: 8px 0;
  border-top: 1px solid #8884;
}
.obs-item strong {
  margin-right: auto;
}
.obs-span {
  grid-column: 1 / -1;
}
.obs-meter {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(90px, 1fr);
  gap: 8px;
  align-items: center;
}
meter,
.obs-operations {
  width: 100%;
}
.obs-form {
  display: grid;
  gap: 8px;
}
pre {
  overflow: auto;
  max-height: 22rem;
  padding: 8px;
  border: 1px solid #8885;
}
@media (max-width: 640px) {
  .obs-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.obs-card label:has(> input[type='checkbox']) {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 28px;
}
.obs-card input[type='checkbox'] {
  width: 18px;
  min-height: 18px;
  margin: 0;
}
</style>
