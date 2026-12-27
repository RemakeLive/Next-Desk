// Precompile only the bundled panels. The desktop worker uses the same compiler.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { init } from '@vizejs/wasm'
import { compile } from '../src/stage/compile.ts'
const readBinary = (name) => readFile(new URL(import.meta.resolve(name)))
await init(await readBinary('@vizejs/wasm/vize_vitrine_bg.wasm'))
const windrust = await readBinary('@windrust/wasm/module.wasm')
const dest = 'handbook/source/compiled'
await mkdir(dest, { recursive: true })
for (const dir of await readdir('plugins', { withFileTypes: true })) {
  if (!dir.isDirectory()) continue
  const base = 'plugins/' + dir.name
  const { panel, id } = JSON.parse(await readFile(base + '/manifest.json', 'utf8'))
  if (!panel) continue
  if (!/^[a-z0-9-]+$/.test(id)) throw Error('Unexpected plugin ID')
  const artifact = await compile(id, await readFile(base + '/Panel.vue', 'utf8'), windrust)
  await writeFile(dest + '/' + id + '.json', JSON.stringify(artifact))
}
