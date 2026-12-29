// Repository panels are bundled as data, never imported into the host's execution context.
import { readFile } from 'node:fs/promises'
import { build, parseSync } from 'vite'
import vize from '@vizejs/vite-plugin'
import { linkModule } from '../src/stage/link.ts'

export async function bundlePanel(input, watch, utilities) {
  const { output } = await build({
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    plugins: [vize({ isProduction: true })],
    build: {
      write: false,
      cssCodeSplit: false,
      rolldownOptions: { input, external: ['vue'], preserveEntrySignatures: 'strict' },
    },
  })

  // The frame exposes only its own Vue runtime and cannot load chunks or assets.
  const entry = output.find((part) => part.type === 'chunk' && part.isEntry)
  const styles = output.filter((part) => part.type === 'asset' && part.fileName.endsWith('.css'))
  // Rolldown's chunk list omits unresolved expressions such as import(variable).
  if (
    !entry ||
    output.length !== styles.length + 1 ||
    parseSync(entry.fileName, entry.code).module.dynamicImports.length
  )
    throw Error('Panel must be a single self-contained bundle: ' + input)
  const linked = linkModule(entry.code)
  if (linked.imports.some((name) => name !== 'vue'))
    throw Error('Only Vue may be imported by the panel at runtime.')

  // Vize also emits virtual style modules with a query. Only watch real files.
  const files = entry.moduleIds.filter(
    (name) => !name.includes('/node_modules/') && !name.startsWith('\0') && !name.includes('?'),
  )
  for (const file of files) watch(file)
  const css = await utilities(files.filter((name) => name.endsWith('.vue')))
  return { code: linked.code, css: [css, ...styles.map((style) => style.source)].join('\n') }
}

// The static handbook also needs the ordinary single-file examples, with the worker's restrictions.
export async function demoPanel(id, input) {
  const { init } = await import('@vizejs/wasm')
  const { compile } = await import('../src/stage/compile.ts')
  const readBinary = (name) => readFile(new URL(import.meta.resolve(name)))
  await init(await readBinary('@vizejs/wasm/vize_vitrine_bg.wasm'))
  return compile(id, await readFile(input, 'utf8'), await readBinary('@windrust/wasm/module.wasm'))
}
