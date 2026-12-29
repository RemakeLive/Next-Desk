<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{ value: unknown; disabled: boolean }>()
const emit = defineEmits<{ commit: [value: number] }>()
// Meter and event polls can rerender the panel between keystrokes and blur.
// Keep the user's text (including an empty or incomplete number) until commit.
const draft = ref<string>()
watch(
  () => props.disabled,
  () => {
    draft.value = undefined
  },
)
function commit(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const value = input.valueAsNumber
  draft.value = undefined
  if (!props.disabled && input.validity.valid && Number.isFinite(value)) emit('commit', value)
  else input.value = String(props.value ?? '')
}
</script>

<template>
  <input
    :disabled="disabled"
    :value="draft ?? value"
    @input="draft = ($event.currentTarget as HTMLInputElement).value"
    @change="commit"
    @blur="draft = undefined"
  />
</template>
