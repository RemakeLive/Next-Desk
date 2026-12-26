<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
const { messages: t, invoke } = defineProps(['messages', 'invoke'])
const rows = ref(null),
  query = ref(''),
  error = ref(''),
  busy = ref(false),
  editing = ref('')
const visible = computed(() =>
  (rows.value ?? []).filter((r) =>
    (r.name + ' ' + r.id).toLowerCase().includes(query.value.trim().toLowerCase()),
  ),
)
let timer,
  seq = 0
async function request(op = 'list', args = {}) {
  const read = op === 'list'
  if (busy.value || (read && (document.hidden || editing.value))) return
  const id = ++seq
  if (!read) busy.value = true
  try {
    const next = await invoke('mixer.' + op, args)
    if (id === seq && !editing.value) {
      rows.value = next
      if (!read) error.value = ''
    }
  } catch (e) {
    if (id === seq) error.value = e.message
  } finally {
    if (!read) busy.value = false
  }
}
function refresh() {
  error.value = ''
  request()
}
function preview(row, event) {
  editing.value = row.id
  row.level = Number(event.target.value)
}
function commit(app, event) {
  editing.value = ''
  request('set', { app, level: Number(event.target.value) })
}
onMounted(() => {
  request()
  timer = setInterval(() => request(), 2500)
})
onUnmounted(() => clearInterval(timer))
</script>
<template>
  <main class="grid gap-3">
    <header class="flex items-center gap-2">
      <h1>{{ t.title }}</h1>
      <button @click="refresh" :disabled="busy">
        {{ t.refresh }}
      </button>
    </header>
    <input type="search" v-model="query" :placeholder="t.search" :aria-label="t.search" />
    <p role="alert" v-if="error">{{ error }}</p>
    <p v-if="!visible.length && !error">{{ !rows ? t.loading : rows.length ? t.none : t.empty }}</p>
    <div class="sessions grid gap-3">
      <section v-for="r in visible" :key="r.id" class="grid gap-2" :class="{ muted: r.muted }">
        <div class="flex items-center gap-2">
          <b :title="r.id">{{ r.name }}</b
          ><output>{{ r.level }}%</output>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          :aria-label="r.name"
          :disabled="busy"
          :value="r.level"
          @input="preview(r, $event)"
          @change="commit(r.id, $event)"
          @blur="editing = ''"
          @pointercancel="editing = ''"
        />
        <div class="flex gap-2">
          <button :disabled="busy" @click="request('down', { app: r.id, level: 5 })">−5</button>
          <button :disabled="busy" :aria-pressed="r.muted" @click="request('mute', { app: r.id })">
            {{ r.muted ? t.resume : t.mute }}
          </button>
          <button :disabled="busy" @click="request('up', { app: r.id, level: 5 })">+5</button>
        </div>
      </section>
    </div>
  </main>
</template>
<style>
main {
  padding: clamp(10px, 2vw, 24px);
  align-content: start;
}
h1 {
  font-size: clamp(18px, 3vw, 27px);
  margin: 0;
}
header button,
output {
  margin-left: auto;
}
.sessions {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 310px), 1fr));
}
section {
  background: var(--surface, #202329);
  padding: 16px;
  border-radius: var(--radius, 16px);
  min-width: 0;
}
input,
button {
  font: inherit;
  border: 1px solid #ffffff18;
  border-radius: 10px;
  min-height: 42px;
  color: inherit;
  background: #ffffff09;
  padding: 0 12px;
  min-width: 0;
}
input[type='range'] {
  width: 100%;
  margin: 0;
  padding: 0;
  accent-color: var(--accent, #96edc9);
}
button {
  cursor: pointer;
  transition: background 0.14s;
}
button:hover {
  background: #ffffff18;
}
button:active {
  transform: scale(0.97);
}
button[aria-pressed] {
  flex: 1;
}
.muted button[aria-pressed='true'] {
  background: #7d313a;
}
b {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
output {
  color: var(--accent, #96edc9);
  font-variant-numeric: tabular-nums;
}
</style>
