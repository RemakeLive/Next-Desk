<script setup lang="ts">
import { onMounted, ref, computed, watch } from 'vue'
import { Button } from '@remakelive/ui'
import { Tabs } from '@remakelive/ui/advanced'
import { QrCode, RefreshCw, ShieldCheck, Unplug } from '@lucide/vue'
import { toDataURL } from 'qrcode'
import { tr, localize, plugins } from './registry.ts'
import Dialog from './Dialog.vue'

type Permissions = Record<string, string[]>
type Grant = { id: string; grants: Permissions; version: number }
const props = defineProps<{
  catalogVersion: string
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
// Scope descriptions come only from the host's verified catalog. No plugin runs in this dialog.
const groups = computed(() =>
  [...plugins.values()].flatMap((p) =>
    p.deviceScopes?.length
      ? [{ id: p.id, title: localize(p.shortcut ?? p.title), scopes: p.deviceScopes }]
      : [],
  ),
)
function snapshot(source: Permissions = {}): Permissions {
  return Object.fromEntries(groups.value.map(({ id }) => [id, [...(source[id] ?? [])]]))
}
const scopes = ref<Permissions>(snapshot())
const issuedScopes = ref<Permissions>(snapshot())
const grants = ref<Grant[]>([])
const device = ref('')
const grant = computed(() => grants.value.find((g) => g.id === device.value))
const activeScopes = computed(() => (tab.value === 'new' ? scopes.value : grant.value?.grants))
const left = computed(() => Math.max(0, Math.ceil((expires.value - props.now) / 1000)))
// A ticket is an immutable snapshot, separate from the next invitation and existing grants.
const changed = computed(() =>
  groups.value.some(({ id, scopes: options }) =>
    options.some(
      ({ id: key }) => issuedScopes.value[id]?.includes(key) !== scopes.value[id]?.includes(key),
    ),
  ),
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
    const selected = snapshot(scopes.value)
    pictures.value = []
    const ticket = await props.api<{ urls: string[]; expires: number }>('invite', {
      grants: selected,
      catalogVersion: props.catalogVersion,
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
    scopes.value = snapshot()
    issuedScopes.value = snapshot()
    grants.value = []
    tab.value = 'new'
    note.value = tr('Accesos revocados.', 'Access revoked.')
  })
}
async function refreshGrants() {
  const { devices } = await props.api<{ devices: Grant[] }>('devices', undefined)
  grants.value = devices.map(({ id, grants, version }) => ({
    id,
    version,
    grants: snapshot(grants),
  }))
  if (!grant.value) device.value = devices[0]?.id ?? ''
}
function loadGrants() {
  return update(refreshGrants)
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
    try {
      const { version } = await props.api<{ version: number }>('devices', {
        id: active.id,
        version: active.version,
        grants: snapshot(active.grants),
        revoke,
      })
      if (!revoke) active.version = version
    } catch (e) {
      if ((e as { status?: number }).status === 409) await refreshGrants()
      throw e
    }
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
        <div class="pair-form grid gap-3" :class="{ issuing: tab === 'new' && groups.length }">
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
          <template v-if="activeScopes">
            <fieldset
              v-for="group in groups"
              :key="group.id"
              class="scope-list"
              :disabled="pending"
            >
              <legend>
                <span class="flex items-center gap-2">
                  <ShieldCheck :size="17" />
                  {{ group.title }} · {{ tr('Permisos', 'Permissions') }}
                  <small class="ml-auto tabular-nums"
                    >{{ activeScopes[group.id]?.length ?? 0 }} / {{ group.scopes.length }}</small
                  >
                </span>
              </legend>
              <label
                v-for="scope in group.scopes"
                :key="scope.id"
                :class="{ warning: scope.dangerous }"
              >
                <input
                  v-model="activeScopes[group.id]"
                  :value="scope.id"
                  type="checkbox"
                  @change="note = ''"
                />
                {{ localize(scope.title) }}
              </label>
            </fieldset>
          </template>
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
