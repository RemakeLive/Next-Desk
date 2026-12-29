import { readdirSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const read = (path) => readFileSync(path, 'utf8')
const options = readdirSync('src/i18n')
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.slice(0, -5))
const host = new Set(['Mint', 'Indigo', 'Graphite', 'Blue', 'Coral', 'Amber', 'Violet', 'White'])
for (const name of readdirSync('src', { recursive: true })) {
  if (!/\.(vue|ts)$/.test(name)) continue
  for (const [, key] of read('src/' + name).matchAll(/\btr\(\s*'[^']*',\s*'([^']*)'/g))
    host.add(key)
}
function verify(value, path) {
  assert.equal(typeof value, 'string', path)
  assert.ok(value.trim(), path)
}
for (const lang of options) {
  const dict = JSON.parse(read('src/i18n/' + lang + '.json'))
  for (const key of host) verify(dict[key], lang + ': ' + key)
  assert.deepEqual(new Set(Object.keys(dict)), host, lang)
}
let entries = 0
function checkPlugin(value, path) {
  if (!value || typeof value !== 'object') return
  if ('es' in value || 'en' in value) {
    for (const lang of ['es', 'en', ...options]) verify(value[lang], path + '.' + lang)
    entries++
  } else {
    for (const [name, child] of Object.entries(value)) checkPlugin(child, path + '.' + name)
  }
}
for (const plugin of readdirSync('plugins', { withFileTypes: true })) {
  if (plugin.isDirectory())
    checkPlugin(JSON.parse(read('plugins/' + plugin.name + '/manifest.json')), plugin.name)
}
checkPlugin(JSON.parse(read('examples/focus.ndplugin')).manifest, 'focus')
console.log(
  options.length + 2,
  'languages ·',
  host.size,
  'interface strings ·',
  entries,
  'plugin texts',
)
