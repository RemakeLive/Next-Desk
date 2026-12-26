<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button } from '@remakelive/ui'
import { tr } from './registry.ts'
import { base, theme, presets, parseTheme, type Theme } from './theme.ts'
import { Music, Mic, Settings } from '@lucide/vue'
const current = computed(() => theme.value ?? base)
const colors = computed(() => ({
  background: tr('Fondo', 'Background'),
  surface: tr('Botones', 'Pads'),
  accent: tr('Acento', 'Accent'),
}))
const sizes = computed(() => ({ gap: tr('Espacio', 'Spacing'), radius: tr('Esquinas', 'Corners') }))
const flags = computed(() => ({
  uniform: tr('Unificar iconos', 'Uniform icons'),
  motion: tr('Animaciones', 'Animations'),
}))
const upload = ref<HTMLInputElement>(),
  error = ref('')
function edit(value: Partial<Theme>) {
  theme.value = { ...current.value, ...value }
}
function download() {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(current.value, null, 2)], { type: 'application/json' }),
  )
  link.download = 'next-desk-theme.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
async function read() {
  const input = upload.value!,
    file = input.files?.[0]
  if (!file) return
  input.value = ''
  error.value = ''
  try {
    if (file.size > 4096) throw Error('4 KiB')
    theme.value = parseTheme(JSON.parse(await file.text()))
  } catch (e) {
    error.value = (e as Error).message
  }
}
</script>
<template>
  <div class="theme-editor grid gap-3">
    <div class="palette flex" :style="{ background: current.background, gap: current.gap + 'px' }">
      <span
        v-for="(icon, i) in [Music, Mic, Settings]"
        :key="i"
        :style="{
          color: current.uniform ? current.accent : ['#d4a6ff', '#96edc9', current.accent][i],
          background: current.surface,
          borderRadius: current.radius + 'px',
        }"
        ><component :is="icon" :size="26"
      /></span>
    </div>
    <div class="presets flex gap-2">
      <button class="subtle" :aria-pressed="theme === null" @click="theme = null">
        {{ tr('Original', 'Default') }}
      </button>
      <button
        class="subtle"
        v-for="p in presets"
        :key="p.name"
        :aria-pressed="
          !!theme && Object.entries(p.value).every(([k, v]) => current[k as keyof Theme] === v)
        "
        :style="{ color: p.value.accent, background: p.value.surface }"
        @click="theme = { ...p.value }"
      >
        {{ tr(p.name, p.en) }}
      </button>
    </div>
    <div class="flex gap-2">
      <label v-for="(label, key) in colors" :key="key"
        >{{ label
        }}<input
          type="color"
          :value="current[key]"
          @input="edit({ [key]: ($event.target as HTMLInputElement).value })"
      /></label>
    </div>
    <label v-for="(label, key) in sizes" :key="key" class="theme-size"
      >{{ label }}
      <input
        type="range"
        :min="key === 'gap' ? 2 : 0"
        :max="key === 'gap' ? 24 : 36"
        :value="current[key]"
        @input="edit({ [key]: Number(($event.target as HTMLInputElement).value) })"
      />
      <output>{{ current[key] }} px</output>
    </label>
    <div class="flex gap-2">
      <label class="flex items-center gap-2" v-for="(label, key) in flags" :key="key">
        <input
          type="checkbox"
          :checked="current[key]"
          @change="edit({ [key]: ($event.target as HTMLInputElement).checked })"
        />{{ label }}
      </label>
    </div>
    <div class="choices">
      <input ref="upload" type="file" hidden accept=".json" @change="read" />
      <Button class="subtle" @click="upload?.click()">{{
        tr('Importar tema', 'Import theme')
      }}</Button>
      <Button class="subtle" @click="download">{{ tr('Exportar tema', 'Export theme') }}</Button>
    </div>
    <p role="alert" v-if="error">{{ error }}</p>
    <p>
      {{
        tr(
          'Se guarda en este navegador. Original recupera los colores de cada botón.',
          'Saved in this browser. Default restores individual pad colors.',
        )
      }}
    </p>
  </div>
</template>
<style>
.palette {
  padding: 10px;
  border-radius: 12px;
}
.palette span {
  display: grid;
  place-items: center;
  min-height: 72px;
  flex: 1;
}
.theme-editor .flex label,
.presets button {
  flex: 1;
  min-width: 0;
}
.theme-editor .presets button[aria-pressed='true'] {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.presets button {
  overflow-wrap: anywhere;
  padding: 10px 2px;
  font-size: 13px;
  border-radius: 9px;
}
.theme-editor input[type='color'] {
  width: 100%;
  height: 38px;
  padding: 2px;
  cursor: pointer;
}
.theme-editor input[type='range'],
.compact-field input[type='range'] {
  accent-color: var(--accent);
  padding: 0;
  min-width: 0;
}
.theme-size {
  display: grid;
  grid-template-columns: minmax(74px, 30%) minmax(0, 1fr) 48px;
  overflow-wrap: anywhere;
  align-items: center;
  gap: 10px;
}
.theme-size output {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
