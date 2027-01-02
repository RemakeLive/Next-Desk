import { spawn, execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { chmod, mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { createServer as createPipe, type Socket } from 'node:net'
import { promisify } from 'node:util'
import { expect, test } from '@playwright/test'

const exec = promisify(execFile)
const screenshot =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aClEAAAAASUVORK5CYII='
type Payload = { requestType: string; requestId?: string; requestData?: Record<string, unknown> }
const dummyStreamKey = 'synthetic-obs-secret-never-export'

async function obsFixture() {
  let program = 'Desk A'
  let preview = 'Desk A'
  let muted = false
  let slides = 'Synthetic slides'
  const shape = { isGroup: false, baseWidth: 1280, baseHeight: 720, ignore: false }
  const transform = {
    alignment: 5,
    boundsType: 'OBS_BOUNDS_NONE',
    positionX: 0,
    positionY: 0,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    cropLeft: 0,
    cropRight: 0,
    cropBottom: 0,
    cropTop: 0,
    sourceWidth: 1280,
    sourceHeight: 720,
  }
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
      'GetVideoSettings',
      'GetSceneItemList',
      'SetSceneItemTransform',
      'GetRecordStatus',
      'GetStreamStatus',
      'GetStreamServiceSettings',
      'GetVirtualCamStatus',
      'GetReplayBufferStatus',
      'SetCurrentProgramScene',
      'SetCurrentPreviewScene',
      'GetInputMute',
      'SetInputMute',
      'StartRecord',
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
            currentPreviewSceneName: preview,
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
        case 'GetVideoSettings':
          responseData = { baseWidth: shape.baseWidth, baseHeight: shape.baseHeight }
          break
        case 'SetSceneItemTransform':
          if (!shape.ignore) Object.assign(transform, requestData?.sceneItemTransform)
          break
        case 'GetSceneItemList':
          responseData = {
            sceneItems: [
              {
                sourceName: requestData?.sceneName === 'B: Slides' ? slides : 'Synthetic tone',
                sceneItemId: 1,
                sceneItemIndex: 0,
                sceneItemLocked: false,
                sceneItemTransform: transform,
                isGroup: shape.isGroup,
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
          responseData = { transitionName: 'Cut', transitionDuration: transitions.at(-1) ?? 300 }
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
        case 'SetCurrentPreviewScene':
          preview = String(requestData?.sceneName)
          push(5, { eventType: 'CurrentPreviewSceneChanged', eventData: { sceneName: preview } })
          break
        case 'SetInputMute':
          muted = requestData?.inputMuted === true
          break
        case 'GetInputMute':
          responseData = { inputMuted: muted }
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
    transform,
    shape,
    port: address.port,
    connections: () => counts,
    restart: () => {
      slides = 'Replacement slides'
      for (const client of clients) client.destroy()
    },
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

async function withObsHost(
  run: (fixture: Awaited<ReturnType<typeof obsFixture>>, port: string) => Promise<void>,
  avDir?: string,
  avMode?: string,
) {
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
      NEXT_DESK_OBS_AV_DIR: avDir,
      NEXT_DESK_OBS_AV_MODE: avMode,
      NEXT_DESK_OBS_RTC: '0',
      NEXT_DESK_OBS_PREVIEW_DIR: undefined,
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
    if (!port) throw Error('Expected Next Desk host port')
    await run(fixture, port)
  } finally {
    await fixture.stop()
    dispatch.kill()
    await exit
    await rm(temp, { recursive: true, force: true })
  }
  expect(fixture.transportErrors).toEqual([])
  expect(Buffer.concat(logs).toString()).not.toContain(dummyStreamKey)
}

test('OBS panel and CLI use the same host session and permission policy', async ({
  page,
}, info) => {
  test.setTimeout(60000)
  await withObsHost(async (fixture, port) => {
    const url = 'http://127.0.0.1:' + port
    await page.addInitScript(() => {
      if (window === top) localStorage.setItem('language', 'en')
    })
    let pushes = 0
    page.on('websocket', (socket) => socket.on('framereceived', () => pushes++))
    const compilers: string[] = []
    const unexpected: string[] = []
    page.context().on('request', (request) => {
      const path = new URL(request.url()).pathname
      if (path === '/api/obs' || path === '/api/run') unexpected.push(path)
      if (path === '/api/plugin' && request.postDataJSON().command !== 'obs.control')
        unexpected.push(path)
      if (path.endsWith('.wasm') || path.includes('/compiler.worker-')) compilers.push(path)
    })
    await page.goto(url)
    const obs = page.getByRole('button', { name: 'OBS Studio', exact: true })
    await obs.press('Enter')
    await page.keyboard.press('Control+k')
    await expect(page.getByRole('searchbox')).toHaveCount(0)
    const frame = page.frameLocator('iframe[title="obs"]')
    await expect(frame.owner()).toHaveAttribute('sandbox', 'allow-scripts')
    await expect(frame.getByRole('status')).toHaveCSS('display', 'flex')
    await expect(frame.locator('.obs-pictures')).toHaveCSS('display', 'grid')
    await expect(frame.getByRole('status')).toHaveAttribute('data-connected', 'true')
    const program = frame.getByRole('combobox', { name: 'Program', exact: true })
    await expect(program).toHaveValue('Desk A')
    await expect(frame.getByRole('spinbutton', { name: 'Duration (ms)' })).toHaveValue('300')
    await program.selectOption('B: Slides')
    await expect(program).toHaveValue('B: Slides')
    await expect.poll(() => fixture.operations.includes('SetCurrentProgramScene')).toBeTruthy()
    const snapshot = frame
      .getByRole('group', { name: 'Program', exact: true })
      .getByRole('button', { name: 'Snapshot', exact: true })
    await expect(snapshot).toHaveAttribute('title', 'Snapshot · B: Slides')
    await snapshot.click()
    await expect(frame.getByRole('img', { name: 'B: Slides' })).toBeVisible()
    const still = frame.getByRole('button', { name: 'Enlarge image · B: Slides', exact: true })
    await still.press('Enter')
    const enlarged = frame.getByRole('dialog', { name: 'Snapshot · B: Slides' })
    await expect(enlarged.getByRole('img', { name: 'B: Slides' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(enlarged).toHaveCount(0)
    await expect(still).toBeFocused()
    expect(fixture.snapshots).toEqual(['B: Slides'])
    await expect(frame.getByText('Synthetic tone', { exact: true })).toBeVisible()
    const editor = frame.locator('.sources')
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
      await expect
        .poll(() => program.evaluate(() => document.documentElement.scrollWidth - innerWidth))
        .toBeLessThanOrEqual(0)
      await expect(program).toBeVisible()
      await expect
        .poll(() =>
          frame
            .locator('.monitor')
            .evaluateAll((nodes) => nodes.every((el) => el.scrollWidth <= el.clientWidth)),
        )
        .toBe(true)
      const studio = frame.getByRole('checkbox', { name: 'Studio Mode', exact: true })
      // A collision with the generic UI switch class used to stack the label one letter per line.
      const studioLabel = await studio.evaluate((input) => input.closest('label')!.clientHeight)
      expect(studioLabel).toBeLessThan(64)
      await expect(frame.getByRole('button', { name: 'Operations', exact: true })).toBeInViewport()
    }
    await page.screenshot({ path: info.outputPath('obs-mobile.png'), fullPage: true })
    const duration = frame.getByRole('spinbutton', { name: 'Duration (ms)' })
    // Pushes must not replace edits between input and blur.
    const nextPush = async () => {
      const before = pushes
      await expect.poll(() => pushes).toBeGreaterThan(before)
    }
    await duration.fill('333')
    await nextPush()
    await nextPush()
    await expect(duration).toHaveValue('333')
    await duration.blur()
    await expect.poll(() => fixture.transitions).toEqual([333])
    await expect(duration).toBeEnabled()
    await expect(duration).toHaveValue('333')
    await duration.fill('300')
    await duration.blur()
    await expect.poll(() => fixture.transitions).toEqual([333, 300])
    await duration.fill('')
    await duration.blur()
    await expect(duration).toHaveValue('300')
    await frame.getByRole('button', { name: 'Mixer and monitoring' }).press('Enter')
    await expect(frame.getByRole('button', { name: 'Audio', exact: true })).toBeFocused()
    await frame.getByRole('combobox', { name: 'Input', exact: true }).selectOption('Synthetic tone')
    const level = frame.getByRole('spinbutton', { name: 'Volume (dB)' })
    await expect(level).toHaveValue('-18')
    for (const invalid of ['', '99']) {
      await level.fill(invalid)
      await level.blur()
      await expect(level).toHaveValue('-18')
    }
    await level.fill('-21.5')
    await nextPush()
    await nextPush()
    await expect(level).toHaveValue('-21.5')
    await level.blur()
    await expect.poll(() => fixture.volumes).toEqual([-21.5])
    await frame.getByRole('button', { name: 'Operations', exact: true }).click()
    await frame.getByRole('combobox', { name: 'Category', exact: true }).selectOption('inputs')
    await frame.getByRole('searchbox').fill('Set Input Settings')
    await frame.getByLabel('Operation', { exact: true }).selectOption('SetInputSettings')
    const settings = frame.locator('textarea')
    await settings.press('Control+a')
    await settings.press('Backspace')
    await settings.pressSequentially('{"q":"A1"}')
    await expect(settings).toHaveValue('{"q":"A1"}')
    await frame.getByRole('combobox', { name: 'Category', exact: true }).selectOption('general')
    await frame.getByRole('searchbox').fill('Get Stats')
    await frame.getByLabel('Operation', { exact: true }).selectOption('GetStats')
    await frame.getByRole('button', { name: 'Run', exact: true }).click()
    await expect.poll(() => !!fixture.pendingStats()).toBe(true)
    await frame.getByRole('button', { name: 'Scenes', exact: true }).click()
    fixture.pendingStats()!()
    await expect(program).toBeEnabled()
    await frame.getByRole('button', { name: 'Operations', exact: true }).click()
    await expect(frame.locator('.executor > pre')).toContainText('"activeFps": 60')
    await frame.getByRole('button', { name: 'Add to batch' }).click()
    await frame.getByRole('combobox', { name: 'Category', exact: true }).selectOption('transitions')
    await frame.getByRole('searchbox').fill('Set Current Scene Transition Duration')
    await frame
      .getByLabel('Operation', { exact: true })
      .selectOption('SetCurrentSceneTransitionDuration')
    const transitionDuration = frame.getByRole('spinbutton', { name: /transition Duration/i })
    await transitionDuration.fill('420')
    await page.keyboard.down('Enter')
    try {
      await expect.poll(() => fixture.transitions).toEqual([333, 300, 420])
      await expect(frame.getByRole('button', { name: 'Run', exact: true })).toBeEnabled()
      await page.keyboard.down('Enter')
    } finally {
      await page.keyboard.up('Enter')
    }
    await transitionDuration.fill('450')
    await frame.getByRole('button', { name: 'Add to batch' }).click()
    await frame.getByRole('button', { name: 'Run batch' }).click()
    await expect(frame.locator('pre').first()).toContainText('"activeFps": 60')
    expect(fixture.transitions).toEqual([333, 300, 420, 450])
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
    await frame.getByRole('button', { name: 'Scenes', exact: true }).click()
    fixture.event('CurrentSceneCollectionChanging', { sceneCollectionName: 'Synthetic collection' })
    await expect(frame.getByRole('status')).toHaveText('Changing scene collection')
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
    expect(unexpected).toEqual([])
    expect(compilers).toEqual([])
  })
})

test('restarting OBS invalidates staged edits and snapshots even if scene and item IDs repeat', async ({
  page,
}) => {
  await withObsHost(async (fixture, port) => {
    await page.addInitScript(() => {
      if (window === top) localStorage.setItem('language', 'en')
    })
    const calls: number[] = []
    const batches: number[] = []
    page.on('request', (request) => {
      if (!request.url().endsWith('/api/plugin')) return
      const { args } = request.postDataJSON()
      if (args.op === 'call') calls.push(args.collectionEpoch)
      if (args.op === 'batch') batches.push(args.collectionEpoch)
    })
    await page.goto('http://127.0.0.1:' + port)
    await page.getByRole('button', { name: 'OBS Studio', exact: true }).click()
    const frame = page.frameLocator('iframe[title="obs"]')
    const button = (name: string) => frame.getByRole('button', { name, exact: true })
    const program = frame.getByRole('combobox', { name: 'Program', exact: true })
    await program.selectOption('B: Slides')
    const shot = frame.getByRole('img', { name: 'B: Slides' })
    const capture = frame
      .getByRole('group', { name: 'Program', exact: true })
      .getByRole('button', { name: 'Snapshot' })
    await expect(capture).toHaveAttribute('title', 'Snapshot · B: Slides')
    await capture.click()
    await expect(shot).toBeVisible()
    await frame.locator('.sources select').selectOption('B: Slides')
    await frame
      .getByRole('group', { name: 'Synthetic slides' })
      .getByRole('button', { name: 'Transform' })
      .click()
    const itemId = frame.getByRole('spinbutton', { name: /scene Item Id/ })
    await expect(itemId).toHaveValue('1')
    await frame.locator('textarea').fill('{"positionX":42}')
    await button('Add to batch').click()
    await expect(button('Run batch')).toBeEnabled()

    // No collection-change event. The new server uses the same scene and item 1.
    fixture.restart()
    await expect.poll(fixture.connections, { timeout: 10000 }).toBe(2)
    await expect(button('Run batch')).toHaveCount(0)
    await expect(itemId).toHaveValue('')
    await expect(frame.locator('textarea')).toHaveValue('')
    await button('Scenes').click()
    await expect(program).toHaveValue('B: Slides')
    await expect(frame.locator('.sources select')).toHaveValue('Desk A')
    await expect(shot).toHaveCount(0)
    await frame.locator('.sources select').selectOption('B: Slides')
    await expect(frame.getByText('Replacement slides', { exact: true })).toBeVisible()
    await expect(shot).toHaveCount(0)
    expect(fixture.operations).not.toContain('SetSceneItemTransform')
    await capture.click()
    await expect(shot).toBeVisible()
    expect(calls[0]).toBe(0)
    expect(batches[0]).toBe(0)
    expect(calls.at(-1)).toBeGreaterThan(calls[0])
    expect(batches.at(-1)).toBe(calls.at(-1))
  })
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

test('OBS docks stage Preview, edit that scene and review output actions without starting', async ({
  page,
}) => {
  await withObsHost(async (fixture, port) => {
    await page.addInitScript(() => {
      if (window === top) localStorage.setItem('language', 'en')
    })
    await page.goto('http://127.0.0.1:' + port)
    await page.getByRole('button', { name: 'OBS Studio', exact: true }).click()
    const frame = page.frameLocator('iframe[title="obs"]')
    const button = (name: string) => frame.getByRole('button', { name, exact: true })
    await button('B: Slides').press('Enter')
    await expect(frame.getByRole('combobox', { name: 'Preview', exact: true })).toHaveValue(
      'B: Slides',
    )
    await expect(frame.getByRole('combobox', { name: 'Program', exact: true })).toHaveValue(
      'Desk A',
    )
    expect(fixture.operations).not.toContain('SetCurrentProgramScene')
    await button('Synthetic slides').click()
    await expect(frame.locator('.osu-selection')).toContainText('Synthetic slides')
    await button('Desk A').click()
    await expect(frame.locator('.osu-selection')).toContainText('No source selected')
    fixture.event('InputVolumeMeters', {
      inputs: [{ inputName: 'Synthetic tone', inputLevelsMul: [[0.1, 0.4, 0.4]] }],
    })
    const mute = button('Mute · Synthetic tone')
    await expect(mute).toBeEnabled()
    await mute.click()
    await expect(mute).toHaveAttribute('aria-pressed', 'true')
    await frame.getByRole('slider', { name: 'Volume (dB) · Synthetic tone' }).press('ArrowUp')
    await expect.poll(() => fixture.volumes).toEqual([-17.5])
    await button('Start Recording').click()
    await expect(frame.getByLabel('Operation', { exact: true })).toHaveValue('StartRecord')
    expect(fixture.operations).not.toContain('StartRecord')
  })
})

test('canvas commits one gesture, checks stale source data and persists dock preferences', async ({
  page,
}) => {
  await withObsHost(async (fixture, port) => {
    await page.addInitScript(() => {
      if (window === top) localStorage.setItem('language', 'en')
    })
    await page.goto('http://127.0.0.1:' + port)
    await page.getByRole('button', { name: 'OBS Studio', exact: true }).click()
    const f = page.frameLocator('iframe[title="obs"]')
    const button = (name: string) => f.getByRole('button', { name, exact: true })
    await button('Edit canvas').click()
    const layer = f.locator('.osu-layer')
    await expect(button('Edit canvas')).toBeEnabled()
    await layer.click()
    const canvas = f.locator('svg.osu-canvas')
    for (let i = 0; i < 3; i++) await canvas.press('ArrowRight')
    await expect.poll(() => fixture.transform.positionX).toBe(3)
    const writes = () => fixture.operations.filter((op) => op === 'SetSceneItemTransform').length
    expect(writes()).toBe(1)
    await button('Undo transform').click()
    await expect.poll(() => fixture.transform.positionX).toBe(0)
    await expect(button('Edit canvas')).toBeEnabled()
    const box = (await layer.boundingBox())!
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 45, y + 15, { steps: 6 })
    expect(writes()).toBe(2)
    fixture.transform.positionX = 55
    await page.mouse.up()
    await expect(f.getByText('Source changed. Check the scene.')).toBeVisible()
    expect(writes()).toBe(2)
    await f.locator('summary').click()
    await button('Move down · Scenes').click()
    // Layout updates cross a MessagePort. A checkbox change alone does not
    // guarantee that the host has persisted the new tree before navigation.
    const savedControls = () =>
      page.evaluate(() => {
        const key = Object.keys(localStorage).find((k) => k.startsWith('desk.layout.["obs",'))
        const tree = key && JSON.parse(localStorage.getItem(key) ?? 'null')?.tree
        return tree ? JSON.stringify(tree).includes('"controls"') : null
      })
    await expect.poll(savedControls).toBe(true)
    await f.getByRole('checkbox', { name: 'Controls', exact: true }).uncheck()
    await expect(f.locator('.osu-controls')).toBeHidden()
    await expect.poll(savedControls).toBe(false)
    await page.reload()
    await expect(f.locator('.osu-scenes')).toHaveAttribute('data-position', 'sources')
    await expect(f.locator('.osu-controls')).toBeHidden()
    await f.locator('summary').click()
    await button('Reset layout').click()
    await expect(f.locator('.osu-controls')).toBeVisible()
  })
})

test('a lost OBS event socket falls back, resyncs and resumes without replay', async ({ page }) => {
  await withObsHost(async (fixture, port) => {
    await page.addInitScript(() => {
      if (window !== top) return
      localStorage.setItem('language', 'en')
      window.WebSocket = class extends WebSocket {
        constructor(url: string | URL, protocols?: string | string[]) {
          super(url, protocols)
          window.addEventListener('test-drop', () => this.close(), { once: true })
        }
      }
    })
    let polls = 0,
      snapshots = 0
    page.on('request', (request) => {
      if (!request.url().endsWith('/api/plugin')) return
      const op = request.postDataJSON().args.op
      if (op === 'events') polls++
      if (op === 'inventory') snapshots++
    })
    await page.goto('http://127.0.0.1:' + port)
    await page.getByRole('button', { name: 'OBS Studio', exact: true }).click()
    const frame = page.frameLocator('iframe[title="obs"]')
    const bar = frame.locator('.obs-bar')
    await expect(bar).toHaveAttribute('data-events', 'socket')
    const program = frame.getByRole('combobox', { name: 'Program', exact: true })
    await program.selectOption('B: Slides')
    await expect(program).toHaveValue('B: Slides')
    const before = snapshots
    expect(polls).toBe(0)
    await page.evaluate(() => window.dispatchEvent(new Event('test-drop')))
    await expect(bar).toHaveAttribute('data-events', 'http')
    await expect.poll(() => snapshots).toBeGreaterThan(before)
    await expect.poll(() => polls).toBeGreaterThan(0)
    await expect(bar).toHaveAttribute('data-events', 'socket', { timeout: 11000 })
    await expect(program).toHaveValue('B: Slides')
    expect(fixture.operations.filter((x) => x === 'SetCurrentProgramScene')).toHaveLength(1)
    expect(fixture.connections()).toBe(1)
  })
})

for (const [mode, credit, width, height] of [
  [undefined, 3, 320, 180],
  ['180p15', 4, 320, 180],
  ['360p30', 5, 640, 360],
  ['360p15', 6, 640, 360],
] as const) {
  test(
    'Program A/V renders, stops and honors epoch loss in ' + (mode ?? 'default mode'),
    async ({ page }) => {
      test.skip(process.platform !== 'linux', 'Private Program sockets require Linux')
      const dir = await mkdtemp('/tmp/nd-av-')
      const path = join(dir, 'av.sock')
      const clients = new Set<Socket>()
      let starts = 0,
        credits = 0
      const pipe = createPipe((socket) => {
        starts++
        // The third explicit start simulates an unavailable local producer.
        if (starts === 3) {
          socket.destroy()
          return
        }
        clients.add(socket)
        socket.on('close', () => clients.delete(socket))
        socket.on('error', () => socket.destroy())
        socket.on('data', (data) => {
          expect([...data]).toEqual([credit])
          // A capture clock running ahead can push all queued pictures into the future.
          const pts = BigInt(++credits) * 66666667n + (credits >= 6 ? 300000000n : 0n)
          const packet = Buffer.alloc(32 + 4112 + width * height * 4)
          packet.writeBigUInt64LE(BigInt(credits), 0)
          packet.writeBigUInt64LE(pts, 8)
          packet.writeBigUInt64LE(1n, 16)
          packet.writeBigUInt64LE(pts, 32)
          packet.writeBigUInt64LE(1024n, 40)
          packet.fill(255, 32 + 4112)
          const last = packet.length - 4
          packet[last] = 7
          packet[last + 1] = 81
          packet[last + 2] = 29
          setTimeout(() => {
            if (!socket.destroyed) socket.write(packet)
          }, 66)
        })
      })
      try {
        pipe.listen(path)
        await once(pipe, 'listening')
        await chmod(path, 0o600)
        await withObsHost(
          async (fixture, port) => {
            await page.addInitScript(() => {
              if (window === top) localStorage.setItem('language', 'en')
            })
            await page.goto('http://127.0.0.1:' + port)
            await page.getByRole('button', { name: 'OBS Studio', exact: true }).click()
            const frame = page.frameLocator('iframe[title="obs"]')
            const av = frame.locator('.obs-av')
            const canvas = frame.locator('.obs-av-frame canvas')
            await expect(av).toBeVisible()
            await expect(frame.locator('.obs-transport')).toHaveCount(0)
            expect(starts).toBe(0)
            await av.click()
            await expect(canvas).toHaveAttribute('data-pts', /\d+/)
            expect(credits).toBeGreaterThan(1)
            await expect.poll(() => credits, { timeout: 3000 }).toBeGreaterThan(10)
            await expect
              .poll(async () => Number(await canvas.getAttribute('data-pts')))
              .toBeGreaterThan(0.9)
            await expect(canvas).toHaveAttribute('width', String(width))
            await expect(canvas).toHaveAttribute('height', String(height))
            expect(
              await canvas.evaluate((el) => {
                const c = el as HTMLCanvasElement
                return [...c.getContext('2d')!.getImageData(c.width - 1, c.height - 1, 1, 1).data]
              }),
            ).toEqual([7, 81, 29, 255])
            await av.click()
            await expect(canvas).toHaveCount(0)
            await expect.poll(() => clients.size).toBe(0)
            await av.click()
            await expect(canvas).toHaveAttribute('data-pts', /\d+/)
            fixture.event('CurrentSceneCollectionChanging', {
              sceneCollectionName: 'Synthetic collection',
            })
            await expect.poll(() => clients.size).toBe(0)
            await expect(canvas).toHaveCount(0)
            fixture.event('CurrentSceneCollectionChanged', {
              sceneCollectionName: 'Synthetic collection',
            })
            await expect(av).toBeVisible()
            await expect(frame.locator('.obs-transport')).toHaveCount(0)
            expect(starts).toBe(2)
            await expect(canvas).toHaveCount(0)
            await av.click()
            await expect(frame.locator('.obs-failure')).toContainText('Check the local module')
            await expect(canvas).toHaveCount(0)
            await expect(av).toHaveAttribute('aria-pressed', 'false')
            await frame.getByRole('button', { name: 'Refresh', exact: true }).click()
            await expect(av).toBeVisible()
            expect(starts).toBe(3)
          },
          dir,
          mode,
        )
      } finally {
        for (const socket of clients) socket.destroy()
        pipe.close()
        await rm(dir, { recursive: true, force: true })
      }
    },
  )
}

test('local controls · group bounds, crop, mirror, readback, presets and keyboard', async ({
  page,
}, info) => {
  await withObsHost(async (fixture, port) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.addInitScript(() => {
      if (window === top) localStorage.setItem('language', 'en')
    })
    fixture.shape.isGroup = true
    fixture.shape.baseWidth = 960
    Object.assign(fixture.transform, {
      boundsType: 'OBS_BOUNDS_SCALE_INNER',
      boundsWidth: 420,
      boundsHeight: 240,
      positionX: 180,
      positionY: 80,
      rotation: 15,
      scaleX: -1,
    })
    await page.goto('http://127.0.0.1:' + port)
    await page.getByRole('button', { name: 'OBS Studio', exact: true }).click()
    const f = page.frameLocator('iframe[title="obs"]')
    const button = (name: string) => f.getByRole('button', { name, exact: true })
    const dialog = f.getByRole('dialog')
    await button('Edit canvas').click()
    const layer = f.locator('.osu-layer')
    await expect(layer).toHaveAttribute('width', '420')
    // Native OBS box_transform of (1,1), 420 × 240 at (180,80), rotated 15°.
    const opposite = await layer.evaluate((el: SVGRectElement) => {
      const matrix = el.ownerSVGElement!.getCTM()!.inverse().multiply(el.getCTM()!)
      const p = new DOMPoint(el.width.baseVal.value, el.height.baseVal.value).matrixTransform(
        matrix,
      )
      return [p.x, p.y]
    })
    expect(opposite[0]).toBeCloseTo(523.572, 2)
    expect(opposite[1]).toBeCloseTo(420.526, 2)
    await expect(f.locator('.osu-canvas')).toHaveAttribute('viewBox', '0 0 960 720')
    await layer.click()
    const showEditor = () =>
      f.locator('.osu-selection').getByRole('button', { name: 'Transform', exact: true }).click()
    await showEditor()
    await dialog.getByLabel('Crop Left').fill('1280')
    await expect(button('Apply')).toBeDisabled()
    await dialog.getByLabel('Crop Left').fill('24')
    await dialog.getByLabel('Bounds Width').fill('450')
    await page.screenshot({ path: info.outputPath('obs-transform.png') })
    await button('Apply').click()
    await expect(layer).toHaveAttribute('width', '450')
    expect(fixture.transform).toMatchObject({ cropLeft: 24, scaleX: -1 })
    await button('Undo transform').click()
    await expect(layer).toHaveAttribute('width', '420')
    expect(fixture.transform.cropLeft).toBe(0)
    await button('Redo transform').click()
    await expect(layer).toHaveAttribute('width', '450')
    expect(fixture.transform.cropLeft).toBe(24)
    fixture.shape.ignore = true
    await showEditor()
    await dialog.getByLabel('Rotation').fill('33')
    await button('Apply').click()
    await expect(f.getByText('Source changed. Check the scene.')).toBeVisible()
    await expect(button('Undo transform')).toBeDisabled()
    await expect(button('Redo transform')).toBeDisabled()
    await button('Edit canvas').click()
    const bar = f.getByRole('separator').first()
    const ratio = Number(await bar.getAttribute('aria-valuenow'))
    await bar.press('ArrowRight')
    await expect(bar).not.toHaveAttribute('aria-valuenow', String(ratio))
    await button('Status and layouts').press('Enter')
    await expect(dialog).toContainText('480 × 360')
    await expect(dialog).toContainText('Stills only')
    await dialog.getByRole('button', { name: 'Program', exact: true }).click()
    await expect(f.getByRole('separator')).toHaveCount(2)
    // Recreate the old per-instance key, then open the saved tab tree.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const key = Object.keys(localStorage).find(
            (k) =>
              k.startsWith('desk.layout.["obs",') &&
              k.endsWith('.' + screen.width + 'x' + screen.height),
          )
          if (!key) return false
          const value = localStorage.getItem(key)!
          if (!value.includes('"tabs":["scenes","sources"]')) return false
          localStorage.setItem(key.slice(0, key.lastIndexOf('.')), value)
          localStorage.removeItem(key)
          return true
        }),
      )
      .toBe(true)
    await page.reload()
    await expect(f.getByRole('separator')).toHaveCount(2)
    await button('Status and layouts').click()
    await dialog.getByRole('button', { name: 'Audio Mixer', exact: true }).click()
    await expect(f.getByRole('separator')).toHaveCount(3)
    await button('Status and layouts').click()
    await button('Previous layout').click()
    await expect(f.getByRole('separator')).toHaveCount(2)
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 760 })
      await button('Status and layouts').click()
      await expect(dialog).toBeVisible()
      await page.screenshot({ path: info.outputPath('obs-layout-' + width + '.png') })
      expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
      await dialog.press('Escape')
      await expect(dialog).toBeHidden()
      await expect(button('Edit canvas')).toBeVisible()
    }
  })
})

test('mirrored source keeps its native sign and anchor through nudge and undo', async ({
  page,
}) => {
  await withObsHost(async (fixture, port) => {
    Object.assign(fixture.transform, {
      positionX: 700,
      positionY: 100,
      scaleX: -0.5,
      scaleY: 0.5,
      cropRight: 80,
    })
    await page.addInitScript(() => {
      if (window === top) localStorage.setItem('language', 'en')
    })
    await page.goto('http://127.0.0.1:' + port)
    await page.getByRole('button', { name: 'OBS Studio', exact: true }).click()
    const f = page.frameLocator('iframe[title="obs"]')
    await f.getByRole('button', { name: 'Edit canvas' }).click()
    const layer = f.locator('.osu-layer')
    await expect(layer).toHaveAttribute('width', '600')
    await expect(layer.locator('..')).toHaveAttribute('transform', /translate\(-600 0\)/)
    await layer.click()
    await f.locator('.osu-canvas').press('ArrowDown')
    await expect.poll(() => fixture.transform.positionY).toBe(101)
    expect(fixture.transform.scaleX).toBe(-0.5)
    await f.getByRole('button', { name: 'Undo transform' }).click()
    await expect.poll(() => fixture.transform.positionY).toBe(100)
    expect(fixture.transform.scaleX).toBe(-0.5)
  })
})
