import Compiler from './compiler.worker.ts?worker'
import { compilePanel as loadBundled, type Artifact } from './precompiled.ts'
const cache = new Map<string, Promise<Artifact>>()
export function compilePanel(id: string, source: string, precompiled = false) {
  // Only /api/panel can opt in. Never fall back to compiling a missing bundle.
  if (precompiled) return loadBundled(id, source)
  const cached = cache.get(source)
  if (cached) return cached
  const result = new Promise<Artifact>((resolve, reject) => {
    const worker = new Compiler()
    const timer = setTimeout(() => {
      worker.terminate()
      reject(Error('Timeout'))
    }, 45000)
    function stop() {
      clearTimeout(timer)
      worker.terminate()
    }
    worker.onmessage = ({ data }) => {
      stop()
      if (data.error) reject(Error(data.error))
      else resolve(data)
    }
    worker.onerror = (e) => {
      stop()
      reject(Error(e.message))
    }
    worker.postMessage({ id, source })
  })
  cache.set(source, result)
  result.catch(() => cache.delete(source))
  return result
}
