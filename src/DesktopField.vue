<script setup lang="ts">
import SearchBox from './SearchBox.vue'
import { ref, computed, onMounted, watch, nextTick, useId } from 'vue'
import { type Field, language, tr } from './registry.ts'
import { Keyboard, RefreshCw, Check } from '@lucide/vue'
import { record } from './chord.ts'
import { normalize } from './search.ts'
type Choice = { id: string; name: string; level?: number }
const props = defineProps<{
  field: Field
  modelValue: unknown
  api: <T>(route: string) => Promise<T>
}>()
const emit = defineEmits<{
  'update:modelValue': [value: string | number]
  suggest: [name: string]
}>()
const query = ref(''),
  error = ref(''),
  loading = ref(false),
  recording = ref(false)
const choices = ref<Choice[]>([])
const filtered = computed(() =>
  choices.value.filter((c) =>
    normalize(query.value)
      .split(' ')
      .every((w) => normalize(c.name + ' ' + c.id).includes(w)),
  ),
)
const listId = useId(),
  focus = ref(0),
  list = ref<HTMLElement>()
function move(step: number) {
  focus.value = Math.max(0, Math.min(filtered.value.length - 1, focus.value + step))
  nextTick(() => list.value?.children[focus.value]?.scrollIntoView({ block: 'nearest' }))
}
watch(filtered, () => {
  focus.value = 0
  if (list.value) list.value.scrollTop = 0
})
const selected = computed(() => choices.value.find((c) => c.id === props.modelValue))
const label = computed(() => props.field.title[language.value])
async function refresh() {
  loading.value = true
  error.value = ''
  try {
    choices.value = await props.api<Choice[]>(props.field.widget === 'session' ? 'mixer' : 'apps')
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  if (['application', 'session'].includes(props.field.widget ?? '')) refresh()
})
function capture(e: KeyboardEvent) {
  if (!recording.value) return
  e.preventDefault()
  e.stopPropagation()
  if (e.repeat) return
  const chord = record(e)
  if (chord) {
    recording.value = false
    emit('update:modelValue', chord)
    emit('suggest', chord)
    error.value = ''
  } else if (!['Shift', 'Alt', 'Control', 'Meta'].includes(e.key))
    error.value = tr('Tecla no compatible', 'Unsupported key')
}
function choose(c: Choice) {
  emit('update:modelValue', c.id)
  emit('suggest', c.name)
  query.value = ''
}
</script>
<template>
  <div class="compact-field grid gap-2">
    <label v-if="field.widget === 'percent'"
      >{{ label }} · {{ modelValue }}%
      <input
        type="range"
        :min="field.minimum"
        :max="field.maximum"
        :value="Number(modelValue)"
        @input="emit('update:modelValue', Number(($event.target as HTMLInputElement).value))"
      />
    </label>
    <template v-else-if="field.widget === 'shortcut'">
      <span>{{ label }}</span>
      <div class="flex items-center gap-2">
        <input
          :aria-label="label"
          placeholder="Ctrl+Shift+K"
          :value="String(modelValue ?? '')"
          maxlength="48"
          @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
        />
        <button
          type="button"
          class="pick"
          :aria-pressed="recording"
          @click="recording = !recording"
          @keydown="capture"
          @blur="recording = false"
        >
          <Keyboard :size="18" />{{
            recording ? tr('Pulsa las teclas', 'Press keys') : tr('Grabar', 'Record')
          }}
        </button>
      </div>
    </template>
    <template v-else>
      <span
        >{{ label }} <b v-if="modelValue">· {{ selected?.name ?? modelValue }}</b></span
      >
      <div class="flex items-center gap-2">
        <SearchBox
          v-model="query"
          :label="label"
          :placeholder="tr('Buscar aplicación', 'Find app')"
          :controls="listId"
          :expanded="!loading && !!filtered.length"
          :active="filtered[focus] ? listId + '-' + focus : undefined"
          @move="move"
          @choose="filtered[focus] && choose(filtered[focus])"
        />
        <button
          class="pick"
          type="button"
          :aria-label="tr('Actualizar aplicaciones', 'Refresh apps')"
          @click="refresh"
          :disabled="loading"
        >
          <RefreshCw :size="16" />
        </button>
      </div>
      <small v-if="loading">{{ tr('Buscando…', 'Searching…') }}</small>
      <div
        class="app-results"
        role="listbox"
        :aria-label="label"
        :id="listId"
        ref="list"
        v-else-if="filtered.length"
      >
        <button
          type="button"
          v-for="(c, i) in filtered"
          role="option"
          :id="listId + '-' + i"
          :class="{ highlight: focus === i }"
          :aria-selected="modelValue === c.id"
          @focus="focus = i"
          :key="c.id"
          :aria-pressed="modelValue === c.id"
          :title="c.id"
          @click="choose(c)"
        >
          <span>{{ c.name }}</span
          ><small>{{ c.level == null ? c.id : c.level + '%' }}</small
          ><Check v-if="modelValue === c.id" :size="16" />
        </button>
      </div>
      <small v-else-if="!error">{{
        field.widget === 'session' && !choices.length
          ? tr('Reproduce audio y actualiza la lista.', 'Play audio and refresh the list.')
          : tr('Sin resultados', 'No results')
      }}</small>
    </template>
    <small v-if="error" role="alert">{{ error }}</small>
  </div>
</template>
<style>
.compact-field {
  min-width: 0;
  overflow-wrap: anywhere;
}
.compact-field input {
  width: 100%;
  min-width: 0;
  accent-color: var(--accent);
}
.app-results {
  overflow-y: auto;
  max-height: clamp(110px, 20dvh, 210px);
}
.compact-field button:not(.desk-search button) {
  display: flex;
  align-items: center;
  gap: 8px;
  background: transparent;
  border: 0;
  color: inherit;
  font: inherit;
  padding: 7px 10px;
  min-height: 36px;
  border-radius: 8px;
  white-space: nowrap;
}
.app-results .highlight {
  background: #ffffff12;
}
.app-results button {
  width: 100%;
}
.app-results span,
.app-results small {
  overflow: hidden;
  text-overflow: ellipsis;
}
.app-results small {
  margin-left: auto;
  max-width: 48%;
  opacity: 0.65;
}
.compact-field button:hover,
.compact-field .pick {
  background: #ffffff0d;
}
.compact-field button[aria-pressed='true'],
.compact-field b {
  color: var(--accent);
}
</style>
