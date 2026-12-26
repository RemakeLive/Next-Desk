<script setup lang="ts">
import { ref } from 'vue'
import { Search, X } from '@lucide/vue'
import { tr } from './registry.ts'
const props = defineProps<{
  modelValue: string
  label: string
  placeholder?: string
  controls: string
  active?: string
  expanded?: boolean
  filterOnly?: boolean
  onBack?: () => void
}>()
const emit = defineEmits<{
  'update:modelValue': [value: string]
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
  if (Object.hasOwn(steps, e.key)) emit('move', steps[e.key])
  else if (e.key === 'Enter') emit('choose')
  else if (e.key === 'Escape' && props.modelValue) clear()
  else if (e.key === 'Escape' && props.onBack) props.onBack()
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
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      @keydown="key"
      :placeholder="placeholder || label"
      :aria-label="label"
      :role="filterOnly ? 'searchbox' : 'combobox'"
      type="search"
      :aria-autocomplete="filterOnly ? undefined : 'list'"
      :aria-expanded="filterOnly ? undefined : expanded"
      :aria-controls="controls"
      :aria-activedescendant="active"
      maxlength="120"
      autocomplete="off"
      autocapitalize="none"
      spellcheck="false"
      enterkeyhint="go"
    />
    <button v-if="modelValue" type="button" :aria-label="tr('Limpiar', 'Clear')" @click="clear">
      <X :size="17" />
    </button>
  </div>
</template>
<style>
.desk-search {
  background: #111316;
  border: 1px solid #424750;
  border-radius: 12px;
  padding: 0 4px 0 13px;
  color: #b2bac6;
  min-width: 0;
  flex: 1;
}
.desk-search:focus-within {
  border-color: var(--accent);
  box-shadow: inset 0 0 0 1px var(--accent);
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
  border-radius: 50%;
}
</style>
