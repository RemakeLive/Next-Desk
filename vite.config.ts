import { readFile, readdir } from 'node:fs/promises'
import { defineConfig, type Plugin } from 'vite'
import vize from '@vizejs/vite-plugin'
import { createBundledWasmCompiler } from '@windrust/wasm'
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { bundlePanel, demoPanel } from './scripts/build-panels.mjs'

// The same WindRust pass runs separately for the board and each bundled plugin.
async function utilities(files: string[]) {
  const binary = new URL(import.meta.resolve('@windrust/wasm/module.wasm'))
  const compiler = await createBundledWasmCompiler({ moduleSource: await readFile(binary) })
  try {
    for (const path of files.sort()) {
      // Extract class and :class literals, ignoring scripts and unrelated directives.
      const source = await readFile(path, 'utf8')
      const candidates = compiler.extractCandidates(source, path)
      compiler.updateSourceWithCandidates(path, source, path, candidates)
    }
    const { css, diagnostics } = compiler.build()
    for (const d of diagnostics)
      if (d.severity === 'error') throw Error(d.source + ': ' + d.message)
    return css
  } finally {
    compiler.free()
  }
}

function windrust(): Plugin {
  const id = 'virtual:windrust.css'
  return {
    name: 'windrust',
    resolveId(name) {
      if (name === id) return '\0' + id
    },
    async load(name) {
      if (name !== '\0' + id) return
      const src = resolve(this.environment.config.root, 'src')
      const files = (await readdir(src, { recursive: true }))
        .filter((file) => file.endsWith('.vue'))
        .map((file) => resolve(src, file))
      for (const path of files) this.addWatchFile(path)
      return utilities(files)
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

function panels(): Plugin {
  const prefix = '\0next-desk-panel:'
  return {
    name: 'bundled-plugin-panels',
    enforce: 'pre',
    resolveId(source) {
      if (!source.endsWith('?desk-panel')) return
      const match = /\/plugins\/([a-z0-9-]+)\/Panel\.vue\?desk-panel$/.exec(source)
      if (!match) this.error('Unexpected panel entry: ' + source)
      return prefix + match[1] + '.js'
    },
    async load(name) {
      if (!name.startsWith(prefix)) return
      const id = name.slice(prefix.length, -3)
      if (!/^[a-z0-9-]+$/.test(id)) this.error('Unexpected plugin ID')
      const folder = resolve(this.environment.config.root, 'plugins', id)
      const manifest = resolve(folder, 'manifest.json')
      this.addWatchFile(manifest)
      const plugin = JSON.parse(await readFile(manifest, 'utf8'))
      if (plugin.id !== id || plugin.panel !== true) this.error('Invalid panel: ' + id)
      const input = resolve(folder, 'Panel.vue')
      const artifact =
        plugin.precompile === true
          ? await bundlePanel(input, (file: string) => this.addWatchFile(file), utilities)
          : this.environment.config.mode === 'showcase'
            ? await demoPanel(id, input)
            : null
      return 'export default ' + JSON.stringify(artifact)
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
      '^/(api/|channel$)': {
        ws: true,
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
    panels(),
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
