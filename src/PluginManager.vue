<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { Button } from '@remakelive/ui'
import { Trash2, Upload, RefreshCw } from '@lucide/vue'
import { tr, localize, catalog, plugins, type Text } from './registry.ts'
import { normalize } from './search.ts'
import { compilePanel } from './stage/host.ts'
import SearchBox from './SearchBox.vue'
import { iconFor } from './icons.ts'
const props = defineProps<{
  reload: (data?: Record<string, unknown>) => Promise<void>
  api: <T>(route: string) => Promise<T>
}>()
type Item = {
  id: string
  title: Text
  installed: boolean
  panel: boolean
  icon?: string
  disabled: boolean
  actions: number
}
type Package = {
  manifest: { id: string; title: Text; panel: boolean; actions: { handler: string }[] }
  panel?: string
}
const items = ref<Item[]>([]),
  query = ref(''),
  error = ref(''),
  busy = ref(false),
  success = ref(false),
  remove = ref(''),
  candidate = ref<Package>()
const upload = ref<HTMLInputElement>()
const visible = computed(() =>
  items.value.filter((p) =>
    normalize([p.id, localize(p.title), p.title.es, p.title.en].join(' ')).includes(
      normalize(query.value),
    ),
  ),
)
async function list() {
  items.value = await props.api<Item[]>('manage')
}
onMounted(async () => {
  items.value = [...plugins.values()].map((p) => ({
    ...p,
    installed: false,
    disabled: false,
    actions: p.actions.length,
  }))
  try {
    await list()
  } catch (e) {
    error.value = String(e)
  }
})
async function change(op?: string, id?: string) {
  if (busy.value) return
  error.value = ''
  success.value = false
  busy.value = true
  try {
    await props.reload(
      op ? { op, id, ...(op === 'install' ? { package: candidate.value } : {}) } : undefined,
    )
    remove.value = ''
    candidate.value = undefined
    query.value = ''
    await list()
    success.value = true
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    busy.value = false
  }
}
async function read() {
  const input = upload.value!
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (!files.length) return
  candidate.value = undefined
  error.value = ''
  busy.value = true
  success.value = false
  try {
    const file = files.find((f) => /\.(json|ndplugin)$/i.test(f.name))
    const vue = files.find((f) => f.name === 'Panel.vue')
    const invalid = Error(
      tr(
        'Selecciona un paquete JSON o manifest.json junto con Panel.vue.',
        'Choose a JSON package or manifest.json with Panel.vue.',
      ),
    )
    if (!file || files.length !== (vue ? 2 : 1) || file.size > 1048576 || (vue?.size ?? 0) > 524288)
      throw invalid
    const data = JSON.parse(await file.text())
    const pkg: Package = data.manifest ? data : { manifest: data, panel: await vue?.text() }
    const m = pkg.manifest
    if (
      !m?.id ||
      typeof m.title?.es !== 'string' ||
      typeof m.title?.en !== 'string' ||
      !Array.isArray(m.actions) ||
      !m.actions.every((a) => typeof a?.handler === 'string') ||
      m.panel !== !!pkg.panel
    )
      throw invalid
    if (pkg.panel) await compilePanel(m.id, pkg.panel)
    candidate.value = pkg
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <div class="manager grid gap-3">
    <div class="choices">
      <input
        ref="upload"
        type="file"
        multiple
        accept=".ndplugin,.json,.vue"
        hidden
        @change="read"
      />
      <Button class="primary" :disabled="busy" @click="upload?.click()"
        ><template #icon><Upload :size="16" /></template
        >{{ tr('Instalar archivo', 'Install file') }}</Button
      >
      <Button class="subtle" :disabled="busy" @click="change()"
        ><template #icon><RefreshCw :size="16" /></template
        >{{ tr('Recargar plugins', 'Reload plugins') }}</Button
      >
    </div>
    <p v-if="busy" role="status">{{ tr('Validando…', 'Validating…') }}</p>
    <div v-if="candidate" class="review grid gap-2">
      <strong>{{ localize(candidate.manifest.title) }} · {{ candidate.manifest.id }}</strong>
      <small
        >{{ candidate.manifest.panel ? 'Vue · ' : ''
        }}{{ candidate.manifest.actions.map((a) => a.handler).join(', ') }}</small
      >
      <p>
        {{
          tr(
            'Instala solo archivos de confianza. Los paneles se ejecutan en un marco aislado.',
            'Only install trusted files. Panels run in a sandboxed frame.',
          )
        }}
      </p>
      <div class="choices">
        <Button
          class="primary"
          :disabled="busy"
          @click="change('install', candidate.manifest.id)"
          >{{ tr('Confirmar instalación', 'Confirm install') }}</Button
        >
        <Button class="subtle" @click="candidate = undefined">{{
          tr('Cancelar', 'Cancel')
        }}</Button>
      </div>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="success" role="status">{{ tr('Catálogo actualizado', 'Catalog updated') }}</p>
    <SearchBox
      v-model="query"
      :label="tr('Buscar plugins', 'Search plugins')"
      controls="managed-plugins"
      filter-only
    />
    <small
      >{{ plugins.size }} {{ tr('activos', 'active') }} · {{ catalog.size }}
      {{ tr('acciones', 'actions') }}</small
    >
    <div id="managed-plugins" class="plugin-list">
      <div v-for="p in visible" :key="p.id" class="plugin-row flex items-center gap-2">
        <component :is="iconFor(p.icon)" :size="19" />
        <div>
          <b>{{ localize(p.title) }}</b
          ><small
            >{{ p.id }} · {{ p.actions }} {{ tr('acciones', 'actions') }}
            {{ p.panel ? ' · Vue' : '' }}</small
          >
        </div>
        <button
          v-if="p.installed"
          class="icon"
          :disabled="busy"
          :aria-label="tr('Desinstalar ', 'Uninstall ') + localize(p.title)"
          @click="remove === p.id ? change('remove', p.id) : (remove = p.id)"
        >
          <Trash2 v-if="remove !== p.id" :size="16" /><span v-else>{{
            tr('Quitar', 'Remove')
          }}</span>
        </button>
        <button v-if="remove === p.id" class="subtle base-button" @click="remove = ''">
          {{ tr('Cancelar', 'Cancel') }}
        </button>
        <button
          v-else
          role="switch"
          class="switch"
          :disabled="busy"
          :aria-label="localize(p.title)"
          :aria-checked="!p.disabled"
          @click="change(p.disabled ? 'enable' : 'disable', p.id)"
        ></button>
      </div>
      <p v-if="!visible.length">{{ tr('Sin resultados', 'No matches') }}</p>
    </div>
    <p>
      {{
        tr(
          'Añade una interfaz desde Nueva carpeta → Pantalla. Para desactivar un plugin, quita antes sus botones.',
          'Add a view via New folder → Screen. Remove its buttons before disabling a plugin.',
        )
      }}
    </p>
  </div>
</template>
<style>
.manager,
.plugin-list,
.plugin-row > div {
  min-width: 0;
  overflow-wrap: anywhere;
}
.plugin-row {
  padding: 8px 3px;
  border-bottom: 1px solid var(--border);
  font-size: 14px;
}
.plugin-row > div {
  flex: 1;
}
.plugin-row small {
  display: block;
  opacity: 0.68;
  margin-top: 3px;
}
.plugin-row .icon {
  width: auto;
  min-width: 36px;
  padding: 4px;
}
.switch {
  width: 40px;
  border-radius: 20px;
  background: #4c5159;
  padding: 3px;
  flex: none;
}
.switch::before {
  display: block;
  content: '';
  height: 18px;
  width: 18px;
  border-radius: 50%;
  background: white;
  transition: transform 0.16s ease-out;
}
.switch[aria-checked='true'] {
  background: var(--accent);
}
.switch[aria-checked='true']::before {
  transform: translateX(16px);
  background: #121419;
}
.review {
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 12px;
}
</style>
