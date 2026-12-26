<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
const props = defineProps(['messages', 'invoke'])
const t = props.messages
const query = ref('')
const kind = ref('song')
const queue = ref(null)
const status = ref(t.loading)
const busy = ref(false)
const failed = ref(false)
let poll
async function send(command, args = {}) {
  if (busy.value) return
  busy.value = true
  try {
    const result = await props.invoke('sonora.' + command, args)
    if (command === 'queue') {
      queue.value = result
      if (failed.value || status.value === t.loading) status.value = ''
    } else {
      status.value = t.ok
      if (command === 'search-add' || command === 'search-play') query.value = ''
    }
    failed.value = false
  } catch (e) {
    failed.value = true
    status.value = e.message.includes('disponible') ? t.offline : e.message
  } finally {
    busy.value = false
  }
}
function search(command) {
  if (query.value.trim()) send(command, { text: query.value.trim(), kind: kind.value })
}
onMounted(() => {
  send('queue')
  poll = setInterval(() => {
    if (!document.hidden && !failed.value) send('queue')
  }, 5000)
})
onUnmounted(() => clearInterval(poll))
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
    <section class="details flex flex-col gap-4">
      <form class="grid gap-3" @submit.prevent="search('search-play')">
        <div class="flex gap-2">
          <input
            v-model="query"
            :placeholder="t.search"
            :aria-label="t.search"
            maxlength="300"
            required
          />
          <select v-model="kind" :aria-label="t.kind">
            <option v-for="key in ['song', 'artist', 'album', 'playlist']" :key="key" :value="key">
              {{ t[key] }}
            </option>
          </select>
        </div>
        <div class="actions grid grid-cols-2 gap-2">
          <button class="primary" :disabled="busy || !query.trim()">
            {{ t['sonora.search-play'] }}
          </button>
          <button type="button" :disabled="busy || !query.trim()" @click="search('search-add')">
            {{ t['sonora.search-add'] }}
          </button>
        </div>
      </form>
      <div class="queue flex items-center justify-between gap-2">
        <h2>{{ t.queue }} · {{ queue?.upcoming.length || 0 }}</h2>
        <button
          :disabled="busy"
          :aria-label="t['sonora.queue']"
          :title="t['sonora.queue']"
          @click="send('queue')"
        >
          ↻
        </button>
      </div>
      <p role="status" :class="{ error: failed }">{{ status }}</p>
      <ol>
        <li v-for="(song, i) in queue?.upcoming" :key="i" class="flex items-center gap-3">
          <small>{{ i + 1 }}</small>
          <div>
            <strong>{{ song.title }}</strong
            ><br />{{ song.artist }}
          </div>
        </li>
      </ol>
      <p v-if="queue && !queue.upcoming.length">{{ t.empty }}</p>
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
  background: #c0f388;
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
  background: #c0f388;
}
small {
  color: #c0f388;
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
  border-color: #c0f388;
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
  font-size: 23px;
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
  max-height: 55dvh;
}
li {
  border-bottom: 1px solid #343840;
  padding: 14px 2px;
  overflow-wrap: anywhere;
}
strong {
  color: white;
}
@media (max-width: 740px) {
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
</style>
