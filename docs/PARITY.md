# From WebDeck to Next Desk

The reference is the **63 commands** in [WebDeck’s commands.json](https://github.com/Lenochxd/WebDeck/blob/e6820b16a3d3157382eafa3e85ee98b14582faf7/webdeck/commands.json). Counts refer to the original catalog. Next Desk groups some operations and splits others across multiple buttons. Installed plugins determine which actions appear and can add new capabilities. Compare operations to assess coverage.

| Original group | Entries | Available in Next Desk | Differences and gaps |
| --- | ---: | --- | --- |
| WebDeck | 4 | Fullscreen, reload, open page and open settings. Editor tabs, back navigation and a protected Settings button on every page. | Group buttons, nest folders and open plugin screens from the grid. Import a v2 layout and review skipped items. Credentials and server settings are excluded. |
| Indicators | 5 | CPU, memory, home disk and cumulative network traffic on buttons or the monitor page. CPU, RAM, GPU and VRAM history and uptime. | GPU and VRAM depend on drivers. Selecting another disk or per-button measurement units is pending. |
| System | 17 | Master volume, mute, previous, next, play or pause, per-app volume, installed apps and HTTP(S) links. | Links open on the device that taps them. Missing actions include opening directories, locking, shutdown, restart, sleep, hibernation, screensaver, restarting Explorer, force quit, ending or restarting processes, Python and batch files. |
| Text | 9 | Copy configured text to the browser clipboard with permission. | Configured shortcuts can select, paste and cut. Typing with or without Enter, clipboard history, clearing and voice recognition are pending. |
| Utilities | 1 | Browser color picker, HEX and RGB readouts, custom button colors. | Eyedropper support depends on the browser. |
| Sounds | 2 | Media controls operate an existing player. | Playing and stopping local clips with individual volume is pending. |
| OBS Studio | 14 | Trigger named hotkeys and change scenes. Start, stop or toggle recording, streaming and the virtual camera. Pause, resume or toggle recording pause. | Enable integration on the host. Tests validate all 14 messages and connect to a simulated server. A live OBS session still needs testing. |
| Spotify | 11 | System media controls plus separate search, playback and queue features in Sonora. | No direct Spotify API integration. Missing features include Premium volume, playback by track or playlist ID, likes, saving albums, adding, removing or toggling tracks in playlists and following, unfollowing or toggling artists. |

## Board and extensions

- The grid supports 16 pages, up to 32 buttons per page and two to eight desktop columns. It supports empty slots, symbols, duplication, drag and keyboard reordering and moving between pages. Home stays first. Folders reuse pages and support grouping, dragging and ungrouping.
- Clock, counter and timer buttons coexist with native actions. Custom labels survive language changes.
- A Next Desk JSON backup opens as a draft. Older boards with only `title` and `pads` are supported. Backups include custom button images. Simultaneous profiles, version history and custom backgrounds are pending.
- [Plugins](PLUGINS.md) can register commands, schemas, translations and a Vue page. The host can reload trusted directories at runtime. The web installer accepts local interfaces, enables or disables plugins and uninstalls added packages. Update management and dependencies between plugins are pending.

## Additional v2 features

The v2 fork expands the original inventory. Priorities include per-device permissions and revocation, encrypted LAN transport and separate permissions for metrics, audio and OBS streaming. Today a pairing code grants access to all saved buttons. Hiding a page from navigation does not restrict access.

Automation, configurable HTTP requests, window management, script execution and firewall management remain outside this release. Before adding sensitive operations, separate host-only actions from those each phone can trigger and test revocation while requests are in flight.
