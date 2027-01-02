# Create plugins for Next Desk

[English](PLUGINS.md) · [Español](es/PLUGINS.md) · [Deutsch](de/PLUGINS.md) · [Français](fr/PLUGINS.md) · [Italiano](it/PLUGINS.md) · [Português (Brasil)](pt-BR/PLUGINS.md) · [日本語](ja/PLUGINS.md) · [简体中文](zh-CN/PLUGINS.md)

A plugin can register button commands, supply a page that takes over the grid, or do both. The host owns the **Back** button, so you can always return even if the component fails to compile. Escape also closes the page.

| Example | Interface | What the host exposes |
| --- | --- | --- |
| [Sonora](../plugins/sonora/) | Player, search, queue and saved searches. | The [protocol 2 adapter](../server/sonora.rs) uses a Unix socket or Windows named pipe. It returns up to 100 upcoming tracks and 40 search results. The server keeps the link and accepts a temporary ID for up to ten minutes to act on the exact result. |
| [Serein](../plugins/serein/) | Microphone, listening, voice status and host volume. | The [Linux tray](../server/serein.rs) and native audio operations declared in the manifest. |
| [Monitor](../plugins/monitor/) | CPU history, memory, disk, cumulative traffic and uptime. | An internal read of aggregate metrics that excludes process names and file paths. |
| [OBS Studio](../plugins/obs/) | Fourteen fixed actions and an [OBS screen](OBS.md) with per-device grants. | The [OBS client](../server/obs.rs) uses a shared local session. Next Desk validates operations and checks the device's OBS permissions on the host. |

[Sonora with a simulated queue](https://remakelive.github.io/Next-Desk/demo.html?scene=sonora)

## Install from a browser

Go to **Settings → Plugins → Install file**. Select a JSON manifest or select `manifest.json` and `Panel.vue` together. You can bundle both in a single `.ndplugin` JSON file containing `manifest` and `panel` (Vue source text). The [Focus example](../examples/focus.ndplugin) defines a minutes field and a screen with a pause control. Its timer lives only while the screen is open.

The installer compiles the component before asking you to confirm. Install only trusted code. Web packages can use `view`, `blank`, `counter`, `clock`, `timer`, the monitor’s metrics and `monitor.read`. Use the bundled native adapters for keyboard input, app launches, the mixer and OBS. Browser uploads cannot register native handlers, precompiled panels or device permissions. The installer never downloads executables.

The server stores installations and disabled plugins in `board.json.plugins.json` next to the board. Limits are 64 packages, 256 KiB per manifest, 512 KiB per component and 8 MiB total. IDs must be unique. Disabling or removing a plugin checks all saved folders. If the change would leave an action missing, the current catalog stays active. Paired phones cannot change the catalog.

## Register a plugin

[Rust](../server/plugins.rs) discovers plugin directories next to the executable. Override the root with `NEXT_DESK_PLUGINS`. An optional `default.json` there defines the starting grid when no board has been saved. With an empty root, only the protected Settings button appears. Board JSON stores action references and parameters.

1. Save this manifest as `plugins/demo/manifest.json`. Use unique IDs. An action with `handler: "view"` opens the plugin page with the button’s configuration. Set `panel: false` for a package without a page. Actions marked `internal: true` are reserved for calls from a page.

```json
{
  "id": "demo",
  "version": 1,
  "panel": true,
  "title": { "es": "Demo", "en": "Demo" },
  "messages": {},
  "fields": {
    "note": {
      "type": "string", "required": true, "maxLength": 120,
      "title": { "es": "Texto", "en": "Text" }
    }
  },
  "actions": [
    { "id": "demo.show", "handler": "view", "fields": ["note"],
      "title": { "es": "Mostrar nota", "en": "Show note" } }
  ]
}
```

2. Create `plugins/demo/Panel.vue`. The only module you can import is `vue`. Use literal WindRust classes. The host passes `messages` for translations, `invoke` for allowed operations, `action` for the action ID and `config` for parameters.

```vue
<script setup>
const props = defineProps(['config'])
</script>
<template>
  <main class="grid h-screen place-items-center text-3xl">{{ props.config.note || 'Demo' }}</main>
</template>
```

3. On the host, open **Settings → Plugins → Reload plugins**. Rust validates the manifests, IDs and compatibility with the saved board before publishing the complete catalog. If validation fails, the previous catalog stays active for this session. Fix the files before restarting. The browser compiles the component when you open it.
4. In **Settings → Board → Add button**, find **Show note**, enter some text and save. To remove the plugin, delete its saved buttons first, then remove the directory and reload the catalog.

You can add screens and reuse registered operations without rebuilding Next Desk. Native capabilities such as audio, Sonora, OBS and metrics use explicit Rust adapters. To add a new system operation, implement, validate and compile its adapter. Manifests cannot run arbitrary commands.

## Schemas and languages

Each title, description, notice and message includes `en` and `es`. You can add `de`, `fr`, `it`, `pt-BR`, `ja` and `zh-CN`. Next Desk falls back to English for individual entries missing the selected language. To translate the field above, replace its `title` with this object.

```json
{ "es": "Texto", "en": "Text", "de": "Text", "fr": "Texte", "it": "Testo", "pt-BR": "Texto", "ja": "テキスト", "zh-CN": "文本" }
```

For starter buttons, register a `pad.<button ID>` key in `messages`. Translation applies only when the saved Spanish label matches. To emphasize direct controls such as audio buttons, add `"keyStyle": "solid"` to the action. A custom theme takes precedence.

Sonora’s search field declares `"widget": "search"` and `"suggestions": "sonora.search"`. Rust requires an internal read-only Sonora lookup on the same panel. The editor passes `text` and an optional `filter` and stores a reusable phrase. Tickets expire and stay out of the saved configuration. A search widget without a provider accepts typed or dictated text.

Each entry in `fields` defines a localized title and a type. Actions list the field keys they use. Strings support length limits or an enumeration. Integers support nonnegative minimum and maximum values. Use `required` for mandatory fields and `default` for the initial value. The [Sonora manifest](../plugins/sonora/manifest.json) demonstrates all three variants. Translate enumeration keys through `messages` to preserve their stored values.

The action registry supplies the picker groups. The editor turns each definition into a Remake UI `SchemaForm` schema and validates it before saving. Rust checks keys, types and bounds again against the same manifest. Custom labels stay as written. Some host diagnostics still appear in Spanish.

Use `widget` for compact controls. Pick `shortcut` for a key combination, `application` for an installed app ID, `session` for an audio stream or `percent` for an integer from 0 to 100. See the [keyboard](../plugins/keyboard/manifest.json), [launcher](../plugins/launcher/manifest.json) and [mixer](../plugins/mixer/manifest.json) manifests. The recorder shares the modifier order from [TikTools](https://github.com/RemakeLive/plugins-example-tiktools/tree/96c25a600adcfa89dceb4d8eee11e3a76a494de8/plugins/hotkeys) under the [MIT license](../plugins/keyboard/LICENSE).

Panels receive `theme` and the CSS variables `--accent`, `--surface`, `--background`, `--radius` and `--gap`. Supply fallbacks for the original theme, for example `color: var(--accent, #c0f388)`.

Use `"widget": "search"` for a string with dictation. Set `"voiceSearch": true` on a panel manifest to show the host microphone button. Watch `props.dictation?.value` for `{ text }` or `{ focus: true }` to focus a manual input. The iframe receives no audio. Mark custom horizontal controls with `data-no-swipe` to exclude them from back gestures.

## Compilation and permissions

The [compiler](../src/stage/) adapts class extraction, module linking and background work from [Stage Engine](https://github.com/RemakeLive/stage-engine/tree/0e2be5e2668a47eb3e853eac96a07581fc6c4950/src/compiler) under the [MIT license](../src/stage/LICENSE). Vize and WindRust run in a browser worker when you open the first source-only plugin page. Together the two WASM files weigh about 10.3 MB compressed in this build. The browser caches them by URL and keeps compiled components in memory until reload.

The component mounts in an iframe with `sandbox="allow-scripts"` and a content policy that blocks direct network connections. A `MessageChannel` carries commands and results. Credentials stay on the host. Install only trusted local code. Reloading reads local directories without checking third-party signatures.

In edit mode, **New folder → Screen** turns any plugin with `panel: true` into a button that opens its full view. The host and paired phones use the same grid. Saving the Sonora page grants access to the queue, searches and playback. A single command button only executes its saved parameters. The OBS adapter also enforces its own device grants for screen commands and individual buttons.

The Sonora adapter comes from the [TikTools example](https://github.com/RemakeLive/plugins-example-tiktools/tree/96c25a600adcfa89dceb4d8eee11e3a76a494de8/plugins/sonora) under the [MIT license](../plugins/sonora/LICENSE). You can run Next Desk independently of TikTools.

### Bundled native panels

The [OBS manifest](../plugins/obs/manifest.json) uses the same `panel: true` screen key as Sonora. The frame calls `invoke('obs.control', { op: 'inventory' })` through an internal action. Arguments and results are JSON. Rejected commands expose a message and an optional HTTP status. If an error has `uncertain: true`, verify the result before retrying. This includes a reply withheld after a device permission change. Use ordinary buttons and local validity checks because the sandbox blocks form submission. Escape closes an open native dialog before leaving the screen.

Only host-verified packages can use `precompile` and `deviceScopes`. Vize bundles local Vue components and icons at build time. WindRust includes their utility classes. The host selects an embedded artifact by ID after checking the bundled manifest and entry component. User uploads cannot supply an artifact or access the host session. Pairing renders the verified scope labels outside the frame. The native adapter owns the allowlist, device checks, limits and revocation.

`panelShortcuts` lists host-approved launchers for the current device. The board hides a shortcut once a matching screen key exists. A saved key uses its normal ID and route, while the temporary launcher uses `@panel:<plugin-id>`. The server verifies either identity on dispatch. Grant changes invalidate pending responses. The screen refreshes its inventory in place while it still has access. Losing all access closes the screen.

### Serein

[Serein with simulated call status](https://remakelive.github.io/Next-Desk/demo.html?scene=serein)

The [Serein menu](https://github.com/ViceVerse-cz/Serein/blob/cba7149f9544499ae88182176337b048e37767ec/crates/platform/src/tray.rs) groups two voice checkboxes and a disconnect action between separators. The Linux adapter identifies the `serein` tray and verifies this structure before using the checkboxes. It infers call status from whether disconnect is available. It never requests account or channel labels. The adapter can only toggle the microphone and listening or show the window. If the tray is missing or incompatible, system volume stays available.

### Local panel preferences

A bundled Vue panel can inject `desk-layout` with optional `initial` and a `save(value: string)` function. Validate input on restore. The parent scopes the value to the registered plugin and screen ID, stores at most 1024 characters in local storage, and ignores persistence requests from source-only panels. Use it only for display preferences. The sandbox remains scripts-only. This channel grants no commands or access to other keys.
