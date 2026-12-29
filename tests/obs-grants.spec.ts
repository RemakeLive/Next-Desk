import { expect, test } from '@playwright/test'

test('a paired phone drops cached OBS data when read is revoked but audio remains', async ({
  page,
}) => {
  const scene = 'Private synthetic scene'
  const source = 'Private synthetic source'
  const input = 'Private synthetic tone'
  const readData: Record<string, unknown> = {
    GetSceneList: { currentProgramSceneName: scene, scenes: [{ sceneName: scene }] },
    GetSceneItemList: {
      sceneItems: [{ sceneItemId: 1, sourceName: source, sceneItemEnabled: true }],
    },
    GetInputList: { inputs: [{ inputName: input }] },
  }
  const state = {
    connected: true,
    transitioning: false,
    capabilitiesStale: false,
    collectionEpoch: 0,
  }
  let read = true
  let denied = false
  let refreshedAfterDenial = false
  await page.addInitScript(() => localStorage.setItem('language', 'en'))
  await page.route('**/api/desk', (route) =>
    route.fulfill({
      json: {
        board: { title: 'Paired', columns: 4, pads: [], pages: [] },
        catalogVersion: 'fixture',
        revision: 1,
        host: false,
        lan: true,
        devices: 1,
        values: {},
        obsEnabled: true,
      },
    }),
  )
  await page.route('**/api/catalog', (route) =>
    route.fulfill({ json: { plugins: [], version: 'fixture' } }),
  )
  await page.route('**/api/obs', (route) => {
    const body = route.request().postDataJSON()
    if (body.op === 'inventory') {
      if (denied) refreshedAfterDenial = true
      return route.fulfill({
        json: {
          ...state,
          configured: true,
          obsVersion: '32-fixture',
          webSocketVersion: '5.8',
          imageFormats: [],
          cursor: read ? 0 : 2,
          operations: [...Object.keys(readData), 'SetInputMute'].map((name) => {
            const audio = name === 'SetInputMute'
            return {
              name,
              category: audio ? 'inputs' : 'scenes',
              scope: audio ? 'audio' : 'read',
              since: '5.0',
              input: [],
              permitted: audio || read,
              available: audio || read,
            }
          }),
          events: [
            { name: 'InputVolumeMeters', category: 'inputs', scope: 'read', permitted: read },
          ],
        },
      })
    }
    if (body.op === 'events' && !read) {
      denied = true
      return route.fulfill({ status: 403, json: { error: 'No permission.' } })
    }
    if (body.op === 'events') {
      return route.fulfill({
        json: {
          ...state,
          cursor: 2,
          gap: false,
          meters: { inputs: [{ inputName: input, inputLevelsMul: [[0.1, 0.3, 0.3]] }] },
          events: body.after
            ? []
            : [{ id: 1, type: 'CurrentProgramSceneChanged', data: { sceneName: scene } }],
        },
      })
    }
    if (read && body.op === 'batch') {
      return route.fulfill({
        json: {
          results: body.calls.map(({ operation }: { operation: string }) => ({
            operation,
            data: readData[operation],
            ok: true,
            status: 'succeeded',
          })),
        },
      })
    }
    return route.fulfill({ status: 403, json: { error: 'No permission.' } })
  })

  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('OBS Studio').click()
  await expect(page.getByRole('meter', { name: input })).toHaveCount(1)
  await expect(page.getByText(source, { exact: true })).toBeVisible()
  await button('Operations').click()
  await expect(page.locator('.executor details pre')).toContainText(scene)
  await button('Scenes').click()

  // Keep the OBS panel mounted. The owner removes only the read scope.
  read = false
  await expect.poll(() => refreshedAfterDenial, { timeout: 9000 }).toBe(true)
  const main = page.getByRole('main')
  await expect(main.getByRole('meter')).toHaveCount(0)
  await expect(main).not.toContainText(source)
  await expect(main).not.toContainText(scene)
  await button('Audio').click()
  await expect(main.getByRole('meter')).toHaveCount(0)
  await expect(main).not.toContainText(input)
  await button('Operations').click()
  await expect(main).not.toContainText(scene)
  await expect(main).not.toContainText('Recent events')
})
