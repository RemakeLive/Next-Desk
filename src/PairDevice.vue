<script setup lang="ts">
import { onMounted, ref, computed } from 'vue'
import { Button } from '@remakelive/ui'
import { QrCode, Unplug } from '@lucide/vue'
import { toDataURL } from 'qrcode'
import Dialog from './Dialog.vue'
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
    note.value = 'Accesos revocados.'
  } catch (e) {
    note.value = (e as Error).message
  }
}
onMounted(() => {
  if (props.lan) void invite()
})
</script>
<template>
  <Dialog title="Vincular móvil" @close="emit('close')">
    <div class="pair grid gap-4">
      <template v-if="lan">
        <p>
          Escanea el código en la misma red de confianza. El móvil podrá usar el panel durante ocho
          horas.
        </p>
        <template v-if="pictures.length && left">
          <img
            v-for="(pic, i) of pictures"
            :key="pic"
            :src="pic"
            :alt="'Código de acceso ' + (i + 1)"
            class="mx-auto"
          />
          <span class="text-center">Un solo uso · Caduca en {{ left }} s</span>
        </template>
        <Button class="primary" :disabled="pending" @click="invite"
          ><template #icon><QrCode :size="18" /></template>Generar otro código</Button
        >
      </template>
      <template v-else>
        <p>
          Este panel solo está disponible en el ordenador. Para habilitar el móvil, inicia Next Desk
          en tu red privada desde el directorio del proyecto.
        </p>
        <code>npm run build &amp;&amp; npm run lan</code>
        <p>
          Abre <strong>http://127.0.0.1:5178</strong> en el ordenador y vuelve a pulsar «Vincular
          móvil» para ver el código QR.
        </p>
      </template>
      <span v-if="note" role="status">{{ note }}</span>
      <Button v-if="lan" class="subtle" @click="revoke"
        ><template #icon><Unplug :size="16" /></template>Revocar accesos ({{ devices }})</Button
      >
    </div>
  </Dialog>
</template>
