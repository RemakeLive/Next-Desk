<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
const { messages, invoke } = defineProps(['messages', 'invoke'])
const sample = ref(null),
  error = ref(''),
  history = ref([])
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
    history.value = [...history.value.slice(-59), next.cpu]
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
      <section class="cpu">
        <h2>CPU</h2>
        <strong>{{ sample.cpu }}%</strong>
        <p v-if="sample.gpu != null || sample.vram != null">
          GPU {{ sample.gpu == null ? '—' : sample.gpu + '%' }} · VRAM
          {{ sample.vram == null ? '—' : sample.vram + '%' }}
        </p>
        <div class="history flex items-end gap-1">
          <i
            v-for="(v, index) of history"
            :key="index"
            :style="{ height: Math.max(2, v) + '%' }"
          ></i>
        </div>
      </section>
      <section>
        <h2>{{ messages.ram }}</h2>
        <strong>{{ sample.ram }}%</strong> <meter :value="sample.ram" min="0" max="100"></meter>
        <p>{{ sample.used }} / {{ sample.total }} GiB</p>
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
      <section>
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
  padding: 12px;
  min-height: 100dvh;
  grid-template-columns: 1.3fr 1fr 1fr;
  grid-template-rows: auto 1fr 1fr;
}
header,
[role='alert'] {
  grid-column: 1/-1;
}
header {
  padding: 0 12px;
}
h1 {
  font-size: clamp(17px, 3vw, 26px);
}
section {
  display: flex;
  justify-content: center;
  flex-direction: column;
  background: #202329;
  padding: clamp(14px, 3vmin, 42px);
  min-width: 0;
  border-radius: 18px;
}
.cpu {
  grid-row: span 2;
  justify-content: flex-start;
}
strong {
  font-size: clamp(28px, 6vmin, 100px);
  color: #c0f388;
}
h2,
p,
small {
  color: #b4bdca;
}
meter {
  margin-top: 12px;
  width: 100%;
}
.history {
  height: 48vh;
  margin-top: auto;
  justify-content: end;
}
i {
  width: 1.66%;
  background: #a4b5ff;
  border-radius: 5px;
}
h2,
p {
  margin: 6px 0;
}
.network b {
  color: #c0f388;
  float: right;
  margin-left: 8px;
}
@media (max-width: 720px) {
  main {
    grid-template-columns: 1fr;
    grid-template-rows: auto minmax(150px, 1.5fr) repeat(3, minmax(105px, 1fr)) minmax(
        82px,
        0.85fr
      );
    gap: 8px;
    padding: 8px;
  }
  section {
    padding: 8px 14px;
  }
  h1 {
    margin: 5px 0;
  }
  p {
    margin: 2px 0;
    font-size: 14px;
  }
  meter {
    margin-top: 3px;
  }
  strong {
    font-size: 25px;
    line-height: 1.15;
  }
  .history {
    height: 8vh;
  }
  .cpu {
    grid-row: span 1;
  }
  h2 {
    font-size: 16px;
    margin: 4px 0;
  }
}
</style>
