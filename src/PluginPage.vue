<script setup lang="ts">
import { bridgeFeed } from './stage/feed.ts'
import { onMounted, onUnmounted, ref, watch } from 'vue'
import VoiceButton from './VoiceButton.vue'
import { ArrowLeft } from '@lucide/vue'
import { theme, themeVars } from './theme.ts'
import { compilePanel } from './stage/host.ts'
import { language, localize, tr, extensions, locales } from './registry.ts'
const props = defineProps<{
  issue: (args: Record<string, unknown>) => Promise<{ ticket: string }>
  plugin: string
  instance: string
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
let bundled = false
const legacyLayoutKey = 'desk.layout.' + JSON.stringify([props.plugin, props.instance])
// Keep the active workspace stable while dragging a window between screens.
const layoutKey = legacyLayoutKey + '.' + screen.width + 'x' + screen.height
function preference(value?: string) {
  if (!bundled) return
  try {
    if (value !== undefined) {
      if (value.length <= 1024) localStorage.setItem(layoutKey, value)
      return
    }
    return (localStorage.getItem(layoutKey) ?? localStorage.getItem(legacyLayoutKey))?.slice(
      0,
      1024,
    )
  } catch {
    /* Private browsing can disable storage. */
  }
}
const feeds = new Map<string, () => void>()
function disconnect() {
  for (const close of feeds.values()) close()
}
watch(() => props.issue, disconnect, { flush: 'sync' })
const extension = extensions.get(props.plugin)!
function mount() {
  if (!frame.value || !artifact || !loaded || port) return
  const messages = Object.fromEntries(
    Object.entries(locales.get(props.plugin)!).map(([key, value]) => [key, localize(value)]),
  )
  const channel = new MessageChannel()
  port = channel.port1
  port.onmessage = async ({ data, ports }) => {
    if (ports.length) {
      const kind = data?.feed
      if (!bundled || !['events', 'program'].includes(kind) || ports.length !== 1) {
        for (const p of ports) {
          p.postMessage(null)
          p.close()
        }
        return
      }
      feeds.get(kind)?.()
      feeds.set(
        kind,
        bridgeFeed(
          ports[0],
          () => props.issue(data),
          () => feeds.delete(kind),
          kind === 'program' && data.transport === 'rtc',
        ),
      )
      return
    }
    if (typeof data?.layout === 'string') {
      preference(data.layout)
      return
    }
    if (data?.back) return emit('back')
    if (data?.failed) {
      disconnect()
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
      layout: preference(),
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
    bundled = precompiled === true
    artifact = await compilePanel(props.plugin, source, precompiled)
    mount()
  } catch (e) {
    failure.value = String(e)
  }
})
onUnmounted(() => {
  disconnect()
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
