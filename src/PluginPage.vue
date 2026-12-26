<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { ArrowLeft } from '@lucide/vue'
import { compilePanel } from './stage/host.ts'
import { language, tr, extensions, locales } from './registry.ts'
const props = defineProps<{
  plugin: string
  invoke: (command: string, args: unknown) => Promise<unknown>
}>()
const emit = defineEmits<{ back: [] }>()
const frame = ref<HTMLIFrameElement>()
const ready = ref(false)
const failure = ref('')
let port: MessagePort | undefined
let artifact: Awaited<ReturnType<typeof compilePanel>> | undefined
let loaded = false
const extension = extensions.get(props.plugin)!
function mount() {
  if (!frame.value || !artifact || !loaded || port) return
  const messages = Object.fromEntries(
    Object.entries(locales.get(props.plugin)!).map(([key, value]) => [key, value[language.value]]),
  )
  const channel = new MessageChannel()
  port = channel.port1
  port.onmessage = async ({ data }) => {
    if (data?.back) return emit('back')
    if (data?.failed) {
      failure.value = String(data.failed)
      return
    }
    if (!extension.actions.some((a) => a.id === data?.command)) return
    const id = data.id
    try {
      const value = await props.invoke(data.command, data.args)
      port?.postMessage({ id, value })
    } catch (e) {
      port?.postMessage({ id, error: (e as Error).message })
    }
  }
  frame.value.contentWindow!.postMessage({ artifact, messages }, '*', [channel.port2])
  ready.value = true
}
function frameLoaded() {
  loaded = true
  mount()
}
onMounted(async () => {
  try {
    artifact = await compilePanel(props.plugin, await extension.source())
    mount()
  } catch (e) {
    failure.value = String(e)
  }
})
onUnmounted(() => {
  port?.close()
  port = undefined
})
</script>
<template>
  <div class="plugin-page">
    <button class="subtle base-button" @click="emit('back')">
      <ArrowLeft :size="18" />{{ tr('Atrás', 'Back') }}
    </button>
    <p v-if="failure" role="alert">{{ failure }}</p>
    <p v-else-if="!ready" role="status">{{ tr('Preparando interfaz…', 'Preparing interface…') }}</p>
    <iframe
      ref="frame"
      sandbox="allow-scripts"
      src="/plugin.html"
      :title="plugin"
      @load="frameLoaded"
    />
  </div>
</template>
