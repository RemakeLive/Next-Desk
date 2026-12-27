# Interactive demo

[Open the demo](https://remakelive.github.io/Next-Desk/demo.html) · [Try the mixer](https://remakelive.github.io/Next-Desk/demo.html?scene=mixer) · [Search actions](https://remakelive.github.io/Next-Desk/demo.html?scene=search)

The landing page, demo and both guides mount the same Vue board, controls and plugin components as Next Desk. Each example runs in a separate frame with in-memory preferences and a simulated host. Try the counter, open Media, edit a button or switch themes. Select Reset to start again. Changes are discarded when the example reloads.

The demo uses sample tracks and simulated mixer, monitor and call data. Search for **Daybreak** in Sonora. Desktop commands, audio output, dictation, pairing and plugin installation require the desktop app.

## Run locally

Use Node.js 24 or later from the repository root.

```sh
npm ci
npm ci --prefix handbook
npm run build --prefix handbook
npm run preview --prefix handbook -- --host 127.0.0.1 --port 4180
```

Open [the local demo](http://127.0.0.1:4180/demo.html). Run `node scripts/check-guides.mjs http://127.0.0.1:4180/` in another terminal after installing Chromium with Playwright.

## Record a silent walkthrough

Install FFmpeg with libx264 support, then run these commands.

```sh
npx playwright install chromium
npm run demo
```

The [recorder](../scripts/demo.mjs) builds the site, serves it on a temporary loopback port and uses Chromium to operate the live examples. It writes `demo-output/next-desk.mp4`. Set `DEMO_LANG` to one of the eight locale IDs to change the language. To reuse a built site run `node scripts/demo.mjs`. The public site works without a recording.

## Add an example

Add a scene to [the scene list](../handbook/.vizepress/theme/copy.mjs) and its labels in every locale. Use [LiveExample.vue](../handbook/.vizepress/theme/LiveExample.vue) for navigation and [simulate.ts](../src/simulate.ts) for deterministic host replies. Add a link to the scene in the Markdown guides. GitHub renders the link and VizePress replaces it with the embedded component. [build-panels.mjs](../scripts/build-panels.mjs) compiles bundled Vue panels with the same Vize and WindRust compiler used by the desktop worker.
