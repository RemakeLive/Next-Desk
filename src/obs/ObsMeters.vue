<script setup lang="ts">
import { computed } from 'vue'
import { AudioLines, ChevronRight } from '@lucide/vue'
import { tr } from '../registry.ts'

const props = defineProps<{
  levels: Record<string, number>
  selected?: string
  permitted: boolean
  inputs: string[]
}>()
defineEmits<{ select: [name: string] }>()

// Preserve OBS's linear peak for the native meter. The visual scale runs from -60 to 0 dB.
const rows = computed(() =>
  Object.entries(props.levels).map(([name, peak]) => {
    const level = 20 * Math.log10(peak)
    return {
      name,
      peak,
      db: (Number.isFinite(level) ? level.toFixed(1) : '−∞') + ' dB',
      unfilled: Math.min(100, Math.max(0, (-level / 60) * 100)) + '%',
    }
  }),
)
</script>

<template>
  <div v-if="permitted && rows.length" class="meters">
    <div
      class="track relative"
      v-for="row in rows"
      :key="row.name"
      :data-selected="selected === row.name"
    >
      <button
        type="button"
        class="channel w-full"
        :title="row.name"
        :aria-label="row.name + ' · ' + tr('Entrada', 'Input')"
        :disabled="!inputs.includes(row.name)"
        @click="$emit('select', row.name)"
      >
        <span class="flex items-center justify-between gap-2">
          <span class="name truncate"
            ><AudioLines :size="15" aria-hidden="true" /> {{ row.name
            }}<span class="sr-only"> · {{ tr('Entrada', 'Input') }}</span></span
          >
          <span class="reading tabular-nums flex items-center gap-1"
            >{{ row.db }}
            <ChevronRight v-if="inputs.includes(row.name)" :size="14" aria-hidden="true" />
          </span>
        </span>
        <span class="bar relative" aria-hidden="true">
          <span :style="{ clipPath: 'inset(0 ' + row.unfilled + ' 0 0)' }"></span>
        </span>
      </button>
      <meter
        class="sr-only"
        :id="'obs-meter-' + row.name"
        :aria-label="row.name"
        :aria-valuetext="row.db"
        :value="row.peak"
        min="0"
        max="1"
        low="0.45"
        high="0.88"
        optimum="0.25"
      />
    </div>
  </div>
  <p v-else class="waiting">
    {{
      permitted
        ? tr('Esperando niveles de audio', 'Waiting for audio levels')
        : tr('Sin permiso', 'No permission')
    }}
  </p>
</template>

<style scoped>
.meters {
  max-height: min(62dvh, 36rem);
  overflow: auto;
  padding: 4px;
}
.channel {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  text-align: left;
  gap: 9px;
  padding: 10px;
  min-height: 52px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 550;
}
.channel:disabled {
  opacity: 1;
}
.channel:enabled:hover {
  background: #ffffff08;
}
.track[data-selected='true'] button {
  background: #7de2c310;
  color: var(--mint);
}
.name svg {
  vertical-align: -0.18em;
  margin-right: 5px;
  color: var(--quiet);
}
.reading {
  color: var(--quiet);
  flex-shrink: 0;
  font-size: 12px;
}
.bar {
  height: 6px;
  overflow: hidden;
  border-radius: 2px;
  background: #343a41;
}
.bar span,
.bar::after {
  content: '';
  display: block;
  height: 100%;
  width: 100%;
  position: absolute;
  inset: 0;
}
.bar span {
  background: linear-gradient(to right, #6fddaf 70%, #ebc86d 70% 90%, #ff716d 90%);
}
.bar::after {
  background: repeating-linear-gradient(to right, transparent 0 5px, var(--panel) 5px 7px);
}
.waiting {
  color: var(--quiet);
  font-size: 13px;
  padding: 14px;
}
</style>
