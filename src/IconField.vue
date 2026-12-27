<script setup lang="ts">
import { ref, computed, onBeforeUnmount } from 'vue'
import { ImagePlus, Images, ArrowDownToLine, X, Check, LoaderCircle } from '@lucide/vue'
import { tr } from './registry.ts'
const props = defineProps<{
  symbol?: string
  imageId?: string
  icons: Record<string, string>
  api: <T>(route: string, body?: unknown) => Promise<T>
}>()
const emit = defineEmits<{
  select: [id: string | undefined, symbol: string, image?: string]
  pending: [value: boolean]
}>()
const input = ref<HTMLInputElement>()
const text = ref(props.symbol ?? '')
const expanded = ref(false)
const busy = ref(false)
const error = ref('')
const isLink = computed(() => /^https?:/i.test(text.value.trim()) || text.value.length > 8)
const symbols = ['★', '♥', '●', '◆', '↻', '⏻', '♫', '▶', '✦', '⌘', '☀', '☾']
const maxBytes = 5 * 1024 * 1024
const abort = new AbortController()
onBeforeUnmount(() => abort.abort())
function select(id?: string, symbol = '', image?: string) {
  text.value = symbol
  emit('select', id, symbol, image)
  expanded.value = false
  error.value = ''
  emit('pending', false)
}
function edit(event: Event) {
  text.value = (event.target as HTMLInputElement).value
  error.value = ''
  emit('pending', isLink.value)
  if (!isLink.value) emit('select', undefined, text.value)
}
async function fromURL() {
  const url = new URL(text.value.trim())
  if (url.protocol !== 'https:' || url.username || url.password) throw Error()
  if (import.meta.env.MODE === 'showcase') throw Error(tr('Imagen no válida.', 'Invalid image.'))
  const response = await fetch(url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.any([abort.signal, AbortSignal.timeout(10000)]),
  })
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) > maxBytes)
    throw Error()
  const reader = response.body.getReader()
  const chunks: BlobPart[] = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > maxBytes) {
      await reader.cancel()
      throw Error()
    }
    chunks.push(new Uint8Array(value))
  }
  return new Blob(chunks, { type: response.headers.get('content-type')?.split(';')[0] })
}
async function load(file?: File) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  emit('pending', true)
  try {
    const blob = file ?? (await fromURL())
    if (blob.size > maxBytes || !['image/png', 'image/jpeg', 'image/webp'].includes(blob.type))
      throw Error()
    const bitmap = await createImageBitmap(blob)
    const canvas = document.createElement('canvas')
    try {
      const scale = Math.min(1, 128 / Math.max(bitmap.width, bitmap.height))
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      const ctx = canvas.getContext('2d')!
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    } finally {
      bitmap.close()
    }
    const image = canvas.toDataURL('image/png')
    const { id } = await props.api<{ id: string }>('icons', { image })
    select(id, '', image)
  } catch {
    error.value = file
      ? tr('Imagen no válida.', 'Invalid image.')
      : tr(
          'Usa una URL HTTPS pública o sube el archivo.',
          'Use a public HTTPS URL or upload the file.',
        )
  } finally {
    busy.value = false
    emit('pending', isLink.value)
  }
}
function upload(event: Event) {
  const source = event.target as HTMLInputElement
  const file = source.files?.[0]
  if (file) void load(file)
  source.value = ''
}
</script>
<template>
  <div class="icon-field">
    <span>{{ tr('Icono opcional', 'Optional icon') }}</span>
    <div class="icon-line">
      <div class="icon-text">
        <img v-if="imageId && icons[imageId]" :src="icons[imageId]" alt="" />
        <input
          :value="text"
          :aria-label="tr('Icono opcional', 'Optional icon')"
          :placeholder="
            imageId
              ? tr('Imagen seleccionada', 'Image selected')
              : tr('Símbolo o URL HTTPS', 'Symbol or HTTPS URL')
          "
          :disabled="busy"
          maxlength="2048"
          autocomplete="off"
          @input="edit"
          @keydown.enter.prevent="isLink && load()"
        />
        <button
          v-if="text || imageId"
          type="button"
          :disabled="busy"
          :aria-label="tr('Limpiar', 'Clear')"
          @click="select()"
        >
          <X :size="16" />
        </button>
      </div>
      <button
        v-if="isLink"
        type="button"
        class="icon import-image"
        :disabled="busy"
        :aria-label="tr('Importar imagen', 'Import image')"
        @click="load()"
      >
        <ArrowDownToLine :size="19" />
      </button>
      <button
        type="button"
        class="icon"
        :disabled="busy"
        :aria-label="tr('Subir imagen', 'Upload image')"
        :title="tr('Subir imagen', 'Upload image')"
        @click="input?.click()"
      >
        <LoaderCircle v-if="busy" class="icon-busy" :size="18" /><ImagePlus v-else :size="19" />
      </button>
      <button
        type="button"
        class="icon"
        :disabled="busy"
        :aria-expanded="expanded"
        :aria-label="tr('Elegir icono', 'Choose icon')"
        :title="tr('Elegir icono', 'Choose icon')"
        @click="expanded = !expanded"
      >
        <Images :size="18" />
      </button>
    </div>
    <input
      type="file"
      hidden
      ref="input"
      accept="image/png,image/jpeg,image/webp"
      @change="upload"
    />
    <div class="icon-options" :class="{ expanded }" :inert="!expanded">
      <div>
        <div class="icon-gallery">
          <button
            v-for="(src, id) in icons"
            :key="id"
            type="button"
            :aria-label="tr('Elegir icono', 'Choose icon') + ' ' + id.slice(0, 6)"
            :aria-pressed="imageId === id"
            @click="select(id)"
          >
            <img :src="src" alt="" /><Check v-if="imageId === id" :size="12" />
          </button>
          <button
            v-for="glyph in symbols"
            :key="glyph"
            type="button"
            :aria-pressed="symbol === glyph"
            @click="select(undefined, glyph)"
          >
            {{ glyph }}
          </button>
        </div>
      </div>
    </div>
    <small v-if="error" role="alert">{{ error }}</small>
    <small v-else>PNG, JPEG, WebP · 5 MiB</small>
  </div>
</template>
<style>
.icon-field {
  min-width: 0;
}
.icon-field > span {
  font-size: 14px;
  color: #d6d9df;
}
.icon-field > small {
  display: block;
  margin-top: 6px;
  color: var(--muted);
}
.icon-field > small[role='alert'] {
  color: #ffab98;
}
.icon-line,
.icon-text {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.icon-line {
  margin-top: 6px;
}
.icon-line .icon {
  height: 44px;
  width: 42px;
  flex-shrink: 0;
}
.icon-text {
  background: #121417;
  border: 1px solid #414650;
  border-radius: 10px;
  flex: 1;
  padding: 0 6px 0 10px;
}
.icon-text:focus-within {
  border-color: var(--accent);
}
.icon-text input {
  background: none;
  border: none;
  outline: none;
  min-width: 0;
  min-height: 42px;
  padding: 0;
}
.icon-text button {
  display: grid;
  place-items: center;
  width: 30px;
  min-height: 38px;
}
.icon-field img {
  height: 25px;
  width: 25px;
  object-fit: contain;
}
.icon-options {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.2s;
}
.icon-options.expanded {
  grid-template-rows: 1fr;
}
.icon-options > div {
  min-height: 0;
  overflow: hidden;
}
.icon-gallery {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 5px;
  max-height: 146px;
  overflow: auto;
  margin-top: 8px;
}
.icon-gallery button {
  height: 42px;
  background: #25282f;
  border-radius: 9px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  position: relative;
}
.icon-gallery button:hover,
.icon-gallery button[aria-pressed='true'],
.icon-line button[aria-expanded='true'],
.icon-line .import-image {
  color: var(--accent);
  box-shadow: inset 0 0 0 1px var(--accent);
}
.icon-gallery svg {
  position: absolute;
  bottom: 2px;
  right: 2px;
}
.icon-busy {
  animation: icon-spin 0.8s linear infinite;
}
@keyframes icon-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
