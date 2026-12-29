<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import VoiceButton from './VoiceButton.vue'
import { ArrowLeft } from '@lucide/vue'
import { theme, themeVars } from './theme.ts'
import { compilePanel } from './stage/host.ts'
import { language, localize, tr, extensions, locales } from './registry.ts'
const props = defineProps<{
  plugin: string
  swipe: boolean
  showBack: boolean
  parentName: string
  action?: string
  config?: Record<string, string | number>
  api: <T>() => Promise<T>
  invoke: (command: string, args: unknown) => Promise<unknown>
}>()
const emit = defineEmits<{ back: [] }>()
const panelUrl = './plugin.html'
const frame = ref<HTMLIFrameElement>()
const backButton = ref<HTMLButtonElement>()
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
      const error = e as Error & { status?: number; uncertain?: boolean }
      port?.postMessage({
        id,
        error: error.message,
        status: error.status,
        uncertain: error.uncertain,
      })
    }
  }
  const config = JSON.parse(JSON.stringify(props.config ?? {}))
  frame.value.contentWindow!.postMessage(
    {
      artifact,
      swipe: props.swipe,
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
function focusSearch() {
  if (extension.voiceSearch) port?.postMessage({ focusSearch: true })
}
function dictate(transcript: string) {
  if (extension.voiceSearch) port?.postMessage({ transcript: transcript.slice(0, 300) })
}
function frameLoaded() {
  loaded = true
  mount()
}
onMounted(async () => {
  try {
    backButton.value?.focus()
    const { source, precompiled } = await props.api<{ source: string; precompiled?: boolean }>()
    artifact = await compilePanel(props.plugin, source, precompiled)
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
    <div v-if="showBack || !ready || failure || extension.voiceSearch" class="plugin-tools">
      <button
        v-if="showBack || !ready || failure"
        ref="backButton"
        class="subtle base-button"
        aria-keyshortcuts="Escape"
        @click="emit('back')"
      >
        <ArrowLeft :size="18" />{{ tr('Atrás', 'Back') }}
      </button>
      <span v-if="ready && !failure" class="plugin-location"
        >{{ parentName }} <span aria-hidden="true">/</span>
        {{ localize(extension.shortcut ?? extension.title) }}</span
      >
      <VoiceButton
        v-if="ready && !failure && extension.voiceSearch"
        @text="dictate"
        @fallback="focusSearch"
      />
    </div>
    <p v-if="failure" role="alert">{{ failure }}</p>
    <p v-else-if="!ready" role="status">{{ tr('Preparando interfaz…', 'Preparing interface…') }}</p>
    <iframe
      ref="frame"
      sandbox="allow-scripts"
      :src="panelUrl"
      :title="plugin"
      @load="frameLoaded"
    />
  </div>
</template>
