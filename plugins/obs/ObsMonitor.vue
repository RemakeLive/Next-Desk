<script setup lang="ts">
import { computed, ref, nextTick } from 'vue'
import { Play, Square, Camera, ChevronDown, Maximize2, MonitorOff, Scan, X } from '@lucide/vue'
import { useProgramAV } from './useProgramAV.ts'
import { useProgramPreview, type ProgramFeed } from './useProgramPreview.ts'
import type { Data } from './model.ts'

const props = defineProps<{
  stillSize: { imageWidth: number; imageHeight: number }
  stillFormat?: string
  avEpoch?: number
  rtcEnabled?: boolean
  feed?: ProgramFeed
  messages: Record<string, string>
  bus: { id: string; title: string; name: string; operation: string; enabled: boolean }
  scenes: Data[]
  shots: Map<string, { url: string; received: string }>
  busy: boolean
  canCapture: boolean
  ready: (name: string) => boolean
}>()
const t = props.messages
const { active, surface, toggle, failed, fps } = useProgramPreview(() => props.feed)
const {
  available,
  rtcAvailable,
  transport,
  canvas,
  resolution,
  playing,
  failure,
  fps: avFps,
  toggle: toggleAV,
} = useProgramAV(
  () => props.avEpoch,
  () => !!props.rtcEnabled,
)
const avAction = computed(() => (playing.value ? t.stopAV : t.startAV))
const live = computed(() => playing.value || active.value)
const action = computed(() => (active.value ? t.stopProgram : t.watchProgram))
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
</script>
<template>
  <div
    class="monitor min-w-0"
    role="group"
    :aria-label="bus.title"
    :data-bus="bus.id"
    :data-active="!!bus.name && bus.enabled && ready('GetSceneList')"
  >
    <div class="monitor-bar flex items-center justify-between">
      <h2 class="flex items-center min-w-0">
        <span class="truncate" :title="bus.name || bus.title"
          >{{ bus.title }}{{ bus.name ? ' · ' + bus.name : '' }}</span
        >
      </h2>
      <select
        v-if="available && !active && rtcAvailable && !playing"
        class="obs-transport"
        v-model="transport"
        :title="t.avTransport"
        :aria-label="t.avTransport"
      >
        <option value="ws">WS</option>
        <option value="rtc">WebRTC</option>
      </select>
      <button
        type="button"
        v-if="available && !active"
        class="obs-watch obs-av"
        :title="avAction"
        :aria-label="avAction"
        :aria-pressed="playing"
        @click="toggleAV"
      >
        <Square v-if="playing" :size="14" /><Play v-else :size="14" />
        {{ playing ? t.stop : 'A/V' }}
      </button>
      <button
        type="button"
        v-if="feed && !playing"
        class="obs-watch"
        :aria-label="action"
        :title="action"
        :aria-pressed="active"
        @click="toggle"
      >
        <Square v-if="active" :size="14" aria-hidden="true" /><Play
          v-else
          :size="14"
          aria-hidden="true"
        />
        <span>{{ active ? t.stop : t.watch }}</span>
      </button>
      <button
        type="button"
        class="snapshot flex items-center justify-center gap-1.5"
        :aria-label="t.snapshot"
        :title="t.snapshot + ' · ' + (bus.name || bus.title)"
        :disabled="live || !bus.name || !bus.enabled || !canCapture || busy"
        @click="emit('snapshot', bus.name)"
      >
        <Camera :size="16" aria-hidden="true" />
        <span>{{ t.snapshot }}</span>
      </button>
    </div>
    <div class="screen relative grid place-items-center">
      <slot name="canvas" />
      <div v-if="playing" class="frame obs-feed obs-av-frame">
        <canvas ref="canvas" width="320" height="180" role="img" :aria-label="t.program" /><span
          class="stamp"
          >{{ transport === 'rtc' ? 'WebRTC' : 'WS' }} · {{ avFps.toFixed(1) }} FPS ·
          {{ resolution }}</span
        >
      </div>
      <div v-else-if="active" class="frame obs-feed">
        <canvas ref="surface" width="480" height="270" role="img" :aria-label="t.program" />
        <span class="stamp">{{ fps ? fps.toFixed(1) + ' FPS' : '…' }} · 480 × 270</span>
      </div>
      <span v-if="(failed || failure) && !live" role="alert" class="obs-failure">{{
        t.previewFailure
      }}</span>
      <button
        v-if="!live && bus.name && shots.has(bus.name) && bus.enabled"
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
      <div v-else-if="!live" class="legend grid justify-items-center gap-2">
        <template v-if="!bus.enabled">
          <MonitorOff :size="22" aria-hidden="true" />
          <span>{{ t.studioMode }} · {{ t.off }}</span>
        </template>
        <template v-else>
          <Scan :size="27" aria-hidden="true" />
          <span>{{
            !bus.name || !canCapture
              ? t.unavailable
              : stillSize.imageWidth +
                ' × ' +
                stillSize.imageHeight +
                ' · ' +
                stillFormat?.toUpperCase()
          }}</span>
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
    :aria-labelledby="bus.id + '-caption'"
    @close="zoom = ''"
  >
    <div class="flex items-center justify-between gap-2">
      <h3 :id="bus.id + '-caption'">{{ t.snapshot }} · {{ zoom }}</h3>
      <button type="button" :aria-label="t.close" @click="dialog?.close()">
        <X :size="20" />
      </button>
    </div>
    <img :src="enlarged.url" :alt="zoom" />
    <p class="tabular-nums">{{ enlarged.received }}</p>
  </dialog>
</template>

<style scoped>
.monitor {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto;
  overflow: hidden;
  container-type: inline-size;
}
.monitor .obs-transport {
  flex: none;
  min-width: 0;
  width: 78px;
  font-size: 12px;
  margin-inline: 3px;
  padding: 3px;
  min-height: 28px;
}
@container (max-width: 350px) {
  .monitor:has(.obs-transport) .monitor-bar {
    flex-wrap: wrap;
    row-gap: 4px;
  }
  .monitor:has(.obs-transport) h2 {
    flex-basis: 100%;
  }
  .monitor .obs-transport {
    min-height: 38px;
  }
}
.monitor .obs-watch {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  gap: 4px;
  margin-left: auto;
  color: #e4edff;
  background: #284cb8;
  font-size: 12px;
}
.monitor .obs-av {
  white-space: nowrap;
}
.monitor .obs-watch[aria-pressed='true'] {
  background: #933449;
}
.obs-failure {
  position: absolute;
  inset: auto 4px 4px;
  z-index: 1;
  padding: 5px;
  background: #431e23;
  color: white;
  font-size: 12px;
}
.obs-feed canvas {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.screen .obs-feed {
  cursor: default;
}
@container (max-width: 490px) {
  .monitor:has(.obs-watch) .snapshot span {
    display: none;
  }
}
@container (max-width:340px) {
  .obs-watch span,
  .monitor:has(.obs-watch) .snapshot span {
    display: none;
  }
}
@container (max-width:265px) {
  .monitor .obs-transport {
    flex-basis: 100%;
    margin: 0;
  }
  .monitor .obs-av svg {
    display: none;
  }
  .monitor .obs-av {
    padding: 0;
  }
  .monitor .obs-watch {
    min-height: 42px;
    width: 40px;
  }
}
.monitor-bar {
  padding: 0 3px 3px 5px;
}
h2 {
  font-size: clamp(14px, 1.4vw, 20px);
  font-weight: 700;
}
.monitor .snapshot {
  flex: none;
  white-space: nowrap;
  background: transparent;
  padding: 3px 6px;
  font-size: 12px;
  color: #c9cdda;
}
.screen {
  background: #13141a;
  min-height: 0;
}
@media (max-width: 999px) {
  .screen {
    aspect-ratio: 16 / 9;
    width: 100%;
  }
}
@container (max-width:320px) {
  .snapshot span {
    display: none;
  }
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
.screen .frame {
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
  padding: 0 30px 0 6px;
  appearance: none;
  font-size: 12px;
  font-weight: 500;
  height: 30px;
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
  .monitor .snapshot {
    flex: none;
    min-width: 40px;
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
