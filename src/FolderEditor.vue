<script setup lang="ts">
import { padLabel } from './deck.ts'
import { ref, computed } from 'vue'
import { Button, TextField } from '@remakelive/ui'
import { Folder, PanelsTopLeft, Check } from '@lucide/vue'
import { catalog, extensions, title, tr, localize } from './registry.ts'
import { colors, type Board, type Page } from './deck.ts'
import { group, folderAction } from './folders.ts'
import { iconFor } from './icons.ts'
import Dialog from './Dialog.vue'
const props = defineProps<{ board: Board; page: Board | Page }>()
const emit = defineEmits<{ close: []; create: [id: string] }>()
const name = ref(''),
  screen = ref(''),
  selected = ref<string[]>([]),
  color = ref(colors[3]),
  error = ref('')
const canGroup = computed(() => !!folderAction() && props.board.pages.length < 15)
const mode = ref(canGroup.value ? 'grid' : 'screen')
const screens = computed(() => [...extensions.values()])
const placeholder = computed(() =>
  mode.value === 'screen' && screen.value
    ? title(screen.value).slice(0, 36)
    : tr('Multimedia', 'Media'),
)
function submit() {
  if (mode.value === 'screen' && !screen.value) return
  try {
    const id = group(props.board, props.page, {
      name: name.value.trim() || (mode.value === 'screen' ? placeholder.value : ''),
      screen: mode.value === 'screen' ? screen.value : '',
      selected: selected.value,
      color: color.value,
    })
    emit('create', id)
  } catch (e) {
    error.value = (e as Error).message
  }
}
</script>
<template>
  <Dialog :title="tr('Nueva carpeta', 'New folder')" @close="emit('close')">
    <form class="editor grid gap-4 folders" @submit.prevent="submit">
      <div class="choices">
        <button
          type="button"
          class="base-button subtle"
          :aria-pressed="mode === 'grid'"
          :disabled="!canGroup"
          @click="mode = 'grid'"
        >
          <Folder :size="17" />{{ tr('Botones', 'Buttons') }}
        </button>
        <button
          type="button"
          class="base-button subtle"
          :aria-pressed="mode === 'screen'"
          :disabled="!screens.length"
          @click="mode = 'screen'"
        >
          <PanelsTopLeft :size="17" />{{ tr('Pantalla', 'Screen') }}
        </button>
      </div>
      <label
        >{{ tr('Nombre', 'Name')
        }}<TextField
          v-model="name"
          maxlength="36"
          :required="mode === 'grid'"
          :placeholder="placeholder"
      /></label>
      <template v-if="mode === 'grid'">
        <p class="tip">
          {{
            tr(
              'Selecciona los botones que quieres mover o crea una carpeta vacía.',
              'Select buttons to move or create an empty folder.',
            )
          }}
        </p>
        <div v-if="page.pads.length" class="folder-list">
          <label v-for="p of page.pads" :key="p.id"
            ><input type="checkbox" v-model="selected" :value="p.id" /><component
              :is="iconFor(catalog.get(p.action)?.icon)"
              :color="p.color"
              :size="17"
            />{{ padLabel(p) }}</label
          >
        </div>
      </template>
      <template v-else>
        <p class="tip">
          {{
            tr(
              'La carpeta abrirá esta pantalla del plugin con un botón para volver.',
              'The folder will open this plugin screen with a back button.',
            )
          }}
        </p>
        <div class="folder-list">
          <label v-for="plugin of screens" :key="plugin.id"
            ><input
              type="radio"
              v-model="screen"
              :value="plugin.id"
              name="screen"
              required
            /><component :is="iconFor(plugin.icon)" :size="18" />{{ title(plugin.id) }}</label
          >
        </div>
        <p v-if="extensions.get(screen)?.notice" class="tip">
          {{ localize(extensions.get(screen)?.notice) }}
        </p>
      </template>
      <div class="flex items-center gap-2">
        <button
          v-for="tone of colors"
          :key="tone"
          type="button"
          class="swatch"
          :style="{ background: tone }"
          :aria-label="tone"
          :aria-pressed="color === tone"
          @click="color = tone"
        >
          <Check v-if="tone === color" :size="16" />
        </button>
      </div>
      <p v-if="error" role="alert">{{ error }}</p>
      <Button type="submit" class="primary"
        >{{
          mode === 'screen'
            ? tr('Añadir pantalla', 'Add screen')
            : tr('Crear carpeta', 'Create folder')
        }}{{ mode === 'grid' && selected.length ? ' · ' + selected.length : '' }}</Button
      >
    </form>
  </Dialog>
</template>
<style>
.folders .choices [aria-pressed='true'] {
  border-color: var(--accent);
  color: var(--accent);
  background: #263223;
}
.folder-list {
  max-height: 34dvh;
  overflow-y: auto;
  display: grid;
  gap: 3px;
}
.folder-list label {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 40px;
  cursor: pointer;
  padding: 6px 10px;
  background: #25272d;
  border-radius: 8px;
  overflow-wrap: anywhere;
}
.folder-list label:has(:checked) {
  background: #303c2e;
  color: var(--accent);
}
.folder-list label input {
  width: 16px;
  height: 16px;
  min-height: 0;
  margin: 0;
  flex: none;
  accent-color: var(--accent);
}
</style>
