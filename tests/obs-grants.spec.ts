import { expect, test } from '@playwright/test'

test('an open plugin refreshes grant changes and drops cached data when read is revoked', async ({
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
    grantRevision: 1,
  }
  let read = true
  let denied = false
  let refreshedAfterDenial = false
  let record = false
  await page.addInitScript(() => {
    if (window === top) localStorage.setItem('language', 'en')
  })
  await page.route('**/api/desk', async (route) => {
    const snapshot = await (await route.fetch()).json()
    await route.fulfill({
      json: {
        ...snapshot,
        board: { title: 'Paired', columns: 4, pads: [], pages: [] },
        host: false,
        lan: true,
        devices: 1,
        panelShortcuts: ['obs'],
        unavailablePanels: [],
        pluginGrantVersion: state.grantRevision,
      },
    })
  })
  await page.route('**/api/plugin', (route) => {
    const { plugin, command, id, args: body } = route.request().postDataJSON()
    expect({ plugin, command, id }).toEqual({
      plugin: 'obs',
      command: 'obs.control',
      id: '@panel:obs',
    })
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
          operations: [...Object.keys(readData), 'SetInputMute', 'StartRecord'].map((name) => {
            const audio = name === 'SetInputMute'
            const recording = name === 'StartRecord'
            const permitted = recording ? record : audio || read
            return {
              name,
              category: recording ? 'record' : audio ? 'inputs' : 'scenes',
              scope: recording ? 'record' : audio ? 'audio' : 'read',
              since: '5.0',
              input: [],
              permitted,
              available: permitted,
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
  const frame = page.frameLocator('iframe[title="obs"]')
  await page.getByRole('button', { name: 'OBS Studio', exact: true }).click()
  const button = (name: string) => frame.getByRole('button', { name, exact: true })
  await expect(frame.getByRole('meter', { name: input })).toHaveCount(1)
  await expect(frame.getByText(source, { exact: true })).toBeVisible()
  await button('Operations').click()
  await expect(frame.locator('.executor details pre')).toContainText(scene)
  // No request fails, no page reloads and read remains granted throughout both changes.
  await button('Outputs').click()
  const start = frame
    .getByRole('group', { name: 'Recording' })
    .getByRole('button', { name: 'Start' })
  await expect(start).toBeDisabled()
  record = true
  state.grantRevision++
  await expect(start).toBeEnabled()
  await page.waitForResponse((r) => r.url().endsWith('/api/desk'))
  await expect(start).toBeEnabled()
  record = false
  state.grantRevision++
  await expect(start).toBeDisabled()
  await button('Scenes').click()
  await expect(frame.getByText(source, { exact: true })).toBeVisible()

  // Keep the OBS panel mounted. The owner removes only the read scope.
  read = false
  state.grantRevision++
  await expect.poll(() => refreshedAfterDenial, { timeout: 9000 }).toBe(true)
  const main = frame.getByRole('main')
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

test('a grant revision crossing a successful write hides the reply and warns before retry', async ({
  page,
}) => {
  let revision = 1
  let writes = 0
  await page.addInitScript(() => {
    if (window === top) localStorage.setItem('language', 'en')
  })
  await page.route('**/api/desk', async (route) => {
    const snapshot = await (await route.fetch()).json()
    await route.fulfill({
      json: {
        ...snapshot,
        board: { title: 'Paired ' + revision, columns: 4, pads: [], pages: [] },
        host: false,
        panelShortcuts: ['obs'],
        pluginGrantVersion: revision,
      },
    })
  })
  await page.route('**/api/plugin', async (route) => {
    const { args } = route.request().postDataJSON()
    if (args.op === 'inventory')
      return route.fulfill({
        json: {
          configured: true,
          connected: true,
          grantRevision: 2,
          operations: [
            {
              name: 'StartRecord',
              category: 'record',
              scope: 'record',
              input: [],
              permitted: true,
              available: true,
            },
          ],
          events: [],
          imageFormats: [],
        },
      })
    expect(args).toMatchObject({ op: 'call', operation: 'StartRecord' })
    writes++
    // The plugin already saw grant 2. The board catches up while the reply is in flight.
    revision = 2
    await expect(page.locator('.plugin-location')).toContainText('Paired 2')
    await route.fulfill({ json: { data: { marker: 'stale success payload' } } })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'OBS Studio', exact: true }).click()
  const frame = page.frameLocator('iframe[title="obs"]')
  const button = (name: string) => frame.getByRole('button', { name, exact: true })
  await button('Outputs').click()
  await frame
    .getByRole('group', { name: 'Recording' })
    .getByRole('button', { name: 'Start' })
    .click()
  await button('Run').click()
  await expect(frame.getByRole('alert')).toContainText(
    'Permissions changed. Check the result before trying again.',
  )
  await expect(frame.getByRole('main')).not.toContainText('stale success payload')
  expect(writes).toBe(1)
})
