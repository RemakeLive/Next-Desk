<script setup lang="ts">
import { computed, ref, nextTick } from 'vue'
import { Camera, ChevronDown, Maximize2, MonitorOff, Scan, X } from '@lucide/vue'
import type { Data } from './model.ts'

const props = defineProps<{
  messages: Record<string, string>
  program: string
  preview: string
  studio: boolean
  scenes: Data[]
  shots: Map<string, { url: string; received: string }>
  busy: boolean
  canCapture: boolean
  ready: (name: string) => boolean
}>()
const t = props.messages
const emit = defineEmits<{
  select: [operation: string, name: string]
  snapshot: [name: string]
}>()
const zoom = ref('')
const dialog = ref<HTMLDialogElement>()
async function enlarge(name: string) {
  zoom.value = name
  await nextTick()
  dialog.value?.showModal()
}
const enlarged = computed(() => props.shots.get(zoom.value))
const monitors = computed(() => [
  {
    id: 'program',
    title: t.program,
    name: props.program,
    operation: 'SetCurrentProgramScene',
    enabled: true,
  },
  {
    id: 'preview',
    title: t.preview,
    name: props.preview,
    operation: 'SetCurrentPreviewScene',
    enabled: props.studio,
  },
])
</script>

<template>
  <div class="obs-pictures grid grid-cols-2">
    <div
      v-for="bus in monitors"
      :key="bus.id"
      class="monitor min-w-0"
      role="group"
      :aria-label="bus.title"
      :data-bus="bus.id"
      :data-active="!!bus.name && bus.enabled && ready('GetSceneList')"
    >
      <div class="monitor-bar flex items-center justify-between">
        <h2 class="flex items-center min-w-0">
          <span class="truncate" :title="bus.title">{{ bus.title }}</span>
        </h2>
        <button
          type="button"
          class="snapshot flex items-center justify-center gap-1.5"
          :aria-label="t.snapshot"
          :title="t.snapshot + ' · ' + (bus.name || bus.title)"
          :disabled="!bus.name || !bus.enabled || !canCapture || busy"
          @click="emit('snapshot', bus.name)"
        >
          <Camera :size="16" aria-hidden="true" />
          <span>{{ t.snapshot }}</span>
        </button>
      </div>
      <div class="screen relative grid place-items-center">
        <button
          v-if="bus.name && shots.has(bus.name) && bus.enabled"
          class="frame"
          type="button"
          :aria-label="t.enlargeImage + ' · ' + bus.name"
          @click="enlarge(bus.name)"
        >
          <img :src="shots.get(bus.name)?.url" :alt="bus.name" />
          <span class="stamp flex items-center gap-1.5 tabular-nums">
            <Camera :size="12" aria-hidden="true" />{{ shots.get(bus.name)?.received }}
          </span>
          <Maximize2 class="expand" :size="15" aria-hidden="true" />
        </button>
        <div v-else class="legend grid justify-items-center gap-2">
          <template v-if="!bus.enabled">
            <MonitorOff :size="22" aria-hidden="true" />
            <span>{{ t.studioMode }} · {{ t.off }}</span>
          </template>
          <template v-else>
            <Scan :size="27" aria-hidden="true" />
            <span>{{ !bus.name || !canCapture ? t.unavailable : '640 × 360' }}</span>
          </template>
        </div>
      </div>
      <div class="channel relative flex items-center">
        <select
          :aria-label="bus.title"
          :title="bus.name || bus.title"
          :value="bus.name"
          :disabled="!bus.enabled || !ready(bus.operation) || busy"
          @change="emit('select', bus.operation, ($event.target as HTMLSelectElement).value)"
        >
          <option value="" disabled>—</option>
          <option v-for="scene in scenes" :key="String(scene.sceneName)" :value="scene.sceneName">
            {{ scene.sceneName }}
          </option>
        </select>
        <ChevronDown class="chevron" :size="16" aria-hidden="true" />
      </div>
    </div>
    <dialog
      ref="dialog"
      v-if="zoom && enlarged"
      class="zoom"
      aria-labelledby="caption"
      @close="zoom = ''"
    >
      <div class="flex items-center justify-between gap-2">
        <h3 id="caption">{{ t.snapshot }} · {{ zoom }}</h3>
        <button type="button" :aria-label="t.close" @click="dialog?.close()">
          <X :size="20" />
        </button>
      </div>
      <img :src="enlarged.url" :alt="zoom" />
      <p class="tabular-nums">{{ enlarged.received }}</p>
    </dialog>
  </div>
</template>

<style scoped>
.obs-pictures {
  gap: var(--seam);
}
.monitor {
  --tally: var(--quiet);
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 10px;
  overflow: hidden;
  container-type: inline-size;
}
.monitor[data-active='true'][data-bus='program'] {
  --tally: var(--program);
}
.monitor[data-active='true'][data-bus='preview'] {
  --tally: var(--preview);
}
.monitor-bar {
  padding: 0 5px 0 14px;
  min-height: 44px;
}
h2 {
  color: var(--tally);
  gap: 8px;
  font-size: 11px;
  font-weight: 750;
  letter-spacing: 0.09em;
  text-transform: uppercase;
}
h2::before {
  content: '';
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}
.snapshot {
  padding: 0 9px;
  min-width: 40px;
  min-height: 36px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 550;
  color: #d1d7df;
}
.snapshot:hover:enabled,
.channel select:hover:enabled {
  background: #ffffff0a;
}
.screen {
  background-color: #0b0d10;
  background-image: radial-gradient(#ffffff0d 1px, transparent 1px);
  background-size: 14px 14px;
  background-position: center;
  aspect-ratio: 16 / 9;
  box-shadow: inset 0 0 0 1px #0003;
}
.legend {
  color: var(--quiet);
  text-align: center;
  padding: 6px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.frame,
.frame img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.frame {
  cursor: zoom-in;
  background: #080a0c;
}
.frame img {
  object-fit: contain;
}
.frame:focus-visible {
  outline-offset: -3px;
  z-index: 1;
}
.stamp,
.expand {
  position: absolute;
  top: 8px;
  padding: 4px 7px;
  color: #fff;
  background: #060709cc;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 560;
}
.stamp {
  left: 8px;
}
.expand {
  right: 8px;
  box-sizing: content-box;
  opacity: 0;
}
.frame:hover .expand,
.frame:focus-visible .expand {
  opacity: 1;
}
.channel select {
  width: 100%;
  margin: 0;
  padding: 0 34px 0 14px;
  appearance: none;
  font-size: 15px;
  font-weight: 630;
  height: 44px;
  border: 0;
  border-radius: 0;
  background: transparent;
  text-overflow: ellipsis;
  cursor: pointer;
}
.channel select:disabled {
  cursor: default;
  color: var(--quiet);
}
.channel select option {
  background: var(--panel);
}
.channel select:focus-visible {
  outline-offset: -3px;
}
.chevron {
  position: absolute;
  right: 12px;
  color: var(--quiet);
  pointer-events: none;
}
.zoom::backdrop {
  background: #000a;
}
.zoom button {
  min-width: 44px;
  min-height: 44px;
}
.zoom {
  background: var(--panel);
  color: inherit;
  border: 1px solid var(--line);
  border-radius: 12px;
  width: min(94vw, 830px);
  padding: 16px;
  overflow-wrap: anywhere;
}
.zoom img {
  margin: 12px 0;
  width: 100%;
  max-height: 65dvh;
  object-fit: contain;
  background: #0a0b0c;
}
.zoom p {
  color: var(--quiet);
  font-size: 12px;
}
@container (max-width: 265px) {
  .monitor-bar {
    padding: 0 1px 0 9px;
  }
  h2 {
    gap: 5px;
    font-size: 12px;
    text-transform: none;
    letter-spacing: 0;
  }
  .snapshot {
    min-height: 42px;
  }
  .snapshot span,
  .expand {
    display: none;
  }
  .channel select {
    font-size: 13px;
    padding: 0 25px 0 9px;
  }
  .chevron {
    right: 7px;
  }
  .stamp {
    top: 5px;
    left: 5px;
    font-size: 10px;
    padding: 3px 5px;
  }
  .legend {
    font-size: 11px;
    gap: 4px;
  }
}
@container (max-width: 166px) {
  h2 {
    font-size: 11px;
    gap: 3px;
  }
  h2::before {
    width: 5px;
    height: 5px;
  }
}
</style>
