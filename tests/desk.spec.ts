import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { test, expect, type Page } from '@playwright/test'
test.beforeEach(async ({ request }) => {
  const headers = { 'X-Next-Desk': '1' }
  const { revision } = await (await request.get('/api/desk', { headers })).json()
  const board = JSON.parse(await readFile('plugins/default.json', 'utf8'))
  const response = await request.put('/api/desk', { headers, data: { board, revision } })
  expect(response.ok()).toBeTruthy()
})
async function settings(page: Page, tab?: string) {
  await page.getByRole('button', { name: 'Ajustes', exact: true }).click()
  if (tab) await page.getByRole('tab', { name: tab, exact: true }).click()
}
test('host edits a key, persists the change, and controls a counter by keyboard', async ({
  page,
}, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Ajustes', exact: true })).toBeVisible()
  await expect(page.locator('header,footer,.top,.pagebar,.add')).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('desktop.png') })
  await page.keyboard.press('s')
  await expect(page.getByRole('button', { name: 'Contador', exact: true })).toContainText('1')
  await page.getByRole('button', { name: 'Reiniciar Contador' }).click()
  await expect(page.getByRole('button', { name: 'Contador', exact: true })).toContainText('0')
  await settings(page)
  await page.getByRole('button', { name: 'Editar panel' }).click()
  await page.getByRole('button', { name: 'Editar Contador' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Aplausos')
  await dialog.getByRole('tab', { name: 'Apariencia' }).click()
  await dialog.getByRole('button', { name: 'Violeta' }).click()
  await dialog.getByRole('button', { name: 'Aplicar' }).click()
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('status')).toHaveText('Panel guardado')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Aplausos' })).toBeVisible()
  await settings(page)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Ajustes' })).toBeFocused()
  expect(errors).toEqual([])
})
test('mobile layout, dialog validation and cancel', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Ajustes' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('mobile.png') })
  await settings(page)
  await page.getByRole('button', { name: 'Añadir botón' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox', { name: 'Buscar acciones' }).fill('url')
  await dialog.getByRole('option', { name: /Abrir enlace/ }).click()
  await dialog.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Descanso')
  await dialog.getByRole('textbox', { name: 'Enlace', exact: true }).fill('file:///private')
  await dialog.getByRole('button', { name: 'Aplicar' }).click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await page.screenshot({ path: info.outputPath('editor.png') })
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Cancelar' }).click()
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 844 })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true)
  }
})

test('the pairing dialog renders a QR code and removes it on revocation', async ({ page }) => {
  await page.route('**/api/desk', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ json: { ...(await response.json()), lan: true } })
  })
  await page.route('**/api/invite', (route) =>
    route.fulfill({
      json: {
        urls: ['http://192.0.2.1:5178/#pair=test'],
        expires: Date.now() + 60000,
      },
    }),
  )
  await page.goto('/')
  await page.route('**/api/lan', (route) =>
    route.fulfill({
      json: { active: ['192.168.1.11:5178'], interfaces: ['192.168.1.11'], port: 5178, devices: 0 },
    }),
  )
  await settings(page, 'Red LAN')
  await page.getByRole('button', { name: 'Vincular móvil' }).click()
  const qr = page.getByRole('img', { name: 'Código de acceso 1' })
  await expect(qr).toBeVisible()
  await expect(qr).toHaveJSProperty('naturalWidth', 260)
  await page.getByRole('button', { name: /Revocar accesos/ }).click()
  await expect(qr).toHaveCount(0)
  await expect(page.getByRole('dialog')).toContainText('Accesos revocados')
})

test('the LAN shortcut separates a new QR code from an existing phone grant', async ({ page }) => {
  const invites: string[][] = []
  let devices = [{ id: 'phone-01', version: 3, grants: { obs: ['audio'] } }]
  await page.setViewportSize({ width: 320, height: 568 })
  await page.addInitScript(() => localStorage.setItem('language', 'en'))
  const network = { active: ['192.0.2.1:5178'], interfaces: ['192.0.2.1'], port: 5178 }
  await page.route('**/api/desk', async (route) => {
    const desk = await (await route.fetch()).json()
    await route.fulfill({
      json: { ...desk, lan: true, panelShortcuts: ['obs'], devices: devices.length },
    })
  })
  await page.route('**/api/lan', (route) =>
    route.fulfill({ json: { ...network, devices: devices.length } }),
  )
  await page.route('**/api/invite', (route) => {
    invites.push(route.request().postDataJSON().grants.obs)
    return route.fulfill({
      json: {
        urls: ['http://192.0.2.1:5178/#pair=fixture-' + invites.length],
        expires: Date.now() + 60000,
      },
    })
  })
  await page.route('**/api/devices', (route) => {
    if (route.request().method() === 'POST') {
      const { id, grants, version, revoke } = route.request().postDataJSON()
      expect(version).toBe(devices[0].version)
      devices = revoke ? [] : [{ id, grants, version: version + 1 }]
      return route.fulfill({ json: { ok: true, version: version + 1 } })
    }
    return route.fulfill({ json: { devices } })
  })
  await page.goto('/')
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: 'LAN', exact: true }).press('Enter')
  await dialog.getByRole('button', { name: 'Pair phone' }).click()
  const qr = dialog.getByRole('img', { name: 'Pairing code 1' })
  await expect(qr).toBeVisible()
  expect(invites).toEqual([[]])
  await dialog.getByRole('checkbox', { name: 'Read status and meters' }).check()
  await expect(dialog.getByRole('checkbox', { name: 'Control public streaming' })).not.toBeChecked()
  await expect(qr).toHaveCount(0)
  await expect(dialog).toContainText('The previous code stays valid')
  await dialog.getByRole('button', { name: 'Generate another code' }).click()
  await expect(qr).toBeVisible()
  expect(invites).toEqual([[], ['read']])
  await dialog.getByRole('tab', { name: /paired devices/i }).click()
  await expect(dialog.getByRole('checkbox', { name: 'Adjust and monitor audio' })).toBeChecked()
  await dialog.getByRole('checkbox', { name: 'Control recording' }).check()
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog).toContainText('Permissions saved.')
  expect(devices).toEqual([{ id: 'phone-01', version: 4, grants: { obs: ['audio', 'record'] } }])
  await dialog.getByRole('button', { name: 'Revoke access', exact: true }).click()
  await expect.poll(() => devices).toEqual([])
  expect(invites).toHaveLength(2)
})

test('changing plugins in a second tab drops stale phone permission drafts', async ({
  page,
  context,
}) => {
  const dialog = page.getByRole('dialog')
  await page.addInitScript(() => localStorage.setItem('language', 'en'))
  await page.route('**/api/desk', async (route) => {
    const desk = await (await route.fetch()).json()
    await route.fulfill({ json: { ...desk, lan: true, devices: 1 } })
  })
  await page.route('**/api/lan', (route) =>
    route.fulfill({
      json: { active: ['192.0.2.1:5178'], interfaces: ['192.0.2.1'], port: 5178, devices: 1 },
    }),
  )
  const invites: unknown[] = []
  await page.route('**/api/invite', (route) => {
    const { grants, catalogVersion } = route.request().postDataJSON()
    expect(catalogVersion).toBeTruthy()
    invites.push(grants)
    return route.fulfill({ json: { urls: [], expires: Date.now() + 60000 } })
  })
  const open = async () => {
    await page.getByRole('button', { name: 'LAN', exact: true }).click()
    await dialog.getByRole('button', { name: 'Pair phone' }).click()
    await expect(dialog.getByRole('button', { name: 'Generate another code' })).toBeEnabled()
  }
  await page.goto('/')
  await open()
  const stream = dialog.getByRole('checkbox', { name: 'Control public streaming' })
  await stream.check()
  const manager = await context.newPage()
  await manager.goto('/')
  await manager.getByRole('button', { name: 'Settings', exact: true }).click()
  await manager.getByRole('tab', { name: 'Plugins', exact: true }).click()
  const toggle = manager.getByRole('switch', { name: /OBS Studio/ })
  await expect(toggle).toBeChecked()
  await toggle.click()
  try {
    await expect(toggle).not.toBeChecked()
    await expect(dialog).toHaveCount(0)
    await open()
    await expect(stream).toHaveCount(0)
  } finally {
    if (!(await toggle.isChecked())) await toggle.click()
    await expect(toggle).toBeChecked()
    await manager.close()
  }
  await expect(dialog).toHaveCount(0)
  await open()
  await expect(stream).not.toBeChecked()
  expect(invites).toEqual([{ obs: [] }, {}, { obs: [] }])
})

test('the panel uses the viewport in both orientations without scrolling', async ({
  page,
}, info) => {
  await page.goto('/')
  const keys = page.locator('.pads > *')
  await expect(keys).toHaveCount(12)
  for (const [width, height] of [
    [1920, 1080],
    [1366, 768],
    [1024, 768],
    [768, 1024],
    [390, 844],
    [320, 568],
    [844, 390],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height })
    const bounds = await page.locator('.pads').evaluate((el) => ({
      x: el.scrollWidth - el.clientWidth,
      y: el.scrollHeight - el.clientHeight,
      overflow: document.documentElement.scrollHeight - window.innerHeight,
    }))
    expect(bounds, width + 'x' + height).toEqual({ x: 0, y: 0, overflow: 0 })
    const first = await keys.first().boundingBox()
    const last = await keys.last().boundingBox()
    expect(first!.x).toBeLessThan(width * 0.05)
    expect(last!.x + last!.width).toBeGreaterThan(width * 0.95)
    expect(last!.y + last!.height).toBeGreaterThan(height - 20)
    if (width === 844 || width === 320)
      await page.screenshot({ path: info.outputPath(width + '.png') })
  }
})

test('a lazy WASM plugin renders a queue in isolation and routes only its commands', async ({
  page,
}, info) => {
  let grantVersion = 0
  await page.route('**/api/desk', async (route) => {
    const desk = await (await route.fetch()).json()
    await route.fulfill({ json: { ...desk, pluginGrantVersion: grantVersion } })
  })
  const errors: string[] = [],
    wasm: string[] = [],
    calls: unknown[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log(msg.text().slice(0, 250))
  })
  page.on('response', (res) => {
    if (res.url().endsWith('.wasm')) wasm.push(res.url())
  })
  await page.route('**/api/plugin', (route) => {
    const body = route.request().postDataJSON()
    calls.push(body)
    if (body.command === 'sonora.home')
      return route.fulfill({
        json: [
          {
            title: 'Recomendaciones',
            items: [{ title: 'Bahía', artist: 'Demo', kind: 'song', ticket: 'home1' }],
          },
          { title: 'Novedades', items: [{ title: 'Islas', artist: 'Demo', kind: 'album' }] },
        ],
      })
    if (body.command === 'sonora.search')
      return route.fulfill({
        json: [
          { title: 'Horizonte', artist: 'Prueba A', kind: 'song', duration: 194, ticket: 'first' },
          { title: 'Horizonte', artist: 'Prueba B', kind: 'song', duration: 240, ticket: 'second' },
          { title: 'Línea de horizonte', artist: 'Demo', kind: 'album', ticket: 'third' },
        ],
      })
    return route.fulfill({
      json:
        body.command === 'sonora.queue'
          ? {
              current: { title: 'Luz de invierno', artist: 'Prueba local' },
              upcoming: [
                { title: 'Costa norte', artist: 'Demo' },
                { title: 'Horizonte', artist: 'Demo' },
              ],
            }
          : {},
    })
  })
  await page.goto('/')
  const player = page.getByRole('button', { name: 'Sonora', exact: true })
  await expect(player).toBeVisible()
  expect(wasm).toHaveLength(0)
  await player.click()
  const frame = page.frameLocator('iframe')
  await expect(frame.getByText('Luz de invierno')).toBeVisible({ timeout: 15000 })
  await expect(frame.locator('main')).toHaveCSS('display', 'grid')
  expect(wasm).toHaveLength(2)
  expect(
    await frame.locator('main').evaluate(() => {
      try {
        return !!parent.document
      } catch {
        return false
      }
    }),
  ).toBe(false)
  await page.screenshot({ path: info.outputPath('sonora.png') })
  await frame.getByRole('textbox', { name: 'Filtrar cola' }).fill('costa')
  await expect(frame.getByText('Horizonte')).toHaveCount(0)
  expect(calls.some((c) => (c as { command: string }).command === 'sonora.home')).toBe(false)
  await frame.getByRole('button', { name: /Inicio/ }).click()
  await expect(frame.getByText('Recomendaciones · 1')).toBeVisible()
  await expect(frame.getByText('Islas')).toBeVisible()
  await frame.getByRole('button', { name: /Reproducir ahora · Bahía/ }).click()
  await expect
    .poll(() => calls)
    .toContainEqual(
      expect.objectContaining({ command: 'sonora.play-hit', args: { ticket: 'home1' } }),
    )
  await frame.getByRole('button', { name: /A continuación/ }).click()
  await expect(frame.getByText('Costa norte')).toBeVisible()
  await frame.getByRole('button', { name: 'Canción', exact: true }).click()
  await frame.getByRole('textbox', { name: 'Canción, artista o álbum' }).fill('Horizonte')
  await expect(frame.getByText('Prueba B')).toBeVisible()
  // A permission change in another plugin must not throw away a Sonora search.
  grantVersion++
  await page.waitForResponse((response) => response.url().endsWith('/api/desk'))
  await expect(frame.getByRole('textbox', { name: 'Canción, artista o álbum' })).toHaveValue(
    'Horizonte',
  )

  await page.screenshot({ path: info.outputPath('search.png') })
  await frame.getByRole('button', { name: 'Añadir a la cola · Horizonte · Prueba B' }).click()
  await expect(frame.getByRole('status')).toContainText('Añadido a la cola')
  expect(calls).toContainEqual(
    expect.objectContaining({
      command: 'sonora.search',
      args: { text: 'Horizonte', filter: 'song' },
    }),
  )
  expect(calls).toContainEqual(
    expect.objectContaining({ command: 'sonora.add-hit', args: { ticket: 'second' } }),
  )
  await page.getByRole('button', { name: 'Atrás' }).click()
  await expect(page.getByRole('button', { name: 'Ajustes' })).toBeVisible()
  expect(errors).toEqual([])
})

test('reorder, create a page with a schema action and save its plugin shortcut', async ({
  page,
}, info) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await settings(page)
  await button('Editar panel').click()
  const tiles = page.locator('.cell')
  await tiles.first().dragTo(tiles.nth(2))
  await expect(tiles.nth(2)).toContainText('Micrófono')
  await button('Página').click()
  await page.getByLabel('Nombre del panel').fill('Música')
  await button('Añadir botón').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox', { name: 'Buscar acciones' }).fill('sonora anadir')
  await dialog.getByRole('option', { name: /Añadir a la cola/ }).click()
  await page.route('**/api/plugin', (route) =>
    route.fulfill({ json: [{ title: 'Ejemplo', artist: 'Estudio', kind: 'song' }] }),
  )
  await dialog.getByRole('combobox', { name: /Búsqueda/ }).fill('Solicitud de prueba')
  await expect(dialog.getByRole('option', { name: /Ejemplo/ })).toBeVisible()
  await expect(dialog.locator('.base-schema-form')).toContainText('Canción')
  await expect(dialog.getByRole('spinbutton')).toHaveCount(0)
  await dialog.getByRole('checkbox').check()
  await expect(dialog.locator('.base-spin-box input')).toBeVisible()
  await dialog.getByRole('checkbox').uncheck()
  await page.screenshot({ path: info.outputPath('dynamic.png') })
  await button('Aplicar').click()
  await button('Añadir botón').click()
  await dialog.getByRole('option', { name: /Sonora · Abrir reproductor/ }).click()
  await button('Aplicar').click()
  await button('Guardar').click()
  await expect(page.getByRole('status')).toContainText('Panel guardado')
  await page.reload()
  await settings(page)
  await button('Ir a Música').click()
  await expect(button('Sonora · Abrir reproductor')).toBeVisible()
  await settings(page)
  await button('Editar panel').click()
  await button('Editar Añadir a la cola').click()
  await expect(dialog.getByRole('combobox', { name: /Búsqueda/ })).toHaveValue(
    'Solicitud de prueba',
  )
  await page.keyboard.press('Escape')
  await button('Cancelar').click()
  await page.keyboard.press('Escape')
  await expect(tiles.nth(2)).toContainText('Micrófono')
  await button('Ajustes').click()
  await page.getByLabel('Idioma').selectOption('en')
  await page.keyboard.press('Escape')
  await expect(button('Settings')).toBeVisible()
})

test('global search locates a saved button on another page without triggering it', async ({
  page,
}) => {
  await page.goto('/')
  const calls: string[] = []
  page.on('request', (r) => {
    if (/api\/(run|plugin)$/.test(r.url())) calls.push(r.url())
  })
  await page.getByRole('button', { name: 'Ajustes', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Ajustes', exact: true }).click()
  await page.locator('input[type=file]').setInputFiles({
    name: 'global.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        title: 'Mi escritorio',
        pads: [],
        pages: [
          {
            id: 'music',
            title: 'Música',
            pads: [
              {
                id: 'target',
                action: 'sonora.search-add',
                label: 'Añadir a la cola',
                value: '',
                config: { kind: 'song', text: 'Prueba' },
                color: '#ffab98',
              },
            ],
          },
        ],
      }),
    ),
  })
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Panel guardado')

  await page.keyboard.press('Control+k')
  const search = page.getByRole('combobox', { name: 'Buscar en el panel' })
  await search.fill('musica cola')
  await search.press('Enter')
  await expect(page.getByRole('button', { name: 'Añadir a la cola', exact: true })).toBeFocused()
  expect(calls).toEqual([])
})

test('monitor opens live host data via a second plugin and switches locale', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await page.getByLabel('Idioma').selectOption('en')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Monitor', exact: true }).click()
  const frame = page.frameLocator('iframe')
  await expect(frame.getByText('Network totals')).toBeVisible({ timeout: 15000 })
  await expect(frame.getByText('Home drive')).toBeVisible()
  await expect(frame.getByText(/Received.*B/)).toBeVisible()
  await expect(frame.getByText('Memory')).toBeVisible()
  await expect(frame.getByText('Uptime')).toBeInViewport()
  await page.screenshot({ path: info.outputPath('monitor.png') })
  await page.getByRole('button', { name: 'Back' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible()
})

test('a legacy board imports as a draft, can be cancelled, and supports custom color tools', async ({
  page,
}) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Ajustes').click()
  const file = page.locator('input[type=file]')
  const pad = { id: 'colors', label: 'Paleta', color: '#ab12ef', action: 'color', value: '' }
  const upload = (color: string) =>
    file.setInputFiles({
      name: 'desk.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ title: 'Estudio', pads: [{ ...pad, color }] })),
    })
  await upload('url(bad)')
  await expect(page.getByRole('alert')).toContainText('Copia no válida')
  await upload(pad.color)
  await expect(button('Editar Paleta')).toBeVisible()
  await button('Cancelar').click()
  await expect(page.getByRole('button', { name: 'Ajustes', exact: true })).toBeVisible()
  await button('Ajustes').click()
  await upload(pad.color)
  await button('Guardar').click()
  await button('Paleta').click()
  const palette = page.frameLocator('iframe')
  await palette.locator('input[type=color]').fill('#aabbcc')
  await expect(palette.getByLabel('RGB')).toHaveValue('170, 187, 204')
})

test('action finder ranks aliases, tolerates typos, filters by plugin and remembers stars', async ({
  page,
}, info) => {
  await page.goto('/')
  await settings(page)
  await page.getByRole('button', { name: 'Añadir botón' }).click()
  const dialog = page.getByRole('dialog')
  const search = dialog.getByRole('combobox')
  await search.fill('micrfono')
  await expect(dialog.getByRole('option').first()).toContainText('Silenciar micrófono')
  await search.fill('obs grabacion')
  await expect(dialog.getByRole('option')).toHaveCount(6)
  await dialog.getByRole('tab', { name: 'Plugins', exact: true }).click()
  await dialog.getByRole('option', { name: 'OBS Studio', exact: true }).click()
  await dialog.getByRole('button', { name: 'Favorita Iniciar grabación' }).click()
  await page.screenshot({ path: info.outputPath('picker.png') })
  await dialog.getByRole('tab', { name: 'Favoritas', exact: true }).click()
  await expect(dialog.getByRole('option')).toHaveCount(1)
  await search.press('Enter')
  await expect(dialog.getByRole('button', { name: 'Cambiar acción' })).toContainText(
    'Iniciar grabación',
  )
  await page.reload()
  await settings(page)
  await page.getByRole('button', { name: 'Añadir botón' }).click()
  await expect(page.getByRole('dialog').getByRole('option').first()).toContainText(
    'Iniciar grabación',
  )
})

test('a new plugin appears at runtime without a frontend or Rust build', async ({
  page,
  request,
}) => {
  test.setTimeout(60000)
  const inventory = async () =>
    (await request.get('/api/manage', { headers: { 'X-Next-Desk': '1' } })).json()
  await page.goto('/')
  const dir = await mkdtemp('target/e2e/plugins/fixture-')
  const name = { es: 'Panel efímero', en: 'Ephemeral view' }
  const open = () => settings(page, 'Plugins')
  const reload = () => page.getByRole('button', { name: 'Recargar plugins' }).click()
  try {
    await writeFile(
      dir + '/manifest.json',
      JSON.stringify({
        id: 'fixture',
        title: name,
        panel: true,
        version: 1,
        fields: {},
        messages: { hello: name },
        actions: [
          {
            id: 'fixture.count',
            title: { es: 'Marcador rápido', en: 'Quick score' },
            handler: 'counter',
          },
        ],
      }),
    )
    await writeFile(
      dir + '/Panel.vue',
      `<script setup>const props=defineProps(['messages'])</script><template><main class="grid">{{props.messages.hello}}</main></template>`,
    )
    await open()
    expect(await inventory()).not.toContainEqual(expect.objectContaining({ id: 'fixture' }))
    await reload()
    await expect(page.getByRole('dialog').getByRole('status')).toHaveText('Catálogo actualizado')
    await expect(page.getByRole('dialog')).toContainText('Panel efímero')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+e')
    await page.getByRole('button', { name: 'Nueva carpeta' }).click()
    await page.getByRole('button', { name: 'Pantalla', exact: true }).click()
    await page.getByRole('radio', { name: 'Panel efímero' }).check()
    await page.getByRole('button', { name: 'Añadir pantalla' }).click()
    await page.getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByRole('status')).toHaveText('Panel guardado')
    await page.getByRole('button', { name: 'Panel efímero' }).click()
    await expect(page.frameLocator('iframe').getByText('Panel efímero')).toBeVisible({
      timeout: 15000,
    })
    await page.getByRole('button', { name: 'Atrás' }).click()
    await settings(page)
    await page.getByRole('button', { name: 'Añadir botón' }).click()
    await page.getByRole('dialog').getByRole('combobox').fill('quick score')
    await expect(page.getByRole('dialog').getByRole('option')).toContainText('Marcador rápido')
    await page.reload()
    await page.getByRole('button', { name: 'Panel efímero' }).click({ button: 'right' })
    await page.getByRole('button', { name: 'Eliminar', exact: true }).click()
    await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
    await page.getByRole('button', { name: 'Guardar' }).click()
    await open()
    await writeFile(dir + '/manifest.json', '{}')
    await reload()
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.getByRole('dialog')).toContainText('Panel efímero')
    expect(await inventory()).toContainEqual(expect.objectContaining({ id: 'fixture' }))
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
  await reload()
  await expect(page.getByRole('dialog')).not.toContainText('Panel efímero')
})

test('saved searches pass typed parameters into a plugin page without starting playback', async ({
  page,
}) => {
  const requests: unknown[] = []
  await page.route('**/api/plugin', (route) => {
    const body = route.request().postDataJSON()
    requests.push(body)
    return route.fulfill({
      json:
        body.command === 'sonora.queue'
          ? { upcoming: [] }
          : [{ kind: 'song', title: 'Muestra', ticket: 'demo', artist: 'Estudio' }],
    })
  })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await settings(page)
  await button('Añadir botón').click()
  await page
    .getByRole('dialog')
    .getByRole('option', { name: /Abrir búsqueda guardada/ })
    .click()
  await page.getByRole('combobox', { name: /Búsqueda/ }).fill('Nueva consulta')
  await button('Aplicar').click()
  await button('Guardar').click()
  await button('Abrir búsqueda guardada').click()
  await expect(page.frameLocator('iframe').getByText('Muestra')).toBeVisible({ timeout: 15000 })
  expect(requests).toContainEqual(
    expect.objectContaining({
      command: 'sonora.search',
      args: { text: 'Nueva consulta', filter: 'song' },
    }),
  )
})

test('settings moves, remains unique across imports, and can never be edited or deleted', async ({
  page,
}, info) => {
  await page.goto('/')
  await settings(page)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.screenshot({ path: info.outputPath('settings.png') })
  const gear = { id: 'old', action: 'settings', color: '#ffab98', value: '', label: 'Panel' }
  await page.locator('input[type=file]').setInputFiles({
    name: 'old.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        title: 'Demo',
        pads: [
          { ...gear, id: 'counter', label: 'Score', action: 'counter' },
          gear,
          { ...gear, id: 'other' },
        ],
      }),
    ),
  })
  const cells = page.locator('.cell')
  await expect(cells).toHaveCount(2)
  await button('Mover Ajustes').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button('Mover Ajustes').press('Alt+ArrowLeft')
  await expect(cells.first()).toContainText('Ajustes')
  await button('Guardar').click()
  await expect(button('Ajustes')).toBeVisible()
  await page.reload()
  await expect(cells.first()).toContainText('Ajustes')
  await page.keyboard.press('1')
  await button('Editar panel').click()
  await button('Editar Score').click()
  await expect(page.getByRole('textbox', { name: 'Nombre', exact: true })).toHaveValue('Score')
})

test('configure, move and disable LAN in settings without publishing the test host', async ({
  page,
}, info) => {
  const interfaces = ['192.168.1.11', '10.0.0.8']
  const updates: unknown[] = []
  await page.route('**/api/lan', (route) => {
    const body = route.request().postDataJSON()
    if (body) updates.push(body)
    return route.fulfill({
      json: {
        interfaces,
        active: body?.enabled ? [body.address + ':' + body.port] : [],
        port: body?.port ?? 5178,
        devices: 0,
      },
    })
  })
  await page.goto('/')
  await settings(page, 'Red LAN')
  const dialog = page.getByRole('dialog')
  const button = (name: string) => dialog.getByRole('button', { name, exact: true })
  await button('Activar LAN').click()
  await expect(dialog).toContainText('http://192.168.1.11:5178')
  await page.screenshot({ path: info.outputPath('lan.png') })
  await dialog.getByLabel('Dirección privada').selectOption(interfaces[1])
  await dialog.getByLabel('Puerto').fill('5555')
  await button('Aplicar cambios').click()
  await expect(dialog).toContainText('http://10.0.0.8:5555')
  await button('Desactivar LAN').click()
  await expect(button('Vincular móvil')).toHaveCount(0)
  expect(updates).toEqual([
    { enabled: true, address: interfaces[0], port: 5178 },
    { enabled: true, address: interfaces[1], port: 5555 },
    { enabled: false },
  ])
})

test('paired device gets navigation and local preferences only', async ({ page }) => {
  await page.route('**/api/desk', async (route) => {
    const res = await route.fetch()
    await route.fulfill({ json: { ...(await res.json()), host: false } })
  })
  await page.goto('/')
  await settings(page)
  await expect(page.getByRole('dialog')).toContainText('Idioma')
  await expect(page.getByRole('tab')).toHaveText(['Panel', 'Tema'])
  await expect(page.getByRole('tab', { name: /Plugins|LAN/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Editar panel' })).toHaveCount(0)
  await expect(page.locator('input[type=file]')).toHaveCount(0)
})

test('Multimedia opens Serein on the grid and browser history returns to each level', async ({
  page,
}, info) => {
  const commands: string[] = []
  await page.route('**/api/plugin', async (route) => {
    const body = route.request().postDataJSON()
    expect(body.id).toBe('media-serein')
    commands.push(body.command)
    return route.fulfill({
      json: {
        supported: true,
        online: true,
        muted: commands.includes('serein.mic'),
        deaf: false,
        call: true,
      },
    })
  })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Multimedia').click()
  await expect(button('Anterior')).toBeVisible()
  await expect(button('Atrás')).toHaveCount(1)
  await expect(page).toHaveURL(/#folder=media-controls/)
  await page.reload()
  await expect(button('Reproducir')).toBeVisible()
  await page.screenshot({ path: info.outputPath('media.png') })
  await button('Serein').click()
  const frame = page.frameLocator('iframe')
  await expect(frame.getByText('En llamada')).toBeVisible({ timeout: 15000 })
  await frame.getByRole('button', { name: /Micrófono de Serein/ }).click()
  await expect(frame.getByText('Silenciado', { exact: true })).toBeVisible()
  expect(commands).toContain('serein.mic')
  await page.screenshot({ path: info.outputPath('serein.png') })
  await button('Atrás').click()
  await expect(button('Siguiente')).toBeVisible()
  await page.goBack()
  await expect(button('Multimedia')).toBeVisible()
  await page.goForward()
  await expect(button('Reproducir')).toBeVisible()
  await button('Atrás').click()
  await expect(button('Multimedia')).toBeVisible()
})
test('group, drop into a folder, nest, and unpack while preserving the original buttons', async ({
  page,
}, info) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Ajustes').waitFor()
  await page.keyboard.press('Control+e')
  await button('Nueva carpeta').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('Voz')
  await dialog.getByRole('checkbox', { name: 'Micrófono' }).check()
  await dialog.getByRole('checkbox', { name: 'Silenciar' }).check()
  await page.screenshot({ path: info.outputPath('group.png') })
  await button('Crear carpeta · 2').click()
  await button('Editar Volumen −').dragTo(button('Editar Voz'))
  await expect(button('Editar Volumen −')).toHaveCount(0)
  await button('Entrar en Voz').click()
  await expect(button('Editar Volumen −')).toBeVisible()
  await button('Nueva carpeta').click()
  await dialog.getByRole('textbox').fill('Salida')
  await dialog.getByRole('checkbox', { name: 'Silenciar' }).check()
  await dialog.getByRole('checkbox', { name: 'Volumen −' }).check()
  await button('Crear carpeta · 2').click()
  await page.getByRole('combobox', { name: 'Cambiar página' }).selectOption('home')
  await button('Guardar').click()
  await page.reload()
  await button('Voz').click()
  await button('Salida').click()
  await expect(button('Silenciar')).toBeVisible()
  await button('Atrás').click()
  await expect(button('Micrófono')).toBeVisible()
  await button('Salida').click({ button: 'right' })
  await button('Desagrupar y conservar botones').click()
  await button('Guardar').click()
  await expect(button('Salida')).toHaveCount(0)
  await expect(button('Silenciar')).toBeVisible()
  await expect(button('Volumen −')).toBeVisible()
  await button('Atrás').click()
  await expect(button('Voz')).toBeVisible()
})

test('WebDeck v2 imports folder links and registered commands with a review of unsupported data', async ({
  page,
  request,
}) => {
  await page.goto('/')
  await settings(page)
  const sample = {
    schema_version: 2,
    settings: { obs: { password: 'not-imported' } },
    layout: {
      columns: 4,
      folders: [
        {
          id: 'first',
          label: 'Inicio',
          buttons: [
            { label: 'Media', action: { type: 'folder', folder_id: 'second' } },
            { label: 'Editar', action: { type: 'settings' } },
            {
              label: 'No compatible',
              action: { type: 'command', command: { type: 'shell', source: 'not-imported' } },
            },
          ],
        },
        {
          id: 'second',
          label: 'Media',
          buttons: [
            { label: 'Anterior', action: { type: 'command', command: { type: 'previous' } } },
            { label: 'GPU', action: { type: 'metric', metric: 'gpu', target: '' } },
          ],
        },
      ],
    },
  }
  await page.locator('input[type=file]').setInputFiles({
    name: 'webdeck.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(sample)),
  })
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Inicio / No compatible')
  await expect(dialog).not.toContainText('not-imported')
  await dialog.getByRole('button', { name: 'Revisar borrador' }).click()
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await page.getByRole('button', { name: 'Media', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Anterior' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'GPU' })).toBeDisabled()
  const data = await (await request.get('/api/desk', { headers: { 'X-Next-Desk': '1' } })).json()
  expect(JSON.stringify(data.board)).not.toContain('not-imported')
  expect(data.board.settingsIndex).toBe(1)
})

test('desktop fields capture shortcuts, search installed apps and save a volume pad', async ({
  page,
  request,
}) => {
  await page.route('**/api/apps', (route) =>
    route.fulfill({ json: [{ id: 'editor.desktop', name: 'Editor de código' }] }),
  )
  await page.route('**/api/mixer', (route) =>
    route.fulfill({ json: [{ id: 'player', name: 'Player', level: 33, muted: false }] }),
  )
  const dialog = page.getByRole('dialog')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  async function pick(search: string) {
    await page.goto('/')
    await settings(page)
    await button('Añadir botón').click()
    await dialog.getByRole('combobox').fill(search)
    await expect(dialog.getByRole('option')).toHaveCount(1)
    await dialog.getByRole('option').click()
  }
  async function save() {
    await button('Aplicar').click()
    await button('Guardar').click()
    await expect(page.getByRole('status')).toHaveText('Panel guardado')
  }
  await pick('@keyboard "atajo de teclado"')
  await button('Grabar').click()
  await page.keyboard.press('Control+Shift+K')
  await expect(dialog.getByLabel('Combinación')).toHaveValue('ctrl+shift+K')
  await save()
  await pick('@launcher abrir')
  await dialog.getByRole('combobox', { name: 'Aplicación instalada' }).fill('codigo')
  await dialog.getByRole('option', { name: /Editor de código/ }).click()
  await save()
  await pick('@mixer volumen -subir -bajar -silenciar -mezclador')
  await dialog.getByRole('combobox').click()
  await dialog.getByRole('option', { name: /Player/ }).click()
  await dialog.getByRole('slider').fill('63')
  await save()
  const response = await request.get('/api/desk', { headers: { 'X-Next-Desk': '1' } })
  const { board } = await response.json()
  expect(board.pads.slice(-3).map((p: { config: unknown }) => p.config)).toEqual([
    { chord: 'ctrl+shift+K' },
    { app: 'editor.desktop' },
    { app: 'player', level: 63 },
  ])
})
test('mixer loads as an isolated Vue screen with slider and mute', async ({ page }, info) => {
  let level = 35,
    muted = false
  await page.route('**/api/plugin', (route) => {
    const { command, args } = route.request().postDataJSON()
    if (command === 'mixer.set') level = args.level
    if (command === 'mixer.mute') muted = !muted
    return route.fulfill({ json: [{ id: 'music', name: 'Player', level, muted }] })
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#folder=media-controls')
  await page.getByRole('button', { name: 'Mezclador', exact: true }).click()
  const frame = page.frameLocator('iframe')
  await expect(frame.getByRole('slider')).toBeVisible({ timeout: 15000 })
  await frame.getByRole('slider').fill('73')
  await expect.poll(() => level).toBe(73)
  await frame.getByRole('button', { name: 'Silenciar' }).click()
  await expect(frame.getByRole('button', { name: 'Activar sonido' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('mixer.png') })
})
test('custom theme compiles via WindRust, survives reload, respects motion and resets', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await settings(page, 'Tema')
  await page.getByRole('button', { name: 'Índigo' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'windrust', { timeout: 15000 })
  await page.getByLabel('Animaciones').uncheck()
  await expect(page.locator('.pad').first()).toHaveCSS('border-radius', '12px')
  await expect(page.locator('.pads')).toHaveCSS('gap', '8px')
  await expect(page.locator('.cell').first()).toHaveCSS('animation-name', 'none')
  await page.screenshot({ path: info.outputPath('theme.png') })
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'windrust')
  await expect(page.locator('.pad').first()).toHaveCSS('background-color', 'rgb(39, 36, 71)')
  await settings(page, 'Tema')
  await page.getByRole('button', { name: 'Original' }).click()
  await expect(page.locator('html')).not.toHaveAttribute('data-theme')
})
test('web manager reviews, installs, toggles and removes a trusted Vue package', async ({
  page,
}, info) => {
  test.setTimeout(75000)
  await page.goto('/')
  await settings(page, 'Plugins')
  await page.locator('.manager input[type=file]').setInputFiles('examples/focus.ndplugin')
  const confirm = page.getByRole('button', { name: 'Confirmar instalación' })
  await expect(confirm).toBeVisible({ timeout: 15000 })
  await confirm.click()
  const toggle = page.getByRole('switch', { name: 'Concentración' })
  await expect(toggle).toBeChecked({ timeout: 15000 })
  await toggle.click()
  await expect(toggle).not.toBeChecked({ timeout: 15000 })
  await page.reload()
  await settings(page, 'Plugins')
  await expect(toggle).toBeVisible()
  await expect(toggle).not.toBeChecked({ timeout: 15000 })
  await toggle.click()
  await expect(toggle).toBeChecked({ timeout: 15000 })
  await page.keyboard.press('Escape')
  await settings(page)
  await page.getByRole('button', { name: 'Añadir botón' }).click()
  await page.getByRole('dialog').getByRole('combobox').fill('@focus "sesion de concentracion"')
  await page.getByRole('dialog').getByRole('option', { name: 'Sesión de concentración' }).click()
  await page.getByRole('button', { name: 'Aplicar' }).click()
  await page.getByRole('button', { name: 'Guardar' }).click()
  const focus = page.getByRole('button', { name: 'Sesión de concentración', exact: true })
  await focus.click()
  const frame = page.frameLocator('iframe')
  await expect(frame.getByText('25:00')).toBeVisible({ timeout: 15000 })
  await frame.getByRole('button', { name: 'Iniciar', exact: true }).click()
  await expect(frame.getByRole('button', { name: 'Pausar' })).toBeVisible()
  await page.getByRole('button', { name: 'Atrás' }).click()
  await focus.click({ button: 'right' })
  await page.getByRole('button', { name: 'Eliminar', exact: true }).click()
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await page.getByRole('button', { name: 'Guardar' }).click()
  await settings(page, 'Plugins')
  await page.getByRole('searchbox').fill('concentracion')
  await page.screenshot({ path: info.outputPath('manager.png') })
  const remove = page.getByRole('button', { name: 'Desinstalar Concentración' })
  await remove.click()
  await remove.click()
  await expect(toggle).toHaveCount(0, { timeout: 15000 })
  await page.getByRole('switch', { name: 'Monitor del sistema' }).click()
  await expect(page.getByRole('alert')).toContainText('no es compatible')
})

test('mobile editor and search fit narrow screens, keyboard height and long page names', async ({
  page,
}, info) => {
  test.setTimeout(60000)
  await page.setViewportSize({ width: 338, height: 904 })
  await page.goto('/')
  await settings(page)
  await page.getByRole('button', { name: 'Editar panel' }).click()
  const pages = page.getByRole('combobox', { name: 'Cambiar página' })
  await expect(
    page.getByRole('button', { name: 'Cancelar', exact: true }).locator('svg'),
  ).toBeVisible()
  await pages.selectOption('media-controls')
  await page.getByLabel('Nombre del panel').fill('Una carpeta con un nombre largo para móvil')
  const tools = page.getByRole('button', { name: 'Opciones de página' })
  await tools.click()
  await expect(page.getByLabel('Columnas')).toBeVisible()
  const fits = async (selector: string) => {
    const over = await page
      .locator(selector)
      .evaluateAll((nodes) =>
        nodes
          .filter(
            (n) =>
              n.scrollWidth > n.clientWidth + 1 ||
              n.getBoundingClientRect().right > innerWidth + 1 ||
              n.getBoundingClientRect().left < -1,
          )
          .map((n) => n.className),
      )
    expect(over, selector).toEqual([])
  }
  for (const width of [320, 338, 390, 640, 845, 970]) {
    await page.setViewportSize({ width, height: 780 })
    await fits('.workspace,.top,.pagebar,.page-tools')
  }
  await page.setViewportSize({ width: 338, height: 904 })
  await tools.click()
  await pages.selectOption('home')
  await page.screenshot({ path: info.outputPath('mobile-edit.png') })
  await page.getByRole('button', { name: 'Añadir botón' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('tab')).toHaveText(['Todas', 'Favoritas', 'Recientes', 'Plugins'])
  for (const [width, height] of [
    [320, 568],
    [338, 395],
    [390, 844],
    [844, 350],
    [867, 915],
  ]) {
    await page.setViewportSize({ width, height })
    await fits('dialog,.finder,.finder .base-tabs__list,.matches,.desk-search')
    await expect(dialog.getByRole('option').first()).toBeInViewport()
    await expect(dialog.getByRole('tab', { name: 'Plugins' })).toBeInViewport()
  }
  await page.setViewportSize({ width: 338, height: 904 })
  await page.screenshot({ path: info.outputPath('mobile-choose.png') })
  await dialog.getByRole('tab', { name: 'Plugins' }).click()
  await expect(dialog.getByRole('option', { name: 'OBS Studio' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('mobile-plugins.png') })
  await dialog.getByRole('option', { name: 'OBS Studio' }).click()
  await expect(dialog.getByRole('option')).toHaveCount(15)
  await expect(dialog.getByRole('option', { name: /OBS Studio · Abrir controles/ })).toBeVisible()
  await dialog.getByRole('button', { name: 'Volver a plugins' }).click()
  await dialog.getByRole('tab', { name: 'Todas' }).click()
  await dialog.getByRole('combobox').fill('micrfono')
  await dialog.getByRole('combobox').press('Enter')
  await expect(dialog.getByRole('button', { name: 'Cambiar acción' })).toContainText(
    'Silenciar micrófono',
  )
  await dialog.getByRole('button', { name: 'Cambiar acción' }).click()
  await dialog.getByRole('tab', { name: 'Recientes' }).click()
  await expect(dialog.getByRole('option').first()).toContainText('Silenciar micrófono')
})

test('all language packs fit the phone, persist and find localized plugin actions', async ({
  page,
}, info) => {
  test.setTimeout(90000)
  await page.setViewportSize({ width: 320, height: 670 })
  const audio = JSON.parse(await readFile('plugins/audio/manifest.json', 'utf8'))
  const action = audio.actions.find((a: { id: string }) => a.id === 'mic')
  const fits = async () => {
    const clipped = await page
      .locator(
        'dialog,.preferences,.finder,.base-tabs__list,[role=tab],.quick-tools,.setting-row,.matches',
      )
      .evaluateAll((nodes) =>
        nodes
          .filter((n) => n.scrollWidth > n.clientWidth + 1)
          .map((n) => n.getAttribute('class') + ':' + n.textContent?.slice(0, 20)),
      )
    expect(clipped).toEqual([])
  }
  await page.goto('/')
  for (const lang of ['de', 'fr', 'it', 'pt-BR', 'zh-CN', 'ja', 'en', 'es']) {
    const dict =
      lang === 'en'
        ? { Settings: 'Settings', 'Add button': 'Add button' }
        : lang === 'es'
          ? { Settings: 'Ajustes', 'Add button': 'Añadir botón' }
          : JSON.parse(await readFile('src/i18n/' + lang + '.json', 'utf8'))
    await page.locator('[id="tile-@settings"]').click()
    const select = page.locator('.settings-controls select')
    await expect(select.locator('option')).toHaveCount(8)
    await select.selectOption(lang)
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    await expect(page.getByRole('heading')).toHaveText(dict.Settings)
    await fits()
    if (lang === 'de') await page.screenshot({ path: info.outputPath('settings-de.png') })
    await page.getByRole('button', { name: dict['Add button'], exact: true }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('tab')).toHaveCount(4)
    await fits()
    await dialog.getByRole('combobox').fill(action.title[lang])
    await expect(dialog.getByRole('option').first()).toContainText(action.title[lang])
    if (lang === 'ja') await page.screenshot({ path: info.outputPath('search-ja.png') })
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    await expect(page.locator('#tile-mic')).toHaveAccessibleName(audio.messages['pad.mic'][lang])
  }
})

test('legacy plugin falls back to English without changing shared pad names', async ({
  page,
  request,
}) => {
  await page.route('**/api/catalog', async (route) => {
    const response = await route.fetch()
    const data = await response.json()
    const name = { es: 'Acción antigua', en: 'Legacy counter' }
    data.plugins.push({
      id: 'legacy',
      version: 1,
      panel: false,
      title: name,
      fields: {},
      messages: {},
      actions: [{ id: 'legacy.counter', title: name, handler: 'counter' }],
    })
    await route.fulfill({ response, json: data })
  })
  const headers = { 'X-Next-Desk': '1' }
  const { board, revision } = await (await request.get('/api/desk', { headers })).json()
  board.pads[0].label = 'Studio A'
  expect((await request.put('/api/desk', { headers, data: { board, revision } })).ok()).toBe(true)
  await page.goto('/')
  await settings(page)
  await page.getByLabel('Idioma').selectOption('de')
  await page.getByRole('button', { name: 'Taste hinzufügen' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox').fill('@legacy')
  await expect(dialog.getByRole('option')).toContainText('Legacy counter')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(page.locator('#tile-mic')).toContainText('Studio A')
  await expect(page.locator('#tile-mute')).not.toContainText('Silenciar')
  expect((await (await request.get('/api/desk', { headers })).json()).board).toEqual(board)
})

test('folder editor keeps the current page, collapses the app combo and reuses registered icons', async ({
  page,
  request,
}, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 338, height: 724 })
  await page.route('**/api/apps', (route) =>
    route.fulfill({
      json: [
        { id: 'edit.desktop', name: 'Editor de código' },
        { id: 'paint.desktop', name: 'Pintura' },
      ],
    }),
  )
  await page.goto('/#folder=media-controls')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const dialog = page.getByRole('dialog')
  await page.locator('#tile-previous').click({ button: 'right' })
  await button('Cambiar acción').click()
  await dialog.getByRole('combobox').fill('@launcher abrir')
  await dialog.getByRole('option').click()
  await expect(dialog.getByText('Ubicación')).toHaveCount(0)
  const combo = dialog.getByRole('combobox', { name: 'Aplicación instalada' })
  await expect(combo).toHaveAttribute('aria-expanded', 'false')
  await combo.click()
  await expect(dialog.getByRole('option')).toHaveCount(2)
  await combo.press('ArrowDown')
  await combo.press('Enter')
  await expect(combo).toHaveValue('Pintura')
  await expect(combo).toHaveAttribute('aria-expanded', 'false')
  await combo.click()
  await combo.press('Escape')
  await expect(combo).toHaveValue('Pintura')
  await page.screenshot({ path: info.outputPath('compact-app.png'), animations: 'disabled' })
  await dialog.getByRole('tab', { name: 'Apariencia' }).click()
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 256
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fbaf66'
    ctx.fillRect(0, 0, 512, 256)
    return canvas.toDataURL()
  })
  const buffer = Buffer.from(image.split(',')[1], 'base64')
  const upload = dialog.locator('input[type=file]')
  await upload.setInputFiles({
    name: 'bad.png',
    mimeType: 'image/png',
    buffer: Buffer.from('not an image'),
  })
  await expect(dialog.getByRole('alert')).toHaveText('Imagen no válida.')
  await upload.setInputFiles({ name: 'icon.png', mimeType: 'image/png', buffer })
  await expect(dialog.locator('.preview img')).toBeVisible()
  await button('Elegir icono').click()
  await expect(dialog.locator('.icon-gallery img')).toHaveCount(1)
  await page.screenshot({ path: info.outputPath('compact-icons.png'), animations: 'disabled' })
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await button('Aplicar').click()
  await button('Guardar').click()
  await expect(page.getByRole('status')).toHaveText('Panel guardado')
  await page.reload()
  await expect(page.locator('#tile-previous img')).toBeVisible()
  expect(
    await page
      .locator('#tile-previous img')
      .evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]),
  ).toEqual([128, 64])
  await page.locator('#tile-previous').click({ button: 'right' })
  await dialog.getByRole('tab', { name: 'Apariencia' }).click()
  const input = dialog.getByLabel('Icono opcional')
  await input.fill('http://example.invalid/icon.png')
  await button('Importar imagen').click()
  await expect(dialog.getByRole('alert')).toContainText('HTTPS')
  await page.route('https://images.example.org/icon.png', (route) =>
    route.fulfill({
      contentType: 'image/png',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: buffer,
    }),
  )
  await input.fill('https://images.example.org/icon.png')
  await button('Importar imagen').click()
  await expect(input).toHaveValue('')
  await button('Duplicar botón').click()
  await button('Guardar').click()
  await expect(page.getByRole('status')).toHaveText('Panel guardado')
  const headers = { 'X-Next-Desk': '1' }
  const { board } = await (await request.get('/api/desk', { headers })).json()
  const saved = await (await request.get('/api/icons', { headers })).json()
  expect(Object.keys(saved)).toHaveLength(1)
  expect(board.pages[0].pads.slice(0, 2).map((p: { imageId: string }) => p.imageId)).toEqual([
    Object.keys(saved)[0],
    Object.keys(saved)[0],
  ])
  expect(board.pages[0].pads[0].config.app).toBe('paint.desktop')
  expect(errors).toEqual([])
})

test('an authorized panel shortcut preserves legacy keys, restores focus and honors revocation', async ({
  page,
  request,
}) => {
  const headers = { 'X-Next-Desk': '1' }
  const { board, revision } = await (await request.get('/api/desk', { headers })).json()
  board.pads.push({
    id: 'old-scene',
    action: 'obs.scene',
    label: 'Studio',
    config: { sceneName: 'Test scene' },
    value: '',
    color: '#96edc9',
  })
  const saved = await (
    await request.put('/api/desk', { headers, data: { board, revision } })
  ).json()
  expect(saved.revision).toBeGreaterThan(revision)
  let grant = 1
  const calls: unknown[] = []
  await page.addInitScript(() => {
    if (window === top) localStorage.setItem('language', 'en')
  })
  await page.setViewportSize({ width: 320, height: 568 })
  // Simulate grants and an offline inventory. Use the real catalog and sandboxed panel.
  await page.route('**/api/desk', async (route) => {
    const desk = await (await route.fetch()).json()
    await route.fulfill({
      json: {
        ...desk,
        host: false,
        panelShortcuts: grant ? ['obs', 'obs', 'counter', 'missing'] : [],
        unavailablePanels: grant ? [] : ['obs'],
        pluginGrantVersion: grant,
      },
    })
  })
  await page.route('**/api/plugin', (route) => {
    calls.push(route.request().postDataJSON())
    return route.fulfill({
      json: {
        configured: false,
        connected: false,
        operations: [],
        events: [],
        imageFormats: [],
      },
    })
  })
  const shortcut = page.getByRole('button', { name: 'OBS Studio', exact: true })
  const notice = page.frameLocator('iframe').getByText(/NEXT_DESK_OBS_PORT/)
  await page.goto('/')
  await expect(page.locator('#tile-old-scene')).toBeVisible()
  await expect(page.locator('.panel-shortcut')).toHaveCount(1)
  await shortcut.press('Enter')
  await expect(page).toHaveURL(/#screen=%40panel%3Aobs$/)
  await expect(notice).toBeVisible()
  await expect(page.getByRole('button', { name: 'Back' })).toBeFocused()
  expect(calls).toEqual([
    expect.objectContaining({
      id: '@panel:obs',
      plugin: 'obs',
      command: 'obs.control',
      args: { op: 'inventory' },
    }),
  ])
  await page.reload()
  await expect(notice).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(shortcut).toBeFocused()
  await shortcut.click()
  await expect(notice).toBeVisible()
  const frame = page.locator('iframe')
  await frame.evaluate((el) => el.setAttribute('data-before-grant', 'true'))
  grant++
  await page.waitForResponse((response) => response.url().endsWith('/api/desk'))
  await expect(frame).toHaveAttribute('data-before-grant', 'true')
  await expect(notice).toBeVisible()
  grant = 0
  await expect(frame).toHaveCount(0)
  await expect(shortcut).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeFocused()
  await page.goto('/#screen=%40panel%3Aobs')
  await expect(page.locator('#tile-old-scene')).toBeVisible()
  await expect(page).not.toHaveURL(/screen=/)
  await expect(frame).toHaveCount(0)
  const after = await (await request.get('/api/desk', { headers })).json()
  expect(after.revision).toBe(saved.revision)
  expect(after.board).toEqual(saved.board)
})

test('a saved OBS screen follows page buttons, the root pager and browser history', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (window === top) localStorage.setItem('language', 'en')
  })
  await page.setViewportSize({ width: 390, height: 844 })
  let granted = true
  await page.route('**/api/desk', async (route) => {
    const desk = await (await route.fetch()).json()
    await route.fulfill({
      json: {
        ...desk,
        host: granted,
        panelShortcuts: granted ? ['obs'] : [],
        unavailablePanels: granted ? [] : ['obs'],
      },
    })
  })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const dialog = page.getByRole('dialog')
  await page.goto('/')
  await expect(button('OBS Studio')).toBeVisible()
  await button('Edit board').click()
  await button('Page').click()
  await page.getByLabel('Board name').fill('Production')
  await button('New folder').click()
  await button('Screen').click()
  await dialog.getByRole('radio', { name: 'OBS Studio · Open controls' }).check()
  await dialog.getByRole('textbox').fill('Live controls')
  await button('Add screen').click()
  await page.getByRole('combobox', { name: 'Switch page' }).selectOption('home')
  await button('Add button').click()
  await dialog.getByRole('combobox').fill('open folder')
  await dialog.getByRole('option', { name: /Open folder or page/ }).click()
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Go to production')
  await dialog.getByLabel('Destination page').selectOption({ label: 'Production' })
  await button('Apply').click()
  await button('Save').click()
  await expect(button('Go to production')).toBeVisible()
  await expect(page.locator('.panel-shortcut')).toHaveCount(0)
  await button('Go to production').click()
  await expect(page.locator('.pager-title')).toHaveText('Production')
  await expect(button('Live controls')).toBeVisible()
  expect((await button('Live controls').boundingBox())!.height).toBeLessThan(300)
  await page.keyboard.press('1')
  await expect(page).toHaveURL(/#folder=[a-z0-9-]+&screen=[a-z0-9-]+$/)
  const deepLink = page.url()
  await expect(page.frameLocator('iframe').getByText(/NEXT_DESK_OBS_PORT/)).toBeVisible()
  await page.reload()
  await expect(page.frameLocator('iframe').getByText(/NEXT_DESK_OBS_PORT/)).toBeVisible()
  await button('Back').click()
  await expect(button('Live controls')).toBeFocused()
  await button('Previous page').click()
  await expect(button('Go to production')).toBeVisible()
  // The regular picker can also save an independently named key on the home page.
  await button('Edit board').click()
  await button('Add button').click()
  await dialog.getByRole('combobox').fill('@obs "Open controls"')
  await dialog.getByRole('option', { name: /OBS Studio · Open controls/ }).click()
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Control room')
  await button('Apply').click()
  await button('Save').click()
  await expect(button('Control room')).toBeVisible()
  await page.reload()
  await button('Control room').click()
  await expect(page).toHaveURL(/#screen=[a-z0-9-]+$/)
  await button('Back').click()
  await expect(button('Control room')).toBeFocused()
  await button('Next page').click()
  await button('Live controls').click()
  await expect(page).toHaveURL(deepLink)
  granted = false
  await expect(button('Live controls')).toBeDisabled()
  await page.keyboard.press('1')
  await expect(page.locator('iframe')).toHaveCount(0)
  await page.goto(deepLink)
  await expect(button('Live controls')).toBeDisabled()
  await expect(page).not.toHaveURL(/screen=/)
})

test('root pager separates folders and handles keyboard, mouse, history and editing', async ({
  page,
  request,
}, info) => {
  const headers = { 'X-Next-Desk': '1' }
  const { board, revision } = await (await request.get('/api/desk', { headers })).json()
  const media = board.pads.find((p: { id: string }) => p.id === 'media')
  board.pages.push(
    { id: 'live', title: 'Directo', pads: [{ ...media, id: 'live-media' }] },
    { id: 'studio', title: 'Estudio', pads: [] },
  )
  expect((await request.put('/api/desk', { headers, data: { board, revision } })).ok()).toBeTruthy()
  await page.setViewportSize({ width: 338, height: 760 })
  await page.goto('/')
  const pager = page.locator('.pager')
  const name = pager.locator('.pager-title')
  await expect(pager.locator('option')).toHaveCount(3)
  await expect(pager.getByRole('button', { name: 'Página anterior' })).toBeDisabled()
  await pager.getByRole('button', { name: 'Página siguiente' }).click()
  await expect(name).toHaveText('Directo')
  await page.locator('#tile-live-media').click()
  await expect(pager).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('#tile-previous')).toBeVisible()
  await page.keyboard.press('Control+e')
  await expect(page.getByRole('button', { name: 'Página', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Nueva carpeta' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(name).toHaveText('Directo')
  await page.keyboard.press('PageDown')
  await expect(name).toHaveText('Estudio')
  await page.mouse.move(160, 350)
  await page.mouse.wheel(-90, 0)
  await expect(name).toHaveText('Directo')
  await page.mouse.wheel(0, 100)
  await page.keyboard.press('ArrowLeft')
  await expect(name).toHaveText('Mi escritorio')
  await page.keyboard.down('Shift')
  await page.mouse.wheel(0, 100)
  await page.keyboard.up('Shift')
  await expect(name).toHaveText('Directo')
  await page.keyboard.press('PageUp')
  await expect(name).toHaveText('Mi escritorio')
  await page.screenshot({ path: info.outputPath('pager.png') })
  await pager.getByRole('combobox').selectOption('studio')
  await page.reload()
  await expect(name).toHaveText('Estudio')
  await page.keyboard.press('Escape')
  await expect(name).toHaveText('Mi escritorio')
  await settings(page)
  await page.keyboard.press('ArrowRight')
  await expect(name).toHaveText('Mi escritorio')
})
test('touch navigation goes up one level in either direction and keeps Back by default', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 800 },
    baseURL,
  })
  try {
    const page = await context.newPage()
    const cdp = await context.newCDPSession(page)
    async function swipe(x: number, dx: number, y = 274, dy = 0) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      for (let n = 1; n <= 5; n++)
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x + (dx * n) / 5, y: y + (dy * n) / 5 }],
        })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    await page.route('**/api/plugin', (r) =>
      r.fulfill({ json: { current: { title: 'Estudio', artist: 'Test' }, upcoming: [] } }),
    )
    await page.goto('/')
    const back = page.getByRole('button', { name: 'Atrás', exact: true })
    await expect(page.locator('#tile-media')).toBeVisible()
    await page.keyboard.press('Control+e')
    await page.getByRole('button', { name: 'Página', exact: true }).tap()
    await page.getByLabel('Nombre del panel').fill('Directo')
    await page.getByRole('button', { name: 'Guardar' }).tap()
    const name = page.locator('.pager-title')
    await expect(name).toHaveText('Directo')
    await swipe(85, 174)
    await expect(name).toHaveText('Mi escritorio')
    await swipe(300, -160)
    await expect(name).toHaveText('Directo')
    await swipe(85, 174)
    await expect(name).toHaveText('Mi escritorio')
    const media = page.locator('#tile-media')
    await media.evaluate(async (el) => {
      const cell = el.closest('.cell')!
      await Promise.all(cell.getAnimations().map((animation) => animation.finished))
    })
    await media.tap()
    await expect(page).toHaveURL(/#folder=media-controls/)
    await expect(back).toBeVisible()
    await swipe(85, 3, 310, 112)
    await expect(back).toBeVisible()
    await swipe(85, 174)
    await expect(page.locator('#tile-media')).toBeVisible()
    await settings(page)
    await page.getByRole('button', { name: 'Mostrar botón Atrás' }).click()
    await page.getByRole('button', { name: 'Atajos de teclado' }).click()
    await page.keyboard.press('Escape')
    await page.reload()
    await page.locator('#tile-media').tap()
    await expect(page.locator('#tile-previous')).toBeVisible()
    await expect(back).toHaveCount(0)
    await page.locator('#tile-media-sonora').tap()
    const frame = page.frameLocator('iframe')
    const title = frame.getByRole('heading', { name: 'Estudio' })
    await expect(title).toBeVisible({ timeout: 15000 })
    await expect(back).toHaveCount(0)
    const y = (await title.boundingBox())!.y
    await swipe(302, -175, y + 5)
    await expect(page.locator('#tile-previous')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('#tile-media')).toBeVisible()
    await settings(page)
    const gestures = page.getByRole('button', { name: 'Navegar deslizando' })
    await gestures.click()
    await expect(gestures).toHaveAttribute('aria-pressed', 'false')
    await page.keyboard.press('Escape')
    await media.tap()
    await expect(back).toBeVisible()
    await swipe(300, -160)
    await expect(back).toBeVisible()
    await expect(page).toHaveURL(/#folder=media-controls/)
    // With gestures disabled, Chromium owns the fling. Esc works during
    // native scrolling and leaves the next swipe on the home level.
    await page.keyboard.press('Escape')
    await expect(name).toHaveText('Mi escritorio')
    await swipe(300, -160)
    await expect(name).toHaveText('Mi escritorio')
    await expect(page).toHaveURL(baseURL!)
  } finally {
    await context.close()
  }
})
test('position map moves the existing pad and speech fills search fields only on demand', async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'SpeechRecognition', {
      value: class {
        onresult!: (e: unknown) => void
        start() {
          this.onresult({ results: [[{ transcript: 'Piano jazz' }]] })
        }
        abort() {}
      },
    })
  })
  const calls: string[] = []
  await page.route('**/api/plugin', (r) => {
    const { command, args } = r.request().postDataJSON()
    calls.push(command)
    if (command === 'sonora.search')
      return r.fulfill({ json: [{ title: args.text + ' · 01', kind: 'song', artist: 'Estudio' }] })
    return r.fulfill({
      json: {
        current: { title: 'Demo', artist: 'Test', duration: 200 },
        state: 'paused',
        position: 63,
        upcoming: [],
      },
    })
  })
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/#folder=media-controls')
  const dialog = page.getByRole('dialog')
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  await page.locator('#tile-media-sonora').click({ button: 'right' })
  await dialog.locator('.position').click()
  await expect(dialog.locator('.slot-map button:disabled')).toHaveCount(1)
  await page.screenshot({ path: info.outputPath('positions.png'), animations: 'disabled' })
  await dialog.getByRole('button', { name: /Posición 1 ·/ }).click()
  await btn('Aplicar').click()
  await expect(page.locator('.cell .pad').first()).toHaveId('tile-media-sonora')
  await btn('Guardar').click()
  await expect(page.getByRole('status')).toHaveText('Panel guardado')
  await page.locator('#tile-media-sonora').click()
  const frame = page.frameLocator('iframe')
  await expect(frame.getByText('En pausa')).toBeVisible({ timeout: 15000 })
  await expect(frame.getByText('1:03')).toBeVisible()
  await btn('Dictar búsqueda').click()
  await expect(frame.getByText('Piano jazz · 01')).toBeVisible()
  await expect(frame.getByRole('textbox').first()).toHaveValue('Piano jazz')
  await frame.getByRole('textbox').first().press('Escape')
  await expect(frame.getByRole('textbox').first()).toHaveValue('')
  await frame.getByRole('textbox').first().press('Escape')
  await expect(page.locator('#tile-media-sonora')).toBeVisible()
  await settings(page)
  await btn('Añadir botón').click()
  await dialog.getByRole('combobox').fill('@sonora "Buscar y reproducir"')
  await dialog.getByRole('option').first().click()
  await btn('Dictar búsqueda').click()
  await expect(dialog.getByRole('combobox', { name: 'Búsqueda' })).toHaveValue('Piano jazz')
  await page.screenshot({ path: info.outputPath('voice.png'), animations: 'disabled' })
  expect(calls.every((c) => ['sonora.queue', 'sonora.search'].includes(c))).toBe(true)
})
test('Sonora recovers from a failed read and ignores a stale snapshot after transport', async ({
  page,
}) => {
  let reads = 0
  let release!: () => void
  const stale = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/plugin', async (r) => {
    if (r.request().postDataJSON().command !== 'sonora.queue') return r.fulfill({ json: {} })
    const n = ++reads
    if (n === 1) return r.fulfill({ status: 503, json: { error: 'Offline' } })
    if (n === 3) await stale
    return r.fulfill({
      json: {
        current: { title: n < 4 ? 'Uno' : 'Dos', artist: 'Demo', duration: 120 },
        state: 'playing',
        position: 15,
        upcoming: [],
      },
    })
  })
  await page.goto('/#screen=sonora')
  const f = page.frameLocator('iframe')
  await expect(f.getByText('Offline')).toBeVisible({ timeout: 15000 })
  await expect(f.getByText('Uno')).toBeVisible()
  await expect.poll(() => reads).toBe(3)
  await f.getByRole('button', { name: 'Siguiente' }).click()
  await expect(f.getByText('Dos')).toBeVisible()
  release()
  await page.waitForLoadState('networkidle')
  await expect(f.getByText('Dos')).toBeVisible()
})

test('agent CLI validates, updates and invokes a temporary board and rejects stale changes', async ({
  baseURL,
}, info) => {
  const cli = async (...args: string[]) =>
    JSON.parse(
      (
        await promisify(execFile)(process.execPath, ['target/e2e/desk.mjs', ...args], {
          env: { ...process.env, NEXT_DESK_PORT: new URL(baseURL!).port },
        })
      ).stdout,
    )
  const current = await cli('export')
  const path = info.outputPath('snapshot.json')
  current.board.title = 'Edited'
  await writeFile(path, JSON.stringify(current))
  expect((await cli('apply', path, '--dry-run')).saved).toBe(false)
  expect((await cli('export')).board.title).not.toBe('Edited')
  await cli('apply', path)
  expect((await cli('export')).board.title).toBe('Edited')
  await expect(cli('apply', path)).rejects.toThrow('Stale snapshot')
  // Saving a layout preserves the values of unchanged buttons across test runs.
  const before = (await cli('status')).values.counter ?? 0
  expect((await cli('run', 'counter')).value).toBe(before + 1)
  expect((await cli('status')).values.counter).toBe(before + 1)
  current.revision++
  current.board.columns = 100
  await writeFile(path, JSON.stringify(current))
  await expect(cli('apply', path, '--dry-run')).rejects.toThrow('HTTP 400')
})
test('search-play editor queries Sonora, ignores stale replies and stores a phrase without playing', async ({
  page,
}, info) => {
  const calls: string[] = []
  await page.route('**/api/plugin', async (route) => {
    const body = route.request().postDataJSON()
    calls.push(body.command)
    expect(body.args.filter).toBe('song')
    if (body.args.text === 'slow') await new Promise((resolve) => setTimeout(resolve, 1000))
    await route.fulfill({
      json: [
        {
          title: body.args.text === 'slow' ? 'Old' : 'Ender Ember',
          artist: 'MYTH & ROID',
          kind: 'song',
          ticket: 'expiring',
        },
      ],
    })
  })
  await page.goto('/')
  await settings(page)
  await page.getByRole('button', { name: 'Añadir botón' }).click()
  const d = page.getByRole('dialog')
  await d.getByRole('combobox').fill('@sonora "Buscar y reproducir"')
  await d.getByRole('option').first().click()
  const input = d.getByRole('combobox', { name: 'Búsqueda' })
  await input.fill('slow')
  await expect.poll(() => calls.length).toBe(1)
  await input.fill('myth & roid')
  await expect(d.getByRole('option', { name: /Ender Ember/ })).toBeVisible()
  await page.waitForTimeout(800)
  await expect(d.getByRole('option', { name: /Old/ })).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('suggestions.png') })
  await input.press('Enter')
  await expect(input).toHaveValue('Ender Ember MYTH & ROID')
  await d.getByRole('button', { name: 'Aplicar' }).click()
  const persist = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith('/desk'))
  await page.getByRole('button', { name: 'Guardar' }).click()
  expect((await persist).postDataJSON().board.pads.at(-1).config).toEqual({
    kind: 'song',
    text: 'Ender Ember MYTH & ROID',
  })
  expect(calls).toEqual(['sonora.search', 'sonora.search'])
})
