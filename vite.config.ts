import { readFile, readdir } from 'node:fs/promises'
import { defineConfig, type Plugin } from 'vite'
import vize from '@vizejs/vite-plugin'
import { createBundledWasmCompiler } from '@windrust/wasm'
import { createApi } from './server/api.ts'

// Run the same Rust compiler on all build hosts. No WASM ships to the controller.
function windrust(): Plugin {
  const id = 'virtual:windrust.css'
  return {
    name: 'windrust',
    resolveId(name) {
      if (name === id) return '\0' + id
    },
    async load(name) {
      if (name !== '\0' + id) return
      const binary = new URL(import.meta.resolve('@windrust/wasm/module.wasm'))
      const compiler = await createBundledWasmCompiler({ moduleSource: await readFile(binary) })
      try {
        for (const file of (await readdir('src', { recursive: true })).sort()) {
          if (!file.endsWith('.vue')) continue
          const path = 'src/' + file
          this.addWatchFile(path)
          // Only literal template classes are utility candidates. Vue event and
          // binding syntax would otherwise be parsed as invalid variants.
          const source = await readFile(path, 'utf8')
          const classes = Array.from(
            source.matchAll(/\sclass=["']([^"']+)["']/g),
            (m) => m[1],
          ).join(' ')
          const candidates = Array.from(classes.matchAll(/\S+/g), (m) => ({
            raw: m[0],
            start: m.index,
            end: m.index + m[0].length,
            extractionMode: 'static' as const,
          }))
          compiler.updateSourceWithCandidates(path, classes, path, candidates)
        }
        const { css, diagnostics } = compiler.build()
        for (const d of diagnostics) if (d.severity === 'error') this.error(d.message)
        return css
      } finally {
        compiler.free()
      }
    },
    handleHotUpdate(ctx) {
      if (!ctx.file.endsWith('.vue')) return
      const style = ctx.server.moduleGraph.getModuleById('\0' + id)
      if (style) {
        ctx.server.moduleGraph.invalidateModule(style)
        return [...ctx.modules, style]
      }
    },
  }
}
export default defineConfig({
  plugins: [
    windrust(),
    vize(),
    {
      name: 'next-desk-local',
      configureServer(server) {
        const api = createApi({ file: process.env.NEXT_DESK_FILE })
        server.middlewares.use((req, res, next) => {
          if (req.url?.startsWith('/api/')) void api(req, res)
          else next()
        })
      },
    },
  ],
})
