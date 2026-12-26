<script setup lang="ts">
import { ref } from 'vue'
import { Button, TextField } from '@remakelive/ui'
import { ArrowLeft, ArrowRight, Check, Trash2 } from '@lucide/vue'
import { actions, colors, validate, type Pad, type Action } from './deck.ts'
import Dialog from './Dialog.vue'
import PadFace from './PadFace.vue'

const props = defineProps<{ pads: Pad[]; index: number }>()
const emit = defineEmits<{ close: []; apply: [pads: Pad[]] }>()
const original = props.pads[props.index]
const item = ref<Pad>(
  original
    ? { ...original }
    : { id: crypto.randomUUID(), label: '', action: 'timer', value: '300', color: colors[0] },
)
const position = ref(props.index)
const error = ref('')
const removing = ref(false)
function change(event: Event) {
  const next = (event.target as HTMLSelectElement).value as Action
  if (!item.value.label || item.value.label === actions[item.value.action])
    item.value.label = actions[next]
  item.value.action = next
  item.value.value = next === 'timer' ? '300' : ''
}
function apply() {
  try {
    const pads = props.pads.slice()
    pads.splice(props.index, 1)
    pads.splice(position.value, 0, item.value)
    emit('apply', validate({ title: 'Panel', pads }).pads)
  } catch (e) {
    error.value = (e as Error).message
  }
}
</script>
<template>
  <Dialog :title="original ? 'Editar botón' : 'Nuevo botón'" @close="emit('close')">
    <form @submit.prevent="apply" class="editor grid gap-4">
      <div class="sample flex items-center justify-center gap-3">
        <button
          v-if="original"
          type="button"
          class="icon"
          aria-label="Mover a la izquierda"
          :disabled="position === 0"
          @click="position--"
        >
          <ArrowLeft :size="18" />
        </button>
        <div class="pad preview" :style="{ '--tone': item.color }">
          <PadFace :pad="item" :now="0" />
        </div>
        <button
          v-if="original"
          type="button"
          class="icon"
          aria-label="Mover a la derecha"
          :disabled="position === pads.length - 1"
          @click="position++"
        >
          <ArrowRight :size="18" />
        </button>
      </div>
      <div v-if="original" class="position text-center">
        Posición {{ position + 1 }} de {{ pads.length }}
      </div>
      <label
        >Nombre<TextField
          v-model="item.label"
          placeholder="Nombre del botón"
          required
          maxlength="36"
      /></label>
      <label
        >Acción<select :value="item.action" @change="change">
          <option v-for="(name, id) in actions" :key="id" :value="id">{{ name }}</option>
        </select></label
      >
      <label v-if="item.action === 'link'"
        >Enlace<TextField v-model="item.value" type="url" placeholder="https://" required
      /></label>
      <label v-if="item.action === 'copy'"
        >Texto compartido con los dispositivos<TextField
          v-model="item.value"
          required
          maxlength="2048"
      /></label>
      <label v-if="item.action === 'timer'"
        >Duración en segundos<input
          type="number"
          min="1"
          max="86400"
          required
          :value="item.value"
          @input="item.value = ($event.target as HTMLInputElement).value"
      /></label>
      <fieldset>
        <legend>Color</legend>
        <div class="flex gap-2">
          <button
            v-for="(color, i) in colors"
            :key="color"
            type="button"
            class="swatch"
            :aria-pressed="item.color === color"
            :aria-label="['Menta', 'Azul', 'Coral', 'Ámbar', 'Violeta', 'Blanco'][i]"
            :style="{ background: color }"
            @click="item.color = color"
          >
            <Check v-if="item.color === color" :size="18" />
          </button>
        </div>
      </fieldset>
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="flex items-center justify-between gap-2">
        <button
          v-if="original"
          type="button"
          class="danger inline-flex items-center gap-2"
          @click="
            removing
              ? emit(
                  'apply',
                  pads.filter((p) => p.id !== item.id),
                )
              : (removing = true)
          "
        >
          <Trash2 :size="16" />{{ removing ? 'Confirmar' : 'Eliminar' }}
        </button>
        <Button type="submit" class="primary ml-auto">Aplicar</Button>
      </div>
    </form>
  </Dialog>
</template>
