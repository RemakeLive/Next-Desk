<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { tr } from './registry.ts'
import { X } from '@lucide/vue'
defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()
const element = ref<HTMLDialogElement>()
onMounted(() => element.value?.showModal())
onBeforeUnmount(() => element.value?.close())
</script>
<template>
  <dialog ref="element" aria-labelledby="dialog-title" @cancel.prevent="emit('close')">
    <div class="flex items-center justify-between gap-3">
      <h2 id="dialog-title">{{ title }}</h2>
      <button type="button" class="icon" :aria-label="tr('Cerrar', 'Close')" @click="emit('close')">
        <X :size="20" />
      </button>
    </div>
    <slot />
  </dialog>
</template>
