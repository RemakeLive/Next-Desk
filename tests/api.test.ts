import { volumeStep } from '../server/controls.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createServer } from 'node:http'
import { createApi } from '../server/api.ts'
import { defaults, validate, readout } from '../src/deck.ts'

test('invalid actions, links, durations and duplicate ids do not reach a board', () => {
  for (const change of [
    { action: 'exec' },
    { action: 'link', value: 'javascript:alert(1)' },
    { action: 'timer', value: '-5' },
    { id: 'play' },
    { color: 'url(foo)' },
  ]) {
    const board = defaults()
    Object.assign(board.pads[0], change)
    assert.throws(() => validate(board))
  }
  assert.equal(readout(defaults().pads[8], 61000, 1000), '01:00')
})

test('pair once, run saved actions, reject remote edits, stale writes and revoked keys', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'next-desk-'))
  const file = join(dir, 'board.json')
  const called: string[] = []
  const server = createServer(
    createApi({
      interfaces: ['127.0.0.2'],
      file,
      run: async (action) => {
        called.push(action)
      },
    }),
  )
  await new Promise<void>((resolve) => server.listen(0, '0.0.0.0', resolve))
  t.after(() => {
    server.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const addr = server.address()
  assert.ok(addr && typeof addr === 'object')
  const port = addr.port
  const send = (
    method: string,
    route: string,
    body?: unknown,
    key = '',
    remote = false,
    origin?: string,
  ) =>
    fetch('http://127.0.0.' + (remote ? '2' : '1') + ':' + port + '/api/' + route, {
      method,
      headers: {
        'x-next-desk': '1',
        ...(key ? { authorization: 'Bearer ' + key } : {}),
        ...(origin ? { origin } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
  assert.equal((await send('GET', 'desk', undefined, '', true)).status, 401)
  assert.equal((await send('POST', 'invite', {}, '', false, 'https://example.org')).status, 403)
  const ticket = await (await send('POST', 'invite', {})).json()
  const code = ticket.urls[0].split('#pair=')[1]
  const { token } = await (await send('POST', 'pair', { code }, '', true)).json()
  assert.ok(token)
  assert.equal((await send('POST', 'pair', { code }, '', true)).status, 403)
  assert.equal((await send('GET', 'desk', undefined, token, true)).status, 200)
  const board = { ...defaults(), title: 'Pruebas' }
  assert.equal((await send('PUT', 'desk', { board, revision: 0 }, token, true)).status, 403)
  assert.equal((await send('POST', 'invite', {}, token, true)).status, 403)
  assert.equal((await send('PUT', 'desk', { board, revision: 0 })).status, 200)
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), board)
  assert.equal((await send('PUT', 'desk', { board, revision: 0 })).status, 409)
  assert.equal((await send('POST', 'run', { id: 'mic', revision: 0 }, token, true)).status, 409)
  assert.equal(
    (await send('POST', 'run', { id: 'mic', action: 'play', revision: 1 }, token, true)).status,
    200,
  )
  assert.deepEqual(called, ['mic'])
  await send('POST', 'revoke', {})
  assert.equal((await send('GET', 'desk', undefined, token, true)).status, 401)
})

test('volume up respects the loudest channel', () => {
  assert.equal(volumeStep('front-left: 46% / front-right: 56%'), 5)
  assert.equal(volumeStep('left: 98 % / right: 90 %'), 2)
  assert.equal(volumeStep('mono: 120%'), 0)
  assert.throws(() => volumeStep('unavailable'))
})
