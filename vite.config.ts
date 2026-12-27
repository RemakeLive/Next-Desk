import { readFile, readdir } from 'node:fs/promises'
import { defineConfig, type Plugin } from 'vite'
import vize from '@vizejs/vite-plugin'
import { createBundledWasmCompiler } from '@windrust/wasm'
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'

// Compile the main grid at build time. Only full-page plugins load WASM in the browser.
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

function frame(): Plugin {
  function html() {
    return readFileSync('src/stage/frame.html', 'utf8')
      .replace('/*SWIPE*/', () =>
        readFileSync('src/swipe.js', 'utf8').replace(
          'export function installSwipe',
          'function installSwipe',
        ),
      )
      .replace('/*VUE_RUNTIME*/', () =>
        readFileSync('node_modules/vue/dist/vue.runtime.global.prod.js', 'utf8'),
      )
  }
  return {
    name: 'sandboxed-plugin-frame',
    config(_, env) {
      if (env.mode === 'showcase')
        return { resolve: { alias: { './stage/host.ts': resolve('src/stage/precompiled.ts') } } }
    },
    generateBundle(_, bundle) {
      if (this.environment.config.mode !== 'showcase') {
        // Keep the content-hashed URL. The embedded server returns Content-Encoding.
        for (const asset of Object.values(bundle)) {
          if (asset.type === 'asset' && asset.fileName.endsWith('.wasm'))
            asset.source = gzipSync(asset.source)
        }
      }
      this.emitFile({ type: 'asset', fileName: 'plugin.html', source: html() })
    },
    configureServer(server) {
      server.middlewares.use('/plugin.html', (_req, res) => {
        res.setHeader('Content-Type', 'text/html')
        res.end(html())
      })
    },
  }
}
const devOrigin = 'http://127.0.0.1:5173'
const rustOrigin = 'http://127.0.0.1:16529'
export default defineConfig({
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@vizejs/wasm', '@windrust/wasm'] },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    cors: false,
    proxy: {
      '/api/': {
        target: rustOrigin,
        changeOrigin: true,
        bypass(req) {
          if (
            req.headers.host !== new URL(devOrigin).host ||
            (req.headers.origin && req.headers.origin !== devOrigin)
          ) {
            return false
          }
          if (req.headers.origin) req.headers.origin = rustOrigin
        },
      },
    },
  },
  plugins: [
    frame(),
    windrust(),
    vize(),
    {
      name: 'next-desk-local',
      configureServer(server) {
        const child = spawn(
          resolve(
            process.env.CARGO_TARGET_DIR ?? 'target',
            'debug',
            process.platform === 'win32' ? 'next-desk.exe' : 'next-desk',
          ),
          [],
          {
            stdio: 'inherit',
            env: {
              ...process.env,
              NEXT_DESK_PLUGINS: process.env.NEXT_DESK_PLUGINS ?? resolve('plugins'),
              PORT: '16529',
            },
          },
        )
        const stop = () => {
          child.kill()
        }
        process.once('exit', stop)
        server.httpServer?.once('close', () => {
          process.off('exit', stop)
          stop()
        })
        child.on('exit', (code) => {
          if (code) server.config.logger.error('Next Desk terminó con código ' + code)
        })
      },
    },
  ],
})
