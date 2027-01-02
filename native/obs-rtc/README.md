# Optional local WebRTC sender for Program

Experimental Linux x86-64 only. This is a **receive-only monitor of all Program pixels and mix 0**, including anything routed there. Use only a disposable OBS profile with synthetic sources, no physical devices, no live outputs and no desktop audio. Keep the volume low. Use a trusted, dedicated OS account. Processes under that account can access private sockets. Never expose the host through a proxy or enable LAN access.

## Test setup

1. Follow the separate optional OBS A/V module instructions. Use the same new absolute private directory (0700) for NEXT_DESK_OBS_AV_DIR on both processes. The module accepts one local consumer. Leave OBS WebSocket authentication on and keep its password out of URLs, arguments and client scripts.
2. The packaged next-desk-rtc executable belongs beside next-desk in a private, trusted directory. Do not make it group/world writable or link it from elsewhere. For a source build use a compiler, pkg-config and the GStreamer WebRTC, SDP, app, GLib and libnice development packages. From this directory run

       sh build.sh /absolute/path/to/next-desk-rtc
       /absolute/path/to/next-desk-rtc --check

   Tested with Debian 13, GStreamer 1.26.2 and libnice 0.1.22. Development packages include libgstreamer1.0-dev, libgstreamer-plugins-base1.0-dev, libgstreamer-plugins-bad1.0-dev and libnice-dev. Runtime needs compatible base, good, bad and gstreamer1.0-nice plugins including webrtcbin, DTLS/SRTP, VP8, Opus, RTP and clocksync. The check creates the required elements and exits zero when present. It does not negotiate media. Use only trusted plugin paths.
3. Start Next Desk on loopback with your disposable board, private OBS connection variables, NEXT_DESK_OBS_RTC=1 and optionally NEXT_DESK_OBS_AV_MODE=180p30 (default), 180p15, 360p15 or 360p30. Keep NEXT_DESK_OBS_RTC_MARKER unset outside measurement. No new HTTP service or browser compiler is needed.
4. Open **OBS Studio → Program** as the local owner in Chromium. WS is selected by default. Select **WebRTC**, then press **A/V**. Press again to stop. Switching modes requires stopping first. With no enabled helper, missing plugins or an unsupported browser the chooser stays hidden. Restart Next Desk after repairing a failed capability probe. After a negotiation error, select WS and press A/V to retry manually. With no A/V module, use stills.
5. Stop and exit both applications and unset the optional variables. Changing collection, losing the media or event channel, hiding the page and leaving the plugin stop playback. Reconnection never grants new playback.

## Boundaries

The existing owner ticket and session revision guard a same-origin signaling socket. The helper takes only a browser offer, a numeric mode and raw packets on private pipes. It configures libnice for 127.0.0.1 UDP only, with no STUN server, TURN or external signaling. It rejects incoming candidates. The sender verifies connectivity before the host opens the module. Each session has a fresh child. Losing authorization closes the pipes and terminates the child. This does not remove samples already buffered by a browser or audio device.

The sender uses VP8 and 48 kHz Opus on one timestamp origin, with a common scheduling margin of 45 ms. Input queues shed old data past two video frames and five audio blocks. One packet at a time crosses the host pipe with a 500 ms send deadline. The marker option encodes low timestamp bits for measurement in the bottom eight rows. Do not use it to judge visual quality.

## Licensing

sender.c and the separate av.c are GPL-2.0-or-later. The optional sender dynamically uses GStreamer (core LGPL-2.1-or-later, plugin terms vary), libnice (MPL 1.1 or LGPL 2.1), and system VP8/Opus plugins (libvpx and libopus use BSD-style licenses). No third-party media libraries or codecs are redistributed here. Check plugin licenses and local redistribution obligations before a release. The helper uses the GStreamer unstable WebRTC API. Rebuild and retest for other library versions.
