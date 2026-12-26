<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
const { messages, invoke } = defineProps(['messages', 'invoke'])
const sample = ref(null),
  error = ref(''),
  history = ref([])
const stats = ['cpu', 'gpu', 'ram', 'vram']
function points(key) {
  return history.value
    .map((v, i) => (60 - history.value.length + i) * 5 + ',' + (99 - v[key] * 0.98))
    .join(' ')
}
function size(bytes) {
  const i = Math.min(4, Math.floor(Math.log2(Math.max(1, bytes)) / 10))
  return (bytes / 1024 ** i).toFixed(1) + ' ' + ['B', 'KiB', 'MiB', 'GiB', 'TiB'][i]
}
let interval,
  reading = false
async function refresh() {
  if (document.hidden || reading) return
  reading = true
  try {
    const next = await invoke('monitor.read')
    sample.value = next
    history.value = [...history.value.slice(-59), next]
    error.value = ''
  } catch (e) {
    error.value = e.message
  } finally {
    reading = false
  }
}
onMounted(() => {
  refresh()
  interval = setInterval(refresh, 2000)
})
onUnmounted(() => clearInterval(interval))
</script>
<template>
  <main class="grid gap-3">
    <header class="flex items-center justify-between gap-2">
      <h1>{{ messages.title }}</h1>
      <small>{{ messages.live }}</small>
    </header>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="!sample">{{ messages.loading }}</p>
    <template v-else>
      <section
        v-for="key in stats"
        :key="key"
        class="signal"
        :class="{ missing: sample[key] == null }"
      >
        <h2>{{ key === 'ram' ? messages.ram : key.toUpperCase() }}</h2>
        <strong>{{ sample[key] == null ? '—' : sample[key] + '%' }}</strong>
        <p v-if="key === 'ram'">{{ sample.used }} / {{ sample.total }} GiB</p>
        <p v-if="sample[key] == null">{{ messages.absent }}</p>
        <template v-else>
          <svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">
            <polyline
              :points="points(key)"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              vector-effect="non-scaling-stroke"
            />
            <circle cx="295" :cy="99 - sample[key] * 0.98" r="3" fill="currentColor" />
          </svg>
          <div class="track">
            <i :style="{ transform: 'scaleX(' + sample[key] / 100 + ')' }"></i>
          </div>
        </template>
      </section>
      <section>
        <h2>{{ messages.disk }}</h2>
        <strong>{{ sample.disk ?? '–' }}%</strong>
        <template v-if="sample.disk != null">
          <meter :value="sample.disk" min="0" max="100"></meter>
          <p>{{ size(sample.free) }} {{ messages.free }} / {{ size(sample.capacity) }}</p>
        </template>
      </section>
      <section class="network">
        <h2>{{ messages.network }}</h2>
        <p>
          ↓ {{ messages.in }} <b>{{ size(sample.download) }}</b>
        </p>
        <p>
          ↑ {{ messages.out }} <b>{{ size(sample.upload) }}</b>
        </p>
      </section>
      <section class="uptime">
        <h2>{{ messages.uptime }}</h2>
        <strong
          >{{ Math.floor(sample.uptime / 3600) }} h
          {{ Math.floor((sample.uptime % 3600) / 60) }} m</strong
        >
      </section>
    </template>
  </main>
</template>
<style>
main {
  padding: var(--gap, 12px);
  min-height: 100dvh;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-template-rows: auto 1.45fr 1fr;
}
header,
[role='alert'] {
  grid-column: 1/-1;
}
header {
  padding: 4px 8px;
}
h1,
h2,
p {
  margin: 0;
}
h1 {
  font-size: clamp(16px, 3vw, 24px);
}
section {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
  background: var(--surface, #202329);
  border-radius: var(--radius, 16px);
  padding: clamp(12px, 2vw, 32px);
  min-width: 0;
}
.signal {
  justify-content: flex-start;
}
.signal svg {
  width: 100%;
  height: 12vh;
  margin-top: auto;
  color: var(--accent, #96edc9);
  background: repeating-linear-gradient(0deg, #ffffff0d 0 1px, transparent 1px 25%);
}
.track {
  height: 5px;
  overflow: hidden;
  border-radius: 6px;
  background: #0004;
}
i {
  display: block;
  height: 100%;
  background: var(--accent, #96edc9);
  transform-origin: left;
  transition: transform 0.5s ease-out;
}
strong {
  font-size: clamp(24px, 4.4vmin, 68px);
  color: var(--accent, #c0f388);
  font-variant-numeric: tabular-nums;
}
.missing strong,
h2,
p,
small {
  color: #bbc2cd;
}
.network {
  grid-column: span 2;
}
.network b {
  float: right;
  color: var(--accent, #c0f388);
}
h2,
p {
  font-size: clamp(14px, 1.5vw, 20px);
}
meter {
  width: 100%;
  accent-color: var(--accent, #c0f388);
}
@media (max-width: 760px) {
  main {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: auto 1fr 1fr auto auto auto;
    padding: 8px;
    gap: 8px;
  }
  section {
    padding: 12px;
    gap: 4px;
  }
  section:not(.signal) {
    grid-column: span 2;
  }
  .signal svg {
    height: 6vh;
  }
  h1 {
    font-size: 16px;
  }
  p {
    font-size: 13px;
  }
  .uptime {
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
  }
}
</style>
