<script lang="ts">
// Share the last bounds only across immediate dialog replacements.
let lastDialog: { width: number; height: number; time: number } | undefined
</script>
<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { tr } from './registry.ts'
import { X } from '@lucide/vue'
defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()
const element = ref<HTMLDialogElement>()
let resize: ResizeObserver | undefined
let motion: Animation | undefined
const animate = () =>
  !matchMedia('(prefers-reduced-motion: reduce)').matches &&
  !document.documentElement.classList.contains('still')
function dismiss() {
  const dialog = element.value
  if (!dialog || !animate()) return emit('close')
  motion?.cancel()
  motion = dialog.animate(
    [
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: 'translateY(5px) scale(.985)' },
    ],
    { duration: 110, easing: 'ease-in', fill: 'forwards' },
  )
  motion.onfinish = () => emit('close')
}
onMounted(() => {
  const dialog = element.value!
  dialog.showModal()
  let width = dialog.offsetWidth,
    height = dialog.offsetHeight
  const previous = lastDialog
  lastDialog = undefined
  function tween(fromWidth: number, fromHeight: number, opening = false) {
    if (!animate() || !width || !height) return
    motion?.cancel()
    motion = dialog.animate(
      [
        {
          transform: 'scale(' + fromWidth / width + ',' + fromHeight / height + ')',
          opacity: opening ? 0.4 : 1,
        },
        { transform: 'none', opacity: 1 },
      ],
      { duration: opening ? 195 : 170, easing: 'cubic-bezier(.2,.8,.2,1)' },
    )
  }
  if (previous && performance.now() - previous.time < 120)
    tween(previous.width, previous.height, true)
  else tween(width * 0.985, height * 0.975, true)
  resize = new ResizeObserver(() => {
    const oldW = width,
      oldH = height
    width = dialog.offsetWidth
    height = dialog.offsetHeight
    // Continuous changes (e.g. expanding the combo) already have a CSS transition.
    if (
      width === oldW &&
      Math.abs(height - oldH) > 38 &&
      !dialog.querySelector('.combo-reveal.opened')
    )
      tween(oldW, oldH)
  })
  resize.observe(dialog)
})
onBeforeUnmount(() => {
  resize?.disconnect()
  motion?.cancel()
  const dialog = element.value
  if (!dialog) return
  lastDialog = { width: dialog.offsetWidth, height: dialog.offsetHeight, time: performance.now() }
  dialog.close()
})
</script>
<template>
  <dialog ref="element" aria-labelledby="dialog-title" @cancel.prevent="emit('close')">
    <div class="flex items-center justify-between gap-3">
      <h2 id="dialog-title" class="min-w-0 wrap-anywhere">{{ title }}</h2>
      <button type="button" class="icon" :aria-label="tr('Cerrar', 'Close')" @click="dismiss">
        <X :size="20" />
      </button>
    </div>
    <slot />
  </dialog>
</template>
