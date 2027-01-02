import { expect, test, type Page, type Route } from '@playwright/test'

test('an open plugin refreshes grant changes and drops cached data when read is revoked', async ({
  page,
}) => {
  const scene = 'Private synthetic scene'
  const source = 'Private synthetic source'
  const input = 'Private synthetic tone'
  const readData: Record<string, unknown> = {
    GetRecordStatus: { outputActive: false },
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
  await expect(button('Watch local Program without audio')).toHaveCount(0)
  await expect(frame.getByText(source, { exact: true })).toBeVisible()
  const dockRecord = button('Start Recording')
  await expect(dockRecord).toBeDisabled()
  record = true
  state.grantRevision++
  await expect(dockRecord).toBeEnabled()
  record = false
  state.grantRevision++
  await expect(dockRecord).toBeDisabled()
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

async function revokedCommand(
  page: Page,
  race: 'root-write' | 'batch' | 'event-write' | 'root-read',
) {
  let revision = 1
  let attempts = 0
  let pendingPoll: Route | undefined
  const batch = race === 'batch'
  const read = race === 'root-read'
  const viaEvent = race === 'event-write'
  const operation = read ? 'GetStats' : batch ? 'ToggleRecord' : 'StartRecord'
  const frame = page.frameLocator('iframe[title="obs"]')
  const unavailable = frame.getByText('This operation is unavailable')
  const warning = 'The operation may have completed. Check OBS before trying again.'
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
    const state = {
      connected: true,
      obsVersion: '32-fixture',
      collectionEpoch: 7,
      grantRevision: viaEvent && !attempts ? 1 : 2,
      events: [],
      cursor: 0,
    }
    if (args.op === 'inventory')
      return route.fulfill({
        json: {
          ...state,
          configured: true,
          operations: (viaEvent ? [operation, 'GetStats'] : [operation]).map((name) => ({
            name,
            category: name === 'GetStats' ? 'general' : 'record',
            scope: name === 'GetStats' ? 'read' : 'record',
            input: [],
            permitted: !attempts,
            available: !attempts,
          })),
          imageFormats: [],
        },
      })
    if (args.op === 'events') {
      if (!viaEvent || attempts) return route.fulfill({ json: state })
      pendingPoll = route
      return
    }
    attempts++
    if (batch) {
      expect(args).toMatchObject({ op: 'batch', collectionEpoch: 7, calls: [{ operation }] })
      return route.fulfill({ status: 403, json: { uncertain: true, error: warning } })
    }
    expect(args).toMatchObject({ op: 'call', collectionEpoch: 7, operation })
    if (viaEvent) {
      // Only the plugin learns about revocation before the successful reply.
      await pendingPoll!.fulfill({ json: { ...state, grantRevision: 2 } })
      await expect(unavailable).toBeVisible()
      await expect(page.locator('.plugin-location')).toContainText('Paired 1')
    } else {
      // The plugin already saw grant 2. The board catches up while the reply is in flight.
      revision = 2
      await expect(page.locator('.plugin-location')).toContainText('Paired 2')
    }
    await route.fulfill({ json: { data: { marker: 'stale success payload' } } })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'OBS Studio', exact: true }).click()
  const button = (name: string) => frame.getByRole('button', { name, exact: true })
  if (batch || read) {
    await button('Operations').click()
    await frame.getByLabel('Operation', { exact: true }).selectOption(operation)
    if (batch) await button('Add to batch').click()
    await button(batch ? 'Run batch' : 'Run').click()
  } else {
    await button('Outputs').click()
    await frame
      .getByRole('group', { name: 'Recording' })
      .getByRole('button', { name: 'Start' })
      .click()
    if (viaEvent) await expect.poll(() => !!pendingPoll).toBe(true)
    await button('Run').click()
  }
  const notice =
    race === 'root-write' ? 'Permissions changed. Check the result before trying again.' : warning
  if (!read) await expect(frame.getByRole('alert')).toContainText(notice)
  if (viaEvent) {
    // The reset happened before the reply. The next refresh must retain the warning too.
    await button('Refresh').click()
    await expect(button('Refresh')).toBeEnabled()
  }
  // Wait for the replacement inventory, not just a disabled button during dispatch.
  await expect(unavailable).toBeVisible({ timeout: 9000 })
  await expect(button('Run')).toBeDisabled()
  await expect(frame.getByRole('main')).not.toContainText('stale success payload')
  if (read) await expect(frame.getByRole('main')).not.toContainText('before trying again')
  else await expect(frame.getByRole('alert')).toContainText(notice)
  await expect(button('Run batch')).toHaveCount(0)
  expect(attempts).toBe(1)
}

test('a grant revision crossing a successful write hides the reply and warns before retry', async ({
  page,
}) => {
  await revokedCommand(page, 'root-write')
})

test('an uncertain 403 on a ToggleRecord batch warns even after automatic inventory refresh', async ({
  page,
}) => {
  await revokedCommand(page, 'batch')
})

test('event revocation before a delayed StartRecord success warns even before the board polls', async ({
  page,
}) => {
  await revokedCommand(page, 'event-write')
})

test('a GetStats read crossing a board poll leaves no persistent retry warning', async ({
  page,
}) => {
  await revokedCommand(page, 'root-read')
})
