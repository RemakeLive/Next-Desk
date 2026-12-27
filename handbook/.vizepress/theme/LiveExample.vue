<script setup>
import { withBase } from '@remakelive/vizepress'
import { computed, ref } from 'vue'
import { copy } from './copy.mjs'
import { prefix } from '../../languages.mjs'
const props = defineProps({ lang: String, scenes: String, full: Boolean, hero: Boolean })
const t = computed(() => copy(props.lang))
const options = computed(() => props.scenes.split(','))
const index = ref(0),
  version = ref(0)
const active = computed(() => options.value[index.value] || options.value[0])
const routes = {
  media: 'folder=media-controls',
  mixer: 'folder=media-controls&screen=media-mixer',
  sonora: 'screen=sonora',
  serein: 'screen=serein',
  monitor: 'screen=monitor',
}
const src = computed(
  () =>
    withBase('/live/index.html') +
    '?lang=' +
    props.lang +
    '&scene=' +
    active.value +
    (routes[active.value] ? '#' + routes[active.value] : ''),
)
</script>
<template>
  <div class="live" :class="{ full, hero }">
    <div v-if="!hero" class="live-tools">
      <b v-if="options.length === 1 && !full">{{ t.names[active] }}</b>
      <template v-else-if="options.length > 1"
        ><button
          v-for="(name, i) in options"
          :key="name"
          :aria-pressed="i === index"
          @click="index = i"
        >
          {{ t.names[name] }}
        </button></template
      >
      <button class="reset" @click="version++">{{ t.reset }}</button>
      <a v-if="!full" :href="withBase('/' + prefix(lang) + 'demo.html?scene=' + active)">{{
        t.open
      }}</a>
    </div>
    <iframe
      :key="src + version"
      :loading="hero || full ? 'eager' : 'lazy'"
      :title="'Next Desk · ' + t.names[active]"
      :src="src"
      allow="microphone 'none'; camera 'none'"
      referrerpolicy="no-referrer"
    ></iframe>
    <div class="live-note">
      {{ t.note }}<button v-if="hero" @click="version++">{{ t.reset }}</button>
    </div>
  </div>
</template>
<style>
.live {
  margin: 22px 0 36px;
  min-width: 0;
  width: 100%;
  font:
    500 14px/1.5 'Instrument Sans',
    system-ui,
    sans-serif;
}
.live iframe {
  display: block;
  width: 100%;
  height: clamp(420px, 67svh, 595px);
  border-radius: 18px;
  background: #101115;
  border: 1px solid #ffffff23;
  color-scheme: dark;
}
.live-tools,
.live-note {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  align-items: center;
}
.live-tools {
  margin-bottom: 6px;
}
.live-tools button,
.live-note button,
.live-tools a {
  min-height: 35px;
  color: var(--vp-c-brand-1);
  display: inline-flex;
  align-items: center;
  font-weight: 600;
  cursor: pointer;
}
.live-tools .reset,
.live-note button {
  margin-left: auto;
}
.live-tools button[aria-pressed='true'] {
  color: var(--vp-c-text-1);
  box-shadow: inset 0 -2px var(--vp-c-brand-1);
}
.live-note {
  font-size: 13px;
  color: var(--vp-c-text-2);
  padding-top: 7px;
}
.live.hero {
  margin: 0;
}
.live.hero iframe {
  height: clamp(368px, 34vw, 500px);
  box-shadow: 0 22px 70px #0003;
}
.live.full {
  margin: 0;
}
.live.full iframe {
  height: max(448px, calc(100svh - 230px));
}
@media (max-width: 600px) {
  .live.hero iframe {
    height: 408px;
  }
  .live-tools {
    gap: 4px 9px;
  }
  .live-note {
    font-size: 12px;
  }
  .live-tools button,
  .live-tools a,
  .live-note button {
    min-height: 40px;
  }
}
</style>
