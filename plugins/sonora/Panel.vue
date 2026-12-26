<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
const props = defineProps(['messages', 'invoke', 'config'])
const t = props.messages
const query = ref(props.config?.text ?? ''),
  kind = ref(props.config?.kind ?? 'all'),
  queue = ref(null),
  hits = ref([]),
  queueQuery = ref(''),
  limit = ref(8)
const searching = ref(false),
  busy = ref(false),
  status = ref(t.loading),
  error = ref(''),
  searchError = ref('')
const searchMode = computed(() => Boolean(query.value.trim()))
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
  poll,
  delay,
  refresh,
  reading = false
async function readQueue() {
  if (reading || busy.value) return
  reading = true
  try {
    queue.value = await props.invoke('sonora.queue')
    error.value = ''
    if (status.value === t.loading) status.value = ''
  } catch (e) {
    error.value = explain(e)
    status.value = ''
  } finally {
    reading = false
  }
}
async function send(command, hit) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  status.value = ''
  try {
    await props.invoke('sonora.' + command, hit ? { ticket: hit.ticket } : {})
    const message = command === 'play-hit' ? t.playing : command === 'next-hit' ? t.after : t.added
    status.value = hit ? message + ' · ' + hit.title : t.ok
    clearTimeout(refresh)
    refresh = setTimeout(readQueue, 450)
  } catch (e) {
    error.value = explain(e)
  } finally {
    busy.value = false
  }
}
function find(now = false) {
  clearTimeout(delay)
  const id = ++version
  const text = query.value.trim()
  limit.value = 8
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
onMounted(() => {
  if (query.value) find(true)
  readQueue()
  poll = setInterval(() => {
    if (!document.hidden && !error.value && !searching.value) readQueue()
  }, 5000)
})
onUnmounted(() => {
  version++
  clearInterval(poll)
  clearTimeout(delay)
  clearTimeout(refresh)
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
        <div class="disc" :class="{ live: queue?.current }"><span>♪</span></div>
        <small>{{ t.now }}</small>
        <h2>{{ queue?.current?.title || t.ready }}</h2>
        <span v-if="queue?.current">{{ queue.current.artist }}</span>
      </div>
      <div class="transport flex items-center justify-center gap-3">
        <button
          v-for="(icon, key) in { previous: '⏮', play: '▶', pause: 'Ⅱ', next: '⏭' }"
          :key="key"
          :aria-label="t['sonora.' + key]"
          :title="t['sonora.' + key]"
          :disabled="busy"
          @click="send(key)"
        >
          {{ icon }}
        </button>
      </div>
    </section>

    <section class="details flex flex-col gap-3">
      <form class="flex gap-2" @submit.prevent="find(true)">
        <input
          v-model="query"
          :aria-label="t.search"
          :placeholder="t.hint"
          maxlength="300"
          @keydown.esc.stop="query = ''"
        />
        <button v-if="query" type="button" :aria-label="t.clear" @click="query = ''">×</button>
        <button type="submit" class="primary" :disabled="query.trim().length < 2">
          {{ t['sonora.search'] }}
        </button>
      </form>
      <div class="types flex gap-2" :aria-label="t.kind">
        <button
          v-for="key in ['all', 'song', 'album', 'artist', 'playlist']"
          :key="key"
          :aria-pressed="key === kind"
          @click="kind = key"
        >
          {{ t[key] }}
        </button>
      </div>
      <p role="status">{{ status }}</p>
      <p v-if="error" class="error" role="alert">
        {{ error }} <button @click="readQueue">{{ t.retry }}</button>
      </p>
      <template v-if="searchMode">
        <div class="queue flex items-center justify-between gap-2">
          <h2>{{ t.results }} · {{ hits.length }}</h2>
          <button @click="query = ''">{{ t.queue }} · {{ queue?.upcoming.length || 0 }}</button>
        </div>
        <p v-if="query.trim().length < 2">{{ t.short }}</p>
        <p v-else-if="searching" aria-live="polite">{{ t.searching }}</p>
        <p v-else-if="searchError" class="error" role="alert">
          {{ searchError }} <button @click="find(true)">{{ t.retry }}</button>
        </p>
        <p v-else-if="!hits.length">{{ t.nothing }}</p>
        <ol v-else class="results">
          <li v-for="(hit, i) in hits.slice(0, limit)" :key="hit.ticket || i">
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
          <li v-if="hits.length > limit">
            <button @click="limit += 8">{{ t.more }} · {{ hits.length - limit }}</button>
          </li>
        </ol>
      </template>
      <template v-else>
        <div class="queue flex items-center justify-between gap-2">
          <h2>{{ t.queue }} · {{ queue?.upcoming.length || 0 }}</h2>
          <button :disabled="busy" :aria-label="t['sonora.queue']" @click="readQueue">↻</button>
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
  background: var(--accent,#c0f388);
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
  background: var(--accent,#c0f388);
}
small {
  color: var(--accent,#c0f388);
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
  border-color: var(--accent,#c0f388);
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
  border-color: var(--accent,#c0f388);
  color: var(--accent,#c0f388);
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
  background: var(--accent,#c0f388);
  color: #19210f;
}
.queue button {
  color: var(--accent,#c0f388);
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
</style>
