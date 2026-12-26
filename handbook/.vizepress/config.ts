import { defineConfig } from '@remakelive/vizepress'

export default defineConfig({
  title: 'Next Desk',
  lang: 'es',
  srcDir: 'source',
  base: process.env.VIZEPRESS_BASE || '/',
  description: 'Guías de uso y creación de plugins para Next Desk',
  appearance: 'dark',
  markdown: { include: false, snippet: false },
  themeConfig: {
    logo: '/icon.svg',
    nav: [
      { text: 'Guía de usuario', link: '/' },
      { text: 'Crear plugins', link: '/plugins' },
    ],
    socialLinks: [{ icon: 'github', link: 'https://github.com/RemakeLive/Next-Desk' }],
    outline: { level: [2, 3], label: 'En esta página' },
    returnToTopLabel: 'Volver arriba',
    darkModeSwitchLabel: 'Tema',
    lightModeSwitchTitle: 'Modo claro',
    darkModeSwitchTitle: 'Modo oscuro',
    sidebarMenuLabel: 'Menú',
    skipToContentLabel: 'Ir al contenido',
    search: {
      provider: 'local',
      options: {
        translations: {
          button: { buttonText: 'Buscar', buttonAriaLabel: 'Buscar en las guías' },
          modal: {
            displayDetails: 'Mostrar detalles',
            resetButtonTitle: 'Limpiar',
            backButtonTitle: 'Volver',
            noResultsText: 'Sin resultados para',
            footer: { selectText: 'Elegir', navigateText: 'Mover', closeText: 'Cerrar' },
          },
        },
      },
    },
  },
})
