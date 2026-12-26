<script setup lang="ts">
import { ref } from 'vue'
import { language, tr, catalog, extensions, locales, title } from './registry.ts'
import { validate, type Board } from './deck.ts'
import Dialog from './Dialog.vue'
import { Button } from '@remakelive/ui'
const props = defineProps<{ board: Board; host: boolean }>()
const emit = defineEmits<{ close: []; restore: [board: Board]; launch: [id: string] }>()
const error = ref('')
function download() {
  const link = document.createElement('a')
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(props.board, null, 2)], { type: 'application/json' }),
  )
  link.href = url
  link.download = 'next-desk.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
async function read(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    if (file.size > 4000000) throw Error('4 MB')
    emit('restore', validate(JSON.parse(await file.text())))
  } catch (e) {
    error.value = tr('Copia no válida. ', 'Invalid backup. ') + (e as Error).message
  }
  input.value = ''
}
</script>
<template>
  <Dialog :title="tr('Ajustes', 'Settings')" @close="emit('close')">
    <div class="editor grid gap-4">
      <label
        >{{ tr('Idioma', 'Language')
        }}<select v-model="language">
          <option value="es">Español</option>
          <option value="en">English</option>
        </select></label
      >
      <div>
        {{ catalog.size }} {{ tr('acciones', 'actions') }} · {{ locales.size }}
        {{ tr('plugins instalados', 'installed plugins') }}
      </div>
      <p>
        {{
          tr(
            'Sonora necesita que el reproductor esté abierto en el ordenador.',
            'Sonora needs the player running on the host.',
          )
        }}
      </p>
      <template v-if="host">
        <Button
          v-for="plugin in [...extensions.values()]"
          :key="plugin.id"
          class="subtle"
          @click="emit('launch', plugin.id)"
          >{{ title(plugin.id) }}</Button
        >
        <Button class="subtle" @click="download">{{
          tr('Exportar panel (JSON)', 'Export board (JSON)')
        }}</Button>
        <label
          >{{ tr('Importar como borrador', 'Import as draft')
          }}<input type="file" accept=".json,application/json" @change="read"
        /></label>
        <p>
          {{
            tr(
              'Revisa los botones antes de guardar. Cancelar conserva tu panel anterior.',
              'Review the buttons before saving. Cancel keeps your original board.',
            )
          }}
        </p>
      </template>
      <p v-if="error" role="alert">{{ error }}</p>
    </div>
  </Dialog>
</template>
