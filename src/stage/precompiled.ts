// Static site only. No runtime compilation or execution of visitor-supplied sources.
const panels = import.meta.glob('../../handbook/source/compiled/*.json', { import: 'default' })
export async function compilePanel(id: string, source: string) {
  const load = panels['../../handbook/source/compiled/' + id + '.json']
  if (source !== id || !load) throw Error('Only bundled examples are available in the demo.')
  return load()
}
