// Use a temporary board and simulated plugin responses. No device commands or external traffic.
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { languages, prefix } from '../handbook/languages.mjs'

const dir = await mkdtemp(join(tmpdir(), 'next-desk-guides-'))
const binary = resolve(
  process.env.CARGO_TARGET_DIR || 'target',
  'release',
  process.platform === 'win32' ? 'next-desk.exe' : 'next-desk',
)
const server = spawn(binary, [], {
  stdio: ['ignore', 'pipe', 'inherit'],
  env: {
    ...process.env,
    PORT: '0',
    NEXT_DESK_FILE: join(dir, 'board.json'),
    NEXT_DESK_PLUGINS: resolve('plugins'),
  },
})
const mocks = {
  'sonora.queue': {
    current: { title: 'Winter Lights', artist: 'Studio A' },
    upcoming: [
      { title: 'Coastline', artist: 'Studio B' },
      { title: 'Horizon', artist: 'Demo' },
    ],
  },
  'serein.status': { supported: true, online: true, muted: true, deaf: false, call: true },
  'mixer.list': [
    { id: 'studio', name: 'Studio', level: 63, muted: true },
    { id: 'music', name: 'Sonora', level: 47, muted: false },
    { id: 'voice', name: 'Serein', level: 85, muted: false },
  ],
}
let browser
try {
  const [line] = await Promise.race([
    once(createInterface({ input: server.stdout }), 'line'),
    once(server, 'exit').then(() => {
      throw Error('Next Desk failed to start')
    }),
  ])
  const origin = line.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
  if (!origin) throw Error(line)
  browser = await chromium.launch()
  for (const [lang, labels] of Object.entries(languages)) {
    if (lang === 'es' || (process.argv[2] && process.argv[2] !== lang)) continue
    const out = join('docs', prefix(lang), 'images')
    await mkdir(out, { recursive: true })
    const page = await browser.newPage({
      viewport: { width: 820, height: 600 },
      locale: lang,
      reducedMotion: 'reduce',
    })
    page.setDefaultTimeout(15000)
    await page.addInitScript((code) => {
      if (window === window.top) localStorage.setItem('language', code)
    }, lang)
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.origin !== origin) return route.abort()
      if (url.pathname === '/api/plugin') {
        const command = route.request().postDataJSON().command
        return Object.hasOwn(mocks, command)
          ? route.fulfill({ json: mocks[command] })
          : route.abort()
      }
      if (
        url.pathname.startsWith('/api/') &&
        !['/api/desk', '/api/catalog', '/api/panel'].includes(url.pathname)
      )
        return route.abort()
      return route.continue()
    })
    const shot = async (name) => {
      await page.mouse.move(0, 0)
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: join(out, name + '.png'), animations: 'disabled' })
    }
    const click = (selector) => page.locator(selector).click()
    const home = async () => {
      await page.goto(origin + '/')
      await page.locator('#tile-media').waitFor()
    }
    await home()
    await shot('board')
    await click('#tile-media')
    await page.locator('#tile-media-mixer').waitFor()
    await shot('media')
    for (const [name, selector] of [
      ['mixer', '.sessions section'],
      ['sonora', 'h2'],
      ['serein', '.voice'],
    ]) {
      if (name !== 'mixer') await home()
      await click(name === 'mixer' ? '#tile-media-mixer' : '#tile-' + name)
      const frame = page.frameLocator('iframe')
      await frame.locator(selector).first().waitFor()
      if (name === 'sonora') await frame.getByText('Winter Lights').waitFor()
      await shot(name)
    }
    await page.setViewportSize({ width: 375, height: 812 })
    await home()
    const settings = '[id="tile-@settings"]'
    await click(settings)
    await shot('settings')
    await click('.quick-tools .subtle')
    await page.getByRole('tab').last().click()
    const obs = page.getByRole('option', { name: 'OBS Studio', exact: true })
    await obs.waitFor()
    await shot('plugins')
    await obs.click()
    await page.getByRole('dialog').getByRole('combobox').fill(labels.recording)
    await page.locator('[role=dialog] [role=option], dialog [role=option]').first().waitFor()
    await shot('search')
    await home()
    await click(settings)
    await page.getByRole('tab').nth(1).click()
    await page.locator('.presets button').nth(2).click()
    await page.locator('html[data-theme="windrust"]').waitFor()
    await shot('theme')
    await page.keyboard.press('Escape')
    await click(settings)
    await click('.quick-tools .primary')
    await page.locator('.page-jump').selectOption('media-controls')
    await click('.page-options')
    await shot('editor')
    console.log(lang, out)
    await page.close()
  }
} finally {
  await browser?.close()
  server.kill()
  await rm(dir, { recursive: true, force: true })
}
