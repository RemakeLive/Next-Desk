<script setup lang="ts">
import { onMounted, ref, computed } from 'vue'
import { Button } from '@remakelive/ui'
import { QrCode, Unplug } from '@lucide/vue'
import { toDataURL } from 'qrcode'
import { tr } from './registry.ts'
import Dialog from './Dialog.vue'
const location = window.location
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
const left = computed(() => Math.max(0, Math.ceil((expires.value - props.now) / 1000)))
async function invite() {
  pending.value = true
  note.value = ''
  try {
    const ticket = await props.api<{ urls: string[]; expires: number }>('invite', {})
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
    note.value = tr('Accesos revocados.', 'Access revoked.')
  } catch (e) {
    note.value = (e as Error).message
  }
}
onMounted(() => {
  if (props.lan) void invite()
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
      </template>
      <template v-else>
        <p>
          {{
            tr(
              'Para habilitar el móvil en tu red privada inicia Next Desk con --lan. Desde el código fuente, ejecuta',
              'To enable a phone on your private network start Next Desk with --lan. From source, run',
            )
          }}
        </p>
        <code>npm run lan</code>
        <p>
          {{ tr('Abre', 'Open') }} <strong>{{ location.origin }}</strong>
          {{
            tr(
              'en el ordenador y pulsa «Vincular móvil».',
              'on your computer and choose Pair phone.',
            )
          }}
        </p>
      </template>
      <span v-if="note" role="status">{{ note }}</span>
      <Button v-if="lan" class="subtle" @click="revoke"
        ><template #icon><Unplug :size="16" /></template
        >{{ tr('Revocar accesos', 'Revoke access') }} ({{ devices }})</Button
      >
    </div>
  </Dialog>
</template>
