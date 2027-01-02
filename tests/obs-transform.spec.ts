import { test, expect } from '@playwright/test'
import { confirmed, changes } from '../plugins/obs/transform.ts'

function item(positionX = 180, scaleX = 1, isGroup = false) {
  return {
    sceneItemId: 1,
    sceneItemEnabled: true,
    sceneItemLocked: false,
    sourceName: 'Fixture',
    sceneItemIndex: 0,
    isGroup,
    sceneItemTransform: {
      alignment: 5,
      boundsType: 'OBS_BOUNDS_NONE',
      positionX,
      positionY: 0,
      rotation: 0,
      scaleX,
      scaleY: 1,
      cropLeft: 0,
      cropRight: 0,
      cropTop: 0,
      cropBottom: 0,
      sourceWidth: 3840,
      sourceHeight: 2160,
    },
  }
}
test('readback accepts native half-pixel positions but not ignored writes or rounded groups', () => {
  expect(confirmed(item(170), item(180), { positionX: 180.21 })?.patch.positionX).toBe(170)
  expect(confirmed(item(170), item(180.5), { positionX: 180.26 })).toBeDefined()
  expect(confirmed(item(170, 1, true), item(180, 1, true), { positionX: 180.21 })).toBeUndefined()
  expect(confirmed(item(), item(), { positionX: 180.21 })).toBeUndefined()
  expect(confirmed(item(), item(), { scaleX: 0.9995 })).toBeUndefined()
  expect(confirmed(item(), item(181), { positionX: 181, scaleX: 0.9995 })).toBeUndefined()
  expect(confirmed(item(), item(180, Math.fround(0.9995)), { scaleX: 0.9995 })).toBeDefined()
})
test('numeric inspector rejects changed values outside OBS transform limits', () => {
  for (const patch of [
    { positionX: 90002 },
    { rotation: 361 },
    { scaleX: -24 },
    { scaleY: 42 },
    { cropBottom: 2160 },
    { scaleX: 0 },
  ] as Record<string, number>[]) {
    expect(changes(item(), patch)).toBeUndefined()
  }
  expect(changes(item(), { positionX: -90001, rotation: -360, scaleX: -1 })).toBeDefined()
})

test('a concurrent flip of bounded content invalidates a confirmed move', () => {
  const bounded = (x: number, scale: number) => {
    const row = item(x, scale)
    Object.assign(row.sceneItemTransform, {
      boundsType: 'OBS_BOUNDS_SCALE_INNER',
      boundsWidth: 420,
      boundsHeight: 240,
    })
    return row
  }
  expect(confirmed(bounded(20, 1), bounded(180, -1), { positionX: 180 })).toBeUndefined()
  expect(confirmed(bounded(20, 1), bounded(180, 1), { positionX: 180 })).toBeDefined()
})

test('undo only covers submitted changes and rejects an unrelated rounded position', () => {
  const before = item(180.21)
  expect(confirmed(before, item(180, 2), { scaleX: 2 })).toBeUndefined()
  expect(confirmed(before, item(180.21, 2), { scaleX: 2 })?.patch).toEqual({ scaleX: 1 })
})
