<script setup lang="ts">
import { ref, computed } from 'vue'
import { Button, TextField } from '@remakelive/ui'
import {
  Pencil,
  Plus,
  Keyboard,
  Smartphone,
  Check,
  RotateCcw,
  MousePointerClick,
  WifiOff,
  Hourglass,
  Monitor,
  Radio,
  Activity,
} from '@lucide/vue'
import { useDesk } from './useDesk.ts'
import { keys, actions, capacity, type Pad } from './deck.ts'
import PadFace from './PadFace.vue'
import PadEditor from './PadEditor.vue'
import PairDevice from './PairDevice.vue'
const {
  desk,
  board,
  draft,
  editing,
  working,
  feedback,
  error,
  active,
  now,
  shortcuts,
  modal,
  offline,
  api,
  edit,
  cancel,
  save,
  run,
  toggleShortcuts,
} = useDesk()
const index = ref(0)
const timeFormat = new Intl.DateTimeFormat('es', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})
const time = computed(() => timeFormat.format(now.value))
function openPad(i: number) {
  if (!editing.value) edit()
  index.value = i
  modal.value = 'pad'
}
function apply(pads: Pad[]) {
  if (draft.value) draft.value.pads = pads
  modal.value = null
}
function label(pad: Pad) {
  if (editing.value) return 'Editar ' + pad.label
  if (pad.action === 'timer' && (desk.value?.values[pad.id] ?? 0) > now.value)
    return 'Detener ' + pad.label
  return pad.label
}
</script>
<template>
  <header>
    <div class="top flex items-center justify-between">
      <div class="identity flex items-center gap-3">
        <img src="/icon.svg" width="29" height="29" alt="" />Next Desk
      </div>
      <div class="tools flex items-center gap-5">
        <span
          class="connected inline-flex items-center gap-2"
          :class="{ offline: offline || !desk }"
          ><i></i
          >{{
            offline
              ? 'Sin conexión'
              : desk
                ? desk.host
                  ? 'Equipo local'
                  : 'Móvil vinculado'
                : 'Conectando'
          }}</span
        >
        <Button v-if="desk?.host" class="subtle" aria-label="Vincular móvil" @click="modal = 'pair'"
          ><template #icon><Smartphone :size="17" /></template
          ><span class="pair-label">Vincular móvil</span></Button
        >
      </div>
    </div>
  </header>
  <main v-if="board && desk" class="workspace">
    <section class="toolbar flex items-center justify-between gap-3">
      <div v-if="draft" class="title-input">
        <TextField v-model="draft.title" maxlength="48" aria-label="Nombre del panel" />
      </div>
      <h1 v-else class="ts-title">{{ board.title }}</h1>
      <div v-if="editing" class="flex items-center gap-2">
        <Button class="subtle" :disabled="working" @click="cancel">Cancelar</Button>
        <Button class="primary" :disabled="working" @click="save"
          ><template #icon><Check :size="18" /></template>Guardar</Button
        >
      </div>
      <Button
        v-else-if="desk.host"
        class="primary ts-button"
        :disabled="working || offline"
        @click="edit"
        ><template #icon><Pencil :size="16" /></template>Editar panel</Button
      >
      <span v-else class="inline-flex gap-2 items-center"><Radio :size="16" />Control remoto</span>
    </section>
    <div class="console">
      <section
        class="pads grid grid-cols-4 gap-3"
        :class="{ editing }"
        aria-label="Botones del panel"
      >
        <div v-for="(pad, i) in board.pads" :key="pad.id" class="cell relative">
          <button
            class="pad"
            :class="{
              active: active === pad.id,
              running: pad.action === 'timer' && desk.values[pad.id] > now,
            }"
            :style="{ '--tone': pad.color }"
            :aria-label="label(pad)"
            :title="editing ? 'Editar botón' : actions[pad.action]"
            :aria-keyshortcuts="shortcuts ? keys[i] : undefined"
            @click="editing ? openPad(i) : run(pad)"
          >
            <kbd v-if="shortcuts && !editing">{{ keys[i] }}</kbd>
            <Pencil v-if="editing" class="edit-mark" :size="15" />
            <PadFace :pad="pad" :now="now" :value="desk.values[pad.id]" />
          </button>
          <button
            v-if="!editing && pad.action === 'counter' && desk.values[pad.id]"
            class="reset icon"
            :aria-label="'Reiniciar ' + pad.label"
            @click="run(pad, true)"
          >
            <RotateCcw :size="15" />
          </button>
        </div>
        <button
          v-if="desk.host && board.pads.length < capacity"
          class="add inline-flex flex-col items-center justify-center gap-3"
          @click="openPad(board.pads.length)"
        >
          <Plus :size="26" />Añadir botón
        </button>
      </section>
      <footer class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-2" :class="{ warning: error }" role="status">
          <WifiOff v-if="offline" :size="17" /><MousePointerClick
            v-else-if="editing"
            :size="17"
          /><Activity v-else :size="18" />
          <span>{{
            error || (editing ? 'Selecciona un botón para editarlo' : feedback || 'Panel listo')
          }}</span>
        </div>
        <div class="indicators flex items-center gap-4">
          <button
            class="shortcut inline-flex items-center gap-2"
            :aria-pressed="shortcuts"
            @click="toggleShortcuts"
          >
            <Keyboard :size="17" />Atajos<span class="toggle"></span>
          </button>
          <time>{{ time }}</time>
        </div>
      </footer>
    </div>
    <p v-if="!desk.native" class="notice">
      El control del audio y del reproductor requiere un equipo Linux.
    </p>
    <PadEditor
      v-if="modal === 'pad' && draft"
      :pads="draft.pads"
      :index="index"
      @close="modal = null"
      @apply="apply"
    />
    <PairDevice
      v-if="modal === 'pair'"
      :devices="desk.devices"
      :api="api"
      :now="now"
      :lan="desk.lan"
      @close="modal = null"
    />
  </main>
  <main v-else class="empty grid gap-4">
    <component :is="error ? Monitor : Hourglass" :size="40" />
    <h1>{{ error ? 'Acceso al panel' : 'Cargando el panel' }}</h1>
    <p role="alert">{{ error }}</p>
  </main>
</template>
