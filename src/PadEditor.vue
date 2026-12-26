<script setup lang="ts">
import { ink } from './theme.ts'
import { ref, computed } from 'vue'
import { Button, TextField } from '@remakelive/ui'
import { SchemaForm, type JsonObject } from '@remakelive/ui/advanced'
import { ArrowLeft, ArrowRight, Check, Trash2, CopyPlus } from '@lucide/vue'
import { actionId, colors, capacity, padLabel, validatePad, type Pad } from './deck.ts'
import {
  catalog,
  tr,
  title,
  params,
  schema,
  defaults,
  locales,
  localize,
  language,
} from './registry.ts'
import DesktopField from './DesktopField.vue'
import ActionPicker from './ActionPicker.vue'
import { iconFor } from './icons.ts'
import { Search } from '@lucide/vue'
import Dialog from './Dialog.vue'
import PadFace from './PadFace.vue'
const props = defineProps<{
  api: <T>(route: string) => Promise<T>
  pads: Pad[]
  index: number
  pages: { value: string; label: string }[]
  page: string
}>()
const emit = defineEmits<{
  unpack: []
  close: []
  apply: [pads: Pad[], move?: { id: string; pad: Pad }]
}>()
const original = props.pads[props.index]
const item = ref<Pad>(
  original
    ? { ...original }
    : { id: crypto.randomUUID(), label: '', action: '', value: '', color: colors[0] },
)
const selected = ref(actionId(item.value))
const def = computed(() => catalog.get(selected.value)!)
const picking = ref(!original)
const optional = computed(() =>
  Object.entries(def.value.fields).filter(
    ([, f]) => f.type === 'integer' && !f.required && f.default === undefined,
  ),
)
const special = computed(() => Object.entries(def.value.fields).filter(([, field]) => field.widget))
function suggest(name: string) {
  if (!item.value.label || item.value.label === title(selected.value).slice(0, 36))
    item.value.label = name.slice(0, 36)
}
const fields = computed(() => {
  const result = schema(def.value)
  for (const [key] of optional.value)
    if (model.value[key] === undefined) delete result.properties[key]
  for (const [key] of special.value) delete result.properties[key]
  return result
})
function toggle(key: string, event: Event) {
  if ((event.target as HTMLInputElement).checked)
    model.value[key] = def.value.fields[key].minimum ?? 0
  else delete model.value[key]
}
const initialField = def.value?.valueField
const model = ref<JsonObject>(
  initialField
    ? {
        [initialField]:
          def.value.fields[initialField].type === 'integer'
            ? Number(item.value.value)
            : item.value.value,
      }
    : { ...item.value.config },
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
            label: localize(locales.get(def.value.plugin)?.[value], value),
          })),
        },
      ]),
  ),
)
const preview = computed(() => ({
  ...item.value,
  value: def.value.valueField ? String(model.value[def.value.valueField] ?? '') : item.value.value,
}))
const position = ref(props.index)
const destination = ref(props.page)
const error = ref('')
const removing = ref(false)
function change(id: string) {
  picking.value = false
  if (selected.value === id) return
  if (!item.value.label || item.value.label === title(selected.value).slice(0, 36))
    item.value.label = title(id).slice(0, 36)
  selected.value = id
  item.value.action = id
  item.value.value =
    def.value.handler === 'page'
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
        value: def.value.valueField ? String(config[def.value.valueField] ?? '') : item.value.value,
        config: def.value.valueField ? {} : config,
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
  <ActionPicker
    v-if="picking"
    :selected="selected"
    @select="change"
    @close="selected ? (picking = false) : emit('close')"
  />
  <Dialog
    v-else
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
        <div
          class="pad preview"
          :class="{ solid: def.keyStyle === 'solid' }"
          :style="{ '--tone': item.color, '--ink': ink(item.color) }"
        >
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
        >{{ tr('Nombre', 'Name')
        }}<TextField
          :model-value="padLabel(item)"
          @update:model-value="item.label = $event"
          maxlength="36"
          required
      /></label>
      <div class="action-select">
        <span>{{ tr('Acción', 'Action') }}</span>
        <button
          type="button"
          class="flex items-center gap-3"
          :aria-label="tr('Cambiar acción', 'Change action')"
          @click="picking = true"
        >
          <component :is="iconFor(def.icon)" :size="20" />{{ title(def.id)
          }}<Search class="ml-auto" :size="18" />
        </button>
      </div>
      <Button
        type="button"
        class="subtle"
        v-if="
          original &&
          def.handler === 'page' &&
          original.value !== 'home' &&
          original.action === item.action &&
          original.value === item.value
        "
        @click="emit('unpack')"
        >{{ tr('Desagrupar y conservar botones', 'Ungroup and keep buttons') }}</Button
      >
      <label v-if="def.handler === 'page'"
        >{{ tr('Página de destino', 'Destination page')
        }}<select v-model="item.value">
          <option v-for="p in pages" :key="p.value" :value="p.value">{{ p.label }}</option>
        </select></label
      >
      <label class="flex items-center gap-2" v-for="[key, field] in optional" :key="key">
        <input type="checkbox" :checked="model[key] !== undefined" @change="toggle(key, $event)" />
        {{
          language === 'ja'
            ? localize(field.title) + 'を使用'
            : language === 'de'
              ? localize(field.title) + ' verwenden'
              : tr('Usar', 'Use') + ' ' + localize(field.title)
        }}
      </label>
      <DesktopField
        v-for="[key, field] in special"
        :key="selected + key"
        :api="api"
        :field="field"
        v-model="model[key]"
        @suggest="suggest"
      />
      <SchemaForm
        v-if="Object.keys(fields.properties).length"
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
      <p v-if="def.notice" class="tip">{{ localize(def.notice) }}</p>
      <fieldset>
        <legend>{{ tr('Color', 'Color') }}</legend>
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
<style>
.action-select span {
  font-size: 14px;
  color: #d6d9df;
}
.action-select button {
  border: 1px solid #414650;
  background: #13151a;
  padding: 10px 13px;
  width: 100%;
  border-radius: 9px;
  min-height: 46px;
  margin-top: 6px;
}
.action-select button:hover {
  border-color: var(--accent);
}
.action-select button svg:first-child {
  color: var(--accent);
}
</style>
