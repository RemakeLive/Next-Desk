<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { Mic, Square } from '@lucide/vue'
import { language, tr } from './registry.ts'

type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
  onerror: (event: { error: string }) => void
  onend: () => void
  start: () => void
  abort: () => void
}
type Constructor = new () => Recognition
const browser = window as Window & {
  SpeechRecognition?: Constructor
  webkitSpeechRecognition?: Constructor
}
const Engine =
  import.meta.env.MODE === 'showcase'
    ? undefined
    : (browser.SpeechRecognition ?? browser.webkitSpeechRecognition)
const emit = defineEmits<{ text: [value: string]; fallback: [] }>()
const listening = ref(false)
const message = ref('')
const label = computed(() =>
  listening.value
    ? tr('Cancelar dictado', 'Cancel dictation')
    : tr('Dictar búsqueda', 'Dictate search'),
)
let recognition: Recognition | undefined
let timeout: ReturnType<typeof setTimeout>
function finish() {
  clearTimeout(timeout)
  const current = recognition
  recognition = undefined
  listening.value = false
  current?.abort()
}
function hint() {
  finish()
  emit('fallback')
  message.value = tr(
    'Usa el micrófono del teclado o escribe la búsqueda.',
    'Use your keyboard microphone or type your search.',
  )
  timeout = setTimeout(() => (message.value = ''), 4200)
}
function toggle() {
  if (listening.value) return finish()
  message.value = ''
  if (!Engine || !window.isSecureContext) return hint()
  clearTimeout(timeout)
  try {
    const speech = new Engine()
    recognition = speech
    speech.lang = language.value
    speech.continuous = false
    speech.interimResults = false
    speech.onresult = (event) => {
      if (recognition !== speech) return
      const value = event.results[0]?.[0]?.transcript.trim()
      if (!value) return hint()
      finish()
      emit('text', value)
    }
    speech.onerror = () => {
      if (recognition === speech) hint()
    }
    speech.onend = () => {
      if (recognition === speech) hint()
    }
    listening.value = true
    timeout = setTimeout(hint, 15000)
    speech.start()
  } catch {
    hint()
  }
}
onBeforeUnmount(finish)
</script>
<template>
  <span class="voice-control">
    <button
      type="button"
      :aria-pressed="listening"
      :title="label"
      :aria-label="label"
      @click="toggle"
    >
      <Square v-if="listening" :size="15" fill="currentColor" />
      <Mic v-else :size="18" />
    </button>
    <span v-if="message" class="voice-hint" role="status">{{ message }}</span>
  </span>
</template>
<style>
.voice-control {
  display: inline-flex;
  flex: none;
  position: relative;
  align-items: center;
}
.voice-control button {
  border-radius: 50%;
  width: 38px;
  min-height: 38px;
  display: grid;
  place-items: center;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 10%, transparent);
}
.voice-control button[aria-pressed='true'] {
  background: var(--accent);
  color: var(--ink, #121418);
  animation: breathe 1.15s infinite alternate;
}
@keyframes breathe {
  to {
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 20%, transparent);
  }
}
.voice-hint {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  width: min(62vw, 260px);
  z-index: 12;
  background: #30343c;
  border: 1px solid #555c68;
  color: #fff;
  font-size: 13px;
  line-height: 1.4;
  border-radius: 10px;
  box-shadow: 0 6px 16px #0006;
  padding: 10px;
}
</style>
