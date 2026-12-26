// Playwright records a private copy of the packaged app. No user board, desktop commands or LAN.
import { chromium } from '@playwright/test'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, rm, copyFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { setTimeout as pause } from 'node:timers/promises'

const dir = await mkdtemp(join(tmpdir(), 'next-desk-demo-'))
const out = resolve('docs/demo')
await mkdir(out, { recursive: true })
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
let browser
try {
  const lines = createInterface({ input: server.stdout })
  const [line] = await Promise.race([
    once(lines, 'line'),
    once(server, 'exit').then(() => {
      throw Error('Next Desk failed to start')
    }),
  ])
  const origin = line.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
  if (!origin) throw Error(line)
  const size = { width: 1440, height: 900 }
  browser = await chromium.launch()
  const context = await browser.newContext({
    viewport: size,
    recordVideo: { dir, size },
    locale: 'es-ES',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(18000)
  const video = page.video()
  const audio = [
    { id: 'studio', name: 'Studio', level: 63, muted: false },
    { id: 'music', name: 'Sonora', level: 42, muted: false },
    { id: 'voice', name: 'Serein', level: 85, muted: false },
  ]
  // The stage renders the built index as a test fixture. Production headers stay unchanged.
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/stage')
      return route.fulfill({ path: 'scripts/demo.html', contentType: 'text/html; charset=utf-8' })
    if (url.pathname === '/preview')
      return route.fulfill({ path: 'dist/index.html', contentType: 'text/html; charset=utf-8' })
    if (url.pathname === '/api/plugin') {
      const { command, args } = route.request().postDataJSON()
      const item = audio.find((r) => r.id === args?.app)
      if (command === 'mixer.up' && item) item.level = Math.min(100, item.level + args.level)
      if (command === 'mixer.mute' && item) item.muted = !item.muted
      return route.fulfill({ json: audio })
    }
    if (
      url.pathname.startsWith('/api/') &&
      !['/api/desk', '/api/catalog', '/api/manage', '/api/panel'].includes(url.pathname)
    )
      return route.abort()
    return route.continue()
  })
  const frame = page.frameLocator('iframe[title="Next Desk"]')
  const panel = frame.frameLocator('iframe')
  const shot = async (name) => {
    await page.evaluate(() => (document.querySelector('#pointer').style.display = 'none'))
    await page.mouse.move(1, 1)
    await pause(400)
    await page.locator('iframe[title="Next Desk"]').screenshot({ path: join(dir, name + '.png') })
  }
  const button = (name, root = frame) => root.getByRole('button', { name, exact: true })
  async function chapter(step, title, description, mobile = true) {
    console.log(step, title)
    await page.evaluate(
      ({ step, title, description, mobile }) => {
        document.body.classList.toggle('mobile', mobile)
        document.querySelector('small').textContent = '0' + step + '   /   07'
        document.querySelector('h1').textContent = title
        document.querySelector('p').textContent = description
        document.querySelector('progress').value = step
        document.querySelector('#pointer').style.display = 'none'
        document.querySelector('section').animate(
          [
            { opacity: 0, translate: '0 8px' },
            { opacity: 1, translate: 'none' },
          ],
          { duration: 260 },
        )
      },
      { step, title, description, mobile },
    )
    await pause(1150)
  }
  async function click(locator) {
    await locator.waitFor({ state: 'visible' })
    await locator.scrollIntoViewIfNeeded()
    const rect = await locator.boundingBox()
    await page.evaluate(({ x, y, width, height }) => {
      const p = document.querySelector('#pointer')
      p.style.left = x + width / 2 + 'px'
      p.style.top = y + height / 2 + 'px'
      p.style.display = 'block'
    }, rect)
    await pause(390)
    await page.evaluate(() =>
      document
        .querySelector('#pointer')
        .animate([{ scale: 1 }, { scale: 0.7 }, { scale: 1 }], { duration: 230 }),
    )
    await locator.click()
    await pause(550)
  }
  await page.goto(origin + '/stage')
  await button('Ajustes').waitFor()
  await chapter(
    1,
    'Tu panel de control',
    'Agrupa los botones en carpetas. Abre una pantalla con un toque.',
    false,
  )
  await shot('board')
  await click(button('Multimedia'))
  await shot('media')
  await chapter(
    2,
    'Audio por aplicación',
    'Ajusta una salida sin cambiar las demás. Audio simulado para la demo.',
    false,
  )
  await click(button('Mezclador'))
  await panel.getByRole('slider').first().waitFor()
  await click(panel.getByRole('button', { name: '+5', exact: true }).nth(1))
  await click(panel.getByRole('button', { name: 'Silenciar', exact: true }).first())
  await shot('mixer')
  await click(button('Atrás'))
  await click(button('Atrás'))
  await chapter(
    3,
    'Busca desde el móvil',
    'En Ajustes, pulsa Añadir botón. Filtra por plugin o escribe el nombre de una acción.',
  )
  await click(button('Ajustes'))
  await click(button('Añadir botón'))
  const tab = (name) => frame.getByRole('tab', { name, exact: true })
  await click(tab('Plugins'))
  await shot('plugins')
  await click(frame.getByRole('option', { name: 'OBS Studio', exact: true }))
  const search = frame.getByRole('combobox', { name: 'Buscar acciones' })
  await search.pressSequentially('grabacion', { delay: 130 })
  await shot('search')
  await chapter(
    4,
    'Guarda tus favoritas',
    'Marca una estrella y vuelve a la acción desde Favoritas. Elegirla abre el editor.',
  )
  await click(button('Favorita Iniciar grabación'))
  await click(tab('Favoritas'))
  await click(frame.getByRole('option', { name: /Iniciar grabación/ }))
  await button('Aplicar').waitFor()
  await pause(700)
  await page.keyboard.press('Escape')
  await click(button('Cancelar'))
  await chapter(
    5,
    'Elige tu idioma',
    'Hay ocho idiomas. Cada navegador guarda su elección y los nombres que escribas se conservan.',
  )
  await click(button('Ajustes'))
  const languages = frame.locator('.settings-controls select')
  await shot('settings')
  await languages.selectOption('ja')
  await frame.getByRole('heading', { name: '設定' }).waitFor()
  await pause(1500)
  await languages.selectOption('fr')
  await frame.getByRole('heading', { name: 'Réglages' }).waitFor()
  await pause(1500)
  await languages.selectOption('es')
  await pause(900)
  await chapter(
    6,
    'Personaliza el tema',
    'Cambia los colores, el espaciado y los iconos en este dispositivo.',
  )
  await click(tab('Tema'))
  await click(button('Índigo'))
  await shot('theme')
  await click(button('Cerrar'))
  await pause(900)
  await chapter(
    7,
    'Organiza tus páginas',
    'Usa el selector para cambiar de página. Las opciones de diseño quedan a un toque.',
  )
  await click(button('Ajustes'))
  await click(button('Editar panel'))
  await frame.getByRole('combobox', { name: 'Cambiar página' }).selectOption('media-controls')
  await click(button('Opciones de página'))
  await shot('editor')
  await pause(1100)
  await click(button('Cancelar'))
  await page.evaluate(() => (document.querySelector('#pointer').style.display = 'none'))
  await page.mouse.move(1, 1)
  await pause(1500)
  await context.close()
  const raw = await video.path()
  execFileSync('ffmpeg', [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-i',
    raw,
    // Chromium briefly emits the cropped iframe while taking each still.
    // Discard the white startup and gray capture frames on this dark stage. Allow the solid media keys to occupy up to 30% of a frame.
    '-vf',
    'blackframe=amount=0:threshold=110,metadata=mode=select:key=lavfi.blackframe.pblack:value=70:function=greater,setpts=N/(FRAME_RATE*TB)',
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
    join(dir, 'next-desk.mp4'),
  ])
  for (const name of [
    'board',
    'media',
    'mixer',
    'plugins',
    'search',
    'settings',
    'theme',
    'editor',
  ])
    await copyFile(join(dir, name + '.png'), join(out, name + '.png'))
  await copyFile(join(dir, 'next-desk.mp4'), join(out, 'next-desk.mp4'))
} finally {
  await browser?.close()
  server.kill()
  await rm(dir, { recursive: true, force: true })
}
