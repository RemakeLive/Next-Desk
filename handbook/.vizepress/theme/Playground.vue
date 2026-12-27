<script setup>
import { ref, onMounted, computed } from 'vue'
import { copy, scenes } from './copy.mjs'
import LiveExample from './LiveExample.vue'
const props = defineProps({ lang: String })
const active = ref('board')
const t = computed(() => copy(props.lang))
onMounted(() => {
  const value = new URLSearchParams(location.search).get('scene')
  if (scenes.includes(value)) active.value = value
})
function select() {
  const url = new URL(location.href)
  url.searchParams.set('scene', active.value)
  history.replaceState(history.state, '', url)
}
</script>
<template>
  <main class="playground">
    <div class="choose">
      <h1>Next Desk</h1>
      <select v-model="active" aria-label="Demo" @change="select">
        <option v-for="s in scenes" :key="s" :value="s">{{ t.names[s] }}</option>
      </select>
    </div>
    <LiveExample full :lang="lang" :scenes="active" />
  </main>
</template>
<style>
.playground {
  max-width: 1152px;
  margin: auto;
  padding: 22px clamp(12px, 4vw, 44px);
}
.playground .choose {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.playground h1 {
  font:
    600 clamp(24px, 4vw, 38px)/1.1 'Instrument Sans',
    sans-serif;
}
.playground select {
  appearance: auto;
  font-size: 16px;
  background: var(--vp-c-bg-soft);
  padding: 10px 14px;
  border-radius: 9px;
  max-width: 55%;
}
</style>
