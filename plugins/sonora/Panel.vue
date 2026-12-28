<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
const props = defineProps(['messages', 'invoke', 'config', 'dictation'])
const t = props.messages
const filters = ['all', 'song', 'album', 'artist', 'playlist']
const field = ref()
const query = ref(props.config?.text ?? ''),
  kind = ref(props.config?.kind ?? 'all'),
  queue = ref(null),
  hits = ref([]),
  queueQuery = ref(''),
  limits = ref({})
const searching = ref(false),
  busy = ref(false),
  status = ref(t.loading),
  error = ref(''),
  searchError = ref('')
const searchMode = computed(() => Boolean(query.value.trim()))
const homeMode = ref(false)
const shelves = ref([])
const homeLoading = ref(false)
const homeError = ref('')
const groups = computed(() =>
  searchMode.value ? [{ title: t.results, items: hits.value }] : shelves.value,
)
function showQueue() {
  query.value = ''
  homeMode.value = false
}
async function loadHome() {
  if (homeLoading.value) return
  query.value = ''
  homeMode.value = true
  homeLoading.value = true
  homeError.value = ''
  shelves.value = []
  limits.value = {}
  try {
    shelves.value = await props.invoke('sonora.home', {})
  } catch (e) {
    homeError.value =
      e.message === 'Esta versión de Sonora no ofrece Inicio.' ? t.homeUnsupported : explain(e)
  } finally {
    homeLoading.value = false
  }
}
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
const upcoming = computed(() =>
  (queue.value?.upcoming ?? [])
    .map((item, i) => ({ ...item, position: i + 1 }))
    .filter((item) =>
      norm(queueQuery.value)
        .split(/\s+/)
        .every((word) => norm(item.title + ' ' + item.artist).includes(word)),
    ),
)
const seconds = (n) => (n == null ? '' : Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'))
const explain = (e) => (e.message.includes('disponible') ? t.offline : e.message)
let version = 0,
  delay,
  poll,
  notice,
  generation = 0,
  disposed = false,
  failures = 0
const reading = ref(false)
const paused = computed(() => queue.value?.state === 'paused')
const transport = computed(() =>
  queue.value?.state
    ? ['previous', paused.value || queue.value.state === 'idle' ? 'play' : 'pause', 'next']
    : ['previous', 'play', 'pause', 'next'],
)
const elapsed = ref(0)
let tick,
  received = 0
function updatePosition() {
  const q = queue.value
  if (q?.position == null) return
  const extra = q.state === 'playing' && !offline.value ? (performance.now() - received) / 1000 : 0
  elapsed.value = Math.min(q.current?.duration || Infinity, q.position + Math.floor(extra))
}
const offline = ref('')
function schedule(ms) {
  clearTimeout(poll)
  if (!disposed && !document.hidden) poll = setTimeout(readQueue, ms)
}
async function readQueue() {
  if (disposed || reading.value || busy.value || document.hidden) return
  clearTimeout(poll)
  const id = ++generation
  reading.value = true
  try {
    const result = await props.invoke('sonora.queue')
    if (id !== generation) return
    queue.value = result
    received = performance.now()
    offline.value = ''
    failures = 0
    updatePosition()
  } catch (e) {
    if (id !== generation) return
    offline.value = explain(e)
    failures++
  } finally {
    if (id === generation) {
      reading.value = false
      if (status.value === t.loading) status.value = ''
      schedule(failures ? Math.min(15000, 1500 * 2 ** Math.min(failures - 1, 4)) : 2000)
    }
  }
}
function resume() {
  if (document.hidden) {
    clearTimeout(poll)
    return
  }
  readQueue()
}
async function send(command, hit) {
  if (busy.value) return
  // A snapshot started before a transport change must never overwrite its result.
  generation++
  reading.value = false
  clearTimeout(poll)
  clearTimeout(notice)
  busy.value = true
  error.value = ''
  status.value = ''
  try {
    await props.invoke('sonora.' + command, hit ? { ticket: hit.ticket } : {})
    if (disposed) return
    const message = command === 'play-hit' ? t.playing : command === 'next-hit' ? t.after : t.added
    if (hit) status.value = message + ' · ' + hit.title
    notice = setTimeout(() => {
      status.value = ''
    }, 3200)
  } catch (e) {
    error.value = explain(e)
  } finally {
    busy.value = false
    schedule(180)
  }
}
function clearSearch(event) {
  if (!query.value) return
  event.stopPropagation()
  query.value = ''
}
function find(now = false) {
  clearTimeout(delay)
  const id = ++version
  const text = query.value.trim()
  limits.value = {}
  hits.value = []
  searchError.value = ''
  searching.value = false
  if (text.length < 2) return
  const args = { text }
  if (kind.value !== 'all') args.filter = kind.value
  searching.value = true
  delay = setTimeout(
    async () => {
      try {
        const result = await props.invoke('sonora.search', args)
        if (id === version)
          hits.value = result.filter((hit) => !args.filter || hit.kind === args.filter)
      } catch (e) {
        if (id === version) searchError.value = explain(e)
      } finally {
        if (id === version) searching.value = false
      }
    },
    now ? 0 : 330,
  )
}
watch([query, kind], () => find())
watch(
  () => props.dictation?.value,
  (value) => {
    if (value?.focus) {
      field.value?.focus()
      return
    }
    if (!value?.text) return
    if (query.value === value.text) find(true)
    else query.value = value.text
  },
)
onMounted(() => {
  if (query.value) find(true)
  readQueue()
  tick = setInterval(updatePosition, 500)
  document.addEventListener('visibilitychange', resume)
  window.addEventListener('online', resume)
})
onUnmounted(() => {
  disposed = true
  version++
  generation++
  clearInterval(tick)
  clearTimeout(poll)
  clearTimeout(delay)
  clearTimeout(notice)
  document.removeEventListener('visibilitychange', resume)
  window.removeEventListener('online', resume)
})
</script>
<template>
  <main class="grid gap-4">
    <section class="player flex flex-col gap-4">
      <div class="flex items-center gap-3">
        <b class="logo">♫</b>
        <h1>Sonora</h1>
      </div>
      <div class="record flex flex-col items-center justify-center gap-3">
        <div class="disc" :class="{ live: queue?.current && !paused && !offline }">
          <span>♪</span>
        </div>
        <small>{{
          offline
            ? t.disconnected
            : paused
              ? t.paused
              : queue?.state === 'loading'
                ? t.loading
                : t.now
        }}</small>
        <h2 aria-live="polite">{{ queue?.current?.title || t.ready }}</h2>
        <span v-if="queue?.current">{{ queue.current.artist }}</span>
      </div>
      <div v-if="queue?.position != null && queue.current?.duration" class="timeline">
        <span>{{ seconds(elapsed) }}</span>
        <progress
          :value="elapsed"
          :max="queue.current.duration"
          :aria-label="queue.current.title"
        ></progress>
        <span>{{ seconds(queue.current.duration) }}</span>
      </div>
      <div class="transport flex items-center justify-center gap-3">
        <button
          v-for="key in transport"
          :key="key"
          :aria-label="t['sonora.' + key]"
          :title="t['sonora.' + key]"
          :disabled="busy"
          @click="send(key)"
        >
          {{ { previous: '⏮', play: '▶', pause: 'Ⅱ', next: '⏭' }[key] }}
        </button>
      </div>
    </section>

    <section class="details flex flex-col gap-3">
      <form class="flex gap-2" @submit.prevent="find(true)">
        <input
          ref="field"
          v-model="query"
          :aria-label="t.search"
          :placeholder="t.search"
          maxlength="300"
          @keydown.esc="clearSearch"
        />
        <button v-if="query" type="button" :aria-label="t.clear" @click="query = ''">×</button>
        <select class="filter-kind" v-model="kind" :aria-label="t.kind">
          <option v-for="key in filters" :key="key" :value="key">{{ t[key] }}</option>
        </select>
        <button
          type="submit"
          class="primary"
          :aria-label="t['sonora.search']"
          :disabled="query.trim().length < 2"
        >
          <span>{{ t['sonora.search'] }}</span>
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <circle cx="10" cy="10" r="7" />
            <path d="m15 15 6 6" />
          </svg>
        </button>
      </form>
      <div class="types flex gap-2" :aria-label="t.kind">
        <button v-for="key in filters" :key="key" :aria-pressed="key === kind" @click="kind = key">
          {{ t[key] }}
        </button>
      </div>
      <p role="status">{{ status }}</p>
      <p v-if="offline" class="error" role="alert">
        {{ offline }} <button :disabled="reading" @click="readQueue">{{ t.retry }}</button>
      </p>
      <p v-if="error" class="error" role="alert">
        {{ error }} <button @click="error = ''">×</button>
      </p>
      <div class="types views flex gap-2">
        <button :aria-pressed="!searchMode && !homeMode" @click="showQueue">
          {{ t.queue }} · {{ queue?.upcoming.length || 0 }}
        </button>
        <button :aria-pressed="!searchMode && homeMode" :disabled="homeLoading" @click="loadHome">
          {{ t['sonora.home'] }} ↻
        </button>
      </div>
      <template v-if="searchMode || homeMode">
        <template v-if="searchMode">
          <p v-if="query.trim().length < 2">{{ t.short }}</p>
          <p v-else-if="searching" aria-live="polite">{{ t.searching }}</p>
          <p v-else-if="searchError" class="error" role="alert">
            {{ searchError }} <button @click="find(true)">{{ t.retry }}</button>
          </p>
          <p v-else-if="!hits.length">{{ t.nothing }}</p>
        </template>
        <p v-else-if="homeLoading" aria-live="polite">{{ t.loading }}</p>
        <p v-else-if="homeError" class="error" role="alert">{{ homeError }}</p>
        <p v-else-if="!shelves.length">{{ t.homeEmpty }}</p>
        <template v-for="(group, index) in groups" :key="index">
          <h2 v-if="group.items.length">{{ group.title }} · {{ group.items.length }}</h2>
          <ol v-if="group.items.length" class="results">
            <li v-for="(hit, i) in group.items.slice(0, limits[index] || 8)" :key="hit.ticket || i">
              <div class="result">
                <small>{{ t[hit.kind] }} {{ seconds(hit.duration) }}</small>
                <strong>{{ hit.title }}</strong>
                <span>{{ hit.artist }}</span>
              </div>
              <div v-if="hit.ticket" class="choices flex gap-2">
                <button
                  v-for="(symbol, op) in { 'play-hit': '▶', 'next-hit': '↳', 'add-hit': '＋' }"
                  :key="op"
                  :title="t['sonora.' + op]"
                  :aria-label="t['sonora.' + op] + ' · ' + hit.title + ' · ' + hit.artist"
                  :disabled="busy"
                  @click="send(op, hit)"
                >
                  {{ symbol }}
                </button>
              </div>
              <span v-else>{{ t.unavailable }}</span>
            </li>
            <li v-if="group.items.length > (limits[index] || 8)">
              <button @click="limits[index] = (limits[index] || 8) + 8">
                {{ t.more }} · {{ group.items.length - (limits[index] || 8) }}
              </button>
            </li>
          </ol>
        </template>
      </template>
      <template v-else>
        <div class="queue flex items-center justify-between gap-2">
          <h2>{{ t.queue }} · {{ queue?.upcoming.length || 0 }}</h2>
          <button :disabled="busy || reading" :aria-label="t['sonora.queue']" @click="readQueue">
            ↻
          </button>
        </div>
        <input
          v-if="queue?.upcoming.length"
          class="queue-search"
          v-model="queueQuery"
          :placeholder="t.queueSearch"
          :aria-label="t.queueSearch"
          maxlength="200"
        />
        <ol>
          <li v-for="song in upcoming" :key="song.position" class="flex items-center gap-3">
            <small>{{ song.position }}</small>
            <div class="result">
              <strong>{{ song.title }}</strong
              ><span>{{ song.artist }}</span>
            </div>
            <span>{{ seconds(song.duration) }}</span>
          </li>
        </ol>
        <p v-if="queue && !upcoming.length">{{ queue.upcoming.length ? t.noQueue : t.empty }}</p>
      </template>
    </section>
  </main>
</template>
<style>
main {
  grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
  padding: 10px;
  min-height: 100dvh;
}
h1,
h2,
p,
ol {
  margin: 0;
  padding: 0;
}
h1 {
  font-size: 24px;
}
h2 {
  font-size: clamp(18px, 2.3vw, 34px);
  line-height: 1.13;
  overflow-wrap: anywhere;
}
section {
  background: #1b1d22;
  border: 1px solid #35383e;
  border-radius: 20px;
  padding: clamp(16px, 3vmin, 38px);
  min-width: 0;
}
.player {
  background: radial-gradient(circle at 48% 39%, #363d55, #1e2028 68%);
}
.logo,
.primary,
.transport button:nth-child(2) {
  background: var(--accent, #c0f388);
  color: #19210f;
}
.logo {
  padding: 6px 10px;
  border-radius: 10px;
}
.record {
  text-align: center;
  flex: 1;
  overflow-wrap: anywhere;
}
.disc {
  height: 30vmin;
  aspect-ratio: 1;
  border-radius: 50%;
  background: repeating-radial-gradient(circle, #171922, #171922 3px, #272938 4px);
  box-shadow: 0 8px 50px #090a0d66;
  display: grid;
  place-items: center;
}
.disc span {
  background: #a4b5ff;
  border-radius: 50%;
  width: 36%;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  color: #12141a;
  font-size: 5vmin;
}
.live span {
  background: var(--accent, #c0f388);
}
small {
  color: var(--accent, #c0f388);
  text-transform: uppercase;
  letter-spacing: 0.1em;
}
input,
button,
select {
  border-radius: 12px;
  background: #30333c;
  border: 1px solid #494e58;
  min-height: 48px;
  padding: 8px 13px;
}
input {
  min-width: 0;
  flex: 1;
  background: #131418;
}
button {
  font-weight: 600;
}
button:disabled {
  opacity: 0.5;
}
button:hover {
  border-color: var(--accent, #c0f388);
}
.transport button {
  border-radius: 50%;
  width: clamp(48px, 8vmin, 76px);
  aspect-ratio: 1;
  font-size: 21px;
  padding: 0;
}
.queue {
  border-top: 1px solid #373940;
  padding-top: 16px;
}
.queue h2 {
  font-size: 21px;
}
.queue button {
  font-size: 15px;
}
p,
li {
  color: #b7bdc8;
}
.error {
  color: #ffab98;
}
p:empty {
  display: none;
}
ol {
  overflow: auto;
  min-height: 0;
}
li {
  border-bottom: 1px solid #343840;
  padding: 14px 2px;
  overflow-wrap: anywhere;
}
strong {
  color: white;
}
@media (max-width: 780px) {
  main {
    grid-template-columns: 1fr;
    min-height: auto;
  }
  .disc {
    height: 18vmin;
  }
  .actions {
    font-size: 14px;
  }
  .record {
    gap: 6px;
  }
}

.details {
  max-height: calc(100dvh - 20px);
  overflow: auto;
}
.queue-search {
  flex: none;
  min-height: 40px;
}
.types {
  overflow: auto;
  flex: none;
  padding: 2px;
}
.types button,
.queue button {
  min-height: 37px;
  font-size: 14px;
  padding: 6px 12px;
}
.types button[aria-pressed='true'] {
  border-color: var(--accent, #c0f388);
  color: var(--accent, #c0f388);
  background: #293529;
}
.result {
  display: grid;
  flex: 1;
  min-width: 0;
  gap: 3px;
}
.result small {
  font-size: 11px;
}
.result span {
  font-size: 14px;
}
.results li {
  display: flex;
  align-items: center;
  gap: 8px;
}
.choices button {
  padding: 0;
  min-height: 40px;
  width: 40px;
  border-radius: 50%;
  font-size: 18px;
}
.choices button:first-child {
  background: var(--accent, #c0f388);
  color: #19210f;
}
.queue button {
  color: var(--accent, #c0f388);
}
@media (max-width: 780px) {
  main {
    padding: 6px;
    gap: 8px;
  }
  section {
    padding: 12px;
  }
  .details {
    max-height: none;
  }
  .player {
    gap: 8px;
  }
  .player h1 {
    font-size: 18px;
  }
  .record {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 4px;
    text-align: left;
  }
  .record .disc {
    grid-row: span 3;
    margin-right: 12px;
    height: 70px;
  }
  .transport button {
    min-height: 42px;
    width: 42px;
  }
  .choices {
    gap: 4px;
  }
  .choices button {
    width: 36px;
    min-height: 36px;
  }
  .details input {
    font-size: 16px;
  }
  .results li {
    flex-wrap: wrap;
  }
  .result {
    min-width: 120px;
  }
}
.filter-kind,
.primary svg {
  display: none;
}
.timeline {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: #c9ced8;
}
.timeline progress {
  flex: 1;
  min-width: 0;
  accent-color: var(--accent, #c0f388);
  height: 6px;
  border: 0;
  border-radius: 4px;
  overflow: hidden;
}
.timeline progress::-webkit-progress-bar {
  background: #ffffff20;
}
.timeline progress::-webkit-progress-value {
  background: var(--accent, #c0f388);
  transition: width 0.3s linear;
}
.transport button {
  transition:
    transform 0.14s,
    background 0.16s;
}
.transport button:active {
  transform: scale(0.92);
}
.details li {
  padding: 10px 2px;
}
.result strong,
.result span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.details ol {
  scrollbar-width: thin;
  scrollbar-color: #555964 transparent;
}
.details li small {
  font-variant-numeric: tabular-nums;
}
@media (max-width: 780px) {
  main {
    grid-template-columns: minmax(0, 1fr);
  }
  .details form {
    gap: 5px;
  }
  .details form button {
    padding: 6px 9px;
  }
  .details .types:not(.views),
  .details .primary span,
  .player > div:first-child {
    display: none;
  }
  .details .filter-kind {
    display: block;
    max-width: 29%;
    padding: 4px;
    font-size: 14px;
  }
  .details .primary svg {
    display: block;
  }
  .details .primary {
    display: grid;
    place-items: center;
    min-width: 42px;
  }
  main.grid {
    height: 100dvh;
    grid-template-rows: auto minmax(0, 1fr);
    gap: 8px;
  }
  .player.flex,
  .details.flex {
    gap: 8px;
  }
  .details {
    min-height: 0;
  }
  .details ol {
    flex: 1 0 85px;
  }
  .details > :not(ol) {
    flex-shrink: 0;
  }
  .queue {
    padding-top: 8px;
  }
  .queue h2 {
    font-size: 17px;
  }
  .record h2,
  .record > span {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    min-width: 0;
  }
  .record {
    grid-template-columns: auto minmax(0, 1fr);
  }
  .record.flex {
    display: grid;
    gap: 4px;
  }
  .details .results .result {
    min-width: min(100%, 112px);
  }
  .details .results .choices {
    margin-left: auto;
  }
  .details input {
    min-height: 44px;
  }
}
@media (max-height: 460px) {
  .player > div:first-child,
  .record .disc {
    display: none;
  }
  .player.flex {
    padding: 8px;
    gap: 5px;
  }
  .record.flex {
    display: flex;
    gap: 3px;
  }
  .player .record small {
    display: none;
  }
  .transport button {
    min-height: 38px;
    width: 38px;
  }
  .details {
    padding: 8px;
  }
  .details.flex {
    gap: 6px;
  }
  .details ol {
    min-height: 90px;
  }
}
</style>
