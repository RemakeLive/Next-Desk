import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { build } from 'vite'

test('Vize and WindRust precompile responsive and stateful Vue classes', async ({ page }, info) => {
  const root = info.outputPath('fixture')
  await mkdir(join(root, 'src'), { recursive: true })
  await writeFile(
    join(root, 'index.html'),
    `<div id="app"></div><script type="module">
      import { createApp } from 'vue'
      import Probe from './src/Probe.vue'
      import 'virtual:windrust.css'
      createApp(Probe).mount('#app')
    </script>`,
  )
  await writeFile(
    join(root, 'src/Probe.vue'),
    `<script setup lang="ts">
      import { ref } from 'vue'
      const active = ref<boolean>(false)
      const example = ' class="sticky" '
    </script>
    <template>
      <!-- class="absolute" -->
      <button class="grid gap-1.5 md:gap-3" :title="example" @click="active = !active"
        :class="[active ? 'items-end' : 'items-center', { 'opacity-50': active }]">
        Señal
      </button>
    </template>`,
  )
  await build({ root, configFile: resolve('vite.config.ts'), publicDir: false, logLevel: 'error' })
  const assets = join(root, 'dist/assets')
  const files = await readdir(assets)
  expect(files.filter((file) => file.endsWith('.wasm'))).toEqual([])
  const asset = (ext: string) => {
    const file = files.find((name) => name.endsWith(ext))
    if (!file) throw Error('Expected a compiled ' + ext + ' asset')
    return join(assets, file)
  }
  const css = await readFile(asset('.css'), 'utf8')
  expect(css).not.toMatch(/\.(sticky|absolute)\b/)

  await page.setViewportSize({ width: 320, height: 600 })
  await page.setContent('<div id="app"></div>')
  await page.addStyleTag({ content: css })
  await page.addScriptTag({ type: 'module', path: asset('.js') })
  const button = page.getByRole('button', { name: 'Señal' })
  await expect(button).toHaveCSS('display', 'grid')
  await expect(button).toHaveCSS('gap', '6px')
  await expect(button).toHaveCSS('align-items', 'center')
  await button.click()
  await expect(button).toHaveCSS('align-items', 'flex-end')
  await expect(button).toHaveCSS('opacity', '0.5')
  await page.setViewportSize({ width: 1024, height: 768 })
  await expect(button).toHaveCSS('gap', '12px')
})
