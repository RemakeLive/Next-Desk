<script setup lang="ts">
import { ink } from './theme.ts'
import { ref, computed } from 'vue'
import { Button, TextField } from '@remakelive/ui'
import { Tabs, SchemaForm, type JsonObject } from '@remakelive/ui/advanced'
import { LayoutGrid, ChevronDown, Settings as Gear, Check, Trash2, CopyPlus } from '@lucide/vue'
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
  plugins,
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
  revision: number
  icons?: Record<string, string>
  pads: Pad[]
  index: number
  columns: number
  settingsIndex?: number | null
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
const positioning = ref(false)
const slots = computed(() => {
  const items = props.pads.slice()
  if (original) items.splice(props.index, 1)
  items.splice(position.value, 0, item.value)
  const entries = items.map((pad, index) => ({ pad, index }))
  entries.splice(props.settingsIndex ?? entries.length, 0, {
    pad: {
      id: '@settings',
      label: tr('Ajustes', 'Settings'),
      color: '#bbc1cb',
      action: '',
      value: '',
    },
    index: -1,
  })
  return entries
})
function place(index: number) {
  position.value = index
  positioning.value = false
}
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
          :class="{ solid: def.keyStyle === 'solid', darkTone: ink(item.color) === '#fff' }"
          :style="{ '--tone': item.color, '--ink': ink(item.color) }"
        >
          <PadFace :pad="preview" :icons="images" :now="0" />
        </div>
        <div class="key-name min-w-0">
          <label
            >{{ tr('Nombre', 'Name')
            }}<TextField
              :model-value="padLabel(item)"
              @update:model-value="item.label = $event"
              maxlength="36"
              required
          /></label>
          <button
            v-if="pads.length > (original ? 1 : 0)"
            type="button"
            class="position"
            :aria-expanded="positioning"
            @click="positioning = !positioning"
          >
            <LayoutGrid :size="16" />{{ tr('Posición', 'Position') }} {{ position + 1 }} /
            {{ slots.length - 1 }}<ChevronDown :size="16" />
          </button>
        </div>
      </div>
      <div
        v-if="positioning"
        class="slot-map"
        :style="{ '--cols': columns }"
        role="group"
        :aria-label="tr('Posición', 'Position')"
      >
        <button
          v-for="{ pad, index: i } in slots"
          type="button"
          :key="pad.id"
          :disabled="i < 0"
          :aria-pressed="i === position"
          :title="padLabel(pad)"
          :aria-label="
            i < 0 ? pad.label : tr('Posición', 'Position') + ' ' + (i + 1) + ' · ' + padLabel(pad)
          "
          :style="{ color: pad.color }"
          @click="place(i)"
        >
          <Gear v-if="i < 0" :size="16" />
          <img v-else-if="pad.imageId" :src="images[pad.imageId]" alt="" />
          <span v-else-if="pad.symbol">{{ pad.symbol }}</span>
          <component v-else :is="iconFor(catalog.get(pad.action)?.icon)" :size="16" />
          <small v-if="i >= 0">{{ i + 1 }}</small>
        </button>
      </div>
      <Tabs v-model="tab" :tabs="sections" :label="tr('Secciones', 'Sections')" />
      <div class="key-pane" v-show="tab === 'config'" @invalid.capture="tab = 'config'">
        <div class="action-select min-w-0">
          <span>{{ tr('Acción', 'Action') }}</span>
          <button
            type="button"
            class="flex items-center gap-3"
            :aria-label="tr('Cambiar acción', 'Change action')"
            :disabled="iconPending"
            @click="picking = true"
          >
            <component :is="iconFor(def.icon)" :size="20" />
            <span class="grid min-w-0 gap-1">
              <strong>{{ title(def.id) }}</strong>
              <small>{{ localize(plugins.get(def.plugin)?.title, def.plugin) }}</small>
            </span>
            <Search class="ml-auto" :size="18" />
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
          :plugin="def.plugin"
          :filter="model.kind"
          :revision="revision"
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
.action-select > span {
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
  text-align: left;
  overflow-wrap: anywhere;
}
.action-select strong {
  font-size: 15px;
  font-weight: 600;
}
.action-select small {
  font-size: 13px;
  color: var(--muted);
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
  scroll-padding-bottom: 76px;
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
  border-radius: 10px;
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
  gap: 8px;
  color: #c5cbd5;
  margin-top: 6px;
  width: 100%;
  min-height: 40px;
  background: #252830;
  border-radius: 9px;
  padding: 0 10px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.position svg:last-child {
  margin-left: auto;
  transition: transform 0.18s;
}
.position[aria-expanded='true'] svg:last-child {
  transform: rotate(180deg);
}
.slot-map {
  display: grid;
  grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
  gap: 5px;
  max-height: 230px;
  overflow: auto;
  padding: 3px;
  animation: pane-in 0.18s ease-out;
}
.slot-map button {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 4px;
  min-width: 0;
  overflow: hidden;
  border-radius: 9px;
  background: #252830;
  min-height: 42px;
  border: 1px solid #ffffff0b;
}
.slot-map button[aria-pressed='true'],
.slot-map button:enabled:hover {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, #17191e);
}
.slot-map img {
  width: 18px;
  height: 18px;
  object-fit: contain;
}
.slot-map small {
  font-size: 11px;
  color: var(--muted);
}
.slot-map span {
  overflow: hidden;
  max-width: 22px;
}
@media (max-width: 640px) and (orientation: portrait) {
  .slot-map {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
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
  background: #191c21;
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
@media (min-width: 760px) {
  dialog:has(.key-editor) {
    width: min(736px, calc(100% - 32px));
  }
  .key-editor {
    grid-template-columns: 188px minmax(0, 1fr);
    grid-template-rows: auto 1fr;
    column-gap: 24px;
  }
  .key-summary {
    grid-column: 1;
    grid-row: 1 / 3;
    align-self: start;
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
  .key-summary .pad.preview {
    height: 132px;
  }
  .key-editor > .base-tabs {
    grid-column: 2;
    grid-row: 1;
  }
  .key-pane {
    grid-column: 2;
    grid-row: 2;
    align-content: start;
  }
  .key-editor > :is(.slot-map, .key-actions, [role='alert']) {
    grid-column: 1 / -1;
  }
}
@media (max-width: 420px) {
  .key-summary {
    gap: 10px;
  }
  .key-summary .position {
    font-size: 12px;
  }
  .key-editor .base-tabs__list .base-tabs__tab {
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
