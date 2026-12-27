import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { languages, prefix } from '../handbook/languages.mjs'

const base = new URL(process.argv[2] || 'http://127.0.0.1:4173/')
const browser = await chromium.launch()
const errors = []
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(12000)
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.startsWith('/api/'))
      errors.push('Host request in demo: ' + r.url())
  })
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url())
  })
  for (const [lang, labels] of Object.entries(languages)) {
    for (const slug of ['', 'demo.html', 'guide.html', 'plugins.html']) {
      const url = new URL(prefix(lang) + slug, base)
      console.log(url.href)
      assert.equal((await page.goto(url.href)).status(), 200)
      assert.equal(await page.locator('html').getAttribute('lang'), lang)
      assert.equal(await page.locator('main img,.vp-doc img').count(), 0)
      const example = page.locator('.live iframe')
      assert.equal(
        await example.count(),
        { '': 4, 'guide.html': 6, 'plugins.html': 2, 'demo.html': 1 }[slug],
      )
      const first = example.first()
      await first.scrollIntoViewIfNeeded()
      const frame = first.contentFrame()
      if (slug === 'plugins.html') await frame.frameLocator('iframe').locator('.disc').waitFor()
      else {
        await frame.locator('#tile-counter').waitFor()
        if (!slug) {
          await frame.locator('#tile-counter').click()
          await expect(frame.locator('#tile-counter')).toContainText(/1/)
          const widths = await frame
            .locator('.cell')
            .evaluateAll((cells) => cells.map((c) => c.clientWidth))
          assert(Math.max(...widths) - Math.min(...widths) < 3, 'Inconsistent cell widths')
        }
      }
      if (slug === 'demo.html' && lang === 'en') {
        const select = page.locator('.playground select')
        for (const [scene, selector] of Object.entries({
          settings: 'dialog',
          plugins: '.manager',
          search: '.desk-search input',
          editor: '.top',
          theme: '.theme-editor',
          media: '#tile-previous',
          mixer: 'input[type=range]',
          sonora: '.disc',
          serein: '.voice',
          monitor: '.signal',
        })) {
          console.log('Demo', scene)
          await select.selectOption(scene)
          const target = ['mixer', 'sonora', 'serein', 'monitor'].includes(scene)
            ? frame.frameLocator('iframe')
            : frame
          await target.locator(selector).first().waitFor()
        }
      }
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
    await page.locator('.VPNavBarSearchButton').first().click()
    const search = page.locator('input[type=search]').first()
    await search.fill('WebDeck')
    const result = page.locator('a[href*="webdeck" i]').first()
    await result.waitFor()
    await result.click()
    await page.waitForURL(
      (url) =>
        url.pathname.replace(/index\.html$/, '') ===
          new URL(prefix(lang) + 'guide.html', base).pathname && !!url.hash,
    )
    assert.equal(await page.locator('html').getAttribute('lang'), lang)
    assert.deepEqual(errors, [])
  }
} finally {
  await browser.close()
}
