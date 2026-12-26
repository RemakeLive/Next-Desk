import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { languages, prefix } from '../handbook/languages.mjs'

const base = new URL(process.argv[2] || 'http://127.0.0.1:4173/')
const browser = await chromium.launch()
const errors = []
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(12000)
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url())
  })
  for (const [lang, labels] of Object.entries(languages)) {
    for (const slug of ['', 'plugins.html']) {
      const url = new URL(prefix(lang) + slug, base)
      console.log(url.href)
      assert.equal((await page.goto(url.href)).status(), 200)
      assert.equal(await page.locator('html').getAttribute('lang'), lang)
      assert.equal(await page.locator('main img').count(), slug ? 2 : 8)
      assert.equal(
        await page.locator('.VPNavBarSearchButton').getAttribute('aria-label'),
        labels.search,
      )
      await page.evaluate(() =>
        Promise.all(
          [...document.images].map((img) => {
            img.loading = 'eager'
            return img.decode()
          }),
        ),
      )
      for (const code of Object.keys(languages)) {
        if (code === lang) continue
        const link = page.locator('a[hreflang="' + code + '"]').first()
        const target = new URL(await link.getAttribute('href'), url)
        assert.equal(
          target.href.replace(/index\.html$/, ''),
          new URL(prefix(code) + slug, base).href,
        )
      }
      for (const width of [1280, 338]) {
        await page.setViewportSize({ width, height: 805 })
        assert(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          'Overflow at ' + width,
        )
      }
    }
    await page.keyboard.press('Control+k')
    const search = page.locator('input[type=search]').first()
    await search.fill('WebDeck')
    const result = page.locator('a[href*="webdeck" i]').first()
    await result.waitFor()
    await result.click()
    await page.waitForURL(
      (url) =>
        url.pathname.replace(/index\.html$/, '') === new URL(prefix(lang), base).pathname &&
        !!url.hash,
    )
    assert.equal(await page.locator('html').getAttribute('lang'), lang)
    assert.deepEqual(errors, [])
  }
} finally {
  await browser.close()
}
