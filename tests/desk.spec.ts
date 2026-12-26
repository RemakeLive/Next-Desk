import { test, expect } from '@playwright/test'
test('host edits a key, persists the change, and controls a counter by keyboard', async ({
  page,
}, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Mi escritorio' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('desktop.png') })
  await page.keyboard.press('s')
  await expect(page.getByRole('button', { name: 'Contador', exact: true })).toContainText('1')
  await page.getByRole('button', { name: 'Reiniciar Contador' }).click()
  await expect(page.getByRole('button', { name: 'Contador', exact: true })).toContainText('0')
  await page.getByRole('button', { name: 'Editar panel' }).click()
  await page.getByRole('button', { name: 'Editar Contador' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Aplausos')
  await dialog.getByRole('button', { name: 'Violeta' }).click()
  await dialog.getByRole('button', { name: 'Aplicar' }).click()
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('status')).toHaveText('Panel guardado')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Aplausos' })).toBeVisible()
  await page.getByRole('button', { name: 'Vincular móvil' }).click()
  await expect(dialog).toContainText('npm run lan')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Vincular móvil' })).toBeFocused()
  expect(errors).toEqual([])
})
test('mobile layout, dialog validation and cancel', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Añadir botón' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('mobile.png') })
  await page.getByRole('button', { name: 'Añadir botón' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Descanso')
  await dialog.getByLabel('Acción').selectOption('link')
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
  await page.getByRole('button', { name: 'Vincular móvil' }).click()
  const qr = page.getByRole('img', { name: 'Código de acceso 1' })
  await expect(qr).toBeVisible()
  await expect(qr).toHaveJSProperty('naturalWidth', 260)
  await page.getByRole('button', { name: /Revocar accesos/ }).click()
  await expect(qr).toHaveCount(0)
  await expect(page.getByRole('dialog')).toContainText('Accesos revocados')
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
    expect(last!.y + last!.height).toBeGreaterThan(height - 62)
    if (width === 844 || width === 320)
      await page.screenshot({ path: info.outputPath(width + '.png') })
  }
})

test('a lazy WASM plugin renders a queue in isolation and routes only its commands', async ({
  page,
}, info) => {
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
  await frame.getByRole('textbox').fill('Ejemplo')
  await frame.getByRole('button', { name: 'Añadir a la cola' }).click()
  await expect(frame.getByRole('status')).toHaveText('Orden enviada')
  expect(calls).toContainEqual(
    expect.objectContaining({
      command: 'sonora.search-add',
      args: { text: 'Ejemplo', kind: 'song' },
    }),
  )
  await page.getByRole('button', { name: 'Atrás' }).click()
  await expect(page.getByRole('button', { name: 'Editar panel' })).toBeVisible()
  expect(errors).toEqual([])
})

test('reorder, create a page with a schema action and save its plugin shortcut', async ({
  page,
}, info) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Editar panel').click()
  const tiles = page.locator('.cell')
  await tiles.first().dragTo(tiles.nth(2))
  await expect(tiles.nth(2)).toContainText('Micrófono')
  await button('Página').click()
  await page.getByLabel('Nombre del panel').fill('Música')
  await button('Añadir botón').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Acción').selectOption('sonora.search-add')
  await dialog.getByRole('textbox', { name: /Búsqueda/ }).fill('Solicitud de prueba')
  await expect(dialog.locator('.base-schema-form')).toContainText('Canción')
  await expect(dialog.getByRole('spinbutton')).toHaveCount(0)
  await dialog.getByRole('checkbox').check()
  await expect(dialog.locator('.base-spin-box input')).toBeVisible()
  await dialog.getByRole('checkbox').uncheck()
  await page.screenshot({ path: info.outputPath('dynamic.png') })
  await button('Aplicar').click()
  await button('Añadir botón').click()
  await dialog.getByLabel('Acción').selectOption('sonora')
  await button('Aplicar').click()
  await button('Guardar').click()
  await expect(page.getByRole('status')).toContainText('Panel guardado')
  await page.reload()
  await page.getByRole('tab', { name: /Música/ }).click()
  await expect(button('Sonora · Abrir reproductor')).toBeVisible()
  await button('Editar panel').click()
  await button('Editar Añadir a la cola').click()
  await expect(dialog.getByRole('textbox', { name: /Búsqueda/ })).toHaveValue('Solicitud de prueba')
  await page.keyboard.press('Escape')
  await button('Cancelar').click()
  await button('Atrás').click()
  await expect(tiles.nth(2)).toContainText('Micrófono')
  await button('Ajustes').click()
  await page.getByLabel('Idioma').selectOption('en')
  await page.keyboard.press('Escape')
  await expect(button('Edit board')).toBeVisible()
})

test('monitor opens live host data via a second plugin and switches locale', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await page.getByLabel('Idioma').selectOption('en')
  await page.getByRole('button', { name: 'System monitor' }).click()
  const frame = page.frameLocator('iframe')
  await expect(frame.getByText('Network totals')).toBeVisible({ timeout: 15000 })
  await expect(frame.getByText('Home drive')).toBeVisible()
  await expect(frame.getByText(/Received.*B/)).toBeVisible()
  await expect(frame.getByText('Memory')).toBeVisible()
  await expect(frame.getByText('Uptime')).toBeInViewport()
  await page.screenshot({ path: info.outputPath('monitor.png') })
  await page.getByRole('button', { name: 'Back' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Edit board' })).toBeVisible()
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
  await expect(page.getByRole('heading', { name: 'Mi escritorio' })).toBeVisible()
  await button('Ajustes').click()
  await upload(pad.color)
  await button('Guardar').click()
  await button('Paleta').click()
  await page.locator('input[type=color]').fill('#aabbcc')
  await expect(page.getByLabel('RGB')).toHaveValue('170, 187, 204')
})
