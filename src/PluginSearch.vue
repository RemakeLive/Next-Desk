<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import SearchBox from './SearchBox.vue'
import VoiceButton from './VoiceButton.vue'
import { localize, locales, tr } from './registry.ts'
import { RefreshCw } from '@lucide/vue'

type Hit = { title: string; artist: string; kind: string }
const props = defineProps<{
  value: string
  label: string
  plugin: string
  command: string
  filter?: unknown
  revision: number
  limit?: number
  api: <T>(route: string, body?: unknown) => Promise<T>
}>()
const emit = defineEmits<{ change: [value: string]; suggest: [name: string] }>()
const text = computed(() => props.value.trim())
const shown = ref(false),
  loading = ref(false),
  error = ref(''),
  retry = ref(0)
const results = ref<Hit[]>([]),
  index = ref(0)
const id = useId()
const box = ref<InstanceType<typeof SearchBox>>()
const list = ref<HTMLElement>()
const expanded = computed(() => shown.value && text.value.length >= 2)
function change(value: string) {
  shown.value = true
  emit('change', value.slice(0, props.limit ?? 2048))
}
function move(step: number) {
  index.value = Math.max(0, Math.min(results.value.length - 1, index.value + step))
  nextTick(() => list.value?.children[index.value]?.scrollIntoView({ block: 'nearest' }))
}
function choose(hit?: Hit) {
  if (!hit) return
  // Transient tickets expire. Save a reusable search phrase instead.
  const value = [hit.title, hit.kind === 'artist' ? '' : hit.artist].filter(Boolean).join(' ')
  emit('change', value.slice(0, props.limit ?? 2048))
  emit('suggest', hit.title)
  shown.value = false
}
watch([expanded, text, () => props.filter, retry], ([open, q, kind], _, cleanup) => {
  results.value = []
  index.value = 0
  loading.value = open
  error.value = ''
  if (!open) return
  let current = true
  const timer = setTimeout(async () => {
    try {
      const args = { text: q, ...(kind ? { filter: kind } : {}) }
      const data = await props.api<Hit[]>('plugin', {
        plugin: props.plugin,
        command: props.command,
        args,
        revision: props.revision,
      })
      if (current) results.value = data.filter((hit) => !kind || hit.kind === kind)
    } catch (e) {
      if (current) error.value = (e as Error).message
    } finally {
      if (current) loading.value = false
    }
  }, 280)
  cleanup(() => {
    current = false
    clearTimeout(timer)
  })
})
const container = ref<HTMLElement>()
// A pointer moves focus before click. Keep the dialog geometry stable until
// the destination (checkbox, Apply, etc.) has received its activation.
let pointerDown = false
watch(expanded, (open, _, cleanup) => {
  if (!open) return
  const controller = new AbortController()
  const options = { capture: true, signal: controller.signal }
  document.addEventListener(
    'pointerdown',
    () => {
      pointerDown = true
    },
    options,
  )
  const release = () => {
    pointerDown = false
  }
  document.addEventListener('pointerup', release, options)
  document.addEventListener('pointercancel', release, options)
  document.addEventListener(
    'click',
    (event) => {
      if (!container.value?.contains(event.target as Node)) shown.value = false
    },
    options,
  )
  cleanup(() => {
    release()
    controller.abort()
  })
})
function leave(e: FocusEvent) {
  if (!pointerDown && !container.value?.contains(e.relatedTarget as Node | null))
    shown.value = false
}
</script>
<template>
  <div ref="container" class="app-combo" @focusout="leave">
    <span>{{ label }}</span>
    <SearchBox
      ref="box"
      dropdown
      :model-value="value"
      :label="label"
      :limit="limit"
      :controls="id"
      :active="expanded && results[index] ? id + '-' + index : undefined"
      :expanded="expanded"
      @open="shown = true"
      :on-back="() => (shown = false)"
      @update:model-value="change"
      @move="move"
      @choose="choose(results[index])"
    >
      <VoiceButton @text="change" @fallback="box?.focus()" />
    </SearchBox>
    <div v-if="expanded" class="combo-surface plugin-hits">
      <small v-if="loading" role="status">{{ tr('Buscando…', 'Searching…') }}</small>
      <button v-else-if="error" type="button" role="alert" @click="retry++">
        <RefreshCw :size="16" />{{ error }} ·
        {{ localize(locales.get(plugin)?.retry, tr('Buscar acciones', 'Search actions')) }}
      </button>
      <small v-else-if="!results.length" role="status">{{
        tr('Sin resultados', 'No results')
      }}</small>
      <div
        class="app-results"
        :id="id"
        role="listbox"
        :aria-label="label"
        :aria-busy="loading"
        ref="list"
      >
        <button
          v-for="(hit, i) in results"
          :id="id + '-' + i"
          :key="i"
          role="option"
          type="button"
          :aria-selected="index === i"
          :class="{ highlight: index === i }"
          tabindex="-1"
          @mousedown.prevent
          @pointermove="index = i"
          @click="choose(hit)"
        >
          <span>{{ hit.title }}</span
          ><small v-if="hit.artist">{{ hit.artist }}</small>
        </button>
      </div>
    </div>
  </div>
</template>
<style>
.plugin-hits {
  height: clamp(114px, 21dvh, 192px);
  overflow: auto;
}
.plugin-hits .app-results {
  max-height: 100%;
}
.plugin-hits > small {
  text-align: center;
  margin-top: 1em;
}

.compact-field .plugin-hits .app-results button {
  display: grid;
  gap: 1px;
  justify-items: start;
  grid-template-columns: minmax(0, 1fr);
  text-align: left;
}
.plugin-hits .app-results button > * {
  margin-left: 0;
  max-width: 100%;
}
.compact-field .plugin-hits button[role='alert'] {
  white-space: normal;
  text-align: left;
  font-size: 13px;
}
</style>
