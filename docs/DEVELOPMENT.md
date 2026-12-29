# Development

Install Node.js 24 or later, npm, stable Rust 1.100 or later and your platform’s linker.

```sh
git clone https://github.com/RemakeLive/Next-Desk.git
cd Next-Desk
npm ci
npm run package
```

Find the executable with the embedded interface and the plugins directory in `target/release/`. For development, `npm run dev` builds and starts Rust and Vite at [127.0.0.1:5173](http://127.0.0.1:5173). Restart the command after Rust changes. For a debug build without Vite, run `npm run build` followed by `npm start` or `npm run lan`.

## Architecture

- Vue 3, TypeScript and Vize power the interface. [Remake UI](https://github.com/RemakeLive/remake-ui) supplies buttons, text fields, tabs and dynamic forms.
- [RemakeLive Host](https://github.com/RemakeLive/host-runtime) serves the local board through Axum. Each LAN address gets a separate server with limited permissions. All servers share Rust state.
- `server/board.rs` validates the board before saving through a temporary file. `server/controls/` implements allowed operations per platform. The server resolves buttons by ID and validates plugin commands against their manifests.
- Next Desk serves Figtree locally under the [SIL Open Font License](../public/OFL.txt).

### Styling the board and OBS controls

During `vite build`, Vize’s native plugin compiles the Vue components. [WindRust](https://github.com/RemakeLive/windrust) runs in Node using its bundled WASM and generates `virtual:windrust.css` from `src/**/*.vue`. The same pass runs separately on Vue files imported by each precompiled plugin. A plugin ships as a lazy JavaScript module containing code and CSS for the sandbox. The Rust release binary embeds the resulting assets. Opening the board or OBS controls with the default theme downloads no compiler or WASM.

Write complete Tailwind-compatible utilities in `class` or as quoted literals in `:class`. The extractor can see both branches of a conditional, array entries and quoted object keys. Use CSS variables for values determined at runtime. Avoid constructing class names such as `'gap-' + size`.

```vue
<div
  class="grid gap-2 md:gap-3"
  :class="[wide ? 'grid-cols-4' : 'grid-cols-2', { 'opacity-50': busy }]"
>
  <span class="truncate text-[var(--accent)]">{{ name }}</span>
</div>
```

Local custom themes load WindRust on demand. Opening a source-only plugin page compiles its Vue source in a browser worker with Vize and WindRust using code from [Stage Engine](https://github.com/RemakeLive/stage-engine). Rebuild with `npm run package` after changing a precompiled panel or its manifest. Keep the packaged plugin directory and executable together. The [handbook demo](DEMO.md) precompiles its bundled plugin pages.

## Tests

```sh
npm run check
npm run build
npm test
npx playwright install chromium
npm run e2e
```

`npm run check` checks translation coverage for the app and bundled manifests. External plugins can ship just the two base languages. Rust tests use temporary files and simulated audio to check validation, permissions, pairing, revocation and persistence.

Playwright opens the real server in Chromium. It covers editing, saving, shortcuts, a QR code with a simulated invitation and layout at eight viewport sizes. It also tests lazy WASM loading, iframe isolation, a simulated Sonora queue, the mixer, search tabs, installation of the sample plugin, real system monitoring, button order, import and language switching.

`npm run e2e -- tests/windrust.spec.ts` builds a small Vue component with the production Vite configuration and checks the generated styles in Chromium at 320 and 1024 pixels, including a state change.

## Documentation and demo

Follow [the demo guide](DEMO.md) to build the landing page, interactive demo and both guides in eight languages. The static build requires the root and handbook dependencies. The [local CLI](CLI.md) also works on temporary server instances.

Edit the English [user guide](GUIDE.md) and [plugin guide](PLUGINS.md) under `docs/`. Translations use the same filenames in `docs/<locale>/`. [VizePress](https://github.com/RemakeLive/vizepress) generates the site from [the guide sources](../handbook/prepare.mjs) and [Vue components](../handbook/.vizepress/theme/). The check covers 32 localized routes. The documentation workflow rebuilds when app components or plugin sources change.

The static output is in `handbook/.vizepress/dist/`. To reproduce the GitHub Pages paths, set `VIZEPRESS_BASE=/Next-Desk/` for both build and preview. From another terminal with the root dependencies and Chromium installed, run `node scripts/check-guides.mjs http://127.0.0.1:4180/Next-Desk/`. For a root preview, omit `Next-Desk/`. The [documentation workflow](../.github/workflows/pages.yml) checks all 32 pages and deploys guide changes from `main`. You can also run it manually.

## Opportunities for shared components

Next Desk already uses `Button`, `TextField`, `Tabs` and `SchemaForm`. Two improvements could benefit other Remake UI projects.

- Generalize [useReorder](../src/reorder.ts) for lists and grids. Accept IDs and emit moves, with pointer and keyboard input, focus handling and position announcements for screen readers.
- Add an explicit empty state for optional integers in `SchemaForm`. Next Desk currently uses a checkbox to distinguish an unset position from the first position.

Stage Engine could package the component compiler separately. Permissions, the board model and the Sonora and OBS adapters belong to Next Desk.

## Button icon API

Use the host API with the `X-Next-Desk: 1` header. The editor decodes a PNG, JPEG or WebP file (up to 5 MiB) in the browser. An HTTPS import uses a credential-free browser request and requires the source to allow cross-origin reads. The browser fits the image inside 128 × 128 pixels, preserving aspect ratio, and encodes a PNG. Rust never fetches a URL.

1. From the host, `POST /api/icons` with `{"image":"data:image/png;base64,…"}`. Rust checks PNG decoding, size and dimensions, rejects animated PNGs and returns `{"id":"…"}`. The ID is the SHA-256 digest of the PNG bytes. This step does not change the saved board.
2. Use that ID in `pad.imageId` and place the same data URL in `board.icons[id]`. Send the board and current revision together with `PUT /api/desk`. Saving validates the references and commits the images and layout together. Only referenced images survive. The combined encoded image limit is 2 MiB.
3. Read the saved ID-to-image map with `GET /api/icons`. Hosts and paired clients can read it. Regular `/api/desk` snapshots carry only references to keep polling small. Merge the image map back into the board before exporting or saving.
