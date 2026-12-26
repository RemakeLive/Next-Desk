<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
const { messages: t, invoke } = defineProps(['messages', 'invoke'])
const status = ref(null),
  busy = ref(false),
  note = ref(''),
  error = ref('')
let timer,
  request = 0
async function refresh() {
  if (document.hidden || busy.value) return
  const id = ++request
  try {
    const value = await invoke('serein.status')
    if (id === request) status.value = value
  } catch (e) {
    if (id === request) error.value = e.message
  }
}
async function send(op) {
  if (busy.value) return
  request++
  busy.value = true
  note.value = ''
  error.value = ''
  try {
    await invoke('serein.' + op)
    note.value = t['serein.' + op] + ' · ' + t.done
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
    setTimeout(refresh, 300)
  }
}
onMounted(() => {
  refresh()
  timer = setInterval(refresh, 4000)
})
onUnmounted(() => {
  clearInterval(timer)
  request++
})
</script>
<template>
  <main class="grid gap-3">
    <div class="line flex items-center justify-between gap-3">
      <h1>Serein</h1>
      <span :class="{ live: status?.online }">{{
        !status ? t.loading : status.online ? (status.call ? t.connected : t.available) : t.offline
      }}</span>
      <button :disabled="busy" @click="refresh">{{ t.refresh }}</button>
    </div>
    <section v-if="status?.online" class="voice grid gap-3">
      <button :disabled="busy || status.deaf" :class="{ muted: status.muted }" @click="send('mic')">
        <svg viewBox="0 0 24 24">
          <rect x="9" y="2" width="6" height="13" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v4M9 22h6" />
          <path v-if="status.muted" d="M3 3l18 18" />
        </svg>
        {{ t['serein.mic'] }}<strong>{{ status.muted ? t.muted : t.active }}</strong>
      </button>
      <button :disabled="busy" :class="{ muted: status.deaf }" @click="send('deafen')">
        <svg viewBox="0 0 24 24">
          <path d="M3 16v-4a9 9 0 0 1 18 0v4" />
          <rect x="3" y="13" width="5" height="8" rx="2" />
          <rect x="16" y="13" width="5" height="8" rx="2" />
          <path v-if="status.deaf" d="M3 3l18 18" />
        </svg>
        {{ t['serein.deafen'] }}<strong>{{ status.deaf ? t.deaf : t.listening }}</strong>
      </button>
      <button class="show" :disabled="busy" @click="send('show')">{{ t['serein.show'] }}</button>
    </section>
    <section v-else class="empty">
      {{ !status ? t.loading : status.supported ? t.hint : t.platform }}
    </section>
    <div class="line flex items-center justify-between gap-3">
      <h2>{{ t.system }}</h2>
      <small role="status">{{ error || note }}</small>
    </div>
    <section class="device grid gap-3">
      <button v-for="op of ['down', 'mute', 'up']" :key="op" :disabled="busy" @click="send(op)">
        <svg viewBox="0 0 24 24">
          <path d="M11 4L5 9H2v6h3l6 5zM15 12h7" v-if="op !== 'mute'" />
          <path v-if="op === 'up'" d="M18.5 8.5v7" />
          <path v-if="op === 'mute'" d="M11 4L5 9H2v6h3l6 5zM16 9l6 6m0-6l-6 6" />
        </svg>
        {{ t['serein.' + op] }}
      </button>
    </section>
  </main>
</template>
<style>
main {
  min-height: 100dvh;
  box-sizing: border-box;
  padding: 12px;
  grid-template-rows: auto 2fr auto 1fr;
  color: #f1f4fa;
  background: #101113;
}
h1,
h2 {
  margin: 0;
  font-size: clamp(16px, 3vmin, 26px);
}
.line {
  flex-wrap: wrap;
  padding: 0 4px;
}
.line span,
small,
.empty {
  color: #c2c6d3;
}
.line .live,
strong {
  color: #96edc9;
}
.voice {
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr auto;
}
.device {
  grid-template-columns: repeat(3, 1fr);
}
button,
.empty {
  border: 1px solid #ffffff12;
  border-radius: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: center;
  justify-content: center;
  padding: 12px 5px;
  background: #262830;
  color: inherit;
  text-align: center;
  font-size: clamp(14px, 2.5vmin, 25px);
}
button {
  cursor: pointer;
}
button:active {
  background: #333743;
}
button:disabled {
  opacity: 0.55;
  cursor: default;
}
.line button,
.show {
  font-size: 14px;
  padding: 10px 14px;
}
.show {
  grid-column: 1/-1;
}
.empty {
  padding: 18px;
  line-height: 1.45;
  color: #c4c9d1;
}
svg {
  width: clamp(26px, 6vmin, 62px);
  fill: none;
  stroke: #96edc9;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.muted svg {
  stroke: #ffab98;
}
.muted strong {
  color: #ffab98;
}
.device svg {
  stroke: #fbd384;
}
</style>
