import { defineConfig } from '@remakelive/vizepress'
import { languages, prefix } from '../languages.mjs'

const locales = {}
const searchLocales = {}
for (const [lang, t] of Object.entries(languages)) {
  const id = lang === 'en' ? 'root' : lang
  const root = '/' + prefix(lang)
  locales[id] = {
    label: t.label,
    lang,
    description: 'Next Desk · ' + t.guide + ' · ' + t.plugins,
    themeConfig: {
      nav: [
        { text: 'Demo', link: root + 'demo' },
        { text: t.guide, link: root + 'guide' },
        { text: t.plugins, link: root + 'plugins' },
      ],
      outline: { level: [2, 3], label: t.outline },
      returnToTopLabel: t.top,
      darkModeSwitchLabel: t.theme,
      lightModeSwitchTitle: t.light,
      darkModeSwitchTitle: t.dark,
      sidebarMenuLabel: t.menu,
      skipToContentLabel: t.skip,
      langMenuLabel: t.language,
    },
  }
  searchLocales[id] = {
    translations: {
      button: { buttonText: t.search, buttonAriaLabel: t.search },
      modal: {
        displayDetails: t.details,
        resetButtonTitle: t.clear,
        backButtonTitle: t.back,
        noResultsText: t.empty,
        footer: { selectText: t.select, navigateText: t.move, closeText: t.close },
      },
    },
  }
}

export default defineConfig({
  title: 'Next Desk',
  lang: 'en',
  locales,
  srcDir: 'source',
  base: process.env.VIZEPRESS_BASE || '/',
  appearance: 'dark',
  markdown: { include: false, snippet: false },
  themeConfig: {
    logo: '/icon.svg',
    i18nRouting: true,
    socialLinks: [{ icon: 'github', link: 'https://github.com/RemakeLive/Next-Desk' }],
    search: {
      provider: 'local',
      options: { ...searchLocales.root, locales: searchLocales },
    },
  },
})
