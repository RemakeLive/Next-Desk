// Publish only the user and plugin guides. The Markdown remains usable directly on GitHub.
import { copyFile, readFile, writeFile, mkdir, rm, access } from 'node:fs/promises'
import { basename, posix } from 'node:path'
import { languages, prefix } from './languages.mjs'

const repo = 'https://github.com/RemakeLive/Next-Desk/'
await rm('source', { recursive: true, force: true })
await mkdir('source/public', { recursive: true })
await copyFile('../public/icon.svg', 'source/public/icon.svg')

for (const [lang, t] of Object.entries(languages)) {
  const folder = prefix(lang)
  const screenshots = '/screens/' + lang + '/'
  await mkdir('source/' + folder, { recursive: true })
  await mkdir('source/public' + screenshots, { recursive: true })
  for (const [file, slug] of [
    ['GUIDE', 'index'],
    ['PLUGINS', 'plugins'],
  ]) {
    const src = 'docs/' + folder
    const original = await readFile('../' + src + file + '.md', 'utf8')
    const assets = new Map()
    const links = new Set()
    const content = original
      .replace(/^\[.*\]\([^)]*README\.md\).*$/m, '')
      .replace(/^\[English\]\(.*$/m, '')
      .replaceAll('](PLUGINS.md)', '](./plugins.md)')
      .replaceAll('](GUIDE.md)', '](./index.md)')
      .replace(/(src="|!\[[^\]]*\]\()([./\w-]+\.png)/g, (_, start, path) => {
        const dest = screenshots + basename(path)
        assets.set(dest, '../' + src + path)
        return start + dest
      })
      .replace(/\]\((\.\.\/[^)]+)\)/g, (_, path) => {
        const target = posix.join(src, path)
        links.add(target)
        const kind = target.endsWith('/')
          ? 'tree'
          : target.endsWith('.ndplugin') || target.endsWith('default.json')
            ? 'raw'
            : 'blob'
        return '](' + repo + kind + '/main/' + target + ')'
      })
    for (const link of links) await access('../' + link)
    for (const [dest, source] of assets) await copyFile(source, 'source/public' + dest)
    const next =
      slug === 'index' ? '[' + t.plugins + '](./plugins.md)' : '[' + t.guide + '](./index.md)'
    await writeFile('source/' + folder + slug + '.md', content.trim() + '\n\n' + next + '\n')
  }
}
