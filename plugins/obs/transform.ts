import { layerOf, type Edit } from '@remakelive/obs-studio-ui'
import type { Data } from './model.ts'

const bounds = new Set([
  'OBS_BOUNDS_STRETCH',
  'OBS_BOUNDS_SCALE_INNER',
  'OBS_BOUNDS_SCALE_OUTER',
  'OBS_BOUNDS_SCALE_TO_WIDTH',
  'OBS_BOUNDS_SCALE_TO_HEIGHT',
  'OBS_BOUNDS_MAX_ONLY',
])
const crops = ['cropLeft', 'cropRight', 'cropTop', 'cropBottom'] as const
export type Patch = Record<string, number>
export type Change = { layer: Edit['layer']; patch: Patch }

// The canvas uses positive local dimensions. OBS uses signed unbounded box
// scales, but an explicit bounds rectangle is independent of content flips.
export function canvasItem(item: Data): Data | undefined {
  const t = item.sceneItemTransform as Record<string, number> | undefined
  if (
    !t ||
    !Number.isInteger(t.alignment) ||
    ![0, 1, 2, 4, 5, 6, 8, 9, 10].includes(t.alignment) ||
    ![t.sourceWidth, t.sourceHeight, t.scaleX, t.scaleY].every(Number.isFinite) ||
    !t.scaleX ||
    !t.scaleY ||
    !crops.every((k) => Number.isInteger(t[k]) && t[k] >= 0) ||
    t.cropLeft + t.cropRight >= t.sourceWidth ||
    t.cropTop + t.cropBottom >= t.sourceHeight
  )
    return
  const type = String(t.boundsType)
  const bounded = type !== 'OBS_BOUNDS_NONE'
  if (
    bounded &&
    (!bounds.has(type) ||
      !Number.isFinite(t.boundsWidth) ||
      !Number.isFinite(t.boundsHeight) ||
      t.boundsWidth < 1 ||
      t.boundsHeight < 1)
  )
    return
  let alignment = t.alignment
  if (!bounded && t.scaleX < 0 && alignment & 3) alignment ^= 3
  if (!bounded && t.scaleY < 0 && alignment & 12) alignment ^= 12
  return {
    ...item,
    // Only the outer group is an item of this scene. Never address a child
    // using its parent's scene or substitute an ID from another namespace.
    isGroup: false,
    inputKind: JSON.stringify([
      item.inputKind,
      item.isGroup,
      type,
      t.boundsAlignment,
      t.cropToBounds,
      t.sourceWidth,
      t.sourceHeight,
      ...crops.map((k) => t[k]),
      t.scaleX,
      t.scaleY,
      t.alignment,
    ]),
    sceneItemTransform: {
      ...t,
      alignment,
      boundsType: 'OBS_BOUNDS_NONE',
      ...(bounded
        ? {
            sourceWidth: t.boundsWidth,
            sourceHeight: t.boundsHeight,
            cropLeft: 0,
            cropTop: 0,
            cropRight: 0,
            cropBottom: 0,
            scaleX: 1,
            scaleY: 1,
          }
        : { scaleX: Math.abs(t.scaleX), scaleY: Math.abs(t.scaleY) }),
    },
  }
}
export function nativeLayer(item: Data) {
  const projected = canvasItem(item)
  return projected && layerOf(projected)
}
export function fields(item: Data): Patch {
  const t = item.sceneItemTransform as Record<string, number>
  const size =
    String(t.boundsType) === 'OBS_BOUNDS_NONE'
      ? ['scaleX', 'scaleY']
      : ['boundsWidth', 'boundsHeight']
  return Object.fromEntries(
    ['positionX', 'positionY', 'rotation', ...size, ...crops].map((k) => [k, t[k]]),
  )
}
export function gesture(item: Data, edit: Edit): Change {
  const t = fields(item)
  const { positionX, positionY, rotation, scaleX, scaleY } = edit.pose
  const size: Patch =
    'boundsWidth' in t
      ? { boundsWidth: t.boundsWidth * scaleX, boundsHeight: t.boundsHeight * scaleY }
      : { scaleX: Math.sign(t.scaleX) * scaleX, scaleY: Math.sign(t.scaleY) * scaleY }
  return { layer: edit.layer, patch: { ...t, positionX, positionY, rotation, ...size } }
}
export function changes(item: Data, patch: Patch): Patch | undefined {
  if (!nativeLayer(item)) return
  const before = fields(item)
  if (
    !Object.entries(patch).every(
      ([key, value]) => Object.hasOwn(before, key) && Number.isFinite(value),
    )
  )
    return
  if (
    !nativeLayer({
      ...item,
      sceneItemTransform: { ...(item.sceneItemTransform as Data), ...patch },
    })
  )
    return
  return Object.fromEntries(Object.entries(patch).filter(([key, value]) => before[key] !== value))
}
export function confirmed(before: Data, after: Data, patch: Patch) {
  const next = nativeLayer(after)
  const original = before.sceneItemTransform as Data
  const saved = after.sceneItemTransform as Data
  if (
    !next ||
    next.locked ||
    before.sourceName !== after.sourceName ||
    before.sourceUuid !== after.sourceUuid ||
    before.isGroup !== after.isGroup ||
    before.sceneItemIndex !== after.sceneItemIndex ||
    [
      'boundsType',
      'boundsAlignment',
      'alignment',
      'cropToBounds',
      'sourceWidth',
      'sourceHeight',
    ].some((k) => original[k] !== saved[k])
  )
    return
  const actual = fields(after)
  if (
    !Object.entries({ ...fields(before), ...patch }).every(([k, value]) => {
      const diff = actual[k] - value
      return Math.abs(k === 'rotation' ? diff - 360 * Math.round(diff / 360) : diff) < 0.001
    })
  )
    return
  return { layer: next, patch: fields(before) }
}
