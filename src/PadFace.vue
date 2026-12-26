<script setup lang="ts">
import { computed } from 'vue'
import {
  Palette,
  Settings,
  HardDrive,
  ArrowDownToLine,
  ArrowUpFromLine,
  Cpu,
  MemoryStick,
  Video,
  Activity,
  Folder,
  ArrowLeft,
  RefreshCw,
  SquareDashed,
  Clock,
  Music,
  Mic,
  VolumeX,
  Volume1,
  Volume2,
  SkipBack,
  Play,
  SkipForward,
  Maximize,
  Timer,
  Hash,
  Link,
  Copy,
} from '@lucide/vue'
import { readout, type Pad } from './deck.ts'
const props = defineProps<{ pad: Pad; now: number; value?: number }>()
const icons = {
  color: Palette,
  settings: Settings,
  disk: HardDrive,
  upload: ArrowUpFromLine,
  download: ArrowDownToLine,
  cpu: Cpu,
  ram: MemoryStick,
  page: Folder,
  back: ArrowLeft,
  reload: RefreshCw,
  blank: SquareDashed,
  clock: Clock,
  plugin: Music,
  mic: Mic,
  mute: VolumeX,
  down: Volume1,
  up: Volume2,
  previous: SkipBack,
  play: Play,
  next: SkipForward,
  fullscreen: Maximize,
  timer: Timer,
  counter: Hash,
  link: Link,
  copy: Copy,
}
const youtube = computed(
  () =>
    props.pad.action === 'link' &&
    URL.canParse(props.pad.value) &&
    new URL(props.pad.value).hostname === 'www.youtube.com',
)
const output = computed(() => readout(props.pad, props.value, props.now))
</script>
<template>
  <span class="symbol inline-flex items-center justify-center gap-2" :class="{ numeric: output }">
    <span v-if="pad.symbol" class="glyph">{{ pad.symbol }}</span>
    <svg v-else-if="youtube" viewBox="0 0 40 40" aria-hidden="true" width="40" height="40">
      <path
        fill="currentColor"
        fill-rule="evenodd"
        d="M20 7C5 7 2 7 2 20s3 13 18 13 18 0 18-13S35 7 20 7ZM16 14v12l10-6Z"
      />
    </svg>
    <component
      v-else
      :is="
        pad.action === 'plugin' && pad.value.startsWith('obs.')
          ? Video
          : pad.action === 'plugin' && pad.value === 'monitor'
            ? Activity
            : icons[pad.action]
      "
      :size="output ? 24 : 36"
      :stroke-width="1.8"
      :fill="['play', 'previous', 'next'].includes(pad.action) ? 'currentColor' : 'none'"
      aria-hidden="true"
    />
    <span v-if="output">{{ output }}</span>
  </span>
  <span class="caption">{{ pad.label }}</span>
</template>
