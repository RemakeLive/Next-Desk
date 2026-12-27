import { cp, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
const dest = join(process.env.CARGO_TARGET_DIR || 'target', process.argv[2] || 'release')
await mkdir(dest, { recursive: true })
await cp('plugins', join(dest, 'plugins'), { recursive: true })
await cp('scripts/desk.mjs', join(dest, 'desk.mjs'))
