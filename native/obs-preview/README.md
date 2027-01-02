# Optional local Program monitor for Linux

This small GPL-2.0-or-later module is loaded by OBS Studio, separately from the Next Desk screen plugin. It samples the composed Program picture with the public libobs raw video callback. It cannot start an output, capture audio or select a source. It has no HTTP server or TCP/UDP listener.

## Build and enable

Tested with the official OBS Studio 33.0.3 Linux x86-64 package, matching development headers and SIMDe headers. Use a normal desktop account. Use the paths from your OBS package if it is installed outside the compiler's search path. For an installation providing libobs.pc, build from the repository root with:

```sh
cc -std=c11 -O2 -fPIC -shared -pthread -Wall -Wextra -Werror \
  $(pkg-config --cflags libobs) native/obs-preview/preview.c \
  $(pkg-config --libs libobs) -o next-desk-preview.so

plugin="${XDG_DATA_HOME:-$HOME/.local/share}/obs-studio/plugins/next-desk-preview"
mkdir -p "$plugin/data"
install -m 755 next-desk-preview.so "$plugin/next-desk-preview.so"
```

1. Enable OBS WebSocket with authentication and supply its loopback port and password to Next Desk as described in [OBS setup](../../docs/OBS.md). Keep the OBS WebSocket password out of the browser.
2. For one OBS instance and one Next Desk instance create a new private runtime directory. Start both from a shell that inherits the same directory. Set the WebSocket variables only for Next Desk.

```sh
export NEXT_DESK_OBS_PREVIEW_DIR="$(mktemp -d "${XDG_RUNTIME_DIR:?}/next-desk.XXXXXX")"
obs &
# After OBS is ready, start your configured Next Desk executable.
./target/release/next-desk
```

3. Open the saved OBS screen on the local owner browser. Press **Watch** above Program. No frames are requested on entry. Press **Stop** before changing video settings. An active raw callback can keep the OBS video subsystem active.
4. To disable completely, quit both applications and start them without the preview variable. The normal snapshot buttons still work. A crash can leave a stale socket. Use a fresh runtime directory. The module never replaces an existing path.

## Boundaries

- The directory is the explicit opt-in at both ends. Use an absolute path with private parents and mode 0700, owned by the account running OBS and Next Desk. The socket is mode 0600. Both sides check peer credentials. Applications running as the same OS user are within the trust boundary. The WebSocket port and socket directory must refer to the same OBS instance. There is no cryptographic instance binding.
- This is local-only, video-only, fixed 480×270 for 16:9 output. Other aspect ratios will be scaled to fit that raster. Preview (the staged bus) uses a separate manual still. There is no remote viewing grant for paired devices. There is no relay, recording, external service, WebRTC or audio playback.
- The module samples at most 10 times/s using an integer divisor of OBS output FPS. The native worker reads a version byte (1) for each demand and returns a little-endian u64 sample sequence followed by 518,400 RGBA bytes. It owns two fixed frame buffers. The render callback skips a sample if busy. Only the newest sample is retained. A missing request times out after 900 ms, then the callback is removed. The client lease expires after 800 ms idle.
- Rust checks local ownership, plugin state, the WebSocket session and collection epoch before and after async reads. One active lease and one outstanding frame are allowed. Each frame is a bounded PNG sent through the existing authenticated panel bridge. No pixels go through obs-websocket or onto the event bus. The browser releases each bitmap after drawing. Stopping, leaving the tab, a collection change or an error clears the view. Losing the browser expires demand. Restart requires a new click.
- This is a separate Linux build step. It is not included in the default executable and is untested under Flatpak, on Windows or macOS. Do not weaken socket permissions or the plugin sandbox to work around differences in packaging.
