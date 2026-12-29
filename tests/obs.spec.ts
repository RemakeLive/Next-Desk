import { spawn, execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'
import type { Socket } from 'node:net'
import { promisify } from 'node:util'
import { expect, test } from '@playwright/test'

const exec = promisify(execFile)
const screenshot =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aClEAAAAASUVORK5CYII='
type Payload = { requestType: string; requestId?: string; requestData?: Record<string, unknown> }
const dummyStreamKey = 'synthetic-obs-secret-never-export'

async function obsFixture() {
  let program = 'Desk A'
  let counts = 0
  let closing = false
  const transportErrors: Error[] = []
  const operations: string[] = []
  const transitions: unknown[] = []
  const volumes: unknown[] = []
  const snapshots: unknown[] = []
  let pendingStats: (() => void) | undefined
  const clients = new Set<Socket>()
  const emitters = new Set<(op: number, data: unknown) => void>()
  const server = createServer()
  server.on('upgrade', (request, socket) => {
    counts += 1
    clients.add(socket as Socket)
    socket.on('close', () => clients.delete(socket as Socket))
    socket.on('error', (error) => {
      if (!closing) transportErrors.push(error)
      socket.destroy()
    })
    const accept = createHash('sha1')
      .update(request.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64')
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' +
        accept +
        '\r\n\r\n',
    )
    function push(op: number, d: unknown) {
      const bytes = Buffer.from(JSON.stringify({ op, d }))
      const header =
        bytes.length < 126
          ? Buffer.from([129, bytes.length])
          : Buffer.from([129, 126, bytes.length >> 8, bytes.length & 255])
      socket.write(Buffer.concat([header, bytes]))
    }
    emitters.add(push)
    socket.on('close', () => emitters.delete(push))
    const supported = [
      'GetVersion',
      'GetSceneList',
      'GetStudioModeEnabled',
      'GetSceneTransitionList',
      'GetCurrentSceneTransition',
      'GetInputList',
      'GetInputVolume',
      'SetInputVolume',
      'GetSceneItemList',
      'GetRecordStatus',
      'GetStreamStatus',
      'GetStreamServiceSettings',
      'GetVirtualCamStatus',
      'GetReplayBufferStatus',
      'SetCurrentProgramScene',
      'SetCurrentSceneTransitionDuration',
      'SetInputSettings',
      'GetSourceScreenshot',
      'GetStats',
    ]
    function respond({ requestType, requestId, requestData }: Payload) {
      operations.push(requestType)
      let responseData: unknown = {}
      switch (requestType) {
        case 'GetVersion':
          responseData = {
            obsVersion: '32.0-fixture',
            obsWebSocketVersion: '5.8.0',
            rpcVersion: 1,
            availableRequests: supported,
            supportedImageFormats: ['png'],
          }
          break
        case 'GetSceneList':
          responseData = {
            currentProgramSceneName: program,
            currentPreviewSceneName: 'Desk A',
            scenes: ['Desk A', 'B: Slides'].map((sceneName) => ({ sceneName })),
          }
          break
        case 'GetStudioModeEnabled':
          responseData = { studioModeEnabled: true }
          break
        case 'GetSceneTransitionList':
          responseData = {
            currentSceneTransitionName: 'Cut',
            currentSceneTransitionDuration: 300,
            transitions: [{ transitionName: 'Cut' }],
          }
          break
        case 'GetInputList':
          responseData = { inputs: [{ inputName: 'Synthetic tone' }] }
          break
        case 'GetSceneItemList':
          responseData = {
            sceneItems: [
              {
                sourceName:
                  requestData?.sceneName === 'B: Slides' ? 'Synthetic slides' : 'Synthetic tone',
                sceneItemId: 1,
                sceneItemEnabled: true,
              },
            ],
          }
          break
        case 'GetStats':
          responseData = { activeFps: 60 }
          break
        case 'GetStreamServiceSettings':
          responseData = {
            streamServiceType: 'rtmp_custom',
            streamServiceSettings: { key: dummyStreamKey },
          }
          break
        case 'GetCurrentSceneTransition':
          responseData = { transitionName: 'Cut', transitionDuration: 300 }
          break
        case 'GetReplayBufferStatus':
          return { requestType, requestId, requestStatus: { result: false, code: 501 } }
        case 'GetInputVolume':
          responseData = { inputVolumeDb: volumes.at(-1) ?? -18 }
          break
        case 'SetInputVolume':
          volumes.push(requestData?.inputVolumeDb)
          break
        case 'GetSourceScreenshot':
          snapshots.push(requestData?.sourceName)
          responseData = { imageData: screenshot }
          break
        case 'SetCurrentProgramScene':
          if (requestData?.sceneName === 'Missing') {
            return { requestType, requestId, requestStatus: { result: false, code: 600 } }
          }
          program = String(requestData?.sceneName)
          push(5, { eventType: 'CurrentProgramSceneChanged', eventData: { sceneName: program } })
          break
        case 'SetCurrentSceneTransitionDuration':
          transitions.push(requestData?.transitionDuration)
          break
        default:
          responseData = { outputActive: false }
      }
      return { requestType, requestId, requestStatus: { result: true, code: 100 }, responseData }
    }
    push(0, { rpcVersion: 1, obsWebSocketVersion: '5.8.0' })
    let buffer = Buffer.alloc(0)
    socket.on('data', (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk])
      while (buffer.length >= 2) {
        const opcode = buffer[0] & 15
        let size = buffer[1] & 127
        const length = size === 126 ? 4 : 2
        if (buffer.length < length + 4) return
        if (size === 126) size = buffer.readUInt16BE(2)
        if (size === 127) {
          socket.destroy()
          return
        }
        const offset = length + 4
        if (buffer.length < offset + size) return
        const mask = buffer.subarray(length, offset)
        const bytes = buffer.subarray(offset, offset + size)
        for (let i = 0; i < size; i += 1) bytes[i] ^= mask[i % 4]
        buffer = buffer.subarray(offset + size)
        if (opcode === 8) {
          socket.end()
          return
        }
        if (opcode !== 1) continue
        const { op, d } = JSON.parse(bytes.toString())
        if (op === 1) {
          push(2, { negotiatedRpcVersion: 1 })
          push(5, {
            eventType: 'InputVolumeMeters',
            eventData: {
              inputs: [{ inputName: 'Synthetic tone', inputLevelsMul: [[0.2, 0.4, 0.4]] }],
            },
          })
        } else if (op === 6 && d.requestType === 'GetStats') {
          const reply = respond(d)
          pendingStats = () => push(7, reply)
        } else if (op === 6) push(7, respond(d))
        else if (op === 8) {
          const results = []
          for (const request of d.requests) {
            const result = respond(request)
            results.push(result)
            if (d.haltOnFailure && !result.requestStatus.result) break
          }
          push(9, { requestId: d.requestId, results })
        }
      }
    })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('Expected OBS fixture port')
  return {
    port: address.port,
    connections: () => counts,
    operations,
    transitions,
    volumes,
    snapshots,
    pendingStats: () => pendingStats,
    transportErrors,
    event: (name: string, data = {}) => {
      for (const push of emitters) push(5, { eventType: name, eventData: data })
    },
    stop: () => {
      closing = true
      const stopped = new Promise<void>((resolve) => server.close(() => resolve()))
      for (const client of clients) client.destroy()
      return stopped
    },
  }
}

test('OBS panel and CLI use the same host session and permission policy', async ({
  page,
}, info) => {
  test.setTimeout(60000)
  const fixture = await obsFixture()
  const temp = await mkdtemp('test-results/obs-fixture-')
  const binary = join(
    'target',
    process.env.CI ? 'release' : 'debug',
    process.platform === 'win32' ? 'next-desk.exe' : 'next-desk',
  )
  const dispatch = spawn(binary, [], {
    env: {
      ...process.env,
      PORT: '0',
      NEXT_DESK_OBS_PORT: String(fixture.port),
      NEXT_DESK_OBS_PASSWORD: '',
      NEXT_DESK_FILE: join(temp, 'board.json'),
      NEXT_DESK_PLUGINS: 'target/e2e/plugins',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const exit = once(dispatch, 'exit')
  const logs: Buffer[] = []
  dispatch.stdout.on('data', (chunk: Buffer) => logs.push(chunk))
  dispatch.stderr.on('data', (chunk: Buffer) => logs.push(chunk))
  try {
    const [output] = await once(dispatch.stdout, 'data')
    const port = /http:\/\/127\.0\.0\.1:(\d+)/.exec(String(output))?.[1]
    expect(port).toBeDefined()
    const url = 'http://127.0.0.1:' + port
    await page.addInitScript(() => localStorage.setItem('language', 'en'))
    const compilers: string[] = []
    page.context().on('request', (request) => {
      const path = new URL(request.url()).pathname
      if (path.endsWith('.wasm') || path.includes('/compiler.worker-')) compilers.push(path)
    })
    await page.goto(url)
    const obs = page.getByRole('button', { name: 'OBS Studio', exact: true })
    await obs.press('Enter')
    await page.keyboard.press('Control+k')
    await expect(page.getByRole('searchbox')).toHaveCount(0)
    const program = page.getByRole('combobox', { name: 'Program', exact: true })
    await expect(program).toHaveValue('Desk A')
    await expect(page.getByRole('spinbutton', { name: 'Duration (ms)' })).toHaveValue('300')
    await program.selectOption('B: Slides')
    await expect(program).toHaveValue('B: Slides')
    await expect.poll(() => fixture.operations.includes('SetCurrentProgramScene')).toBeTruthy()
    const snapshot = page
      .getByRole('group', { name: 'Program', exact: true })
      .getByRole('button', { name: 'Snapshot', exact: true })
    await expect(snapshot).toHaveAttribute('title', 'Snapshot · B: Slides')
    await snapshot.click()
    await expect(page.getByRole('img', { name: 'B: Slides' })).toBeVisible()
    const still = page.getByRole('button', { name: 'Enlarge image · B: Slides', exact: true })
    await still.press('Enter')
    const enlarged = page.getByRole('dialog', { name: 'Snapshot · B: Slides' })
    await expect(enlarged.getByRole('img', { name: 'B: Slides' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(enlarged).toHaveCount(0)
    await expect(still).toBeFocused()
    expect(fixture.snapshots).toEqual(['B: Slides'])
    await expect(page.getByText('Synthetic tone', { exact: true })).toBeVisible()
    const editor = page
      .locator('.obs-card')
      .filter({ has: page.getByRole('heading', { name: 'Items and sources' }) })
    await editor.getByRole('combobox').selectOption('B: Slides')
    await expect(editor.getByText('Synthetic tone', { exact: true })).toHaveCount(0)
    await expect(editor.getByText('Synthetic slides', { exact: true })).toBeVisible()
    await page.screenshot({ path: info.outputPath('obs-scenes.png'), fullPage: true })
    for (const [width, height] of [
      [320, 568],
      [568, 320],
      [768, 1024],
      [1440, 900],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height })
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      await expect(program).toBeVisible()
      const studio = page.getByRole('checkbox', { name: 'Studio Mode', exact: true })
      // A collision with the generic UI switch class used to stack the label one letter per line.
      const studioLabel = await studio.evaluate((input) => input.closest('label')!.clientHeight)
      expect(studioLabel).toBeLessThan(64)
      await expect(page.getByRole('button', { name: 'Operations', exact: true })).toBeInViewport()
    }
    await page.screenshot({ path: info.outputPath('obs-mobile.png'), fullPage: true })
    const duration = page.getByRole('spinbutton', { name: 'Duration (ms)' })
    await duration.fill('')
    await duration.blur()
    await expect(duration).toHaveValue('300')
    await page.getByRole('button', { name: 'Mixer and monitoring' }).press('Enter')
    await expect(page.getByRole('button', { name: 'Audio', exact: true })).toBeFocused()
    await page.getByRole('combobox', { name: 'Input', exact: true }).selectOption('Synthetic tone')
    const level = page.getByRole('spinbutton', { name: 'Volume (dB)' })
    await expect(level).toHaveValue('-18')
    for (const invalid of ['', '99']) {
      await level.fill(invalid)
      await level.blur()
      await expect(level).toHaveValue('-18')
    }
    await level.fill('-21.5')
    await level.blur()
    await expect.poll(() => fixture.volumes).toEqual([-21.5])
    await page.getByRole('button', { name: 'Operations', exact: true }).click()
    await page.getByRole('combobox', { name: 'Category', exact: true }).selectOption('inputs')
    await page.getByRole('searchbox').fill('Set Input Settings')
    await page.getByLabel('Operation', { exact: true }).selectOption('SetInputSettings')
    const settings = page.locator('textarea')
    await settings.press('Control+a')
    await settings.press('Backspace')
    await settings.pressSequentially('{"q":"A1"}')
    await expect(settings).toHaveValue('{"q":"A1"}')
    await page.getByRole('combobox', { name: 'Category', exact: true }).selectOption('general')
    await page.getByRole('searchbox').fill('Get Stats')
    await page.getByLabel('Operation', { exact: true }).selectOption('GetStats')
    await page.getByRole('button', { name: 'Run', exact: true }).click()
    await expect.poll(() => !!fixture.pendingStats()).toBe(true)
    await page.getByRole('button', { name: 'Scenes', exact: true }).click()
    fixture.pendingStats()!()
    await expect(program).toBeEnabled()
    await page.getByRole('button', { name: 'Operations', exact: true }).click()
    await expect(page.locator('.executor > pre')).toContainText('"activeFps": 60')
    await page.getByRole('button', { name: 'Add to batch' }).click()
    await page.getByRole('combobox', { name: 'Category', exact: true }).selectOption('transitions')
    await page.getByRole('searchbox').fill('Set Current Scene Transition Duration')
    await page
      .getByLabel('Operation', { exact: true })
      .selectOption('SetCurrentSceneTransitionDuration')
    await page.getByRole('spinbutton', { name: /transition Duration/i }).fill('450')
    await page.getByRole('button', { name: 'Add to batch' }).click()
    await page.getByRole('button', { name: 'Run batch' }).click()
    await expect(page.locator('pre').first()).toContainText('"activeFps": 60')
    expect(fixture.transitions).toEqual([450])
    const cli = (args: string[]) =>
      exec(process.execPath, ['scripts/desk.mjs', 'obs', ...args], {
        env: { ...process.env, NEXT_DESK_PORT: port },
      })
    const inventory = JSON.parse((await cli(['inventory'])).stdout)
    expect(inventory.operations).toHaveLength(151)
    expect(inventory.events).toHaveLength(60)
    expect(
      JSON.parse((await cli(['call', 'GetSceneList'])).stdout).data.currentProgramSceneName,
    ).toBe('B: Slides')
    const batch = ['B: Slides', 'Missing', 'Desk A'].map((sceneName) => ({
      operation: 'SetCurrentProgramScene',
      args: { sceneName },
    }))
    const failed = await cli(['batch', JSON.stringify(batch)]).catch((error) => error)
    expect(failed.code).toBe(1)
    const { results } = JSON.parse(failed.stdout)
    expect(results.map((row: { status: string }) => row.status)).toEqual([
      'succeeded',
      'failed',
      'skipped',
    ])
    expect(
      JSON.parse((await cli(['call', 'GetSceneList'])).stdout).data.currentProgramSceneName,
    ).toBe('B: Slides')
    expect(JSON.parse((await cli(['call', 'GetStreamStatus'])).stdout).data.outputActive).toBe(
      false,
    )
    expect(
      inventory.operations.find((op: { name: string }) => op.name === 'GetStreamServiceSettings')
        .scope,
    ).toBe('blocked')
    const beforeMixed = fixture.operations.filter((name) => name === 'GetStats').length
    const mixed = JSON.stringify([
      { operation: 'GetStats' },
      { operation: 'GetStreamServiceSettings' },
    ])
    await expect(cli(['batch', mixed])).rejects.toMatchObject({
      code: 1,
      stderr: expect.not.stringContaining(dummyStreamKey),
    })
    expect(fixture.operations.filter((name) => name === 'GetStats')).toHaveLength(beforeMixed)
    fixture.event('VendorEvent', { vendorName: 'Synthetic', eventData: { key: dummyStreamKey } })
    fixture.event('InputSettingsChanged', {
      inputName: 'Synthetic tone',
      inputSettings: { key: dummyStreamKey, marker: 'redaction-fixture' },
    })
    await expect
      .poll(async () => (await cli(['events', '0'])).stdout)
      .toContain('redaction-fixture')
    expect((await cli(['events', '0'])).stdout).not.toContain(dummyStreamKey)
    const exported = await exec(process.execPath, ['scripts/desk.mjs', 'export'], {
      env: { ...process.env, NEXT_DESK_PORT: port },
    })
    expect(exported.stdout).not.toContain(dummyStreamKey)
    expect(fixture.operations).not.toContain('GetStreamServiceSettings')

    // Polling the local cache still observes life-cycle changes. While OBS is
    // paused, neither the panel nor the CLI sends another OBS request.
    await page.getByRole('button', { name: 'Scenes', exact: true }).click()
    fixture.event('CurrentSceneCollectionChanging', { sceneCollectionName: 'Synthetic collection' })
    await expect(page.getByRole('status')).toHaveText('Changing scene collection')
    await expect(program).toBeDisabled()
    const pausedCount = fixture.operations.length
    await expect(cli(['call', 'GetStats'])).rejects.toMatchObject({ code: 1 })
    await expect(
      cli(['call', 'SetCurrentProgramScene', '{"sceneName":"Desk A"}']),
    ).rejects.toMatchObject({ code: 1 })
    await page.waitForTimeout(1050)
    expect(fixture.operations).toHaveLength(pausedCount)
    fixture.event('CurrentSceneCollectionChanged', { sceneCollectionName: 'Synthetic collection' })
    await expect(program).toBeEnabled()
    await expect(program).toHaveValue('B: Slides')
    expect(fixture.operations.slice(pausedCount)).toContain('GetVersion')
    expect(fixture.operations.slice(pausedCount)).not.toContain('SetCurrentProgramScene')
    await expect(cli(['call', 'CallVendorRequest', '{}'])).rejects.toMatchObject({ code: 1 })
    expect(fixture.operations).not.toContain('CallVendorRequest')
    expect(fixture.connections()).toBe(1)
    await expect(still).toHaveCount(0)
    expect(compilers).toEqual([])
    await page.getByRole('button', { name: 'Back', exact: true }).press('Enter')
    await expect(obs).toBeFocused()
  } finally {
    await fixture.stop()
    dispatch.kill()
    await exit
    await rm(temp, { recursive: true, force: true })
  }
  expect(fixture.transportErrors).toEqual([])
  expect(Buffer.concat(logs).toString()).not.toContain(dummyStreamKey)
})

test('synthetic browser preview receives both tracks and revokes playback', async ({ page }) => {
  const { pathToFileURL } = await import('node:url')
  const { resolve } = await import('node:path')
  await page.goto(pathToFileURL(resolve('examples/obs-deck-synthetic.html')).href)
  await page.getByLabel('Include synthetic audio').check()
  await page.getByRole('button', { name: 'Start preview' }).click()
  await expect(page.getByRole('status')).toContainText('First frame', { timeout: 12000 })
  const video = page.locator('video')
  await expect.poll(async () => Number(await video.getAttribute('data-frames'))).toBeGreaterThan(0)
  await expect
    .poll(async () => Number(await video.getAttribute('data-audio-packets')))
    .toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Revoke preview' }).click()
  await expect(page.getByRole('status')).toHaveText('Revoked')
  await expect(video).toHaveJSProperty('srcObject', null)
})
