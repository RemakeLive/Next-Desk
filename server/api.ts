import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir, networkInterfaces } from 'node:os'
import { dirname, join } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { defaults, validate, type Board } from '../src/deck.ts'
import { execute } from './controls.ts'

export function addresses() {
  return Object.values(networkInterfaces())
    .flatMap((list) => list ?? [])
    .filter(
      (a) =>
        a.family === 'IPv4' &&
        !a.internal &&
        /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address),
    )
    .map((a) => a.address)
}
const secret = () => randomBytes(24).toString('base64url')
type Options = { file?: string; interfaces?: string[]; run?: typeof execute }

export function createApi({
  file = join(homedir(), '.next-desk', 'board.json'),
  interfaces = [],
  run = execute,
}: Options = {}) {
  let board: Board = existsSync(file)
    ? validate(JSON.parse(readFileSync(file, 'utf8')))
    : defaults()
  let revision = 0
  const values: Record<string, number> = {}
  const phones = new Map<string, number>()
  const running = new Set<string>()
  let invitation: { code: string; expires: number } | undefined
  let lastCommand = 0

  return async function handle(req: IncomingMessage, res: ServerResponse) {
    const reply = (status: number, data: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(data))
    }
    const deny = () => reply(403, { error: 'Acceso denegado.' })
    const host = req.headers.host
    const port = req.socket.localPort
    const loopback = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(
      req.socket.remoteAddress ?? '',
    )
    const admin = loopback && ['127.0.0.1', 'localhost'].some((name) => host === name + ':' + port)
    const lan = interfaces.some((ip) => host === ip + ':' + port)
    if (
      (!admin && !lan) ||
      req.headers['x-next-desk'] !== '1' ||
      (req.headers.origin && req.headers.origin !== 'http://' + host)
    )
      return deny()
    const route = req.method + ' ' + req.url
    const token = req.headers.authorization?.replace(/^Bearer /, '') ?? ''
    const owner = admin && !token
    const state = () => ({
      board,
      revision,
      values,
      host: owner,
      lan: interfaces.length > 0,
      devices: phones.size,
      native: process.platform === 'linux',
    })
    try {
      let data = ''
      req.setEncoding('utf8')
      for await (const buf of req) {
        data += buf.toString()
        if (data.length > 65536) return reply(413, { error: 'Datos demasiado grandes.' })
      }
      const body = data ? JSON.parse(data) : {}
      const now = Date.now()
      for (const [key, expires] of phones) if (expires <= now) phones.delete(key)
      if (route === 'POST /api/pair') {
        if (!lan || !invitation || now >= invitation.expires || invitation.code !== body.code)
          return deny()
        invitation = undefined
        const key = secret()
        phones.set(key, now + 8 * 3600000)
        return reply(200, { token: key })
      }
      if (!owner && !phones.has(token))
        return reply(401, { error: 'Vuelve a escanear el código desde el equipo.' })
      if (route === 'GET /api/desk') return reply(200, state())
      if (route === 'POST /api/run') {
        const pad = board.pads.find((p) => p.id === body.id)
        if (!pad || body.revision !== revision)
          return reply(409, { error: 'El panel cambió. Vuelve a intentarlo.' })
        if (running.has(pad.id) || (pad.action !== 'counter' && now - lastCommand < 80))
          return reply(429, { error: 'Espera un instante.' })
        lastCommand = now
        running.add(pad.id)
        try {
          if (pad.action === 'counter') values[pad.id] = body.reset ? 0 : (values[pad.id] ?? 0) + 1
          else if (pad.action === 'timer')
            values[pad.id] = body.reset || values[pad.id] > now ? 0 : now + Number(pad.value) * 1000
          else await run(pad.action)
        } finally {
          running.delete(pad.id)
        }
        return reply(200, state())
      }
      if (!owner) return deny()
      if (route === 'POST /api/invite' && interfaces.length) {
        invitation = { code: secret(), expires: now + 60000 }
        return reply(200, {
          urls: interfaces.map((ip) => 'http://' + ip + ':' + port + '/#pair=' + invitation!.code),
          expires: invitation.expires,
        })
      }
      if (route === 'POST /api/revoke') {
        phones.clear()
        invitation = undefined
        return reply(200, state())
      }
      if (route === 'PUT /api/desk') {
        if (body.revision !== revision)
          return reply(409, {
            error: 'Otro editor guardó cambios. Cierra y vuelve a abrir el editor.',
          })
        const next = validate(body.board)
        mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
        const tmp = file + '.' + secret()
        writeFileSync(tmp, JSON.stringify(next, null, 2), { mode: 0o600, flag: 'wx' })
        renameSync(tmp, file)
        for (const old of board.pads) {
          if (
            !next.pads.some(
              (p) => p.id === old.id && p.action === old.action && p.value === old.value,
            )
          )
            delete values[old.id]
        }
        board = next
        revision++
        return reply(200, state())
      }
      reply(404, { error: 'Ruta desconocida.' })
    } catch (e) {
      const message =
        e instanceof Error &&
        !('code' in e) &&
        !(e instanceof SyntaxError || e instanceof TypeError)
          ? e.message
          : 'No se pudo completar la operación.'
      reply(400, { error: message })
    }
  }
}
