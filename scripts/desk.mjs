#!/usr/bin/env node
// Local-only JSON interface for scripts and agents. Node 24, no dependencies.
import { readFile } from 'node:fs/promises'
const [command, ...args] = process.argv.slice(2)
const port = process.env.NEXT_DESK_PORT || '5178'
const usage = {
  port: 'NEXT_DESK_PORT (default 5178, loopback only)',
  commands: [
    'status',
    'catalog',
    'export',
    'apply <snapshot.json|-> [--dry-run]',
    'run <saved-button-id>',
    'search <text> [song|album|artist|playlist]',
    'obs inventory',
    'obs call <operation> [JSON|@file|-]',
    'obs batch <JSON|@file|->',
    'obs events [cursor]',
    'queue',
    'home',
  ],
  editing: 'Edit board in the exported snapshot. Keep revision and catalogVersion unchanged.',
}
async function request(route, body, method = body ? 'POST' : 'GET') {
  if (!/^\d{1,5}$/.test(port) || Number(port) > 65535 || !Number(port))
    throw Error('Invalid NEXT_DESK_PORT')
  const res = await fetch(`http://127.0.0.1:${port}/api/${route}`, {
    method,
    redirect: 'error',
    headers: { 'X-Next-Desk': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(55000),
  })
  const value = await res.json()
  if (!res.ok)
    throw Object.assign(Error(`HTTP ${res.status} · ${value.error}`), {
      obsCode: value.obsCode ?? undefined,
      uncertain: value.uncertain || undefined,
    })
  return value
}
async function obsData(source) {
  if (!source) return {}
  if (source.startsWith('@')) return JSON.parse(await readFile(source.slice(1), 'utf8'))
  if (source !== '-') return JSON.parse(source)
  process.stdin.setEncoding('utf8')
  let text = ''
  for await (const part of process.stdin) text += part
  return JSON.parse(text)
}
async function obs(args) {
  const [op, first, second] = args
  if (op === 'inventory' && !first) return request('obs', { op })
  if (op === 'call' && first && args.length <= 3)
    return request('obs', { op, operation: first, args: await obsData(second) })
  if (op === 'batch' && first && !second) {
    const result = await request('obs', { op, calls: await obsData(first) })
    if (result.results.some((row) => !row.ok)) process.exitCode = 1
    return result
  }
  if (op === 'events' && !second) {
    const after = Number(first ?? 0)
    if (Number.isSafeInteger(after) && after >= 0) return request('obs', { op, after })
  }
  throw Error('Expected obs inventory, call, batch or events. Run help.')
}
async function main() {
  if (!command || ['--help', 'help', '-h'].includes(command)) return usage
  if (!usage.commands.some((c) => c.split(' ')[0] === command))
    throw Error('Unknown command. Run help.')
  if (command === 'catalog') return request('catalog')
  if (command === 'obs') return obs(args)
  const { revision, board, values, host, catalogVersion, lan, devices } = await request('desk')
  if (!host) throw Error('Local host required')
  const pages = [{ ...board, id: 'home' }, ...board.pages]
  if (command === 'status')
    return {
      revision,
      lan,
      devices,
      values,
      pages: pages.map(({ id, title, pads, kind }) => ({
        id,
        title,
        kind: kind ?? 'page',
        buttons: pads.map(({ id, label, action }) => ({ id, label, action })),
      })),
    }
  if (command === 'export') {
    board.icons = await request('icons')
    return { revision, catalogVersion, board }
  }
  if (command === 'apply') {
    if (!args[0] || args.length > 2 || (args[1] && args[1] !== '--dry-run'))
      throw Error(usage.commands[3])
    let text = ''
    if (args[0] === '-') {
      process.stdin.setEncoding('utf8')
      for await (const part of process.stdin) text += part
    } else text = await readFile(args[0], 'utf8')
    const snapshot = JSON.parse(text.replace(/^\uFEFF/, ''))
    if (snapshot.revision !== revision || snapshot.catalogVersion !== catalogVersion)
      throw Error('Stale snapshot. Export again before editing.')
    const dryRun = args[1] === '--dry-run'
    const result = await request(
      dryRun ? 'validate' : 'desk',
      { board: snapshot.board, revision, catalogVersion },
      'PUT',
    )
    return { saved: !dryRun, revision: result.revision }
  }
  if (['search', 'queue', 'home'].includes(command)) {
    if (command === 'home' && args.length) throw Error('Expected home without arguments')
    const [text, filter] = args
    if (command === 'search' && (!text?.trim() || args.length > 2)) throw Error(usage.commands[5])
    return request('plugin', {
      revision,
      plugin: 'sonora',
      command: 'sonora.' + command,
      args: command === 'search' ? { text, filter } : {},
    })
  }
  const pad = pages.flatMap((p) => p.pads).find((p) => p.id === args[0])
  if (!pad || args.length !== 1) throw Error('Expected one saved button ID. Run status.')
  const catalog = await request('catalog')
  const action = catalog.plugins
    .flatMap((p) => p.actions)
    .find((a) => a.id === (pad.action === 'plugin' ? pad.value : pad.action))
  if (
    !action ||
    ['view', 'page', 'back', 'reload', 'clock', 'fullscreen', 'link', 'copy', 'blank'].includes(
      action.handler,
    ) ||
    action.handler.startsWith('metric.')
  )
    throw Error('This button requires the browser.')
  const route = /^(native\.|counter$|timer$)/.test(action.handler) ? 'run' : 'plugin'
  const result = await request(route, { revision, id: pad.id })
  return { id: pad.id, ok: true, value: route === 'run' ? result?.values?.[pad.id] : result }
}
try {
  console.log(JSON.stringify(await main(), null, 2))
} catch (error) {
  console.error(
    JSON.stringify({
      error: error.message,
      detail: error.cause?.code,
      obsCode: error.obsCode,
      uncertain: error.uncertain,
    }),
  )
  process.exitCode = 1
}
