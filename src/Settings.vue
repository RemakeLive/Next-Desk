<script setup lang="ts">
import { ref, computed } from 'vue'
import { language, tr, catalog, plugins, locales } from './registry.ts'
import { validate, capacity, type Network, type NetworkUpdate, type Board } from './deck.ts'
import Dialog from './Dialog.vue'
import { importWebDeck } from './webdeck.ts'
import { Button } from '@remakelive/ui'
import { Tabs } from '@remakelive/ui/advanced'
import {
  Pencil,
  Plus,
  Search,
  Keyboard,
  ChevronRight,
  RefreshCw,
  Smartphone,
  Download,
  Wifi,
  WifiOff,
} from '@lucide/vue'
import { iconFor } from './icons.ts'
const preview = ref<ReturnType<typeof importWebDeck>>()
const props = defineProps<{
  board: Board
  host: boolean
  devices: number
  disabled: boolean
  shortcuts: boolean
  badges: boolean
  page: string
  tabs: { value: string; label: string }[]
  reload: () => Promise<void>
  network: (body?: NetworkUpdate) => Promise<Network>
}>()
const emit = defineEmits<{
  close: []
  restore: [board: Board]
  navigate: [id: string]
  toggle: []
  badges: []
  edit: []
  add: []
  find: []
  pair: []
}>()
const tab = ref('panel')
const sections = computed(() => [
  { value: 'panel', label: tr('Panel', 'Board') },
  ...(props.host
    ? [
        { value: 'plugins', label: 'Plugins' },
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
const loaded = ref(false)
async function refresh() {
  error.value = ''
  loaded.value = false
  try {
    await props.reload()
    loaded.value = true
  } catch (e) {
    error.value = (e as Error).message
  }
}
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
        v-if="host"
        :model-value="tab"
        :tabs="sections"
        :label="tr('Secciones', 'Sections')"
        @update:model-value="selectTab"
      />
      <template v-if="tab === 'panel'">
        <div class="grid gap-2">
          <div class="choices" v-if="host">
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
          <template v-if="tabs.length > 1">
            <span class="group-label">{{ tr('Páginas', 'Pages') }}</span>
            <button
              v-for="item in tabs"
              :key="item.value"
              class="setting-row"
              :aria-current="page === item.value ? 'page' : undefined"
              :aria-label="tr('Ir a ', 'Go to ') + item.label"
              @click="emit('navigate', item.value)"
            >
              {{ item.label }}<ChevronRight :size="16" />
            </button>
          </template>
        </div>
        <div class="grid">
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
            {{ tr('Mostrar teclas', 'Show key labels') }}<span class="toggle"></span>
          </button>
          <label class="setting-row"
            >{{ tr('Idioma', 'Language')
            }}<select v-model="language">
              <option value="es">Español</option>
              <option value="en">English</option>
            </select></label
          >
        </div>
        <div v-if="host" class="backup grid gap-3">
          <Button class="subtle" @click="download"
            ><template #icon><Download :size="16" /></template
            >{{ tr('Exportar panel (JSON)', 'Export board (JSON)') }}</Button
          >
          <label
            >{{ tr('Importar como borrador', 'Import as draft')
            }}<input type="file" accept=".json,application/json" @change="read"
          /></label>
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
      <template v-else-if="tab === 'plugins' && host">
        <p>
          {{ catalog.size }} {{ tr('acciones', 'actions') }} · {{ locales.size }}
          {{ tr('plugins instalados', 'installed plugins') }}
        </p>
        <div class="grid gap-2">
          <div v-for="plugin in [...plugins.values()]" :key="plugin.id" class="setting-row">
            <component :is="iconFor(plugin.icon)" :size="19" />{{ plugin.title[language] }}
            <small>{{ plugin.panel ? tr('Pantalla', 'Screen') : tr('Acciones', 'Actions') }}</small>
          </div>
          <p>
            {{
              tr(
                'Usa Nueva carpeta → Pantalla en el editor para colocar un plugin en la cuadrícula.',
                'In the editor, use New folder → Screen to add a plugin to the grid.',
              )
            }}
          </p>
        </div>
        <Button class="subtle" @click="refresh"
          ><template #icon><RefreshCw :size="16" /></template
          >{{ tr('Recargar plugins', 'Reload plugins') }}</Button
        >
        <p v-if="loaded" role="status">{{ tr('Catálogo actualizado', 'Catalog updated') }}</p>
      </template>
      <template v-else-if="tab === 'lan' && host">
        <div class="setting-row">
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
            <p>
              <span v-for="addr in networkInfo.active" :key="addr" class="address"
                >http://{{ addr }}</span
              >{{ devices }} {{ tr('dispositivos vinculados', 'paired devices') }}
            </p>
            <Button class="primary" :disabled="pending" @click="emit('pair')"
              ><template #icon><Smartphone :size="17" /></template
              >{{ tr('Vincular móvil', 'Pair phone') }}</Button
            >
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
  width: min(480px, calc(100% - 24px));
}
.preferences .base-tabs__list,
.choices,
.addresses {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}
.preferences .base-tabs__tab,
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
  grid-template-columns: 1fr 1fr;
}
.addresses {
  grid-template-columns: minmax(0, 1fr) 100px;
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
</style>
