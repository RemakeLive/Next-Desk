export type Artifact = { code: string; css: string; scopeId?: string }

// Only a static list of lazy, inert bundles is available to the host or handbook.
const panels = import.meta.glob<Artifact | null>('../../plugins/*/Panel.vue', {
  query: '?desk-panel',
  import: 'default',
})
export async function compilePanel(id: string, source: string) {
  const load = panels['../../plugins/' + id + '/Panel.vue']
  const artifact = source === id && load && (await load())
  if (!artifact) throw Error('Bundled panel unavailable.')
  return artifact
}
