import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import { addresses, createApi } from './api.ts'

const interfaces = process.argv.includes('--lan') ? addresses() : []
const port = Number(process.env.PORT ?? 5178)
const api = createApi({ interfaces, file: process.env.NEXT_DESK_FILE })
const mime: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
}
const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
  )
  const path = req.url ?? '/'
  if (path.startsWith('/api/')) return api(req, res)
  if (!/^\/(?:assets\/[-\w.]+\.(?:js|css)|font.css|OFL.txt|icon.svg)?$/.test(path))
    return res.writeHead(404).end()
  const file = path === '/' ? 'index.html' : path.slice(1)
  try {
    const content = await readFile(resolve(import.meta.dirname, '../dist', file))
    res.writeHead(200, { 'Content-Type': mime[extname(file)] }).end(content)
  } catch {
    res.writeHead(404).end('Run npm run build first.')
  }
})
server.listen(port, interfaces.length ? '0.0.0.0' : '127.0.0.1', () => {
  console.log('Next Desk · http://127.0.0.1:' + port)
  if (process.argv.includes('--lan') && !interfaces.length)
    console.warn('No private IPv4 address found. Using loopback.')
})
