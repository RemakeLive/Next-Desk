<script setup lang="ts">
import { ref, computed, defineAsyncComponent, watch, nextTick } from 'vue'
import { Button, TextField } from '@remakelive/ui'
import {
  Search,
  Settings as Gear,
  ArrowLeft,
  ArrowRight,
  Trash2,
  Pencil,
  Plus,
  Keyboard,
  Smartphone,
  Check,
  RotateCcw,
  MousePointerClick,
  WifiOff,
  Hourglass,
  Monitor,
  Radio,
  Activity,
} from '@lucide/vue'
import { useDesk } from './useDesk.ts'
import { keys, actionId, capacity, type Pad, type Board } from './deck.ts'
import PadFace from './PadFace.vue'
import { Tabs } from '@remakelive/ui/advanced'
import { tr, title, handler, extensions, catalog, language } from './registry.ts'
import { iconFor } from './icons.ts'
import { useReorder } from './reorder.ts'
import Settings from './Settings.vue'
const ActionPicker = defineAsyncComponent(() => import('./ActionPicker.vue'))
const PadEditor = defineAsyncComponent(() => import('./PadEditor.vue'))
const PluginPage = defineAsyncComponent(() => import('./PluginPage.vue'))
import PairDevice from './PairDevice.vue'
const {
  desk,
  board,
  current,
  pageId,
  navigate,
  back,
  view,
  invoke,
  reloadPlugins,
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
} = useDesk()
const index = ref(0)
const timeFormat = new Intl.DateTimeFormat('es', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})
const time = computed(() => timeFormat.format(now.value))
function openPad(i: number) {
  if (!editing.value) edit()
  index.value = i
  modal.value = 'pad'
}
const tabs = computed(() => [
  { value: 'home', label: board.value?.title ?? '' },
  ...(board.value?.pages ?? []).map((p) => ({ value: p.id, label: p.title })),
])
const removing = ref(false)
watch([pageId, editing], () => (removing.value = false))
const { target, start, down, over, finish, click, move } = useReorder(
  computed(() => current.value?.pads ?? []),
  () => editing.value && !working.value,
)
function apply(pads: Pad[], transfer?: { id: string; pad: Pad }) {
  if (!draft.value || !current.value) return
  if (transfer) {
    const dest =
      transfer.id === 'home' ? draft.value : draft.value.pages.find((p) => p.id === transfer.id)
    if (!dest || dest.pads.length >= capacity) {
      error.value = tr('La página de destino está llena.', 'Destination page full.')
      modal.value = null
      return
    }
    dest.pads.push(transfer.pad)
  }
  current.value.pads = pads
  error.value = ''
  modal.value = null
}
function addPage() {
  if (!draft.value || draft.value.pages.length >= 15) return
  const id = crypto.randomUUID()
  draft.value.pages.push({ id, title: tr('Página ', 'Page ') + (tabs.value.length + 1), pads: [] })
  navigate(id)
}
const indexPage = computed(() => board.value?.pages.findIndex((p) => p.id === pageId.value) ?? -1)
function shift(dir: number) {
  const list = draft.value?.pages,
    i = indexPage.value
  if (!list || i < 0 || i + dir < 0 || i + dir >= list.length) return
  list.splice(i + dir, 0, ...list.splice(i, 1))
}
function removePage() {
  const b = draft.value
  if (!b || indexPage.value < 0) return
  if (!removing.value) {
    removing.value = true
    return
  }
  if (
    [b, ...b.pages].some(
      (p) =>
        p !== current.value &&
        p.pads.some((item) => handler(item) === 'page' && item.value === pageId.value),
    )
  ) {
    error.value = tr(
      'Elimina primero los enlaces a esta página.',
      'Remove links to this page first.',
    )
    return
  }
  b.pages.splice(indexPage.value, 1)
  pageId.value = 'home'
}
function restore(b: Board) {
  edit()
  if (!editing.value) return
  draft.value = b
  pageId.value = 'home'
  modal.value = null
}
function open(i: number) {
  if (working.value) return
  openPad(i)
}
const highlighted = ref('')
let highlightTimeout: ReturnType<typeof setTimeout>
async function locate(key: string) {
  const [page, id] = key.split('/')
  modal.value = null
  navigate(page)
  await nextTick()
  highlighted.value = id
  clearTimeout(highlightTimeout)
  highlightTimeout = setTimeout(() => (highlighted.value = ''), 2500)
  if (!id) return
  const cell = document.getElementById('tile-' + id)
  cell?.scrollIntoView({ block: 'nearest' })
  cell?.focus({ preventScroll: true })
}
function isDisplay(pad: Pad) {
  return handler(pad).startsWith('metric.') || ['clock', 'blank'].includes(handler(pad))
}
function label(pad: Pad) {
  if (editing.value) return tr('Editar ', 'Edit ') + pad.label
  if (handler(pad) === 'timer' && (desk.value?.values[pad.id] ?? 0) > now.value)
    return tr('Detener ', 'Stop ') + pad.label
  return pad.label
}
</script>
<template>
  <PluginPage
    v-if="desk && view"
    :key="view.name"
    :plugin="view.name"
    :action="view.action"
    :config="view.config"
    :invoke="invoke"
    :api="api"
    @back="back"
  />
  <main v-else-if="board && desk && current" class="workspace">
    <header class="top flex items-center gap-3">
      <button
        v-if="pageId !== 'home' && !editing"
        class="icon"
        :aria-label="tr('Atrás', 'Back')"
        @click="back"
      >
        <ArrowLeft :size="19" />
      </button>
      <div v-else class="identity flex items-center gap-2">
        <img src="/icon.svg" width="25" height="25" alt="Next Desk" /><span>Next Desk</span>
      </div>
      <div v-if="draft" class="title-input">
        <TextField
          v-model="current.title"
          maxlength="48"
          :aria-label="tr('Nombre del panel', 'Board name')"
        />
      </div>
      <h1 v-else class="ts-title" :title="current.title">{{ current.title }}</h1>
      <div v-if="!editing" class="tools flex items-center gap-3">
        <span class="connected inline-flex items-center gap-2" :class="{ offline }"
          ><i></i
          >{{
            offline
              ? tr('Sin conexión', 'Offline')
              : desk.host
                ? tr('Equipo local', 'Local')
                : tr('Móvil vinculado', 'Paired')
          }}</span
        >
        <button
          class="icon"
          aria-keyshortcuts="Control+k Meta+k"
          :title="tr('Buscar en el panel', 'Search board') + ' (Ctrl+K)'"
          :aria-label="tr('Buscar en el panel', 'Search board')"
          @click="modal = 'find'"
        >
          <Search :size="18" />
        </button>
        <template v-if="desk.host">
          <button
            v-for="plugin of [...extensions.values()].filter((p) => p.shortcut)"
            :key="plugin.id"
            class="icon"
            :aria-label="plugin.shortcut?.[language]"
            :title="plugin.shortcut?.[language]"
            @click="view = { name: plugin.id }"
          >
            <component :is="iconFor(plugin.icon)" :size="18" /></button
        ></template>
        <button
          class="icon"
          :aria-label="tr('Ajustes', 'Settings')"
          :title="tr('Ajustes', 'Settings')"
          @click="modal = 'settings'"
        >
          <Gear :size="18" />
        </button>
        <Button
          v-if="desk.host"
          class="subtle"
          :aria-label="tr('Vincular móvil', 'Pair phone')"
          @click="modal = 'pair'"
        >
          <template #icon><Smartphone :size="17" /></template
          ><span class="pair-label">{{ tr('Vincular móvil', 'Pair phone') }}</span>
        </Button>
      </div>
      <div v-if="editing" class="flex items-center gap-2">
        <Button class="subtle" :disabled="working" @click="cancel">{{
          tr('Cancelar', 'Cancel')
        }}</Button>
        <Button class="primary" :disabled="working" @click="save"
          ><template #icon><Check :size="18" /></template>{{ tr('Guardar', 'Save') }}</Button
        >
      </div>
      <Button
        v-else-if="desk.host"
        class="primary ts-button"
        :aria-label="tr('Editar panel', 'Edit board')"
        :disabled="working || offline"
        @click="edit"
        ><template #icon><Pencil :size="16" /></template
        ><span class="edit-label">{{ tr('Editar panel', 'Edit board') }}</span></Button
      >
      <span v-else class="inline-flex gap-2 items-center"
        ><Radio :size="16" /><span class="remote-label">{{
          tr('Control remoto', 'Remote control')
        }}</span></span
      >
    </header>
    <div v-if="editing || tabs.length > 1" class="pagebar flex items-center gap-2">
      <Tabs
        v-if="tabs.length > 1"
        :model-value="pageId"
        :tabs="tabs"
        :label="tr('Páginas', 'Pages')"
        @update:model-value="navigate"
      />
      <template v-if="draft">
        <button class="subtle base-button" :disabled="tabs.length >= 16" @click="addPage">
          <Plus :size="16" />{{ tr('Página', 'Page') }}
        </button>
        <template v-if="indexPage >= 0">
          <button
            class="icon"
            :aria-label="tr('Página a la izquierda', 'Move page left')"
            :disabled="indexPage === 0"
            @click="shift(-1)"
          >
            <ArrowLeft :size="16" />
          </button>
          <button
            class="icon"
            :aria-label="tr('Página a la derecha', 'Move page right')"
            :disabled="indexPage === draft.pages.length - 1"
            @click="shift(1)"
          >
            <ArrowRight :size="16" />
          </button>
          <button
            class="danger"
            :aria-label="tr('Eliminar página', 'Delete page')"
            @click="removePage"
          >
            <Trash2 :size="16" />{{ removing ? tr('Confirmar', 'Confirm') : '' }}
          </button>
        </template>
        <label class="columns flex items-center gap-2"
          >{{ tr('Columnas', 'Columns')
          }}<select v-model.number="draft.columns">
            <option v-for="n in [2, 3, 4, 5, 6, 7, 8]" :key="n">{{ n }}</option>
          </select></label
        >
      </template>
    </div>
    <div class="console">
      <section
        class="pads flex flex-wrap"
        :class="{ editing }"
        :aria-label="tr('Botones del panel', 'Board buttons')"
        :style="{ '--share': 100 / board.columns + '%' }"
        @click.capture="click"
      >
        <div
          v-for="(pad, i) in current.pads"
          :key="pad.id"
          class="cell relative"
          :data-index="i"
          :class="{
            drop: target === i,
            drag: start === i && target >= 0,
            blank: handler(pad) === 'blank' && !editing,
          }"
        >
          <button
            class="pad"
            :id="'tile-' + pad.id"
            @pointerdown="down($event, i)"
            @pointermove="over"
            @pointerup="finish"
            @pointercancel="finish"
            @keydown.alt.left.prevent="move(i, i - 1)"
            @keydown.alt.right.prevent="move(i, i + 1)"
            :disabled="!editing && isDisplay(pad)"
            :class="{
              located: highlighted === pad.id,
              active: active === pad.id,
              running: handler(pad) === 'timer' && desk.values[pad.id] > now,
            }"
            :style="{ '--tone': pad.color }"
            :aria-label="label(pad)"
            :title="editing ? tr('Editar botón', 'Edit button') : title(actionId(pad))"
            :aria-keyshortcuts="shortcuts ? keys[i] : undefined"
            @click="editing ? open(i) : run(pad)"
          >
            <kbd v-if="shortcuts && !editing && keys[i] && !isDisplay(pad)">{{ keys[i] }}</kbd>
            <Pencil v-if="editing" class="edit-mark" :size="15" />
            <PadFace :pad="pad" :now="now" :value="desk.values[pad.id]" />
          </button>
          <button
            v-if="!editing && handler(pad) === 'counter' && desk.values[pad.id]"
            class="reset icon"
            :aria-label="tr('Reiniciar ', 'Reset ') + pad.label"
            @click="run(pad, true)"
          >
            <RotateCcw :size="15" />
          </button>
        </div>
        <button
          v-if="
            desk.host &&
            catalog.size &&
            current.pads.length < capacity &&
            (editing || current.pads.length < 12)
          "
          class="add inline-flex flex-col items-center justify-center gap-3"
          @click="open(current.pads.length)"
        >
          <Plus :size="26" /> {{ tr('Añadir botón', 'Add button') }}
        </button>
      </section>
      <footer class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-2" :class="{ warning: error }" role="status">
          <WifiOff v-if="offline" :size="17" /><MousePointerClick
            v-else-if="editing"
            :size="17"
          /><Activity v-else :size="18" />
          <span>{{
            error ||
            (editing
              ? tr('Arrastra para ordenar o pulsa para editar', 'Drag to reorder or tap to edit')
              : feedback || tr('Panel listo', 'Ready'))
          }}</span>
        </div>
        <div class="indicators flex items-center gap-4">
          <button
            class="shortcut inline-flex items-center gap-2"
            :aria-pressed="shortcuts"
            @click="toggleShortcuts"
          >
            <Keyboard :size="17" />{{ tr('Atajos', 'Shortcuts') }}<span class="toggle"></span>
          </button>
          <time>{{ time }}</time>
        </div>
      </footer>
    </div>
    <ActionPicker v-if="modal === 'find'" :board="board" @select="locate" @close="modal = null" />
    <PadEditor
      v-if="modal === 'pad' && draft"
      :pads="current.pads"
      :pages="tabs"
      :page="pageId"
      :index="index"
      @close="modal = null"
      @apply="apply"
    />
    <Settings
      :reload="reloadPlugins"
      v-if="modal === 'settings'"
      :board="board"
      :host="desk.host"
      @close="modal = null"
      @restore="restore"
      @launch="
        (name) => {
          modal = null
          view = { name }
        }
      "
    />
    <PairDevice
      v-if="modal === 'pair'"
      :devices="desk.devices"
      :api="api"
      :now="now"
      :lan="desk.lan"
      @close="modal = null"
    />
  </main>
  <main v-else class="empty grid gap-4">
    <component :is="error ? Monitor : Hourglass" :size="40" />
    <h1>
      {{ error ? tr('Acceso al panel', 'Board access') : tr('Cargando el panel', 'Loading board') }}
    </h1>
    <p role="alert">{{ error }}</p>
  </main>
</template>
