<script setup lang="ts">
import { onMounted, ref, computed } from 'vue'
import { Button } from '@remakelive/ui'
import { QrCode, Unplug } from '@lucide/vue'
import { toDataURL } from 'qrcode'
import { tr } from './registry.ts'
import Dialog from './Dialog.vue'
import { obsScopes, scopeKeys } from './obs/model.ts'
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
const scopes = ref<string[]>([])
const grants = ref<{ id: string; scopes: string[] }[]>([])
const left = computed(() => Math.max(0, Math.ceil((expires.value - props.now) / 1000)))
async function invite() {
  pending.value = true
  note.value = ''
  try {
    const ticket = await props.api<{ urls: string[]; expires: number }>('invite', {
      obsScopes: scopes.value,
    })
    pictures.value = await Promise.all(
      ticket.urls.map((url) => toDataURL(url, { margin: 3, width: 260 })),
    )
    expires.value = ticket.expires
  } catch (e) {
    note.value = (e as Error).message
  } finally {
    pending.value = false
  }
}
async function revoke() {
  try {
    await props.api('revoke', {})
    pictures.value = []
    grants.value = []
    note.value = tr('Accesos revocados.', 'Access revoked.')
  } catch (e) {
    note.value = (e as Error).message
  }
}
async function loadGrants() {
  try {
    grants.value = (
      await props.api<{ devices: typeof grants.value }>('obs-devices', undefined)
    ).devices
  } catch (e) {
    note.value = (e as Error).message
  }
}
async function saveGrant(grant: (typeof grants.value)[number], revoke = false) {
  try {
    await props.api('obs-devices', { id: grant.id, scopes: grant.scopes, revoke })
    await loadGrants()
  } catch (e) {
    note.value = (e as Error).message
  }
}
onMounted(() => {
  if (props.lan) {
    void invite()
    if (props.devices) void loadGrants()
  }
})
</script>
<template>
  <Dialog :title="tr('Vincular móvil', 'Pair phone')" @close="emit('close')">
    <div class="pair grid gap-4">
      <template v-if="lan">
        <p>
          {{
            tr(
              'Escanea el código en la misma red de confianza. El móvil podrá usar el panel durante ocho horas.',
              'Scan on the same trusted network. The phone can use this board for eight hours.',
            )
          }}
        </p>
        <template v-if="pictures.length && left">
          <img
            v-for="(pic, i) in pictures"
            :key="pic"
            :src="pic"
            :alt="tr('Código de acceso ', 'Pairing code ') + (i + 1)"
            class="mx-auto"
          />
          <span class="text-center"
            >{{ tr('Un solo uso · Caduca en', 'Single use · Expires in') }} {{ left }} s</span
          >
        </template>
        <Button class="primary" :disabled="pending" @click="invite"
          ><template #icon><QrCode :size="18" /></template
          >{{ tr('Generar otro código', 'Generate another code') }}</Button
        >
        <details>
          <summary>OBS Studio</summary>
          <fieldset class="grid gap-2">
            <legend>
              {{ tr('Permisos', 'Permissions') }} · {{ tr('Nuevo dispositivo', 'New device') }}
            </legend>
            <label v-for="key in scopeKeys" :key="key">
              <input v-model="scopes" :value="key" type="checkbox" /> {{ obsScopes[key]() }}
            </label>
          </fieldset>
          <Button v-if="devices" class="subtle" @click="loadGrants">{{
            tr('Actualizar', 'Refresh')
          }}</Button>
          <fieldset v-for="grant in grants" :key="grant.id" class="grid gap-2">
            <legend>{{ grant.id.slice(0, 8) }}</legend>
            <label v-for="key in scopeKeys" :key="key">
              <input v-model="grant.scopes" :value="key" type="checkbox" /> {{ obsScopes[key]() }}
            </label>
            <div class="flex gap-2">
              <Button class="subtle" @click="saveGrant(grant)">{{ tr('Guardar', 'Save') }}</Button>
              <Button class="subtle" @click="saveGrant(grant, true)">{{
                tr('Revocar accesos', 'Revoke access')
              }}</Button>
            </div>
          </fieldset>
        </details>
      </template>
      <p v-else>{{ tr('Activa la red LAN en Ajustes.', 'Enable LAN in Settings.') }}</p>
      <span v-if="note" role="status">{{ note }}</span>
      <Button v-if="lan" class="subtle" @click="revoke"
        ><template #icon><Unplug :size="16" /></template
        >{{ tr('Revocar accesos', 'Revoke access') }} ({{ devices }})</Button
      >
    </div>
  </Dialog>
</template>

<style scoped>
.pair fieldset label {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 28px;
}
.pair fieldset input[type='checkbox'] {
  min-height: 18px;
  width: 18px;
  margin: 0;
}
</style>
