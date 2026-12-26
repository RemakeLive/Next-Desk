<script setup lang="ts">
import { computed, ref, watch, nextTick, onMounted } from 'vue'
import { Search, Star, X, ChevronRight } from '@lucide/vue'
import { plugins, catalog, language, tr, type Definition } from './registry.ts'
import { indexCatalog, search } from './search.ts'
import { iconFor } from './icons.ts'
import type { Board } from './deck.ts'
import Dialog from './Dialog.vue'
const props = defineProps<{ selected?: string; board?: Board }>()
const emit = defineEmits<{ select: [id: string]; close: [] }>()
const query = ref(''),
  group = ref(''),
  index = ref(0),
  input = ref<HTMLInputElement>(),
  list = ref<HTMLElement>()
const catalogIndex = computed(() => {
  const board = props.board
  if (!board) return indexCatalog()
  const entries: Definition[] = []
  for (const page of [{ ...board, id: 'home' }, ...board.pages]) {
    entries.push({
      id: page.id + '/',
      handler: 'page',
      plugin: '@page',
      icon: 'Folder',
      fields: {},
      title: { es: page.title, en: page.title },
      description: { es: 'Página', en: 'Page' },
    })
    for (const pad of page.pads) {
      const spec = catalog.get(pad.action)
      if (!spec || spec.handler === 'blank') continue
      entries.push({
        ...spec,
        id: page.id + '/' + pad.id,
        keywords: [spec.id, spec.keywords, ...Object.values(pad.config ?? {})].join(' '),
        title: { es: pad.label, en: pad.label },
        description: {
          es: page.title + ' · ' + spec.title.es,
          en: page.title + ' · ' + spec.title.en,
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
    const data = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(data) ? data.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}
const favorites = ref(read(key + '-stars')),
  recent = read(key + '-recent')
const filters = computed(() => [
  { id: '', label: tr('Todas', 'All') },
  { id: '*', label: tr('Favoritas', 'Favorites') },
  ...(props.board ? [{ id: '@page', label: tr('Páginas', 'Pages') }] : []),
  ...[...plugins.values()]
    .filter((p) => !props.board || catalogIndex.value.some((x) => x.action.plugin === p.id))
    .map((p) => ({
      id: p.id,
      label: p.shortcut?.[language.value] ?? p.title[language.value],
    })),
])
const results = computed(() =>
  search(catalogIndex.value, query.value, group.value, favorites.value, recent),
)
function filter(id: string, clear = false) {
  group.value = id
  if (clear) query.value = ''
  input.value?.focus()
}
function choose(id?: string) {
  if (!id) return
  localStorage.setItem(
    key + '-recent',
    JSON.stringify([id, ...recent.filter((x) => x !== id)].slice(0, 8)),
  )
  emit('select', id)
}
function star(id: string) {
  favorites.value = favorites.value.includes(id)
    ? favorites.value.filter((x) => x !== id)
    : [id, ...favorites.value]
  localStorage.setItem(key + '-stars', JSON.stringify(favorites.value))
}
function detail(a: Definition) {
  return (
    (a.description?.[language.value] ??
      a.rpc ??
      Object.values(a.fields)
        .map((f) => f.title[language.value])
        .join(' · ')) ||
    a.id
  )
}
function go(i: number) {
  index.value = Math.max(0, Math.min(results.value.length - 1, i))
  nextTick(() => list.value?.children[index.value]?.scrollIntoView({ block: 'nearest' }))
}
watch(results, () => go(0))
onMounted(() => {
  input.value?.focus()
  if (props.selected) go(results.value.findIndex((a) => a.id === props.selected))
})
</script>
<template>
  <Dialog :title="board ? prompt : tr('Elegir acción', 'Choose action')" @close="emit('close')">
    <div class="finder">
      <div class="query flex items-center gap-2">
        <Search :size="20" />
        <input
          ref="input"
          v-model="query"
          :placeholder="
            board
              ? tr('Página o botón…', 'Page or button…')
              : tr('Acción, @plugin, “frase”, -omitir', 'Action, @plugin, “phrase”, -omit')
          "
          :aria-label="prompt"
          type="search"
          role="combobox"
          aria-expanded="true"
          aria-controls="matches"
          :aria-activedescendant="results.length ? 'choice-' + index : undefined"
          maxlength="120"
          autocomplete="off"
          @keydown.page-down.prevent="go(index + 6)"
          @keydown.page-up.prevent="go(index - 6)"
          @keydown.down.prevent="go(index + 1)"
          @keydown.up.prevent="go(index - 1)"
          @keydown.enter.prevent="choose(results[index]?.id)"
          @keydown.esc="query && ($event.preventDefault(), $event.stopPropagation(), (query = ''))"
        />
        <button v-if="query" :aria-label="tr('Limpiar', 'Clear')" @click="filter(group, true)">
          <X :size="17" />
        </button>
      </div>
      <div class="filters flex gap-2">
        <button
          v-for="f in filters"
          :key="f.id"
          :aria-pressed="group === f.id"
          @click="filter(f.id)"
        >
          {{ f.label }}
        </button>
      </div>
      <div class="match-info flex items-center justify-between">
        <span role="status"
          >{{ results.length }}
          {{ board ? tr('resultados', 'matches') : tr('acciones', 'actions') }}</span
        ><span>↑ ↓ {{ tr('Mover', 'Move') }} · Enter {{ tr('Elegir', 'Choose') }}</span>
      </div>
      <div
        ref="list"
        class="matches"
        id="matches"
        role="listbox"
        :aria-label="tr('Resultados', 'Results')"
      >
        <div
          v-for="(a, i) in results"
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
              ><strong>{{ a.title[language] }}</strong
              ><small
                >{{
                  plugins.get(a.plugin)?.shortcut?.[language] ??
                  plugins.get(a.plugin)?.title[language] ??
                  tr('Navegación', 'Navigation')
                }}
                · {{ detail(a) }}</small
              ></span
            >
            <ChevronRight :size="16" />
          </button>
          <button
            type="button"
            class="star"
            :aria-label="tr('Favorita ', 'Favorite ') + a.title[language]"
            :aria-pressed="favorites.includes(a.id)"
            @click="star(a.id)"
          >
            <Star :size="17" :fill="favorites.includes(a.id) ? 'currentColor' : 'none'" />
          </button>
        </div>
      </div>
      <div v-if="!results.length" class="no-results">
        {{
          group === '*' && !favorites.length
            ? tr(
                'Marca una estrella para guardar tus acciones aquí.',
                'Star an action to save it here.',
              )
            : tr(
                'Sin coincidencias. Prueba otro nombre o filtro.',
                'No matches. Try another name or filter.',
              )
        }}<button class="subtle base-button" @click="filter('', true)">
          {{ tr('Ver todas', 'Show all') }}
        </button>
      </div>
    </div>
  </Dialog>
</template>
<style>
dialog:has(.finder) {
  width: min(680px, calc(100% - 18px));
  overflow: hidden;
}
.finder {
  margin-top: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: min(590px, calc(92dvh - 116px));
}
.query {
  background: #111316;
  border: 1px solid #495058;
  border-radius: 12px;
  padding: 0 12px;
  flex: none;
}
.query:focus-within {
  border-color: var(--accent);
}
.query input {
  background: none;
  border: none;
  outline: none;
  padding: 0 4px;
  min-width: 0;
  height: 46px;
}
.query input::-webkit-search-cancel-button {
  display: none;
}
.filters {
  flex-wrap: wrap;
  flex: none;
}
.filters button {
  background: #2b3038;
  padding: 7px 11px;
  border-radius: 9px;
  font-size: 14px;
}
.filters button[aria-pressed='true'] {
  background: var(--accent);
  color: #182219;
}
.match-info,
.choice small,
.no-results {
  color: var(--muted);
  font-size: 13px;
}
.matches {
  overflow: auto;
  min-height: 0;
  scrollbar-width: thin;
}
.match {
  border-radius: 12px;
  gap: 4px;
}
.match.focus {
  background: #2e333b;
}
.match:hover {
  background: #363c44;
}
.choice {
  flex: 1;
  text-align: left;
  min-width: 0;
  padding: 10px 12px;
}
.choice-icon {
  width: 42px;
  height: 42px;
  flex: none;
  background: #12161c;
  border-radius: 10px;
  display: grid;
  place-items: center;
  color: #b4c3ff;
}
.match.focus .choice-icon {
  color: var(--accent);
}
.copy {
  display: grid;
  gap: 4px;
  flex: 1;
  min-width: 0;
}
.copy small {
  overflow-wrap: anywhere;
}
.star {
  padding: 10px 14px;
  color: #939baa;
}
.star[aria-pressed='true'] {
  color: #fbd384;
}
.no-results {
  display: grid;
  justify-items: center;
  gap: 15px;
  padding: 20px 0;
  text-align: center;
}
@media (max-width: 600px), (max-height: 540px) {
  .filters {
    flex-wrap: nowrap;
    overflow: auto;
    padding-bottom: 4px;
  }
  .filters button {
    white-space: nowrap;
  }
  .choice {
    padding: 8px;
  }
  .choice > svg,
  .match-info span + span {
    display: none;
  }
  .finder {
    gap: 7px;
  }
  .star {
    padding: 9px;
  }
}
</style>
