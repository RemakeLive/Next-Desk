<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { ArrowLeft } from '@lucide/vue'
import { theme, themeVars } from './theme.ts'
import { compilePanel } from './stage/host.ts'
import { language, localize, tr, extensions, locales } from './registry.ts'
const props = defineProps<{
  plugin: string
  action?: string
  config?: Record<string, string | number>
  api: <T>(route: string, body: unknown) => Promise<T>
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
    Object.entries(locales.get(props.plugin)!).map(([key, value]) => [key, localize(value)]),
  )
  const channel = new MessageChannel()
  port = channel.port1
  port.onmessage = async ({ data }) => {
    if (data?.back) return emit('back')
    if (data?.failed) {
      failure.value = String(data.failed)
      return
    }
    if (!extension.actions.some((a) => a.id === data?.command)) {
      port?.postMessage({
        id: data?.id,
        error: tr('Acción no autorizada', 'Action not authorized'),
      })
      return
    }
    const id = data.id
    try {
      const value = await props.invoke(data.command, data.args)
      port?.postMessage({ id, value })
    } catch (e) {
      port?.postMessage({ id, error: (e as Error).message })
    }
  }
  const config = JSON.parse(JSON.stringify(props.config ?? {}))
  frame.value.contentWindow!.postMessage(
    {
      artifact,
      lang: language.value,
      messages,
      theme: { ...themeVars.value },
      motion: theme.value?.motion ?? true,
      action: props.action ?? props.plugin,
      config,
    },
    '*',
    [channel.port2],
  )
  ready.value = true
}
function frameLoaded() {
  loaded = true
  mount()
}
onMounted(async () => {
  try {
    const { source } = await props.api<{ source: string }>('panel', { plugin: props.plugin })
    artifact = await compilePanel(props.plugin, source)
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
