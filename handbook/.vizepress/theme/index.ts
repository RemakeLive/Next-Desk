import DefaultTheme from '@remakelive/vizepress/theme'
import Landing from './Landing.vue'
import Playground from './Playground.vue'
import LiveExample from './LiveExample.vue'
import './font.css'
import './guide.css'
export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('Landing', Landing)
    app.component('Playground', Playground)
    app.component('LiveExample', LiveExample)
  },
}
