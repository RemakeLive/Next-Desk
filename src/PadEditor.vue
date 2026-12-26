<script setup lang="ts">
import { ink } from './theme.ts'
import { ref, computed } from 'vue'
import { Button, TextField } from '@remakelive/ui'
import { Tabs, SchemaForm, type JsonObject } from '@remakelive/ui/advanced'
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
import IconField from './IconField.vue'
import PadFace from './PadFace.vue'
const props = defineProps<{
  api: <T>(route: string, body?: unknown) => Promise<T>
  icons?: Record<string, string>
  pads: Pad[]
  index: number
  pages: { value: string; label: string }[]
  page: string
}>()
const emit = defineEmits<{
  unpack: []
  close: []
  apply: [pads: Pad[], icons?: Record<string, string>]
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
const tab = ref('config')
const iconPending = ref(false)
const images = ref({ ...props.icons })
function chooseImage(id: string | undefined, symbol: string, image?: string) {
  if (id && image) images.value[id] = image
  item.value.imageId = id
  item.value.symbol = symbol
}
const sections = computed(() => [
  { value: 'config', label: tr('Configuración', 'Configuration') },
  { value: 'appearance', label: tr('Apariencia', 'Appearance') },
])
const error = ref('')
const removing = ref(false)
function change(id: string) {
  picking.value = false
  iconPending.value = false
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
  if (iconPending.value) {
    tab.value = 'appearance'
    return
  }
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
    pads.splice(position.value + Number(duplicate), 0, pad)
    emit('apply', pads, images.value)
  } catch (e) {
    tab.value = 'config'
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
    <form class="editor key-editor grid gap-4" @submit.prevent="apply()">
      <div class="key-summary">
        <div
          class="pad preview"
          :class="{ solid: def.keyStyle === 'solid' }"
          :style="{ '--tone': item.color, '--ink': ink(item.color) }"
        >
          <PadFace :pad="preview" :icons="images" :now="0" />
        </div>
        <div class="key-name">
          <label
            >{{ tr('Nombre', 'Name')
            }}<TextField
              :model-value="padLabel(item)"
              @update:model-value="item.label = $event"
              maxlength="36"
              required
          /></label>
          <div v-if="original" class="position">
            <button
              type="button"
              :aria-label="tr('Mover a la izquierda', 'Move left')"
              :disabled="position === 0"
              @click="position--"
            >
              <ArrowLeft :size="16" />
            </button>
            <span>{{ tr('Posición', 'Position') }} {{ position + 1 }} / {{ pads.length }}</span>
            <button
              type="button"
              :aria-label="tr('Mover a la derecha', 'Move right')"
              :disabled="position === pads.length - 1"
              @click="position++"
            >
              <ArrowRight :size="16" />
            </button>
          </div>
        </div>
      </div>
      <Tabs v-model="tab" :tabs="sections" :label="tr('Secciones', 'Sections')" />
      <div class="key-pane" v-show="tab === 'config'" @invalid.capture="tab = 'config'">
        <div class="action-select">
          <span>{{ tr('Acción', 'Action') }}</span>
          <button
            type="button"
            class="flex items-center gap-3"
            :aria-label="tr('Cambiar acción', 'Change action')"
            :disabled="iconPending"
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
          <input
            type="checkbox"
            :checked="model[key] !== undefined"
            @change="toggle(key, $event)"
          />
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
        <p v-if="def.notice" class="tip">{{ localize(def.notice) }}</p>
      </div>
      <div class="key-pane" v-show="tab === 'appearance'">
        <IconField
          :api="api"
          :symbol="item.symbol"
          :image-id="item.imageId"
          :icons="images"
          @select="chooseImage"
          @pending="iconPending = $event"
        />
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
      </div>
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="key-actions flex items-center justify-between gap-2">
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
          :disabled="iconPending"
          @click="apply(true)"
        >
          <CopyPlus :size="17" />
        </button>
        <Button type="submit" :disabled="iconPending" class="primary ml-auto">{{
          tr('Aplicar', 'Apply')
        }}</Button>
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
dialog:has(.key-editor) {
  width: min(468px, calc(100% - 20px));
  scrollbar-width: thin;
}
.key-editor {
  grid-template-columns: minmax(0, 1fr);
}
.key-summary {
  display: grid;
  grid-template-columns: 31% minmax(0, 1fr);
  gap: 16px;
  align-items: center;
}
.key-summary .pad.preview {
  width: 100%;
  min-height: 96px;
  height: 100%;
  padding: 8px;
  gap: 5px;
  overflow: hidden;
  border-radius: 15px;
}
.key-summary .preview .symbol {
  height: 32px;
  max-width: 100%;
  font-size: 21px;
}
.key-summary .preview svg {
  width: 30px;
  height: 30px;
}
.key-summary .preview .caption {
  font-size: 13px;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  text-align: center;
  overflow: hidden;
}
.key-summary .position {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
  font-variant-numeric: tabular-nums;
}
.key-summary .position button {
  display: grid;
  place-items: center;
  border-radius: 8px;
  background: #262930;
  width: 36px;
  height: 34px;
  color: #f3f4f8;
}
.key-editor .base-tabs__list {
  display: grid;
  grid-template-columns: 1fr 1fr;
  position: relative;
  isolation: isolate;
  gap: 4px;
  border-radius: 11px;
  background: #101216;
  padding: 4px;
}
.key-editor .base-tabs__tab {
  background: none;
  font-size: 14px;
  min-width: 0;
  padding: 0 4px;
  height: 36px;
}
.key-editor .base-tabs__tab[aria-selected='true'] {
  color: var(--accent);
  background: transparent;
}
.key-editor .base-tabs__list::before {
  content: '';
  position: absolute;
  inset: 4px auto 4px 4px;
  width: calc(50% - 6px);
  z-index: -1;
  border-radius: 8px;
  background: #2b2f36;
  transition: transform 0.21s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.key-editor .base-tabs__list:has([role='tab']:nth-child(2)[aria-selected='true'])::before {
  transform: translateX(calc(100% + 4px));
}
.key-pane {
  display: grid;
  gap: 12px;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
  animation: pane-in 0.18s ease-out;
}
.key-actions {
  position: sticky;
  bottom: -1px;
  background: #191b20;
  z-index: 2;
  border-top: 1px solid var(--border);
  padding-top: 12px;
  margin-top: 4px;
}
.key-editor .swatch {
  min-width: 0;
}
.key-editor fieldset {
  min-width: 0;
}
@media (max-width: 420px) {
  .key-summary {
    gap: 10px;
  }
  .key-summary .position {
    font-size: 12px;
  }
  .key-editor .base-tabs__tab {
    font-size: 13px;
  }
  .key-editor .swatch {
    height: 33px;
  }
  dialog:has(.key-editor) {
    padding: 14px;
  }
  .key-editor .danger {
    font-size: 13px;
  }
}
</style>
