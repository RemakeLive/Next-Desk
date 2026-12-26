<script setup lang="ts">
import { computed } from 'vue'
import { iconFor } from './icons.ts'
import { catalog } from './registry.ts'
import { readout, type Pad } from './deck.ts'
const props = defineProps<{ pad: Pad; now: number; value?: number }>()
const meter = computed(
  () => catalog.get(props.pad.action)?.format === 'percent' && props.value !== undefined,
)
const output = computed(() => readout(props.pad, props.value, props.now))
</script>
<template>
  <span class="symbol inline-flex items-center justify-center gap-2" :class="{ numeric: output }">
    <span v-if="pad.symbol" class="glyph">{{ pad.symbol }}</span>
    <component
      v-else
      :is="iconFor(catalog.get(pad.action)?.icon)"
      :size="output ? 24 : 36"
      :stroke-width="1.8"
      :fill="
        ['Play', 'SkipBack', 'SkipForward'].includes(catalog.get(pad.action)?.icon ?? '')
          ? 'currentColor'
          : 'none'
      "
      aria-hidden="true"
    />
    <span v-if="output">{{ output }}</span>
  </span>
  <span class="caption">{{ pad.label }}</span>
  <span v-if="meter" class="pad-meter" aria-hidden="true"
    ><i :style="{ transform: 'scaleX(' + Number(value) / 100 + ')' }"></i
  ></span>
</template>
