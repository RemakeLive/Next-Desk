// Only publish the two reader guides. Resolve source links against the public repo.
import { copyFile, readFile, writeFile, mkdir } from 'node:fs/promises'
const repo = 'https://github.com/RemakeLive/Next-Desk/'
await mkdir('source/public/demo', { recursive: true })
await copyFile('../public/icon.svg', 'source/public/icon.svg')
for (const [file, slug] of [
  ['GUIDE', 'index'],
  ['PLUGINS', 'plugins'],
]) {
  const original = await readFile('../docs/' + file + '.md', 'utf8')
  const content = original
    .split('## Qué conviene compartir en Remake UI')[0]
    .replace(/^\[Inicio\].*$/m, '')
    .replaceAll('](PLUGINS.md)', '](./plugins.md)')
    .replace(/\]\(\.\.\/([^)]+)\)/g, (_, path) => {
      const kind = path.endsWith('/')
        ? 'tree'
        : path.endsWith('.ndplugin') || path.endsWith('.json')
          ? 'raw'
          : 'blob'
      return '](' + repo + kind + '/main/' + path + ')'
    })
    .replace(/(src="|!\[[^\]]*\]\()((?:demo\/)?[\w-]+\.png)/g, '$1/$2')
  for (const [, path] of content.matchAll(/(?:src="|!\[[^\]]*\]\()\/((?:demo\/)?[\w-]+\.png)/g))
    await copyFile('../docs/' + path, 'source/public/' + path)
  const next =
    slug === 'index'
      ? '[Crear tu primer plugin](./plugins.md)'
      : '[Volver a la guía de usuario](./index.md)'
  await writeFile('source/' + slug + '.md', content.trim() + '\n\n' + next + '\n')
}
