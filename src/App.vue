<script setup lang="ts">
import { preferences, scene } from './preferences.ts'
import { ink } from './theme.ts'
import { ref, computed, defineAsyncComponent, watch, nextTick } from 'vue'
import { Button, TextField } from '@remakelive/ui'
import {
  Search,
  Smartphone,
  WifiOff,
  Move,
  FolderPlus,
  ListPlus,
  SlidersHorizontal,
  X,
  FolderOpen,
  ArrowUpRight,
  Settings as Gear,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  ArrowLeft,
  ArrowRight,
  Trash2,
  Pencil,
  Plus,
  Check,
  RotateCcw,
  Hourglass,
  Monitor,
} from '@lucide/vue'
import { useDesk } from './useDesk.ts'
import {
  settingsId,
  keys,
  padLabel,
  pageName,
  actionId,
  capacity,
  type Pad,
  type Board,
} from './deck.ts'
import PadFace from './PadFace.vue'
import { iconFor } from './icons.ts'
import { Tabs } from '@remakelive/ui/advanced'
import { tr, title, handler, catalog, extensions } from './registry.ts'
import { useReorder } from './reorder.ts'
import Settings from './Settings.vue'
import { isFolder, isScreen, folderAction, backId, canMove, folder, ungroup } from './folders.ts'
const FolderEditor = defineAsyncComponent(() => import('./FolderEditor.vue'))
const ActionPicker = defineAsyncComponent(() => import('./ActionPicker.vue'))
const PadEditor = defineAsyncComponent(() => import('./PadEditor.vue'))
const PluginPage = defineAsyncComponent(() => import('./PluginPage.vue'))
import PairDevice from './PairDevice.vue'
const editButton = ref<HTMLButtonElement>()
const openLan = ref(false)
const {
  desk,
  board,
  current,
  roots,
  rootIndex,
  paging,
  turnPage,
  wheel,
  pageId,
  navigate,
  back,
  view,
  panelShortcuts,
  unavailable,
  reloadPlugins,
  network,
  tiles,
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
} = useDesk()
const index = ref(0)
watch(modal, (value) => {
  if (value !== 'settings') openLan.value = false
})
watch(
  view,
  (screen, previous) => {
    if (!screen && previous && !modal.value) {
      const source = document.getElementById('tile-' + previous.id)
      if (source && !source.matches(':disabled')) source.focus()
      else document.getElementById('tile-' + settingsId)?.focus()
    }
  },
  { flush: 'post' },
)
watch(editing, (active) => {
  if (!active)
    nextTick(() => {
      if (!modal.value && document.activeElement === document.body) editButton.value?.focus()
    })
})
if (scene === 'search')
  watch(
    current,
    (p) => {
      index.value = p?.pads.length ?? 0
    },
    { once: true },
  )
const savedBadges = preferences.getItem('badges')
const badges = ref(
  savedBadges === 'on' ||
    (!savedBadges && matchMedia('(pointer: fine) and (min-width: 741px)').matches),
)
watch(badges, (value) => preferences.setItem('badges', value ? 'on' : 'off'))
watch(feedback, (message, _, cleanup) => {
  if (!message) return
  const timer = setTimeout(() => (feedback.value = ''), 2500)
  cleanup(() => clearTimeout(timer))
})
function beginEdit() {
  modal.value = null
  edit()
}
function networkSettings() {
  openLan.value = true
  modal.value = 'settings'
}
function go(id: string) {
  modal.value = null
  navigate(id)
}
function openPad(i: number) {
  if (!editing.value) edit()
  index.value = i
  modal.value = 'pad'
}
const tabs = computed(() => [
  { value: 'home', label: pageName('home', board.value?.title ?? '') },
  ...(board.value?.pages ?? []).map((p) => ({ value: p.id, label: pageName(p.id, p.title) })),
])
const rootTabs = computed(() => tabs.value.filter((t) => roots.value.includes(t.value)))
const pageTools = ref(false)
watch([pageId, editing], () => (pageTools.value = false))
const removing = ref(false)
watch([pageId, editing], () => (removing.value = false))
const { target, start, dragging, down, over, finish, click, move, inside } = useReorder(
  tiles,
  () => editing.value && !working.value,
  (next) => {
    const page = current.value
    if (!page) return
    const position = next.findIndex((pad) => pad.id === settingsId)
    next.splice(position, 1)
    page.settingsIndex = position === next.length ? null : position
    page.pads = next
  },
  (item, target) => {
    if (!draft.value || !current.value || item.id === settingsId || target.value === pageId.value)
      return
    const dest = folder(draft.value, target.value)
    if (!dest || dest.pads.length >= capacity || !canMove(draft.value, item, target.value)) {
      error.value = tr(
        'No puedes mover este botón a esa carpeta.',
        'Cannot move this button into that folder.',
      )
      return
    }
    current.value.pads = current.value.pads.filter((p) => p.id !== item.id)
    dest.pads.push(item)
    error.value = ''
    feedback.value = padLabel(item) + ' → ' + padLabel(target)
  },
  isFolder,
)
function unpack() {
  if (!draft.value || !current.value) return
  try {
    ungroup(draft.value, current.value, current.value.pads[index.value])
    error.value = ''
  } catch (e) {
    error.value = (e as Error).message
  }
  modal.value = null
}
function created(id: string) {
  modal.value = null
  error.value = ''
  nextTick(() => document.getElementById('tile-' + id)?.focus())
}
function editFromGrid(pad: Pad) {
  if (!desk.value?.host || working.value || editing.value || offline.value) return
  edit()
  if (pad.id !== settingsId && pad.id !== backId) press(pad)
}
function apply(pads: Pad[], icons?: Record<string, string>) {
  if (!draft.value || !current.value) return
  if (icons) draft.value.icons = icons
  current.value.pads = pads
  error.value = ''
  modal.value = null
}
function addPage() {
  if (!draft.value || rootIndex.value < 0 || draft.value.pages.length >= 15) return
  const id = crypto.randomUUID()
  draft.value.pages.push({
    id,
    kind: 'page',
    title: tr('Página ', 'Page ') + (roots.value.length + 1),
    pads: [],
  })
  navigate(id)
}
const indexPage = computed(() => board.value?.pages.findIndex((p) => p.id === pageId.value) ?? -1)
function shift(dir: number) {
  const list = draft.value?.pages,
    i = indexPage.value
  if (!list || i < 0 || rootIndex.value < 1) return
  const other = list.findIndex((p) => p.id === roots.value[rootIndex.value + dir])
  if (other < 0) return
  const page = list[i]
  list[i] = list[other]
  list[other] = page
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
function press(pad: Pad) {
  if (!editing.value) return run(pad)
  if (working.value) return
  if (pad.id === settingsId) {
    feedback.value = tr('Arrastra Ajustes para moverlo', 'Drag Settings to move it')
    return
  }
  const i = current.value?.pads.findIndex((item) => item.id === pad.id) ?? -1
  if (i >= 0) openPad(i)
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
  if (pad.id === settingsId && editing.value) return tr('Mover Ajustes', 'Move Settings')
  if (editing.value) return tr('Editar ', 'Edit ') + padLabel(pad)
  if (handler(pad) === 'timer' && (desk.value?.values[pad.id] ?? 0) > now.value)
    return tr('Detener ', 'Stop ') + padLabel(pad)
  return padLabel(pad)
}
</script>
<template>
  <PluginPage
    v-if="desk && view"
    :key="view.id"
    :instance="view.id"
    :show-back="showBack"
    :swipe="swipe"
    :parent-name="pageName(pageId, current?.title ?? '')"
    :plugin="view.name"
    :action="view.action"
    :config="view.config"
    :issue="view.issue"
    :invoke="view.invoke"
    :api="view.api"
    @back="back"
  />
  <main v-else-if="board && desk && current" class="workspace">
    <nav
      v-if="!editing"
      class="desk-bar flex items-center min-w-0"
      :aria-hidden="modal ? true : undefined"
      :aria-label="tr('Panel', 'Board')"
    >
      <span class="desk-brand inline-flex items-center" aria-label="Next Desk">
        <span class="desk-mark" aria-hidden="true"></span>
        <strong>Next Desk</strong>
      </span>
      <span class="desk-title truncate min-w-0" :title="pageName(pageId, current.title)">
        {{ pageName(pageId, current.title) }}
      </span>
      <div class="desk-tools flex flex-none items-center ml-auto">
        <button
          class="desk-control"
          :title="tr('Buscar en el panel', 'Search board')"
          :aria-label="tr('Buscar en el panel', 'Search board')"
          aria-keyshortcuts="Control+k Meta+k"
          @click="modal = 'find'"
        >
          <Search :size="18" /><kbd>Ctrl K</kbd>
        </button>
        <button
          v-if="desk.host"
          class="desk-control"
          :aria-label="tr('Red LAN', 'LAN')"
          :title="tr('Red LAN', 'LAN')"
          :disabled="working || offline"
          @click="networkSettings"
        >
          <component :is="offline ? WifiOff : Smartphone" :size="18" />
          <span v-if="desk.lan" class="tabular-nums">{{ desk.devices }}</span>
          <span v-else class="control-label">{{ tr('Red LAN', 'LAN') }}</span>
        </button>
        <button
          v-if="desk.host"
          ref="editButton"
          class="desk-control"
          :aria-label="tr('Editar panel', 'Edit board')"
          :title="tr('Editar panel', 'Edit board')"
          aria-keyshortcuts="Control+e Meta+e"
          :disabled="working || offline"
          @click="beginEdit"
        >
          <Pencil :size="17" /><span class="control-label">{{
            tr('Editar panel', 'Edit board')
          }}</span>
        </button>
        <button
          v-for="shortcut in panelShortcuts"
          :id="'tile-' + shortcut.id"
          :key="shortcut.id"
          class="desk-control panel-shortcut"
          :aria-label="shortcut.label"
          :title="shortcut.label"
          :disabled="working"
          @click="run(shortcut)"
        >
          <component :is="iconFor(catalog.get(shortcut.action)?.icon)" :size="19" />
          <span class="truncate">{{ shortcut.label }}</span>
        </button>
      </div>
    </nav>
    <div v-if="draft" class="top flex items-center gap-3">
      <span class="edit-label inline-flex items-center gap-2"
        ><Pencil :size="16" />{{ tr('Editar panel', 'Edit board') }}</span
      >
      <div class="title-input">
        <TextField
          :model-value="pageName(pageId, current.title)"
          @update:model-value="current.title = $event"
          maxlength="48"
          :aria-label="tr('Nombre del panel', 'Board name')"
        />
      </div>
      <div class="flex items-center gap-2">
        <button
          type="button"
          class="base-button subtle cancel-edit"
          :disabled="working"
          :aria-label="tr('Cancelar', 'Cancel')"
          @click="cancel"
        >
          <X :size="18" /><span>{{ tr('Cancelar', 'Cancel') }}</span>
        </button>
        <Button class="primary" :disabled="working" @click="save"
          ><template #icon><Check :size="18" /></template>{{ tr('Guardar', 'Save') }}</Button
        >
      </div>
    </div>
    <nav
      v-if="draft"
      class="pagebar flex items-center gap-2"
      :class="{ expanded: pageTools, many: tabs.length > 3 }"
      :aria-label="tr('Páginas', 'Pages')"
    >
      <Tabs
        v-if="tabs.length > 1 && tabs.length <= 3"
        class="page-tabs"
        :model-value="pageId"
        :tabs="tabs"
        :label="tr('Páginas', 'Pages')"
        @update:model-value="navigate"
      />
      <select
        class="page-jump"
        :value="pageId"
        :disabled="tabs.length === 1"
        :aria-label="tr('Cambiar página', 'Switch page')"
        @change="navigate(($event.target as HTMLSelectElement).value)"
      >
        <option v-for="(t, i) in tabs" :key="t.value" :value="t.value">
          {{ i + 1 }} · {{ t.label }}
        </option>
      </select>
      <button
        v-if="desk.host && catalog.size && current.pads.length < capacity"
        class="page-command base-button subtle new-key"
        :aria-label="tr('Añadir botón', 'Add button')"
        :title="tr('Añadir botón', 'Add button')"
        :disabled="working"
        @click="openPad(current.pads.length)"
      >
        <Plus :size="19" /><span>{{ tr('Añadir botón', 'Add button') }}</span>
      </button>
      <button
        v-if="folderAction() || extensions.size"
        class="page-command subtle base-button"
        :aria-label="tr('Nueva carpeta', 'New folder')"
        :title="tr('Nueva carpeta', 'New folder')"
        @click="modal = 'folder'"
      >
        <FolderPlus :size="18" /><span>{{ tr('Nueva carpeta', 'New folder') }}</span>
      </button>
      <button
        class="page-command subtle base-button"
        v-if="rootIndex >= 0"
        :disabled="tabs.length >= 16"
        :aria-label="tr('Página', 'Page')"
        :title="tr('Nueva página', 'New page')"
        @click="addPage"
      >
        <ListPlus :size="19" /><span>{{ tr('Página', 'Page') }}</span>
      </button>
      <button
        class="icon page-options"
        :aria-expanded="pageTools"
        aria-controls="page-tools"
        :aria-label="tr('Opciones de página', 'Page options')"
        @click="pageTools = !pageTools"
      >
        <component :is="pageTools ? X : SlidersHorizontal" :size="18" />
      </button>
      <div id="page-tools" class="page-tools flex items-center gap-2">
        <template v-if="indexPage >= 0">
          <button
            class="icon"
            :aria-label="tr('Página a la izquierda', 'Move page left')"
            v-if="rootIndex > 0"
            :disabled="rootIndex === 1"
            @click="shift(-1)"
          >
            <ArrowLeft :size="16" />
          </button>
          <button
            class="icon"
            :aria-label="tr('Página a la derecha', 'Move page right')"
            v-if="rootIndex > 0"
            :disabled="rootIndex === roots.length - 1"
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
      </div>
    </nav>
    <div class="console" @wheel="wheel">
      <TransitionGroup
        :key="pageId"
        tag="section"
        name="tiles"
        class="pads grid"
        :class="{ editing, swiping: swipe && !editing && (paging || rootIndex < 0) }"
        :aria-label="tr('Botones del panel', 'Board buttons')"
        :style="{ '--columns': board.columns }"
        @click.capture="click"
      >
        <div
          v-for="(pad, i) in tiles"
          :key="pad.id"
          class="cell relative"
          :data-index="i"
          :class="{
            drop: target === i && start !== i,
            receiving: inside && target === i,
            drag: start === i && dragging,
            blank: handler(pad) === 'blank' && !editing,
          }"
        >
          <button
            class="pad"
            :id="'tile-' + pad.id"
            @pointerdown="down($event, i)"
            @contextmenu.prevent="editFromGrid(pad)"
            @pointermove="over"
            @pointerup="finish"
            @pointercancel="finish"
            @lostpointercapture="finish"
            @keydown.alt.left.prevent="move(i, i - 1)"
            @keydown.alt.right.prevent="move(i, i + 1)"
            :disabled="editing ? working : isDisplay(pad) || unavailable(pad)"
            :class="{
              located: highlighted === pad.id,
              solid: catalog.get(pad.action)?.keyStyle === 'solid',
              darkTone: ink(pad.color) === '#fff',
              settingsKey: pad.id === settingsId,
              screenKey: isScreen(pad),
              active: active === pad.id,
              running: handler(pad) === 'timer' && desk.values[pad.id] > now,
            }"
            :style="{ '--tone': pad.color, '--ink': ink(pad.color) }"
            :aria-label="label(pad)"
            :aria-description="
              !editing && unavailable(pad)
                ? tr('Acción no autorizada', 'Action not authorized')
                : undefined
            "
            :title="
              pad.id === settingsId || pad.id === backId
                ? label(pad)
                : editing
                  ? tr('Editar botón', 'Edit button')
                  : padLabel(pad) + ' · ' + title(actionId(pad))
            "
            :aria-keyshortcuts="shortcuts ? keys[i] : undefined"
            @click="press(pad)"
          >
            <kbd v-if="shortcuts && badges && !editing && keys[i] && !isDisplay(pad)">{{
              keys[i]
            }}</kbd>
            <template v-if="pad.id === backId">
              <span class="symbol"><ArrowLeft /></span><span class="caption">{{ pad.label }}</span>
            </template>
            <template v-else-if="pad.id === settingsId">
              <Move v-if="editing" class="edit-mark" :size="15" />
              <span class="symbol"><Gear /></span><span class="caption">{{ pad.label }}</span>
            </template>
            <template v-else>
              <Pencil v-if="editing" class="edit-mark" :size="15" />
              <PadFace
                :icons="board.icons"
                :pad="pad"
                :now="now"
                :value="desk.values[pad.id]"
                :contents="isFolder(pad) ? folder(board, pad.value)?.pads : undefined"
              />
              <span v-if="isFolder(pad)" class="folder-count">
                {{
                  inside && target === i
                    ? tr('Mover aquí', 'Move here')
                    : folder(board, pad.value)?.pads.length
                }}
              </span>
              <ArrowUpRight v-else-if="isScreen(pad)" class="screen-mark" :size="17" />
            </template>
          </button>
          <button
            v-if="editing && isFolder(pad)"
            class="reset icon enter-folder"
            :aria-label="tr('Entrar en ', 'Enter ') + padLabel(pad)"
            @click="navigate(pad.value)"
          >
            <FolderOpen :size="17" />
          </button>
          <button
            v-if="!editing && handler(pad) === 'counter' && desk.values[pad.id]"
            class="reset icon"
            :aria-label="tr('Reiniciar ', 'Reset ') + padLabel(pad)"
            @click="run(pad, true)"
          >
            <RotateCcw :size="15" />
          </button>
        </div>
      </TransitionGroup>
      <nav v-if="paging" class="pager" :aria-label="tr('Páginas', 'Pages')">
        <button
          :disabled="rootIndex === 0"
          :aria-label="tr('Página anterior', 'Previous page')"
          :aria-keyshortcuts="shortcuts ? 'ArrowLeft PageUp' : undefined"
          @click="turnPage(-1)"
        >
          <ChevronLeft :size="18" />
        </button>
        <label>
          <span class="pager-count">{{ rootIndex + 1 }} / {{ roots.length }}</span>
          <span class="pager-title" aria-live="polite">{{ pageName(pageId, current.title) }}</span>
          <ChevronsUpDown :size="14" />
          <select
            :aria-label="tr('Cambiar página', 'Switch page')"
            :value="pageId"
            @change="navigate(($event.target as HTMLSelectElement).value)"
          >
            <option v-for="(t, i) in rootTabs" :key="t.value" :value="t.value">
              {{ i + 1 }} · {{ t.label }}
            </option>
          </select>
        </label>
        <button
          :disabled="rootIndex === roots.length - 1"
          :aria-label="tr('Página siguiente', 'Next page')"
          :aria-keyshortcuts="shortcuts ? 'ArrowRight PageDown' : undefined"
          @click="turnPage(1)"
        >
          <ChevronRight :size="18" />
        </button>
      </nav>
      <div v-if="error || feedback" class="toast" :class="{ warning: error }" role="status">
        <button v-if="error" @click="error = ''">{{ error }} ×</button>
        <template v-else>{{ feedback }}</template>
      </div>
    </div>
    <ActionPicker v-if="modal === 'find'" :board="board" @select="locate" @close="modal = null" />
    <FolderEditor
      v-if="modal === 'folder' && draft"
      :board="draft"
      :page="current"
      @close="modal = null"
      @create="created"
    />
    <PadEditor
      :revision="desk.revision"
      :api="api"
      v-if="modal === 'pad' && draft"
      :pads="current.pads"
      :columns="board.columns"
      :settings-index="current.settingsIndex"
      :icons="draft.icons"
      :pages="tabs"
      :page="pageId"
      :index="index"
      @close="modal = null"
      @apply="apply"
      @unpack="unpack"
    />
    <Settings
      :api="api"
      :initial-tab="openLan ? 'lan' : scene === 'theme' || scene === 'plugins' ? scene : undefined"
      :reload="reloadPlugins"
      v-if="modal === 'settings'"
      :board="board"
      :host="desk.host"
      :network="network"
      :devices="desk.devices"
      :tabs="tabs"
      :page="pageId"
      :disabled="working || offline"
      :shortcuts="shortcuts"
      :show-back="showBack"
      :swipe="swipe"
      @swipe="toggleSwipe"
      @show-back="showBack = !showBack"
      :badges="badges"
      @badges="badges = !badges"
      @toggle="toggleShortcuts"
      @edit="beginEdit"
      @add="openPad(current.pads.length)"
      @find="modal = 'find'"
      @pair="modal = 'pair'"
      @navigate="go"
      @close="modal = null"
      @restore="restore"
    />
    <PairDevice
      v-if="modal === 'pair' && desk.host"
      :catalog-version="desk.catalogVersion"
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
