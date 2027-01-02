# Optional Linux Program A/V monitor

This experimental module reads **the entire current Program image and mix 0**, including any live inputs routed there. Use a disposable profile containing only synthetic media, with all physical sources, global audio devices, recording and streaming off. Use headphones at low volume. A live mix can feed back into desktop audio. The packaged app works without this module. It is never installed or enabled automatically.

## Private test setup

1. Use a dedicated Linux x86-64 account and an isolated OBS Studio installation. Verify matching libobs headers and runtime, OBS 33.0.3 in the reference test, plus 16∶9 output and 48 kHz audio. The binary links to libobs.so.30. Build from av.c with the matching SDK if necessary.
2. With the disposable OBS instance closed, put next-desk-av.so and an empty data/ directory under its user plugin directory next-desk-av/. For the standard Linux layout that parent is ~/.local/share/obs-studio/plugins/. Do not replace an existing installation.
3. Create a fresh private directory for this session. Set the same absolute path in both the OBS and Next Desk process environments. Keep the path short for Unix sockets. Stop both applications before switching directories.

       export NEXT_DESK_OBS_AV_DIR="$(mktemp -d "${XDG_RUNTIME_DIR:?}/nd-av-XXXXXX")"
       chmod 700 "$NEXT_DESK_OBS_AV_DIR"

4. Launch only the disposable OBS instance with that environment. Use its authenticated local obs-websocket endpoint. Start Next Desk with the same directory, NEXT_DESK_OBS_PORT and NEXT_DESK_OBS_PASSWORD set privately, and a disposable board. Keep the default loopback bind. Never pass a password in a URL. No TURN, STUN, public endpoint or OBS output is required.
5. Open OBS Studio from the board. Wait for event delivery and click **A/V** under Program. Click again to stop. The button requires the local owner, the private socket, a ready OBS connection and browser support for Web Audio and raw DEFLATE. If it fails, verify the OBS audio rate, output aspect ratio, Unix permissions and browser. Stills remain available with normal owner access.
6. Stop playback, close both disposable applications and unset NEXT_DESK_OBS_AV_DIR. The module removes av.sock on unload. If an unclean exit left a socket, use a fresh directory for the next test.

Example build with the libobs development package and pkg-config on Linux

    cc -std=c11 -O2 -fPIC -shared -pthread av.c $(pkg-config --cflags --libs libobs) -o next-desk-av.so

## Trust and limits

The module adds an AF_UNIX socket only. The directory and socket must be owned by the process user with no group or other access. The module and host check peer UID. Processes running as that UID are trusted and can access the socket directly while the module is enabled. Browser access uses the Next Desk loopback owner policy and one-use channel tickets. Do not use a shared account, expose the host through a proxy or use this for remote playback.

On Next Desk, NEXT_DESK_OBS_AV_MODE selects 180p30 (default), 180p15, 360p30 or 360p15. These are ceilings. The native module divides the OBS frame rate by an integer and never upscales the test profile. Use the matching module. Older modules only accept the default credit and remain capped at 15 FPS. A single reader sends one byte of value 3, 4, 5 or 6 respectively for each packet. Callbacks attach on the first request and detach on disconnect, timeout or unload. No audio samples or images are written to disk by the module. It retains only the latest converted 320×180 or 640×360 RGBA frame and up to 16 blocks of 1024 mono float samples. Busy callbacks may skip data. The worker clears buffers on exit. Stalled input can take roughly a second to time out. The A/V transport is independent of the older silent preview module and its environment flag.

The browser schedules both tracks on one AudioContext timeline. The player uses a common scheduling margin of 48 ms at 30 FPS or 82 ms at 15 FPS with bounded adjustment for audio block arrival. Late audio is discarded. A five-frame video queue limits backlog and paints only the latest due picture. Each wire packet uses a mode byte, reversible vertical RGBA differences and raw DEFLATE. The host waits for credit after each delivery. TCP may stall both tracks under congestion. Real-time behavior, audio drift over long sessions, other OBS versions, hardware inputs, remote networks and physical mobile devices remain unverified. The synthetic fixture measured variable skew. See docs/OBS-REMOTE.md in the source tree for details.
