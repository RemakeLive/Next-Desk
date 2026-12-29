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

async function obsFixture() {
  let program = 'Desk A'
  let counts = 0
  let closing = false
  const transportErrors: Error[] = []
  const operations: string[] = []
  const transitions: unknown[] = []
  const clients = new Set<Socket>()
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
    const supported = [
      'GetVersion',
      'GetSceneList',
      'GetStudioModeEnabled',
      'GetSceneTransitionList',
      'GetCurrentSceneTransition',
      'GetInputList',
      'GetSceneItemList',
      'GetRecordStatus',
      'GetStreamStatus',
      'GetVirtualCamStatus',
      'GetReplayBufferStatus',
      'SetCurrentProgramScene',
      'SetCurrentSceneTransitionDuration',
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
            scenes: ['Desk A', 'Desk B'].map((sceneName) => ({ sceneName })),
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
            sceneItems: [{ sourceName: 'Synthetic tone', sceneItemId: 1, sceneItemEnabled: true }],
          }
          break
        case 'GetStats':
          responseData = { activeFps: 60 }
          break
        case 'GetCurrentSceneTransition':
          responseData = { transitionName: 'Cut', transitionDuration: 300 }
          break
        case 'GetReplayBufferStatus':
          return { requestType, requestId, requestStatus: { result: false, code: 501 } }
        case 'GetSourceScreenshot':
          responseData = { imageData: screenshot }
          break
        case 'SetCurrentProgramScene':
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
    transportErrors,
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
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const exit = once(dispatch, 'exit')
  try {
    const [output] = await once(dispatch.stdout, 'data')
    const port = /http:\/\/127\.0\.0\.1:(\d+)/.exec(String(output))?.[1]
    expect(port).toBeDefined()
    const url = 'http://127.0.0.1:' + port
    await page.addInitScript(() => localStorage.setItem('language', 'en'))
    await page.goto(url)
    await page.getByRole('button', { name: 'OBS Studio', exact: true }).click()
    const program = page.getByRole('combobox', { name: 'Program', exact: true })
    await expect(program).toHaveValue('Desk A')
    await expect(page.getByRole('spinbutton', { name: 'Duration (ms)' })).toHaveValue('300')
    await program.selectOption('Desk B')
    await expect(program).toHaveValue('Desk B')
    await expect.poll(() => fixture.operations.includes('SetCurrentProgramScene')).toBeTruthy()
    await expect(page.locator('.obs-pictures > div').first()).toContainText('Desk B')
    await page.getByRole('button', { name: 'Snapshot', exact: true }).first().click()
    await expect(page.getByRole('img', { name: 'Desk B' })).toBeVisible()
    await expect(page.getByText('Synthetic tone', { exact: true })).toBeVisible()
    await page.screenshot({ path: info.outputPath('obs-scenes.png'), fullPage: true })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.screenshot({ path: info.outputPath('obs-mobile.png'), fullPage: true })
    await page.getByRole('button', { name: 'Operations', exact: true }).click()
    await page.getByRole('searchbox').fill('Get Stats')
    await page.getByLabel('Operation', { exact: true }).selectOption('GetStats')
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
    ).toBe('Desk B')
    await expect(cli(['call', 'CallVendorRequest', '{}'])).rejects.toMatchObject({ code: 1 })
    expect(fixture.operations).not.toContain('CallVendorRequest')
    expect(fixture.connections()).toBe(1)
  } finally {
    await fixture.stop()
    dispatch.kill()
    await exit
    await rm(temp, { recursive: true, force: true })
  }
  expect(fixture.transportErrors).toEqual([])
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
