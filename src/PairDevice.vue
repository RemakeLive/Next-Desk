<script setup lang="ts">
import { onMounted, ref, computed, watch } from 'vue'
import { Button } from '@remakelive/ui'
import { Tabs } from '@remakelive/ui/advanced'
import { QrCode, RefreshCw, ShieldCheck, Unplug } from '@lucide/vue'
import { toDataURL } from 'qrcode'
import { tr } from './registry.ts'
import Dialog from './Dialog.vue'
import { obsScopes, scopeKeys } from './obs/model.ts'

type Grant = { id: string; scopes: string[] }
const props = defineProps<{
  now: number
  lan: boolean
  devices: number
  api: <T>(route: string, body: unknown) => Promise<T>
}>()
const emit = defineEmits<{ close: [] }>()
const pictures = ref<string[]>([])
const expires = ref(0)
const pending = ref(false)
const note = ref('')
const tab = ref('new')
const sections = computed(() => [
  { value: 'new', label: tr('Nuevo dispositivo', 'New device') },
  { value: 'paired', label: props.devices + ' ' + tr('dispositivos vinculados', 'paired devices') },
])
const scopes = ref<string[]>([])
const issuedScopes = ref<string[]>([])
const grants = ref<Grant[]>([])
const device = ref('')
const grant = computed(() => grants.value.find((g) => g.id === device.value))
const activeScopes = computed({
  get: () => (tab.value === 'new' ? scopes.value : (grant.value?.scopes ?? [])),
  set(value: string[]) {
    note.value = ''
    if (tab.value === 'new') scopes.value = value
    else if (grant.value) grant.value.scopes = value
  },
})
const left = computed(() => Math.max(0, Math.ceil((expires.value - props.now) / 1000)))
// A ticket is an immutable snapshot, separate from the next invitation and existing grants.
const changed = computed(() =>
  scopeKeys.some((key) => issuedScopes.value.includes(key) !== scopes.value.includes(key)),
)
async function update(action: () => Promise<void>) {
  if (pending.value || !props.lan) return
  pending.value = true
  note.value = ''
  try {
    await action()
  } catch (e) {
    note.value = (e as Error).message
  } finally {
    pending.value = false
  }
}
function invite() {
  return update(async () => {
    const selected = [...scopes.value]
    pictures.value = []
    const ticket = await props.api<{ urls: string[]; expires: number }>('invite', {
      obsScopes: selected,
    })
    issuedScopes.value = selected
    expires.value = ticket.expires
    pictures.value = await Promise.all(
      ticket.urls.map((url) => toDataURL(url, { margin: 3, width: 260 })),
    )
  })
}
function revoke() {
  return update(async () => {
    await props.api('revoke', {})
    pictures.value = []
    expires.value = 0
    scopes.value = []
    issuedScopes.value = []
    grants.value = []
    tab.value = 'new'
    note.value = tr('Accesos revocados.', 'Access revoked.')
  })
}
function loadGrants() {
  return update(async () => {
    const { devices } = await props.api<{ devices: Grant[] }>('obs-devices', undefined)
    grants.value = devices
    if (!grant.value) device.value = devices[0]?.id ?? ''
  })
}
function selectTab(value: string) {
  if (pending.value || value === tab.value) return
  tab.value = value
  note.value = ''
  if (value === 'paired') void loadGrants()
}
function saveGrant(revoke = false) {
  const active = grant.value
  if (!active) return
  return update(async () => {
    await props.api('obs-devices', { id: active.id, scopes: active.scopes, revoke })
    if (revoke) {
      grants.value = grants.value.filter((g) => g.id !== active.id)
      device.value = grants.value[0]?.id ?? ''
    }
    note.value = revoke
      ? tr('Accesos revocados.', 'Access revoked.')
      : tr('Permisos guardados.', 'Permissions saved.')
  })
}
watch(
  () => props.devices,
  (count, previous) => {
    if (count > previous) {
      pictures.value = []
      expires.value = 0
    }
    if (!count) tab.value = 'new'
  },
)
onMounted(() => {
  if (props.lan) void invite()
})
</script>
<template>
  <Dialog :title="tr('Vincular móvil', 'Pair phone')" @close="emit('close')">
    <div class="pair grid gap-3" :aria-busy="pending">
      <template v-if="lan">
        <Tabs
          v-if="devices"
          :model-value="tab"
          :tabs="sections"
          :label="tr('Secciones', 'Sections')"
          @update:model-value="selectTab"
        />
        <div class="pair-form grid gap-3" :class="{ issuing: tab === 'new' }">
          <div v-if="tab === 'new'" class="invite grid gap-3">
            <p>
              {{
                tr(
                  'Escanea el código en la misma red de confianza. El móvil podrá usar el panel durante ocho horas.',
                  'Scan on the same trusted network. The phone can use this board for eight hours.',
                )
              }}
            </p>
            <p v-if="changed && left" class="warning" role="status">
              {{
                tr(
                  'Genera otro código para aplicar los cambios. El anterior sigue siendo válido hasta que lo reemplaces o caduque.',
                  'Generate a new code to apply changes. The previous code stays valid until replaced or expired.',
                )
              }}
            </p>
            <template v-else-if="pictures.length && left">
              <img
                v-for="(pic, i) in pictures"
                :key="pic"
                :src="pic"
                :alt="tr('Código de acceso ', 'Pairing code ') + (i + 1)"
                class="mx-auto"
              />
              <span class="text-center tabular-nums"
                >{{ tr('Un solo uso · Caduca en', 'Single use · Expires in') }} {{ left }} s</span
              >
            </template>
            <Button class="primary" :disabled="pending" @click="invite"
              ><template #icon><QrCode :size="18" /></template
              >{{ tr('Generar otro código', 'Generate another code') }}</Button
            >
          </div>
          <div v-else class="flex items-center gap-2">
            <select
              v-model="device"
              class="min-w-0"
              :disabled="pending || !grants.length"
              :aria-label="tr('dispositivos vinculados', 'paired devices')"
              @change="note = ''"
            >
              <option v-for="entry in grants" :key="entry.id" :value="entry.id">
                {{ entry.id.slice(0, 8) }}
              </option>
            </select>
            <button
              class="icon"
              :disabled="pending"
              :aria-label="tr('Actualizar', 'Refresh')"
              @click="loadGrants"
            >
              <RefreshCw :size="17" />
            </button>
          </div>
          <fieldset v-if="tab === 'new' || grant" class="scope-list" :disabled="pending">
            <legend>
              <span class="flex items-center gap-2">
                <ShieldCheck :size="17" />
                OBS Studio · {{ tr('Permisos', 'Permissions') }}
                <small class="ml-auto tabular-nums"
                  >{{ activeScopes.length }} / {{ scopeKeys.length }}</small
                >
              </span>
            </legend>
            <label v-for="key in scopeKeys" :key="key" :class="{ warning: key === 'stream' }">
              <input v-model="activeScopes" :value="key" type="checkbox" /> {{ obsScopes[key]() }}
            </label>
          </fieldset>
          <div v-if="tab === 'paired' && grant" class="flex items-center justify-between gap-2">
            <Button class="danger" :disabled="pending" @click="saveGrant(true)">{{
              tr('Revocar accesos', 'Revoke access')
            }}</Button>
            <Button class="primary" :disabled="pending" @click="saveGrant()">{{
              tr('Guardar', 'Save')
            }}</Button>
          </div>
        </div>
        <span v-if="note" role="status">{{ note }}</span>
        <div class="pair-actions flex justify-center">
          <Button class="subtle" :disabled="pending" @click="revoke"
            ><template #icon><Unplug :size="16" /></template
            >{{ tr('Revocar accesos', 'Revoke access') }} ({{ devices }})</Button
          >
        </div>
      </template>
      <p v-else>{{ tr('Activa la red LAN en Ajustes.', 'Enable LAN in Settings.') }}</p>
    </div>
  </Dialog>
</template>

<style>
dialog:has(.pair) {
  width: min(684px, calc(100% - 20px));
}
.pair,
.pair-form,
.pair-form > * {
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
}
.pair button {
  white-space: normal;
  overflow-wrap: anywhere;
}
.pair .invite {
  align-content: center;
}
.pair .invite img {
  width: min(100%, 210px);
  height: auto;
  border-radius: 8px;
}
.pair p,
.pair .invite > span,
.pair [role='status'] {
  font-size: 14px;
  overflow-wrap: anywhere;
}
.pair .invite .warning {
  color: #ffc089;
}
.pair .scope-list legend {
  width: 100%;
  font-weight: 650;
}
.scope-list legend > span {
  color: #eef1f5;
}
.scope-list legend svg,
.scope-list small {
  color: var(--accent);
}
.scope-list label {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 40px;
  cursor: pointer;
  padding: 6px 0;
  border-top: 1px solid var(--border);
  overflow-wrap: anywhere;
}
.scope-list input[type='checkbox'] {
  flex: none;
  min-height: 18px;
  width: 18px;
  margin: 0;
  accent-color: var(--accent);
  cursor: pointer;
}
.pair .icon {
  flex: none;
}
.pair-actions {
  padding-top: 12px;
  border-top: 1px solid var(--border);
}
@media (min-width: 630px) {
  .pair-form.issuing {
    grid-template-columns: minmax(0, 44%) minmax(0, 1fr);
    gap: 24px;
  }
  .pair-form:not(.issuing) .scope-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0 20px;
  }
}
@media (max-width: 629px) {
  dialog:has(.pair) {
    max-height: calc(100dvh - 20px);
    padding: 12px;
  }
  .pair .scope-list label {
    min-height: 44px;
  }
}
</style>
