<script setup>
import { computed } from 'vue'
import { withBase } from '@remakelive/vizepress'
import LiveExample from './LiveExample.vue'
import { copy } from './copy.mjs'
import { languages, prefix } from '../../languages.mjs'
const props = defineProps({ lang: String })
const t = computed(() => copy(props.lang))
const links = computed(() => languages[props.lang])
const url = (slug) => withBase('/' + prefix(props.lang) + slug + '.html')
const repo = 'https://github.com/RemakeLive/Next-Desk'
</script>
<template>
  <main class="desk-site">
    <section class="opening">
      <div>
        <h1>{{ t.title }}</h1>
        <p>{{ t.body }}</p>
        <div class="actions">
          <a class="ts-button" :href="url('demo')">{{ t.tryDemo }}</a
          ><a href="#download">{{ t.get }}</a>
        </div>
      </div>
      <LiveExample hero scenes="board" :lang="lang" />
    </section>
    <section class="pair">
      <h2>{{ t.pair }}</h2>
      <div>
        <p>{{ t.pairText }}</p>
        <a :href="url('guide')">{{ links.guide }}</a>
      </div>
    </section>
    <section class="feature">
      <div>
        <h2>{{ t.organize }}</h2>
        <p>{{ t.organizeText }}</p>
      </div>
      <LiveExample :lang="lang" scenes="editor,theme,media" />
    </section>
    <section class="feature reverse">
      <div>
        <h2>{{ t.mix }}</h2>
        <p>{{ t.mixText }}</p>
      </div>
      <LiveExample :lang="lang" scenes="mixer" />
    </section>
    <section class="feature">
      <div>
        <h2>{{ t.music }}</h2>
        <p>{{ t.musicText }}</p>
      </div>
      <LiveExample :lang="lang" scenes="sonora" />
    </section>
    <section class="build">
      <div>
        <h2>{{ t.plugin }}</h2>
        <p>{{ t.pluginText }}</p>
        <a :href="url('plugins')">{{ links.plugins }}</a>
      </div>
      <pre><code>&lt;script setup&gt;
const { messages } =
  defineProps(['messages'])
&lt;/script&gt;

&lt;template&gt;
  &lt;h1 class="text-2xl"&gt;&#123;&#123; messages.title &#125;&#125;&lt;/h1&gt;
&lt;/template&gt;</code></pre>
    </section>
    <section class="build">
      <div>
        <h2>{{ t.agent }}</h2>
        <p>{{ t.agentText }}</p>
        <a :href="repo + '/blob/main/docs/CLI.md'">{{ t.cli }}</a>
      </div>
      <pre><code>node desk.mjs status
node desk.mjs export &gt; board.json
node desk.mjs apply board.json --dry-run</code></pre>
    </section>
    <section id="download" class="pair">
      <h2>{{ t.download }}</h2>
      <div>
        <p>{{ t.downloadText }}</p>
        <div class="actions">
          <a class="ts-button" :href="repo + '/actions/workflows/ci.yml'">GitHub Actions</a
          ><a :href="repo + '/blob/main/docs/MACOS.md'">macOS</a>
        </div>
      </div>
    </section>
  </main>
</template>
