<script setup lang="ts">
import PluginSearch from './PluginSearch.vue'
import VoiceButton from './VoiceButton.vue'
import SearchBox from './SearchBox.vue'
import { ref, computed, onMounted, watch, nextTick, useId } from 'vue'
import { type Field, localize, tr } from './registry.ts'
import { Keyboard, RefreshCw, Check, ChevronDown } from '@lucide/vue'
import { record } from './chord.ts'
import { normalize } from './search.ts'
type Choice = { id: string; name: string; level?: number }
const props = defineProps<{
  field: Field
  modelValue: unknown
  revision: number
  plugin: string
  filter?: unknown
  api: <T>(route: string, body?: unknown) => Promise<T>
}>()
const emit = defineEmits<{
  'update:modelValue': [value: string | number]
  suggest: [name: string]
}>()
const query = ref(''),
  error = ref(''),
  loading = ref(false),
  recording = ref(false)
const opened = ref(false)
const speechField = ref<HTMLInputElement>()
const combo = ref<InstanceType<typeof SearchBox>>()
function filterList(value: string) {
  openList()
  query.value = value
}
function focusList() {
  combo.value?.focus()
  openList()
}
function reloadList() {
  refresh()
  focusList()
}
function closeList() {
  opened.value = false
  query.value = ''
}
function openList() {
  if (opened.value) return
  opened.value = true
  focus.value = Math.max(
    0,
    choices.value.findIndex((c) => c.id === props.modelValue),
  )
  move(0)
}
function leave(e: FocusEvent) {
  if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) closeList()
}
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
const label = computed(() => localize(props.field.title))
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
  closeList()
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
    <PluginSearch
      v-else-if="field.suggestions"
      :label="label"
      :command="field.suggestions"
      :plugin="plugin"
      :api="api"
      :revision="revision"
      :filter="filter"
      :limit="field.maxLength"
      :value="String(modelValue ?? '')"
      @change="emit('update:modelValue', $event)"
      @suggest="emit('suggest', $event)"
    />
    <div v-else-if="field.widget === 'search'" class="dictation-field">
      <span>{{ label }}</span>
      <div class="flex items-center gap-2">
        <input
          :aria-label="label"
          ref="speechField"
          :maxlength="field.maxLength ?? 2048"
          :required="field.required"
          :value="String(modelValue ?? '')"
          @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
        />
        <VoiceButton
          @fallback="speechField?.focus()"
          @text="emit('update:modelValue', $event.slice(0, field.maxLength ?? 2048))"
        />
      </div>
    </div>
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
    <div v-else class="app-combo" @focusout="leave">
      <span>{{ label }}</span>
      <div class="flex items-center gap-2">
        <SearchBox
          ref="combo"
          dropdown
          :model-value="opened ? query : String(selected?.name ?? modelValue ?? '')"
          @update:model-value="filterList"
          @open="openList"
          :on-back="closeList"
          :label="label"
          :placeholder="tr('Buscar aplicación', 'Find app')"
          :controls="listId"
          :expanded="opened"
          :active="opened && filtered[focus] ? listId + '-' + focus : undefined"
          @move="move"
          @choose="filtered[focus] && choose(filtered[focus])"
        >
          <button
            v-if="!opened || !query"
            class="reveal"
            type="button"
            tabindex="-1"
            :aria-label="label"
            :aria-expanded="opened"
            @mousedown.prevent
            @click="opened ? closeList() : focusList()"
          >
            <ChevronDown :size="17" :class="{ flipped: opened }" />
          </button>
        </SearchBox>
        <button
          class="pick"
          type="button"
          :aria-label="tr('Actualizar aplicaciones', 'Refresh apps')"
          @click="reloadList"
          :disabled="loading"
        >
          <RefreshCw :size="16" />
        </button>
      </div>
      <div class="combo-reveal" :class="{ opened }" :inert="!opened">
        <div>
          <div class="combo-surface">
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
                tabindex="-1"
                @mousedown.prevent
                @pointermove="focus = i"
                :key="c.id"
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
          </div>
        </div>
      </div>
    </div>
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
.app-combo {
  display: grid;
  gap: 0;
  min-width: 0;
}
.dictation-field > span {
  display: block;
}
.dictation-field > span,
.app-combo > span {
  font-size: 14px;
  color: #d6d9df;
  margin-bottom: 6px;
}
.app-combo .reveal svg {
  transition: transform 0.18s;
}
.flipped {
  transform: rotate(180deg);
}
.combo-reveal {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition:
    grid-template-rows 0.2s ease,
    opacity 0.14s;
}
.combo-reveal.opened {
  grid-template-rows: 1fr;
  opacity: 1;
}
.combo-reveal > div {
  overflow: hidden;
  min-height: 0;
}
.combo-surface {
  margin-top: 6px;
  background: #101216;
  border-radius: 12px;
  border: 1px solid #343942;
  padding: 4px;
}
.combo-surface > small {
  display: block;
  padding: 12px;
  color: var(--muted);
}
.app-results {
  overflow-y: auto;
  max-height: clamp(110px, 22dvh, 210px);
  scrollbar-width: thin;
}
.compact-field button:where(:not(.desk-search button, .voice-control button)) {
  display: flex;
  align-items: center;
  gap: 8px;
  background: transparent;
  border: 0;
  color: inherit;
  font: inherit;
  padding: 7px 10px;
  min-height: 40px;
  border-radius: 8px;
  white-space: nowrap;
}
.compact-field .app-results button.highlight {
  background: color-mix(in srgb, var(--accent) 12%, #141619);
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
  max-width: 42%;
  opacity: 0.65;
}
.compact-field button:hover,
.compact-field .pick {
  background: #ffffff0d;
}
.compact-field button[aria-selected='true'],
.compact-field button[aria-pressed='true'],
.compact-field b {
  color: var(--accent);
}
</style>
