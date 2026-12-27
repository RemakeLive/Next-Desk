// Each embedded example has independent preferences, even on the same page.
function memory() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => map.set(key, value),
    removeItem: (key: string) => map.delete(key),
  }
}
export const showcase = import.meta.env.MODE === 'showcase'
export const preferences = showcase ? memory() : window.localStorage
export const scene = showcase ? new URLSearchParams(location.search).get('scene') : null
if (showcase)
  preferences.setItem('language', new URLSearchParams(location.search).get('lang') || 'en')
