import { compile } from './compile.ts'

self.onmessage = async ({ data }) => {
  try {
    self.postMessage(await compile(data.id, data.source))
  } catch (error) {
    self.postMessage({ error: String(error) })
  }
}
