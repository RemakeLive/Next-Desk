import { test, expect } from '@playwright/test'

test('local Program preview needs a click, stops on exit or collection switch and rejects late frames', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (window === top) localStorage.setItem('language', 'en')
  })
  await page.route('**/api/desk', async (route) => {
    const state = await (await route.fetch()).json()
    await route.fulfill({
      json: {
        ...state,
        board: { title: 'Studio', columns: 4, pads: [], pages: [] },
        host: true,
        panelShortcuts: ['obs'],
        unavailablePanels: [],
      },
    })
  })
  let epoch = 0,
    starts = 0,
    frames = 0,
    stops = 0
  let release: () => void = () => {}
  const block = new Promise<void>((r) => {
    release = r
  })
  const image =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg=='
  await page.route('**/api/plugin', async (route) => {
    const args = route.request().postDataJSON().args
    const state = {
      collectionEpoch: epoch,
      configured: true,
      connected: true,
      capabilitiesStale: false,
      transitioning: false,
      obsVersion: '33-test',
      grantRevision: 0,
      programPreview: true,
      imageFormats: [],
      cursor: 0,
      events: [],
      operations: [
        {
          name: 'GetSceneList',
          category: 'scenes',
          scope: 'read',
          permitted: true,
          available: true,
          input: [],
        },
      ],
    }
    let json: unknown
    switch (args.op) {
      case 'inventory':
      case 'events':
        json = state
        break
      case 'batch':
        json = {
          results: [
            {
              ok: true,
              operation: 'GetSceneList',
              data: { currentProgramSceneName: 'Test', scenes: [{ sceneName: 'Test' }] },
            },
          ],
        }
        break
      case 'previewstart':
        expect(args.collectionEpoch).toBe(epoch)
        json = { session: 'test-' + ++starts }
        break
      case 'previewframe':
        frames++
        if (frames === 2) await block
        json = { sequence: frames, image }
        break
      case 'previewstop':
        stops++
        json = {}
        break
      default:
        throw Error('unexpected operation ' + args.op)
    }
    await route.fulfill({ json })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'OBS Studio', exact: true }).click()
  const frame = page.frameLocator('iframe[title="obs"]')
  const button = (name: string) => frame.getByRole('button', { name, exact: true })
  const start = button('Watch local Program without audio')
  const picture = frame.locator('.obs-feed canvas')
  await expect(start).toBeEnabled()
  expect(starts).toBe(0)
  await start.click()
  await expect(picture).toBeVisible()
  await expect.poll(() => frames).toBe(2)
  epoch++
  await expect(picture).toHaveCount(0)
  await expect.poll(() => stops).toBe(1)
  release()
  await expect(start).toBeEnabled()
  expect(starts).toBe(1)
  await start.click()
  await expect.poll(() => frames).toBeGreaterThan(4)
  await button('Stop Program preview').click()
  await expect(picture).toHaveCount(0)
  await expect.poll(() => stops).toBe(2)
  await start.click()
  await expect(picture).toBeVisible()
  await button('Audio').click()
  await expect.poll(() => stops).toBe(3)
  await button('Scenes').click()
  await expect(start).toBeEnabled()
  expect(starts).toBe(3)
})
