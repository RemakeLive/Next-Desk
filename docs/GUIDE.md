# User guide

[English](GUIDE.md) · [Español](es/GUIDE.md) · [Deutsch](de/GUIDE.md) · [Français](fr/GUIDE.md) · [Italiano](it/GUIDE.md) · [Português (Brasil)](pt-BR/GUIDE.md) · [日本語](ja/GUIDE.md) · [简体中文](zh-CN/GUIDE.md)

[Home](../README.md) · [Create plugins](PLUGINS.md) · [Record the demo](DEMO.md)

## Get started

Run Next Desk on your computer and open the [local board](http://127.0.0.1:5178/). If you need the app, download the package for your operating system from a [successful build](https://github.com/RemakeLive/Next-Desk/actions/workflows/ci.yml). Extract both the downloaded archive and the archive inside it. Keep the `plugins` directory next to the executable.

[The starter board with audio controls, a folder and tools](https://remakelive.github.io/Next-Desk/demo.html?scene=board)

Open **Settings → Board → Language**. If the app starts in Spanish, choose **Ajustes → Panel → Idioma → English**. Each browser remembers its own language. You can choose English, Spanish, German, French, Italian, Brazilian Portuguese, Japanese or Simplified Chinese. The starter labels follow your selection. Names you enter yourself stay as written.

[Language and board preferences](https://remakelive.github.io/Next-Desk/demo.html?scene=settings)

Try **Counter** to practice without sending a command to your computer. The circular arrow resets it. Open **Media** to explore a folder. Small diagonal arrows mark full-screen plugin views. Use **Back** to return.

## Find or add an action

Use the search icon on the board, open **Settings → Board → Search board** or press Ctrl+K or ⌘K. Pick a result to see its location without running it. To make a new button, choose **Add button**. This opens the same search with the full action catalog.

| Tab | What you can do |
| --- | --- |
| All | Search names, fields or commands in your language, English or Spanish. |
| Favorites | Find actions you marked with a star. |
| Recent | Revisit the last eight choices in this browser. |
| Plugins | Choose a group, check the match count and filter its actions. Use the arrow to return to the directory. |

Use the arrow keys to move through suggestions. Page Up and Page Down jump six results at a time. Enter picks the highlighted item. Escape clears your query. When the field is empty, Escape returns to the plugin directory or closes the dialog. On a phone, tap the field to bring up the keyboard.

| Try | What you’ll find |
| --- | --- |
| `micrphone` | Microphone actions even with a letter missing. |
| `@obs recording -pause` | OBS recording actions excluding titles that match “pause”. |
| `@keyboard "keyboard shortcut"` | An exact phrase within the keyboard plugin. |
| `@mixer volume` | Volume controls for individual apps. |

In Sonora’s **Search and play** editor, type at least two characters. Choose a match with Enter or tap it to fill the title and artist. You can also save a free-form query. Results may change because the button stores a search phrase. The editor never starts playback.

Tap the microphone to dictate a search. Sonora shows matches without starting playback. In the editor, dictation fills the search field. The browser may use an online speech service. On an HTTP LAN connection or if recognition is unavailable, use the keyboard microphone or type.

[Plugin directory on a narrow screen](https://remakelive.github.io/Next-Desk/demo.html?scene=plugins) · [Recording actions in OBS Studio](https://remakelive.github.io/Next-Desk/demo.html?scene=search)

## Edit on a small screen

Create pages from the home level. With two or more pages, use the arrows or tap the page name to jump directly. Swipe left for the next page or right for the previous one. You can also use ←/→, Page Up/Page Down, horizontal scrolling or Shift + mouse wheel. Inside folders, create subfolders.

In a folder or plugin, press **Esc** or swipe horizontally in either direction to go back one level. Start away from the screen edges. **Settings → Board** lets you hide the automatic Back button on this device. It is visible by default and returns if you disable gestures. In the button editor, open **Position** and tap a slot to move the button. The gear marks the Settings slot.

On the host computer, open **Settings → Board → Edit board** or right-click a button to edit it directly. Drag buttons to reorder them or hold Alt and use the arrow keys. Press **Save** to keep your changes. The X in the toolbar discards the entire draft.

On narrow screens, pick a page by number and name. The folder and list icons add folders and pages. The sliders icon reveals column count, page order and deletion controls. The home page is permanent. On wider screens, up to three pages appear as tabs. Longer lists use the selector. A phone connected over LAN can navigate the board and change its own preferences. Editing the shared layout requires the host.

You can move **Settings** and it always stays on the board. Enable local keyboard shortcuts to trigger the first twelve positions with `1234`, `QWER` and `ASDF`. To send a key combination to the active window on the host, use **Send keyboard shortcut**.

The editor uses the current folder or home page. In **Configuration**, search for an app or audio session and select a result. In **Appearance**, choose a color, type a symbol, upload an image or paste an HTTPS URL and press the import arrow. The gallery lets you reuse icons. PNG, JPEG and WebP files up to 5 MiB are supported. If a site blocks the download, upload the file instead. Saved icons travel with JSON backups.

[Page layout controls](https://remakelive.github.io/Next-Desk/demo.html?scene=editor) · [Indigo theme settings](https://remakelive.github.io/Next-Desk/demo.html?scene=theme)

## Customize the board

In **Settings → Theme**, choose Mint, Indigo or Graphite. You can change the background, buttons, accent, corners and spacing, use a single icon color, reduce motion and share a theme as JSON. **Default** restores the default look. Each browser keeps its own theme, including over LAN. WindRust WASM compiles colors and dimensions in your browser. The board respects the system’s reduced motion preference.

## Folders and plugin screens

On the starter board, **Media** groups playback and volume controls. **Sonora**, **Serein** and **Monitor** open directly from the grid. Use **Back** or browser navigation to return. Reloading keeps the current folder or plugin screen open.

[Media folder with playback, volume and plugin controls](https://remakelive.github.io/Next-Desk/demo.html?scene=media)

On the host, use the pencil on the board, press Ctrl+E, choose **Settings → Board → Edit board** or right-click a button.

- **New folder → Buttons** groups your selection in its current order. You can also start with an empty folder. Use the open folder icon in the corner to edit its contents or create a nested folder.
- Drag a button to the center of a folder to move it inside. Drop it on the edge to reorder it.
- **New folder → Screen** puts a plugin’s Vue screen on the grid. Choose a label and color. For screens with parameters, use **Add button** and choose the plugin action.
- **Ungroup and keep buttons** moves the contents up one level if there’s room and the folder has a single link. Removing just the link keeps the page available through the page selector or editor tabs.

Press **Save**. Updates preserve saved layouts. To try the [starter layout](../plugins/default.json) again, import it as a draft from **Settings → Board**.

### Import WebDeck v2

Export your current board as a backup first. Choose **Import as draft** and select a JSON file with `schema_version: 2` and `layout.folders`. Review any skipped items before opening the draft.

The importer converts folders, links between pages, settings, fullscreen, reload, back, empty slots, supported metrics, playback, output mute, five-point volume changes, per-app volume, supported key combinations and HTTP(S) links. Dark colors adapt to the grid background. Scripts, credentials and network settings stay out of the import.

## Plugins

On the host, open **Settings → Plugins** to search, enable, disable, install or remove web packages. Try [Focus](../examples/focus.ndplugin) with **Install file**. Review its actions and confirm, then add **Focus session** and set the duration. Follow [Create plugins](PLUGINS.md) to build your own.

- **Send keyboard shortcut** lets you record or type a combination for the active window. Combine Ctrl, Alt, Shift and Meta with letters, numbers, F1–F12 and navigation keys. On Wayland, grant keyboard access in the desktop portal. X11 needs `xdotool`, Windows uses SendInput and macOS requires Accessibility permission.
- **Open application** finds installed apps by name or ID. It uses graphical XDG entries and `gtk-launch` on Linux, the Start menu on Windows and Applications bundles on macOS. The host checks the ID again when you press the button.
- **Media → Mixer** adjusts audio sessions with sliders, five-point steps and mute. On an older board, add the app mixer from **Add button** or save an individual volume or mute action. Play audio while setting up the button so your app appears. Linux uses `pactl` with JSON output. Windows uses Core Audio sessions on the default device. On macOS, running instances of Music and Spotify use Automation. Muting stores the previous level in memory and sets the volume to zero.
- **Serein** shows call, microphone and listening status when the Serein tray is running on Linux with `busctl`. Toggle either control or show the window. The lower controls adjust system audio on Linux, Windows and macOS. Sharing this screen also lets a paired phone unmute the Serein microphone.
- **Sonora** controls playback, filters the queue and searches tracks, playlists, albums and artists. Select a result to play now, play next or add to the queue. **Open saved search** shows results without starting playback. Run Sonora with protocol 2 on the host. Set `SONORA_SOCKET` to use another socket.
- **System monitor** shows host metrics. You can also add buttons for CPU, memory, home disk, data sent and received, and the clock. Network totals include virtual interfaces. Disk space refreshes every ten seconds. While open, the monitor keeps two minutes of CPU, RAM, GPU and VRAM history. Graphics data depends on the driver. Sources include DRM on Linux, NVIDIA SMI on Linux and Windows, GPU engine counters on Windows and IOAccelerator on macOS. A dash means no reading is available.
- **OBS Studio** includes a plugin screen and 14 individual button actions. Enable OBS WebSocket v5 in OBS and set `NEXT_DESK_OBS_PORT` and, when required, `NEXT_DESK_OBS_PASSWORD` on the Next Desk host. On any page, choose **New folder → Screen → OBS Studio** while editing. Name the button and save. A configured host shows a temporary shortcut until you save a screen button. See the [OBS guide](OBS.md) for operation coverage and paired-device permissions.

**Paired phones can run saved shortcuts and app launches.** OBS buttons also require the corresponding device permission. The full mixer exposes audio sessions and lets phones change them. For a fixed level, save an individual action and remove the mixer screen. Review imported actions before saving. In Sonora, **Open player** grants access to the entire screen. A single command limits access to its stored parameters.

[Mixer with simulated sessions](https://remakelive.github.io/Next-Desk/demo.html?scene=mixer)

## Compatibility

| Host | Audio and microphone | Playback |
| --- | --- | --- |
| Windows | Core Audio controls the default multimedia devices. | System media keys. |
| Linux | `pactl` with PulseAudio or PipeWire’s PulseAudio compatibility layer. | `gdbus` controls the first MPRIS player in the session. |
| macOS | `osascript` adjusts output and toggles input between zero and the previous level on supported devices. | Spotify or Music, in that order if both are open. macOS may ask for Automation permission. |

On macOS, setting input to zero cannot guarantee that an external microphone is physically muted. Next Desk can restore only a level it saved in the current session. If the input started at zero, set it in the system first.

Counters and timers are shared across devices. Links and fullscreen open in the browser that triggered the action. Copying text requires permission and a secure context such as localhost.

## Pair a phone

1. On the [host computer](http://127.0.0.1:5178), open **Settings → LAN**.
2. Choose the private IPv4 address on the network shared with your phone and a free port from 1024 to 65535. Press **Enable LAN**.
3. Press **Pair phone** and scan the QR code. It expires in 60 seconds and works once. Generate a new invitation for each device.
4. **Revoke access** ends all sessions and cancels the invitation. **Apply changes** and **Disable LAN** also revoke access. If a new port fails to open, the previous one stays active.

Changes take effect immediately and last until the process stops. By default, the server starts on localhost. Starting with `--lan` enables all available private IPv4 addresses. Only the host can edit the board, change LAN settings and issue invitations.

**Use a trusted network.** Traffic travels over unencrypted HTTP. Keep the port off the public internet. Paired devices can trigger buttons and read their contents, including text configured for copying. Keep secrets out of the board.

The server reuses `~/.next-desk/board.json` in your home directory. Override its path with `NEXT_DESK_FILE` and the port with `PORT`. Run one instance per board file. Restarting clears counters, timers and access grants. A phone keeps its grant in the current tab for up to eight hours.
