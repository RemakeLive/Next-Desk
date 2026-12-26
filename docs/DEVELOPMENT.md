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
- [WindRust](https://github.com/RemakeLive/windrust) generates CSS from literal classes in Vue templates at build time. Plugin pages compile on demand in the browser with Vize and WindRust WASM using code from [Stage Engine](https://github.com/RemakeLive/stage-engine).
- [RemakeLive Host](https://github.com/RemakeLive/host-runtime) serves the local board through Axum. Each LAN address gets a separate server with limited permissions. All servers share Rust state.
- `server/board.rs` validates the board before saving through a temporary file. `server/controls/` implements allowed operations per platform. The server resolves buttons by ID and validates plugin commands against their manifests.
- Next Desk serves Figtree locally under the [SIL Open Font License](../public/OFL.txt).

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

## Screenshots and video

Follow [Record the demo](DEMO.md) to regenerate the Spanish MP4 and screenshots. After `npm run package` and `npx playwright install chromium`, run `node scripts/guide-images.mjs` to refresh the other seven sets of screenshots. Pass a language ID such as `ja` to refresh just one. The script uses a temporary board and simulated mixer, Sonora and Serein responses. Regression tests do not need a video recording.

## Documentation site

The [site](https://remakelive.github.io/Next-Desk/) uses [VizePress](https://github.com/RemakeLive/vizepress), pinned to an alpha release in `handbook/package-lock.json`. To build and preview it independently with Node 24, run these commands from the repository root.

```sh
npm ci --prefix handbook
npm run build --prefix handbook
npm run preview --prefix handbook -- --host 127.0.0.1 --port 4180
```

Edit the English [user guide](GUIDE.md) and [plugin guide](PLUGINS.md) under `docs/`. Translations use the same filenames in `docs/<locale>/`. Keep English first in GitHub navigation. [Language settings](../handbook/languages.mjs) define the labels and paths. The [preparation script](../handbook/prepare.mjs) rebuilds `handbook/source/` from these two guides per language and copies only linked screenshots and the site icon. Development, parity and recording notes stay on GitHub.

The static output is in `handbook/.vizepress/dist/`. To reproduce the GitHub Pages paths, set `VIZEPRESS_BASE=/Next-Desk/` for both build and preview. From another terminal with the root dependencies and Chromium installed, run `node scripts/check-guides.mjs http://127.0.0.1:4180/Next-Desk/`. For a root preview, omit `Next-Desk/`. The [documentation workflow](../.github/workflows/pages.yml) checks all 16 pages and deploys guide changes from `main`. You can also run it manually.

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
