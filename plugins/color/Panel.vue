<script setup>
import { ref, computed } from 'vue'
const { messages } = defineProps(['messages'])
const picked = ref('#c0f388')
const history = ref(['#c0f388', '#a4b5ff', '#ffab98', '#fbd384', '#d4a6ff', '#e8ecf4'])
const rgb = computed(() =>
  [1, 3, 5].map((i) => parseInt(picked.value.slice(i, i + 2), 16)).join(', '),
)
function remember() {
  history.value = [picked.value, ...history.value.filter((c) => c !== picked.value)].slice(0, 8)
}
</script>
<template>
  <main class="grid gap-4">
    <label class="preview" :style="{ background: picked }">
      <input type="color" :aria-label="messages.picker" v-model="picked" @change="remember" />
      <strong>{{ messages.picker }}</strong>
    </label>
    <section class="flex flex-col justify-center gap-4">
      <label
        >HEX<input :value="picked.toUpperCase()" readonly @focus="$event.target.select()"
      /></label>
      <label>RGB<input :value="rgb" readonly @focus="$event.target.select()" /></label>
      <h2>{{ messages.history }}</h2>
      <div class="flex gap-2">
        <button
          v-for="c in history"
          :key="c"
          :aria-label="c"
          :style="{ background: c }"
          @click="picked = c"
        ></button>
      </div>
    </section>
  </main>
</template>
<style>
main {
  min-height: 100dvh;
  grid-template-columns: 3fr 2fr;
  padding: 12px;
}
.preview {
  position: relative;
  display: grid;
  place-items: center;
  border-radius: 24px;
  min-height: 180px;
}
.preview input {
  opacity: 0;
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
}
.preview:focus-within {
  outline: 3px solid white;
}
strong {
  border-radius: 12px;
  background: #111318ed;
  padding: 14px 21px;
}
section {
  background: #202329;
  padding: clamp(18px, 4vw, 48px);
  border-radius: 24px;
  min-width: 0;
}
section input {
  display: block;
  width: 100%;
  background: #101216;
  color: white;
  border: none;
  padding: 12px;
  margin-top: 6px;
  border-radius: 10px;
  font-size: clamp(18px, 3vmin, 42px);
}
h2,
label {
  font-size: 16px;
  margin: 0;
}
button {
  flex: 1;
  height: 54px;
  border-radius: 10px;
  border: 0;
}
@media (max-width: 720px) {
  main {
    grid-template-columns: 1fr;
  }
}
</style>
