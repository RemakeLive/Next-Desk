<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { language, languages, tr, catalog } from './registry.ts'
import { validate, capacity, type Network, type NetworkUpdate, type Board } from './deck.ts'
import Dialog from './Dialog.vue'
import { importWebDeck } from './webdeck.ts'
import { Button } from '@remakelive/ui'
import { Tabs } from '@remakelive/ui/advanced'
import {
  Languages,
  Layers,
  House,
  Pencil,
  Plus,
  Search,
  Keyboard,
  MoveHorizontal,
  ArrowLeft,
  ChevronRight,
  RefreshCw,
  Smartphone,
  Download,
  Upload,
  Wifi,
  WifiOff,
} from '@lucide/vue'
import ThemeEditor from './ThemeEditor.vue'
import PluginManager from './PluginManager.vue'
const upload = ref<HTMLInputElement>()
const preview = ref<ReturnType<typeof importWebDeck>>()
const props = defineProps<{
  initialTab?: string
  board: Board
  host: boolean
  devices: number
  disabled: boolean
  swipe: boolean
  showBack: boolean
  shortcuts: boolean
  badges: boolean
  page: string
  tabs: { value: string; label: string }[]
  api: <T>(route: string) => Promise<T>
  reload: (change?: Record<string, unknown>) => Promise<void>
  network: (body?: NetworkUpdate) => Promise<Network>
}>()
const emit = defineEmits<{
  close: []
  restore: [board: Board]
  navigate: [id: string]
  toggle: []
  badges: []
  swipe: []
  showBack: []
  edit: []
  add: []
  find: []
  pair: []
}>()
const tab = ref(props.initialTab ?? 'panel')
const sections = computed(() => [
  { value: 'panel', label: tr('Panel', 'Board') },
  { value: 'theme', label: tr('Tema', 'Theme') },
  ...(props.host
    ? [
        { value: 'plugins', label: tr('Plugins', 'Plugins') },
        { value: 'lan', label: tr('Red LAN', 'LAN') },
      ]
    : []),
])
const full = computed(
  () => (props.board.pages.find((p) => p.id === props.page) ?? props.board).pads.length >= capacity,
)
const networkInfo = ref<Network>()
const port = ref(5178)
const address = ref('')
const pending = ref(false)
const connected = computed(() => !!networkInfo.value?.active.length)
const unchanged = computed(
  () =>
    networkInfo.value?.active.length === 1 &&
    networkInfo.value.active[0] === address.value + ':' + port.value,
)
function selectTab(value: string) {
  if (pending.value) return
  error.value = ''
  tab.value = value
  if (value === 'lan') void configure()
}
async function configure(enabled?: boolean) {
  if (pending.value) return
  pending.value = true
  error.value = ''
  try {
    const result = await props.network(
      enabled === undefined
        ? undefined
        : enabled
          ? { enabled, address: address.value, port: port.value }
          : { enabled },
    )
    networkInfo.value = result
    address.value =
      result.interfaces.find((ip) => result.active.includes(ip + ':' + result.port)) ??
      result.interfaces[0] ??
      ''
    port.value = result.port
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    pending.value = false
  }
}
const error = ref('')
onMounted(() => {
  if (props.host && tab.value === 'lan') void configure()
})
function download() {
  const link = document.createElement('a')
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(props.board, null, 2)], { type: 'application/json' }),
  )
  link.href = url
  link.download = 'next-desk.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
async function read(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  error.value = ''
  preview.value = undefined
  try {
    if (file.size > 4000000) throw Error('4 MB')
    const data = JSON.parse(await file.text())
    if (data?.schema_version === 2 && data.layout) preview.value = importWebDeck(data)
    else emit('restore', validate(data))
  } catch (e) {
    error.value = tr('Copia no válida. ', 'Invalid backup. ') + (e as Error).message
  }
  input.value = ''
}
</script>
<template>
  <Dialog :title="tr('Ajustes', 'Settings')" @close="emit('close')">
    <div class="preferences editor grid gap-4">
      <Tabs
        :model-value="tab"
        :tabs="sections"
        :label="tr('Secciones', 'Sections')"
        @update:model-value="selectTab"
      />
      <template v-if="tab === 'panel'">
        <div class="grid gap-2">
          <div class="choices quick-tools" v-if="host">
            <Button class="primary" :disabled="disabled" @click="emit('edit')"
              ><template #icon><Pencil :size="16" /></template
              >{{ tr('Editar panel', 'Edit board') }}</Button
            >
            <Button
              class="subtle"
              :disabled="disabled || full || !catalog.size"
              @click="emit('add')"
              ><template #icon><Plus :size="17" /></template
              >{{ tr('Añadir botón', 'Add button') }}</Button
            >
          </div>
          <button class="setting-row" aria-keyshortcuts="Control+k Meta+k" @click="emit('find')">
            <Search :size="17" />{{ tr('Buscar en el panel', 'Search board') }}<small>Ctrl K</small>
          </button>
          <div v-if="tabs.length > 1" class="pages-list grid">
            <span class="group-label">{{ tr('Páginas', 'Pages') }}</span>
            <button
              v-for="item in tabs"
              :key="item.value"
              class="setting-row page-link"
              :aria-current="page === item.value ? 'page' : undefined"
              :aria-label="tr('Ir a ', 'Go to ') + item.label"
              @click="emit('navigate', item.value)"
            >
              <component :is="item.value === 'home' ? House : Layers" :size="17" />{{ item.label
              }}<ChevronRight :size="16" />
            </button>
          </div>
        </div>
        <div class="grid settings-controls">
          <button class="shortcut setting-row" :aria-pressed="shortcuts" @click="emit('toggle')">
            <Keyboard :size="17" />{{ tr('Atajos de teclado', 'Keyboard shortcuts')
            }}<span class="toggle"></span>
          </button>
          <button
            v-if="shortcuts"
            class="shortcut setting-row"
            :aria-pressed="badges"
            @click="emit('badges')"
          >
            <span class="setting-child">{{ tr('Mostrar teclas', 'Show key labels') }}</span
            ><span class="toggle"></span>
          </button>
          <button class="shortcut setting-row" :aria-pressed="swipe" @click="emit('swipe')">
            <MoveHorizontal :size="17" />{{ tr('Navegar deslizando', 'Swipe navigation')
            }}<span class="toggle"></span>
          </button>
          <button
            class="shortcut setting-row"
            :aria-pressed="showBack"
            :disabled="!swipe"
            @click="emit('showBack')"
          >
            <ArrowLeft :size="17" />{{ tr('Mostrar botón Atrás', 'Show Back button')
            }}<span class="toggle"></span>
          </button>
          <small v-if="swipe" class="nav-tip">{{
            tr(
              'En Inicio, desliza o usa ← → para cambiar de página. En carpetas y plugins, desliza o pulsa Esc para volver.',
              'At home, swipe or use ← → to change pages. In folders and plugins, swipe or press Esc to go back.',
            )
          }}</small>
          <label class="setting-row"
            ><Languages :size="17" />{{ tr('Idioma', 'Language')
            }}<select v-model="language">
              <option v-for="(name, code) in languages" :key="code" :value="code" :lang="code">
                {{ name }}
              </option>
            </select></label
          >
        </div>
        <div v-if="host" class="backup grid gap-2">
          <Button class="subtle" @click="download"
            ><template #icon><Download :size="16" /></template
            >{{ tr('Exportar panel (JSON)', 'Export board (JSON)') }}</Button
          >
          <input ref="upload" type="file" hidden accept=".json,application/json" @change="read" />
          <Button class="subtle" @click="upload?.click()"
            ><template #icon><Upload :size="16" /></template>
            {{ tr('Importar como borrador', 'Import as draft') }}</Button
          >
          <template v-if="preview">
            <p>
              WebDeck v2 · {{ preview.board.pages.length + 1 }} {{ tr('carpetas', 'folders') }} ·
              {{ preview.count }} {{ tr('botones', 'buttons') }}
            </p>
            <details v-if="preview.skipped.length" open>
              <summary>{{ tr('Sin importar', 'Skipped') }} ({{ preview.skipped.length }})</summary>
              <ul>
                <li v-for="(item, i) in preview.skipped" :key="i">{{ item }}</li>
              </ul>
            </details>
            <Button class="primary" @click="emit('restore', preview.board)">{{
              tr('Revisar borrador', 'Review draft')
            }}</Button>
          </template>
        </div>
      </template>
      <ThemeEditor v-else-if="tab === 'theme'" />
      <template v-else-if="tab === 'plugins' && host">
        <PluginManager :api="api" :reload="reload" />
      </template>
      <template v-else-if="tab === 'lan' && host">
        <div class="setting-row network-state" :data-active="connected" :aria-busy="pending">
          <component :is="connected ? Wifi : WifiOff" :size="18" />
          {{ connected ? tr('LAN activa', 'LAN enabled') : tr('Solo este equipo', 'Local only') }}
          <button
            class="icon"
            :aria-label="tr('Actualizar red', 'Refresh network')"
            :disabled="pending"
            @click="configure()"
          >
            <RefreshCw :size="15" />
          </button>
        </div>
        <template v-if="networkInfo">
          <template v-if="connected">
            <div class="network-pair flex items-center justify-between gap-3">
              <p>
                <span v-for="addr in networkInfo.active" :key="addr" class="address"
                  >http://{{ addr }}</span
                >{{ devices }} {{ tr('dispositivos vinculados', 'paired devices') }}
              </p>
              <Button class="primary" :disabled="pending" @click="emit('pair')"
                ><template #icon><Smartphone :size="17" /></template
                >{{ tr('Vincular móvil', 'Pair phone') }}</Button
              >
            </div>
          </template>
          <form
            v-if="networkInfo.interfaces.length"
            class="grid gap-4"
            @submit.prevent="configure(true)"
          >
            <div class="addresses">
              <label
                >{{ tr('Dirección privada', 'Private address')
                }}<select v-model="address" required>
                  <option v-for="ip in networkInfo.interfaces" :key="ip" :value="ip">
                    {{ ip }}
                  </option>
                </select></label
              >
              <label
                >{{ tr('Puerto', 'Port')
                }}<input v-model.number="port" type="number" min="1024" max="65535" required
              /></label>
            </div>
            <p>
              {{
                tr(
                  'Usa solo una red de confianza. HTTP sin cifrar. Al cambiar de red o puerto se desconectan los móviles.',
                  'Use a trusted network only. HTTP is unencrypted. Changing the network or port disconnects phones.',
                )
              }}
            </p>
            <Button
              type="submit"
              :class="connected ? 'subtle' : 'primary'"
              :disabled="pending || unchanged"
              >{{
                connected ? tr('Aplicar cambios', 'Apply changes') : tr('Activar LAN', 'Enable LAN')
              }}</Button
            >
          </form>
          <p v-else>
            {{
              tr(
                'No hay una IPv4 privada disponible. Conecta el equipo a la red y pulsa Actualizar red.',
                'No private IPv4 available. Connect to a network and refresh.',
              )
            }}
          </p>
          <Button v-if="connected" class="danger" :disabled="pending" @click="configure(false)">{{
            tr('Desactivar LAN', 'Disable LAN')
          }}</Button>
        </template>
      </template>
      <p v-if="error" role="alert">{{ error }}</p>
    </div>
  </Dialog>
</template>
<style>
dialog:has(.preferences) {
  width: min(544px, calc(100% - 24px));
}
.preferences .quick-tools .base-button {
  min-height: 44px;
}
.preferences .settings-controls,
.preferences .pages-list {
  border-top: 1px solid var(--border);
  padding-top: 6px;
}
.setting-child {
  padding-left: 27px;
}
.network-state[data-active='true'] > svg {
  color: var(--accent);
}
.network-pair {
  border-bottom: 1px solid var(--border);
  padding: 0 6px 16px;
}
.network-pair p {
  min-width: 0;
  overflow-wrap: anywhere;
}
.settings-controls .setting-row {
  padding: 6px;
  min-height: 44px;
}
.nav-tip {
  color: var(--muted);
  padding: 0 10px 8px;
  line-height: 1.4;
}
.settings-controls .toggle {
  flex-shrink: 0;
}
.settings-controls select {
  max-width: 62%;
  font-size: 14px;
}
.preferences .page-link {
  padding: 6px 10px;
  border-radius: 7px;
}
.preferences .page-link[aria-current] {
  background: color-mix(in srgb, var(--accent) 7%, transparent);
}
.preferences .setting-row small {
  font-size: 12px;
  padding: 3px 6px;
  background: #333740;
  border-radius: 5px;
}
.preferences .setting-row > svg:first-child {
  opacity: 0.82;
}
.preferences .group-label {
  padding: 4px 6px;
  font-size: 13px;
  font-weight: 600;
  border: 0;
}
.preferences .backup {
  padding-top: 12px;
}
@media (min-width: 500px) {
  .preferences .backup {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .preferences .backup > :is(p, details, .primary) {
    grid-column: 1 / -1;
  }
  .preferences .backup button {
    padding: 6px 10px;
    white-space: normal;
  }
}
@media (max-width: 540px) {
  dialog[open]:has(.preferences) {
    width: 100%;
    max-width: none;
    height: 100dvh;
    max-height: 100dvh;
    border: 0;
    border-radius: 0;
    margin: 0;
    padding: max(10px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom));
  }
  .preferences {
    margin-top: 10px;
  }
  .preferences .base-tabs {
    position: sticky;
    top: 0;
    z-index: 2;
    background: #191c21;
  }
  .preferences .base-tabs__list .base-tabs__tab {
    flex: 1 1 auto;
    padding: 4px 1px;
    font-size: 13px;
  }
  .preferences .quick-tools {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .preferences .quick-tools .base-button {
    gap: 5px;
    font-size: 13px;
    line-height: 1.25;
  }
  .preferences .base-button {
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
.choices .base-button {
  padding: 0 5px;
}
.preferences .base-button.subtle {
  background: #222429;
  color: #edf0f3;
  box-shadow: none;
}
.preferences .base-button.subtle:hover:not(:disabled) {
  background: #31343b;
}
.choices {
  display: grid;
  gap: 6px;
  grid-template-columns: 1fr 1fr;
}
.addresses {
  grid-template-columns: minmax(0, 1fr) 100px;
  display: grid;
  gap: 12px;
}
.preferences,
.preferences > *,
.preferences label,
.preferences input {
  min-width: 0;
}
.setting-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px;
  min-height: 42px;
  font-size: 15px;
  text-align: left;
  overflow-wrap: anywhere;
}
.setting-row > :last-child {
  margin-left: auto;
  flex: none;
}
.setting-row select {
  width: auto;
  margin-top: 0;
  min-height: 36px;
  padding: 6px;
}
button.setting-row:hover {
  background: #262930;
  border-radius: 9px;
}
.setting-row[aria-current],
.address {
  color: var(--accent);
}
.address {
  display: block;
  font-variant-numeric: tabular-nums;
}
.backup details {
  max-height: 130px;
  overflow: auto;
  overflow-wrap: anywhere;
  font-size: 14px;
  color: var(--muted);
}
.backup,
.group-label {
  border-top: 1px solid var(--border);
  padding-top: 16px;
}
.preferences small,
.preferences p:not([role='alert']),
.group-label {
  color: var(--muted);
  font-size: 14px;
  line-height: 1.5;
}
@media (max-width: 370px) {
  .choices {
    grid-template-columns: 1fr;
  }
  .addresses {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 440px) {
  .network-pair {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>
