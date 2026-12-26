<script setup lang="ts">
import { ref, computed } from 'vue'
import { Button, TextField } from '@remakelive/ui'
import { SchemaForm, type JsonObject } from '@remakelive/ui/advanced'
import { ArrowLeft, ArrowRight, Check, Trash2, CopyPlus } from '@lucide/vue'
import { actionId, colors, capacity, validatePad, type Pad } from './deck.ts'
import {
  plugins,
  catalog,
  tr,
  title,
  params,
  schema,
  defaults,
  locales,
  language,
} from './registry.ts'
import Dialog from './Dialog.vue'
import PadFace from './PadFace.vue'
const props = defineProps<{
  pads: Pad[]
  index: number
  pages: { value: string; label: string }[]
  page: string
}>()
const emit = defineEmits<{ close: []; apply: [pads: Pad[], move?: { id: string; pad: Pad }] }>()
const original = props.pads[props.index]
const item = ref<Pad>(
  original
    ? { ...original }
    : { id: crypto.randomUUID(), label: '', action: 'timer', value: '300', color: colors[0] },
)
const selected = ref(actionId(item.value))
const def = computed(() => catalog.get(selected.value)!)
const groups = computed(() =>
  ['', ...plugins.keys()].map((id) => ({
    id,
    label: id ? plugins.get(id)!.title[language.value] : 'Next Desk',
    entries: [...catalog.values()].filter((entry) => (entry.plugin ?? '') === id),
  })),
)
const optional = computed(() =>
  Object.entries(def.value.fields).filter(
    ([, f]) => f.type === 'integer' && !f.required && f.default === undefined,
  ),
)
const fields = computed(() => {
  const result = schema(def.value)
  for (const [key] of optional.value)
    if (model.value[key] === undefined) delete result.properties[key]
  return result
})
function toggle(key: string, event: Event) {
  if ((event.target as HTMLInputElement).checked)
    model.value[key] = def.value.fields[key].minimum ?? 0
  else delete model.value[key]
}
const model = ref<JsonObject>(
  item.value.action === 'plugin'
    ? { ...item.value.config }
    : item.value.action === 'timer'
      ? { value: Number(item.value.value) }
      : { value: item.value.value },
)
const fieldOptions = computed(() =>
  Object.fromEntries(
    Object.entries(def.value.fields)
      .filter(([, field]) => field.enum)
      .map(([k, field]) => [
        k,
        {
          options: field.enum!.map((value) => ({
            value,
            label: locales.get(def.value.plugin ?? '')?.[value]?.[language.value] ?? value,
          })),
        },
      ]),
  ),
)
const preview = computed(() => ({
  ...item.value,
  value: item.value.action === 'timer' ? String(model.value.value || 0) : item.value.value,
}))
const position = ref(props.index)
const destination = ref(props.page)
const error = ref('')
const removing = ref(false)
function change(event: Event) {
  const id = (event.target as HTMLSelectElement).value
  if (!item.value.label || item.value.label === title(selected.value))
    item.value.label = title(id).slice(0, 36)
  selected.value = id
  item.value.action = def.value.action
  item.value.value =
    item.value.action === 'plugin'
      ? id
      : item.value.action === 'page'
        ? (props.pages.find((p) => p.value !== props.page)?.value ?? 'home')
        : ''
  model.value = defaults(def.value)
  error.value = ''
}
function apply(duplicate = false) {
  try {
    const config = params(def.value, model.value as Record<string, string | number>)
    const pad = validatePad(
      {
        ...item.value,
        id: duplicate ? crypto.randomUUID() : item.value.id,
        value: String(config.value ?? item.value.value),
        config,
      },
      props.pages.map((p) => p.value),
    )
    const pads = props.pads.slice()
    if (!duplicate) pads.splice(props.index, 1)
    if (destination.value !== props.page) emit('apply', pads, { id: destination.value, pad })
    else {
      pads.splice(position.value + Number(duplicate), 0, pad)
      emit('apply', pads)
    }
  } catch (e) {
    error.value = (e as Error).message
  }
}
</script>
<template>
  <Dialog
    :title="original ? tr('Editar botón', 'Edit button') : tr('Nuevo botón', 'New button')"
    @close="emit('close')"
  >
    <form class="editor grid gap-4" @submit.prevent="apply()">
      <div class="sample flex items-center justify-center gap-3">
        <button
          v-if="original"
          type="button"
          class="icon"
          :aria-label="tr('Mover a la izquierda', 'Move left')"
          :disabled="position === 0"
          @click="position--"
        >
          <ArrowLeft :size="18" />
        </button>
        <div class="pad preview" :style="{ '--tone': item.color }">
          <PadFace :pad="preview" :now="0" />
        </div>
        <button
          v-if="original"
          type="button"
          class="icon"
          :aria-label="tr('Mover a la derecha', 'Move right')"
          :disabled="position === pads.length - 1"
          @click="position++"
        >
          <ArrowRight :size="18" />
        </button>
      </div>
      <div v-if="original" class="position text-center">
        {{ tr('Posición', 'Position') }} {{ position + 1 }} / {{ pads.length }}
      </div>
      <label
        >{{ tr('Nombre', 'Name') }}<TextField v-model="item.label" maxlength="36" required
      /></label>
      <label
        >{{ tr('Acción', 'Action')
        }}<select :value="selected" @change="change">
          <optgroup v-for="group in groups" :key="group.id" :label="group.label">
            <option v-for="a in group.entries" :key="a.id" :value="a.id">{{ title(a.id) }}</option>
          </optgroup>
        </select></label
      >
      <label v-if="item.action === 'page'"
        >{{ tr('Página de destino', 'Destination page')
        }}<select v-model="item.value">
          <option v-for="p in pages" :key="p.value" :value="p.value">{{ p.label }}</option>
        </select></label
      >
      <label class="flex items-center gap-2" v-for="[key, field] in optional" :key="key">
        <input type="checkbox" :checked="model[key] !== undefined" @change="toggle(key, $event)" />
        {{ tr('Usar', 'Use') }} {{ field.title[language].toLowerCase() }}
      </label>
      <SchemaForm
        v-if="Object.keys(def.fields).length"
        :key="selected"
        v-model="model"
        :schema="fields"
        :ui-hints="{ fields: fieldOptions }"
      />
      <label v-if="pages.length > 1"
        >{{ tr('Ubicación', 'Location')
        }}<select v-model="destination">
          <option v-for="p in pages" :key="p.value" :value="p.value">{{ p.label }}</option>
        </select></label
      >
      <label
        >{{ tr('Icono opcional', 'Optional icon')
        }}<TextField v-model="item.symbol" placeholder="★" maxlength="8"
      /></label>
      <p v-if="item.value === 'sonora' && item.action === 'plugin'" class="tip">
        {{
          tr(
            'Los móviles vinculados podrán ver la cola y buscar música.',
            'Paired phones can view the queue and search music.',
          )
        }}
      </p>
      <p v-if="def.plugin === 'obs'" class="tip">
        {{
          tr(
            'Activa OBS con NEXT_DESK_OBS_PORT en el equipo. Los móviles vinculados también podrán usar este botón.',
            'Set NEXT_DESK_OBS_PORT on the host. Paired phones can also use this button.',
          )
        }}
      </p>
      <fieldset>
        <legend>Color</legend>
        <div class="flex gap-2">
          <button
            v-for="(color, i) of colors"
            :key="color"
            type="button"
            class="swatch"
            :aria-pressed="item.color === color"
            :aria-label="
              tr(
                ['Menta', 'Azul', 'Coral', 'Ámbar', 'Violeta', 'Blanco'][i],
                ['Mint', 'Blue', 'Coral', 'Amber', 'Violet', 'White'][i],
              )
            "
            :style="{ background: color }"
            @click="item.color = color"
          >
            <Check v-if="item.color === color" :size="18" />
          </button>
          <input
            type="color"
            v-model="item.color"
            class="custom-color"
            :aria-label="tr('Color personalizado', 'Custom color')"
          />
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
          <Trash2 :size="16" />{{
            removing ? tr('Confirmar', 'Confirm') : tr('Eliminar', 'Delete')
          }}
        </button>
        <button
          v-if="original && pads.length < capacity"
          type="button"
          class="icon"
          :aria-label="tr('Duplicar botón', 'Duplicate button')"
          @click="apply(true)"
        >
          <CopyPlus :size="17" />
        </button>
        <Button type="submit" class="primary ml-auto">{{ tr('Aplicar', 'Apply') }}</Button>
      </div>
    </form>
  </Dialog>
</template>
