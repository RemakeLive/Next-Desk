<script setup lang="ts">
import { preferences, scene, showcase } from './preferences.ts'
import { computed, ref, watch, nextTick, onMounted } from 'vue'
import { Star, ChevronRight, ArrowLeft, History, SearchX } from '@lucide/vue'
import { plugins, catalog, language, localize, tr, type Definition } from './registry.ts'
import { indexCatalog, search } from './search.ts'
import { iconFor } from './icons.ts'
import { padLabel, pageName, type Board } from './deck.ts'
import SearchBox from './SearchBox.vue'
import { Tabs } from '@remakelive/ui/advanced'
import Dialog from './Dialog.vue'
const props = defineProps<{ selected?: string; board?: Board }>()
const emit = defineEmits<{ select: [id: string]; close: [] }>()
const query = ref(scene === 'search' ? '@obs' : ''),
  tab = ref('all'),
  group = ref(''),
  index = ref(0),
  input = ref<InstanceType<typeof SearchBox>>(),
  list = ref<HTMLElement>()
const catalogIndex = computed(() => {
  const board = props.board
  if (!board) return indexCatalog()
  const entries: Definition[] = []
  for (const page of [{ ...board, id: 'home' }, ...board.pages]) {
    const name = pageName(page.id, page.title)
    entries.push({
      id: page.id + '/',
      handler: 'page',
      plugin: '@page',
      icon: 'Folder',
      fields: {},
      title: { es: page.title, en: page.title, [language.value]: name },
      description: { es: 'Página', en: 'Page', [language.value]: tr('Página', 'Page') },
    })
    for (const pad of page.pads) {
      const spec = catalog.get(pad.action)
      if (!spec || spec.handler === 'blank') continue
      entries.push({
        ...spec,
        id: page.id + '/' + pad.id,
        keywords: [spec.id, spec.keywords, ...Object.values(pad.config ?? {})].join(' '),
        title: { es: pad.label, en: pad.label, [language.value]: padLabel(pad) },
        description: {
          es: page.title + ' · ' + spec.title.es,
          en: page.title + ' · ' + spec.title.en,
          [language.value]: name + ' · ' + localize(spec.title),
        },
      })
    }
  }
  return indexCatalog(entries)
})
const key = props.board ? 'board' : 'action'
const prompt = props.board
  ? tr('Buscar en el panel', 'Search board')
  : tr('Buscar acciones', 'Search actions')
function read(key: string): string[] {
  try {
    const data = JSON.parse(preferences.getItem(key) ?? '[]')
    return Array.isArray(data) ? data.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}
const favorites = ref(read(key + '-stars')),
  recent = read(key + '-recent')
const tabs = computed(() => [
  { value: 'all', label: tr('Todas', 'All') },
  { value: 'stars', label: tr('Favoritas', 'Favorites') },
  { value: 'recent', label: tr('Recientes', 'Recent') },
  { value: 'plugins', label: tr('Plugins', 'Plugins') },
])
const browsing = computed(() => tab.value === 'plugins' && !group.value)
const matches = computed(() => {
  const result = search(
    catalogIndex.value,
    query.value,
    tab.value === 'stars' ? '*' : group.value,
    favorites.value,
    recent,
  )
  return tab.value === 'recent'
    ? result
        .filter((a) => recent.includes(a.id))
        .sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id))
    : result
})
function pluginName(id: string) {
  const p = plugins.get(id)
  return localize(p?.shortcut ?? p?.title) || tr('Páginas', 'Pages')
}
const groups = computed(() => {
  const counts = new Map<string, number>()
  for (const a of matches.value) counts.set(a.plugin, (counts.get(a.plugin) ?? 0) + 1)
  return Array.from(counts, ([id, count]) => ({
    id,
    count,
    label: pluginName(id),
    icon: id === '@page' ? 'Folder' : plugins.get(id)?.icon,
  })).sort((a, b) => a.label.localeCompare(b.label, language.value))
})
const results = computed(() => (browsing.value ? groups.value : matches.value))
function navigate(value: string, plugin = '') {
  tab.value = value
  group.value = plugin
  index.value = 0
  if (!showcase && !matchMedia('(pointer:coarse)').matches) input.value?.focus()
}
function pick() {
  const item = results.value[index.value]
  if (!item) return
  if (browsing.value) navigate('plugins', item.id)
  else choose(item.id)
}
function back() {
  if (group.value) navigate('plugins')
  else emit('close')
}
function reset() {
  query.value = ''
  navigate('all')
}
function choose(id?: string) {
  if (!id) return
  preferences.setItem(
    key + '-recent',
    JSON.stringify([id, ...recent.filter((x) => x !== id)].slice(0, 8)),
  )
  emit('select', id)
}
function star(id: string) {
  favorites.value = favorites.value.includes(id)
    ? favorites.value.filter((x) => x !== id)
    : [id, ...favorites.value]
  preferences.setItem(key + '-stars', JSON.stringify(favorites.value))
}
function detail(a: Definition) {
  return (
    localize(a.description) ||
    a.rpc ||
    Object.values(a.fields)
      .map((f) => localize(f.title))
      .join(' · ') ||
    ''
  )
}
function go(i: number) {
  index.value = Math.max(0, Math.min(results.value.length - 1, i))
  nextTick(() => list.value?.children[index.value]?.scrollIntoView({ block: 'nearest' }))
}
watch(results, () => {
  index.value = 0
  if (list.value) list.value.scrollTop = 0
})
onMounted(() => {
  if (!showcase && !matchMedia('(pointer:coarse)').matches) input.value?.focus()
  if (props.selected) go(results.value.findIndex((a) => a.id === props.selected))
})
</script>
<template>
  <Dialog :title="board ? prompt : tr('Elegir acción', 'Choose action')" @close="emit('close')">
    <div class="finder">
      <SearchBox
        ref="input"
        v-model="query"
        :label="prompt"
        :placeholder="browsing ? tr('Buscar plugins', 'Search plugins') : prompt"
        controls="matches"
        :expanded="true"
        :active="results.length ? 'choice-' + index : undefined"
        @move="go(index + $event)"
        @choose="pick"
        @back="back"
      />
      <Tabs
        class="finder-tabs"
        :model-value="tab"
        :tabs="tabs"
        :label="tr('Filtrar resultados', 'Filter results')"
        @update:model-value="navigate($event)"
      />
      <div class="match-info flex items-center gap-2">
        <button
          type="button"
          class="scope-link flex items-center gap-2"
          v-if="group"
          @click="navigate('plugins')"
          :aria-label="tr('Volver a plugins', 'Back to plugins')"
        >
          <ArrowLeft :size="16" /><b>{{ pluginName(group) }}</b>
        </button>
        <span role="status"
          >{{ results.length }}
          {{
            browsing
              ? tr('plugins', 'plugins')
              : board
                ? tr('resultados', 'matches')
                : tr('acciones', 'actions')
          }}</span
        >
        <span v-if="!group" class="key-hint">
          <kbd>↑</kbd><kbd>↓</kbd> {{ tr('Mover', 'Move') }} <kbd>Enter</kbd>
          {{ tr('Elegir', 'Choose') }}
        </span>
      </div>
      <div
        ref="list"
        class="matches"
        :class="{ directory: browsing }"
        id="matches"
        role="listbox"
        :aria-label="tr('Resultados', 'Results')"
      >
        <template v-if="browsing">
          <button
            type="button"
            v-for="(p, i) in groups"
            :key="p.id"
            class="group-item flex items-center gap-2"
            :class="{ focus: index === i }"
            :id="'choice-' + i"
            role="option"
            :aria-label="p.label"
            :aria-selected="index === i"
            @focus="index = i"
            @click="navigate('plugins', p.id)"
          >
            <span class="choice-icon"><component :is="iconFor(p.icon)" :size="20" /></span>
            <strong>{{ p.label }}</strong
            ><small>{{ p.count }}</small
            ><ChevronRight :size="16" />
          </button>
        </template>
        <template v-else>
          <div
            v-for="(a, i) in matches"
            :key="a.id"
            class="match flex items-center"
            :class="{ focus: index === i }"
          >
            <button
              :id="'choice-' + i"
              type="button"
              role="option"
              :aria-selected="a.id === selected"
              class="choice flex items-center gap-3"
              @click="choose(a.id)"
              @focus="index = i"
            >
              <span class="choice-icon"><component :is="iconFor(a.icon)" :size="22" /></span>
              <span class="copy"
                ><strong>{{ localize(a.title) }}</strong
                ><small v-if="!group || detail(a)"
                  ><span v-if="!group">{{ pluginName(a.plugin) }}</span
                  ><span :class="{ 'extra-info': !group && !board }"
                    ><span v-if="!group && detail(a)"> · </span>{{ detail(a) }}</span
                  ></small
                ></span
              >
              <ChevronRight :size="16" />
            </button>
            <button
              type="button"
              class="star"
              :aria-label="tr('Favorita ', 'Favorite ') + localize(a.title)"
              :aria-pressed="favorites.includes(a.id)"
              @click="star(a.id)"
            >
              <Star :size="17" :fill="favorites.includes(a.id) ? 'currentColor' : 'none'" />
            </button>
          </div>
        </template>
      </div>
      <div v-if="!results.length" class="no-results">
        <component
          :is="query ? SearchX : tab === 'recent' ? History : tab === 'stars' ? Star : SearchX"
          :size="25"
        />
        <span>{{
          tab === 'stars' && !favorites.length
            ? tr('Usa la estrella para guardar acciones.', 'Star an action to save it here.')
            : tab === 'recent' && !recent.length
              ? tr('Aquí verás tus últimas selecciones.', 'Your recent choices will appear here.')
              : tr('Sin coincidencias. Prueba otro filtro.', 'No matches. Try a different filter.')
        }}</span>
        <button class="subtle base-button" @click="reset">{{ tr('Ver todas', 'Show all') }}</button>
      </div>
    </div>
  </Dialog>
</template>
<style>
dialog[open]:has(.finder) {
  width: min(640px, calc(100% - 24px));
  overflow: hidden;
  display: flex;
  flex-direction: column;
  height: min(720px, 92dvh);
  padding: 20px;
}
.finder {
  margin-top: 14px;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  gap: 10px;
}
.finder .desk-search {
  flex: none;
}
.finder .base-tabs__list {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  border-bottom: 1px solid var(--border);
}
.finder .base-tabs__tab {
  padding: 0 2px;
  min-width: 0;
  background: none;
  font-size: 14px;
  font-weight: 600;
  color: var(--muted);
  border-radius: 0;
  min-height: 42px;
}
.finder .base-tabs__tab[aria-selected='true'] {
  color: var(--accent);
  box-shadow: inset 0 -2px var(--accent);
}
.key-hint kbd {
  display: inline-block;
  text-align: center;
  font:
    600 12px/18px Figtree,
    sans-serif;
  color: #d7dce5;
  background: #24282e;
  border: 1px solid #3a4049;
  border-radius: 4px;
  min-width: 20px;
  padding: 0 4px;
  margin-left: 3px;
}
.key-hint kbd:last-child {
  margin-left: 12px;
}
.match-info,
.choice small,
.no-results,
.group-item small {
  color: var(--muted);
  font-size: 13px;
}
.match-info {
  min-height: 24px;
  justify-content: space-between;
  padding: 0 4px;
}
.match-info span {
  flex: none;
}
.scope-link {
  color: var(--accent);
  min-width: 0;
  min-height: 32px;
  font-size: 14px;
}
.scope-link b {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.matches {
  overflow-y: auto;
  overscroll-behavior: contain;
  min-height: 0;
  scrollbar-width: thin;
  scrollbar-color: #464c56 transparent;
  scroll-padding: 4px;
}
.matches.directory {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.match,
.group-item {
  border-radius: 8px;
  text-align: left;
  min-width: 0;
}
.group-item {
  padding: 10px;
  min-height: 60px;
  background: #23262c;
}
.group-item small {
  margin-left: auto;
}
.match.focus,
.group-item.focus {
  background: color-mix(in srgb, var(--accent) 9%, #1b1e23);
  box-shadow: inset 3px 0 var(--accent);
}
@media (hover: hover) {
  .match:hover,
  .group-item:hover {
    background: #292e36;
  }
}
.choice {
  flex: 1;
  text-align: left;
  min-width: 0;
  padding: 9px 12px;
}
.choice-icon {
  width: 40px;
  height: 40px;
  flex: none;
  background: #252930;
  border-radius: 8px;
  display: grid;
  place-items: center;
  color: #c2cad5;
}
.group-item .choice-icon {
  background: #16191e;
}
.focus .choice-icon {
  background: var(--accent);
  color: var(--accent-ink, #0c241d);
}
.copy {
  display: grid;
  gap: 3px;
  flex: 1;
  min-width: 0;
}
.copy strong,
.group-item strong {
  font-size: 15px;
  line-height: 1.25;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.copy small {
  line-height: 1.35;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.star {
  width: 44px;
  min-height: 46px;
  align-self: stretch;
  color: #939baa;
  flex: none;
}
.star[aria-pressed='true'] {
  color: #fbd384;
}
.no-results {
  display: grid;
  justify-items: center;
  gap: 12px;
  padding: 16px 0;
  text-align: center;
  overflow: auto;
}
@media (max-width: 600px), (max-height: 540px) {
  dialog[open]:has(.finder) {
    width: 100%;
    max-width: none;
    height: 100dvh;
    max-height: 100dvh;
    border: 0;
    border-radius: 0;
    margin: 0;
    padding: max(10px, env(safe-area-inset-top)) 12px max(8px, env(safe-area-inset-bottom));
  }
  dialog[open]:has(.finder) h2 {
    font-size: 19px;
  }
  .finder {
    gap: 7px;
    margin-top: 9px;
  }
  .finder .base-tabs__tab {
    font-size: clamp(12px, 3.6vw, 14px);
    min-height: 38px;
  }
  .matches.directory {
    grid-template-columns: 1fr;
    align-content: start;
  }
  .choice {
    padding: 9px 0 9px 10px;
    gap: 9px;
  }
  .choice-icon {
    width: 35px;
    height: 35px;
  }
  .choice-icon svg {
    width: 19px;
  }
  .choice > svg,
  .key-hint {
    display: none;
  }
  .match-info {
    font-size: 12px;
  }
  .matches {
    scrollbar-width: none;
  }
  .match + .match {
    border-top: 1px solid #ffffff09;
  }
  .extra-info {
    display: none;
  }
  .copy small {
    font-size: 12px;
    white-space: nowrap;
    text-overflow: ellipsis;
    display: block;
  }
  .copy strong {
    font-size: 15px;
  }
  .finder .base-tabs__list {
    display: flex;
  }
  .finder .base-tabs__tab {
    flex: 1 1 auto;
  }
}
@media (max-height: 480px) {
  dialog[open]:has(.finder) {
    padding-top: 6px;
  }
  dialog[open]:has(.finder) > div:first-child {
    position: absolute;
    right: 10px;
    top: 7px;
  }
  dialog[open]:has(.finder) h2 {
    display: none;
  }
  .finder {
    margin-top: 0;
    gap: 4px;
  }
  .finder .desk-search {
    margin-right: 48px;
  }
  .finder .base-tabs__tab {
    min-height: 32px;
  }
  .match-info {
    min-height: 18px;
  }
}
</style>
