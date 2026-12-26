// Adapted from RemakeLive/stage-engine src/compiler (MIT, see LICENSE).
import { compileSfc, init } from '@vizejs/wasm'
import { createBundledWasmCompiler } from '@windrust/wasm'
import { linkModule } from './link.ts'
import { classCandidates } from './classes.ts'

async function compile(id: string, source: string) {
  await init()
  const result = compileSfc(source, {
    filename: id + '.vue',
    mode: 'module',
    scriptExt: 'downcompile',
  })
  if (result.errors.length) throw Error(result.errors.join('\n'))
  const linked = linkModule(result.script.code)
  if (linked.imports.some((name) => name !== 'vue')) throw Error('Solo se admite Vue en el plugin.')
  const wind = await createBundledWasmCompiler()
  try {
    const { template, script, scriptSetup } = result.descriptor
    const classes = classCandidates(
      template?.content ?? '',
      [script?.content, scriptSetup?.content].join('\n'),
    ).filter((raw) => JSON.parse(wind.validate(raw)).valid)
    const encoder = new TextEncoder()
    let offset = 0
    const candidates = classes.map((raw) => {
      const start = offset,
        end = start + encoder.encode(raw).length
      offset = end + 1
      return { raw, start, end, extractionMode: 'ast' as const }
    })
    wind.updateSourceWithCandidates(id, classes.join(' '), id + '.html', candidates)
    const { css, diagnostics } = wind.build()
    const problems = diagnostics.filter((d) => d.severity === 'error')
    if (problems.length) throw Error(problems.map((d) => d.message).join('\n'))
    return {
      code: linked.code,
      css: css + '\n' + (result.css ?? ''),
      scopeId: /\[(data-v-[\da-f]+)\]/.exec(result.css ?? '')?.[1],
    }
  } finally {
    wind.free()
  }
}
self.onmessage = async ({ data }) => {
  try {
    self.postMessage(await compile(data.id, data.source))
  } catch (error) {
    self.postMessage({ error: String(error) })
  }
}
