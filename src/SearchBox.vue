<script setup lang="ts">
import { ref } from 'vue'
import VoiceButton from './VoiceButton.vue'
import { Search, X } from '@lucide/vue'
import { tr } from './registry.ts'
const props = defineProps<{
  limit?: number
  modelValue: string
  label: string
  placeholder?: string
  controls: string
  active?: string
  expanded?: boolean
  filterOnly?: boolean
  dropdown?: boolean
  onBack?: () => void
}>()
const emit = defineEmits<{
  'update:modelValue': [value: string]
  open: []
  move: [step: number]
  choose: []
}>()
const field = ref<HTMLInputElement>()
function clear() {
  emit('update:modelValue', '')
  field.value?.focus()
}
function key(e: KeyboardEvent) {
  if (e.isComposing) return
  if (props.filterOnly && e.key !== 'Escape') return
  const steps: Record<string, number> = { ArrowDown: 1, ArrowUp: -1, PageDown: 6, PageUp: -6 }
  if (props.dropdown && !props.expanded && (Object.hasOwn(steps, e.key) || e.key === 'Enter'))
    emit('open')
  else if (Object.hasOwn(steps, e.key)) emit('move', steps[e.key])
  else if (e.key === 'Enter') emit('choose')
  else if (e.key === 'Escape' && props.dropdown && props.expanded) props.onBack?.()
  else if (e.key === 'Escape' && props.modelValue && !props.dropdown) clear()
  else if (e.key === 'Escape' && props.onBack && !props.dropdown) props.onBack()
  else return
  e.preventDefault()
  e.stopPropagation()
}
defineExpose({ focus: () => field.value?.focus({ preventScroll: true }) })
</script>
<template>
  <div class="desk-search flex items-center gap-2">
    <Search :size="18" aria-hidden="true" />
    <input
      ref="field"
      :value="modelValue"
      @click="dropdown && emit('open')"
      @focus="dropdown && emit('open')"
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      @keydown="key"
      :placeholder="placeholder || label"
      :aria-label="label"
      :role="filterOnly ? 'searchbox' : 'combobox'"
      type="search"
      :aria-autocomplete="filterOnly ? undefined : 'list'"
      :aria-expanded="filterOnly ? undefined : expanded"
      :aria-controls="dropdown && !expanded ? undefined : controls"
      :aria-activedescendant="active"
      :maxlength="limit ?? 120"
      autocomplete="off"
      autocapitalize="none"
      spellcheck="false"
      enterkeyhint="go"
    />
    <slot />
    <VoiceButton
      @fallback="field?.focus()"
      v-if="!dropdown"
      @text="emit('update:modelValue', $event.slice(0, 120))"
    />
    <button
      v-if="modelValue && (!dropdown || expanded)"
      type="button"
      :aria-label="tr('Limpiar', 'Clear')"
      @mousedown.prevent
      @click="clear"
    >
      <X :size="17" />
    </button>
  </div>
</template>
<style>
.desk-search {
  background: #101215;
  border: 1px solid #3f454f;
  border-radius: 8px;
  padding: 0 4px 0 13px;
  color: var(--muted);
  min-width: 0;
  flex: 1;
}
.desk-search:focus-within {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 12%, transparent);
  color: var(--accent);
}
.desk-search input:focus-visible {
  outline: none;
}
.desk-search input {
  flex: 1;
  background: none;
  border: none;
  outline: none;
  min-height: 42px;
  padding: 0 2px;
  min-width: 0;
  width: 0;
  font-size: 16px;
}
.desk-search input::placeholder {
  color: #9299a4;
}
.desk-search input::-webkit-search-cancel-button {
  display: none;
}
.desk-search button {
  flex: none;
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  border-radius: 6px;
}
.desk-search button:hover {
  background: #ffffff12;
}
</style>
