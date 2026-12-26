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
