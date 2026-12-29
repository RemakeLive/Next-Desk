// Build a localized landing page, demo and two guides. The Markdown remains usable directly on GitHub.
import { copyFile, readFile, writeFile, mkdir, rm, access } from 'node:fs/promises'
import { posix } from 'node:path'
import { languages, prefix } from './languages.mjs'

const repo = 'https://github.com/RemakeLive/Next-Desk/'
await rm('source', { recursive: true, force: true })
await mkdir('source/public', { recursive: true })
await copyFile('../public/icon.svg', 'source/public/icon.svg')

for (const [lang, t] of Object.entries(languages)) {
  const folder = prefix(lang)
  await mkdir('source/' + folder, { recursive: true })
  for (const [slug, component] of [
    ['index', 'Landing'],
    ['demo', 'Playground'],
  ]) {
    await writeFile(
      'source/' + folder + slug + '.md',
      '---\nlayout: page\ntitle: ' +
        (slug === 'index' ? 'Next Desk' : 'Demo') +
        '\n---\n\n<' +
        component +
        ' lang="' +
        lang +
        '" />\n',
    )
  }
  for (const [file, slug] of [
    ['GUIDE', 'guide'],
    ['PLUGINS', 'plugins'],
  ]) {
    const src = 'docs/' + folder
    const original = await readFile('../' + src + file + '.md', 'utf8')
    const links = new Set()
    const content = original
      .replace(/^\[.*\]\([^)]*README\.md\).*$/m, '')
      .replace(/^\[English\]\(.*$/m, '')
      .replaceAll('](PLUGINS.md)', '](./plugins.md)')
      .replaceAll('](GUIDE.md)', '](./guide.md)')
      .replaceAll('](OBS.md)', '](' + repo + 'blob/main/docs/OBS.md)')
      .replace(/^.*demo\.html\?scene=.*$/gm, (line) => {
        const scenes = Array.from(line.matchAll(/scene=([a-z]+)/g), (match) => match[1])
        return '<LiveExample lang="' + lang + '" scenes="' + scenes.join(',') + '" />'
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
    const next =
      slug === 'guide' ? '[' + t.plugins + '](./plugins.md)' : '[' + t.guide + '](./guide.md)'
    await writeFile('source/' + folder + slug + '.md', content.trim() + '\n\n' + next + '\n')
  }
}
