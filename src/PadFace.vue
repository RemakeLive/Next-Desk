<script setup lang="ts">
import { computed } from 'vue'
import { iconFor } from './icons.ts'
import { catalog, handler } from './registry.ts'
import { readout, padLabel, type Pad } from './deck.ts'
const props = defineProps<{ pad: Pad; contents?: Pad[]; now: number; value?: number }>()
const meter = computed(
  () => catalog.get(props.pad.action)?.format === 'percent' && props.value !== undefined,
)
const preview = computed(() => props.contents?.filter((p) => handler(p) !== 'blank').slice(0, 3))
const progress = computed(() => {
  if (handler(props.pad) !== 'timer' || !props.value || props.value <= props.now) return 0
  return Math.min(1, (props.value - props.now) / (1000 * Number(props.pad.value)))
})
const output = computed(() => readout(props.pad, props.value, props.now))
</script>
<template>
  <span class="symbol inline-flex items-center justify-center gap-2" :class="{ numeric: output }">
    <span v-if="pad.symbol" class="glyph">{{ pad.symbol }}</span>
    <span v-else-if="preview?.length" class="directory-icon" aria-hidden="true">
      <component
        v-for="child in preview"
        :key="child.id"
        :is="iconFor(catalog.get(child.action)?.icon)"
        :size="14"
        :stroke-width="2.3"
      />
    </span>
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
  <span class="caption">{{ padLabel(pad) }}</span>
  <span v-if="progress" class="countdown" aria-hidden="true"
    ><i :style="{ transform: 'scaleX(' + progress + ')' }"></i
  ></span>
  <span v-if="meter" class="pad-meter" aria-hidden="true"
    ><i :style="{ transform: 'scaleX(' + Number(value) / 100 + ')' }"></i
  ></span>
</template>
