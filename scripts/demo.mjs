// Drive the same interactive components published on Pages. No desktop server.
import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { languages, prefix } from '../handbook/languages.mjs'

const lang = process.env.DEMO_LANG || 'en'
if (!Object.hasOwn(languages, lang)) throw Error('Unknown DEMO_LANG')
const base = process.env.VIZEPRESS_BASE || '/'
const server = await preview({
  configFile: false,
  base,
  build: { outDir: 'handbook/.vizepress/dist' },
  preview: { port: 0, host: '127.0.0.1', cors: false },
})
const origin = 'http://127.0.0.1:' + server.httpServer.address().port
const temp = await mkdtemp(join(tmpdir(), 'desk-video-'))
let browser
try {
  await mkdir('demo-output', { recursive: true })
  browser = await chromium.launch()
  const size = { width: 1360, height: 900 }
  const context = await browser.newContext({
    viewport: size,
    recordVideo: { dir: temp, size },
    locale: lang,
  })
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  await page.route('**/*', (r) => {
    const url = new URL(r.request().url())
    if (url.origin !== origin || url.pathname.startsWith('/api/')) return r.abort()
    return r.continue()
  })
  await page.goto(origin + base + prefix(lang) + 'demo.html')
  const app = page.frameLocator('.live iframe')
  const plugin = app.frameLocator('iframe')
  const select = page.locator('.playground select')
  async function point(control) {
    await control.waitFor()
    const box = await control.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 20 })
    await pause(350)
    await control.click()
    await pause(1050)
  }
  await app.locator('#tile-media').waitFor()
  await pause(1600)
  await point(app.locator('#tile-counter'))
  await point(app.locator('#tile-media'))
  await point(app.locator('#tile-media-mixer'))
  await point(plugin.getByRole('button', { name: '+5' }).first())
  await point(plugin.locator('button[aria-pressed]').nth(1))
  await select.selectOption('sonora')
  const search = plugin.locator('input').first()
  await search.waitFor()
  await pause(1150)
  await search.pressSequentially('Daybreak', { delay: 155 })
  await plugin.locator('li').first().waitFor()
  await pause(1600)
  await select.selectOption('search')
  await app.locator('[role=option]').first().waitFor()
  await pause(1700)
  await select.selectOption('theme')
  await app.locator('.theme-editor').waitFor()
  await pause(1050)
  await select.selectOption('editor')
  await app.locator('.top').waitFor()
  await pause(1800)
  const video = page.video()
  await context.close()
  execFileSync('ffmpeg', [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-i',
    await video.path(),
    '-an',
    '-c:v',
    'libx264',
    '-threads',
    '4',
    '-preset',
    'veryfast',
    '-crf',
    '19',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    'demo-output/next-desk.mp4',
  ])
  console.log('Recorded demo-output/next-desk.mp4')
} finally {
  await browser?.close()
  await server.close()
  await rm(temp, { recursive: true, force: true })
}
