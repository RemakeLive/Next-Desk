# OBS remote workspace

The OBS plugin renders an OBS-style arrangement of docks with draggable tabs and resizable splits. Next Desk owns the page, permissions and navigation. The host owns the authenticated obs-websocket session. The parent page opens separate same-origin subscriptions to Next Desk. The screen runs in the existing restricted plugin frame. The optional Linux Program monitor uses a separate private local media channel. The preview actions require local ownership, a matching OBS session and explicit host configuration. They add no paired-device permission or OBS RPC. The browser sends requests through the same authorized plugin bridge as before.

## Studio workspace

[Edit canvas and Docks](OBS.md#editing-the-canvas) are local UI features driven by existing scene and video-setting requests. The optional monitor uses local libobs callbacks. No upstream endpoint is required.

## Program video with sound

The [optional A/V module](../native/obs-av/README.md) reuses the supported libobs raw callbacks with no changes to OBS. A one-use owner ticket opens a second, read-only WebSocket on the existing host. The parent forwards bounded binary messages over a MessagePort to the restricted frame, which inflates RGBA and mono PCM, draws on Canvas and schedules sound with Web Audio. Only the **A/V** button starts the module. Paired sessions can subscribe to authorized event updates but never to media.

The default binary WS path requires no extra media service. A five-frame queue drops superseded pictures. If capture runs ahead of the local audio clock the player repositions both tracks and skips overlapping sound. This prevents queued frames from expiring before display. A separate [optional Linux sender](../native/obs-rtc/README.md) offers experimental WebRTC over loopback with no external signaling, STUN server or TURN relay. If it fails, select WS and start again. Neither path resumes automatically.

**Only use a synthetic, disposable profile.** The module exposes the entire Program composite and mix 0 to a trusted local account. Disable physical inputs and desktop audio. Keep the host on loopback and the Unix socket directory private. Both paths require the owner, a current session and another explicit start after loss of authorization, control or media. The silent monitor and stills are separate. Studio Preview remains a still.

### Playback measurements

See the [synthetic fixture and per-sample results](OBS-MONITOR-FIXTURE.md).

Stock OBS 33.0.3 on a four-vCPU Linux VM, software rendering, Chromium, 640×360 30 FPS moving test clock with a simultaneous 200 ms white flash and 660 Hz tone once per second. Two separate 90 s runs sampled 320×180 30 FPS Program with one GetStats per second. Negative skew means video led browser audio. Timing estimates libobs PTS to canvas draw. Flash and analyser edges were sampled at animation-frame granularity. These measurements exclude physical device delay and network headers.

| Path | FPS | First draw | Age p50 / p95 | Signed skew p50 / absolute p95 | Payload | Control p95 |
|---|---:|---:|---:|---:|---:|---:|
| WS | 29.91 | 219 ms | 131 / 163 ms | −33 / 34 ms | 7.66 Mbit/s | 11.7 ms |
| WebRTC | 29.81 | 535 ms | 110 / 114 ms | −84 / 117 ms | 0.44 Mbit/s | 14.9 ms |

WebRTC median skew worsened from −66 to −100 ms between the first and last 30 seconds. It remains experimental. All 180 control queries completed. Separate five-minute runs after 30 seconds of warmup sampled peak Chromium process-tree RSS of 449 MiB idle, 574 MiB on WS and 757 MiB on WebRTC. RSS may count shared pages twice. This is not a long-term memory guarantee.

Ten explicit starts per transport covered manual Stop, media loss and control loss. After each control reconnection and three seconds of settling, the player and audio context were gone and only the control socket remained. RTC peers and tracks closed, the helper exited and native logs showed ten callback attachments and ten removals for each transport. No LAN, physical devices or external streams were used.

## Local motion preview

Choose **Watch** on Program after installing the [optional Linux module](../native/obs-preview/README.md). **Stop** clears the canvas. Preview remains a manual still. The module can be omitted without disabling existing controls. Drag either desktop separator, use its arrow keys or double-click to reset. Mobile uses stacked docks.

### Why the control protocol stays unchanged

- The [official protocol](https://github.com/obsproject/obs-websocket/blob/920bef75e5f280ab8072e1b410ab75e7f4fd743d/docs/generated/protocol.json) lists 151 requests. The [fork's submodule](https://github.com/obs-rust/obs-websocket/blob/c2366e8d2c212be569a4fce6687d8a3fb7c6be70/docs/generated/protocol.json) lists 147. Both list 60 events. Neither defines a browser playback stream. GetCurrentPreviewScene identifies the staged scene. InputVolumeMeters is telemetry.
- The fork [exports the existing raw-video callbacks](https://github.com/obs-rust/obs-studio/blob/eebbd338ac3481ecdd5850f53688b24e86959bdb/libobs/obs.h#L926-L930). Its [WHIP output](https://github.com/obs-rust/obs-studio/blob/eebbd338ac3481ecdd5850f53688b24e86959bdb/plugins/obs-webrtc/whip-output.cpp.hpp) publishes to an ingest service. No WHEP playback endpoint was found. This implementation starts neither streaming nor a virtual camera.
- A remote, synchronized audio/video product has different authentication, encoding and transport requirements. [Design discussion #8067](https://github.com/obs-rust/obs-studio/issues/8067) is relevant there. The local proof requires no upstream protocol change. The [compatibility directive](https://github.com/obs-rust/obs-studio/blob/eebbd338ac3481ecdd5850f53688b24e86959bdb/AGENTS.md) preserves the existing WebSocket plugin. The fork was inspected, not run.

### Measurement

On a four-vCPU Linux VM, official OBS 33.0.3 rendered a synthetic timecoded graphic in software at 30 FPS. A headless Chromium owner opened a saved screen in the packaged host. Instrumentation read back the 32-bit millisecond marker immediately after drawing the bitmap. This measures source-to-canvas age on the same VM, excluding display scanout and remote networking. A 40.08 s run delivered 396 distinct images (9.88 FPS), four skipped sample numbers, 136 ms to first draw and median / p95 age 153 / 213 ms. One outstanding request was denied at Stop. All 40 concurrent GetStats reads succeeded (11.9 ms p95). There were zero GetSourceScreenshot calls in this window.

The previous separate JPEG 640×360 snapshot run delivered 1.45 FPS, 65 / 75 ms median / p95 age and 0.427 Mbit/s of response bodies. The new 480×270 PNG path used 4.15 Mbit/s of response bodies. It updates more often and each image took longer to arrive. The windows, encoding and resolutions differ. Neither is a remote benchmark.

OBS process-tree CPU rose from 59.3% idle to 99.6% active, Next Desk from 0.6% to 1.6%, and Chromium from 4.3% to 15.0%, as percentages of one logical core. End-of-window summed RSS was 1362 / 12 / 489 MiB respectively. Shared pages may be counted more than once. These short samples are specific to this synthetic scene and software rendering.

## Observed compatibility

The disposable Linux fixture ran OBS Studio 33.0.3 with obs-websocket 5.7.6. Compare [the pinned protocol](https://github.com/obsproject/obs-websocket/blob/920bef75e5f280ab8072e1b410ab75e7f4fd743d/docs/generated/protocol.json) to the running server using `node desk.mjs obs call GetVersion` and `node desk.mjs obs inventory` from the packaged directory. Compare names, not just counts.

| Measurement | Count | Meaning |
| --- | ---: | --- |
| Pinned requests | 151 | 149 active and 2 deprecated |
| Server requests | 151 | 147 names in common |
| Host policy restrictions | 13 | Restricted for every client, including the owner |
| Available to owner | 134 | 132 active plus two older monitor-type adapters, subject to configuration and OBS state |
| Pinned events | 60 | 58 allowed by owner policy, with CustomEvent and VendorEvent filtered. GetVersion does not advertise an event list. |

OBS did not advertise GetInputAudioMonitorEnabled, SetInputAudioMonitorEnabled, GetSceneItemBlendMethod or SetSceneItemBlendMethod. It advertised GetSourcePrivateSettings, SetSourcePrivateSettings, GetSceneItemPrivateSettings and SetSceneItemPrivateSettings outside the pinned schema. The plugin does not forward unknown requests.

## What transfers to the web

| Workflow | Remote capability | Remaining boundary |
| --- | --- | --- |
| Switch scenes | Preview, Program, Studio Mode, transition, duration and T-bar | No native dock layout sync or quick-transition palette. A multi-command preset would not be atomic. |
| Edit sources | Enable, lock, inspect inputs and filters, drag, scale, rotate, snap and undo one confirmed edit | The visual tool supports signed scale, cropping, outer group and bounds rectangles and one confirmed redo. Edit group children and bounds mode in OBS. No native undo stack or arbitrary third-party property widgets. Parameters vary by source and filter. |
| Mix | Meter events, mute, volume and monitoring controls | The meter represents peak level. WebSocket provides no playable audio track. Monitoring changes audio routing on the OBS machine. |
| Inspect pictures | GetSourceScreenshot returns an owner-only still. Zoom uses the same cached image. | Stills have no continuous video clock or synchronized audio. A receipt time cannot establish frame age. Host size and rate limits are Next Desk policy. |
| Control outputs | Review start/stop operations, inspect status and use the advanced catalog | Encoders, devices, services, replay and virtual camera require host configuration. Success depends on the installation. |
| Advanced operations | Typed operation catalog, CLI, history and batches of up to 16 | Native dialogs and projectors remain on the OBS machine. The host excludes credentials, arbitrary paths, opaque third-party storage, untyped payloads and blocking sleeps. A stopped batch does not roll back successful edits. |

### Acceptance scope

The real panel opened from a saved board in Chromium on Linux. Synthetic fixtures supplied a moving graphic, color source and tone. Both snapshots were visible. Preview changed independently of Program. Fade duration went from 310 to 350 ms and back. Two transitions restored the original buses. Visibility, lock, mute and gain edits were read back through the CLI and restored. The source filter list returned. The recording button opened review without dispatch. Neither streaming nor recording was started. Browser checks covered widths 320, 390, 768, 1024, 1280 and 1440 px. A narrow viewport is a layout test, not a physical phone test. Permission changes and restart races used synthetic peers. No real hardware, public stream, Windows or macOS session was tested.

### Local package

The private Vue component repository is `obs-studio-ui`, revision `2346097f6da98dc0c2f5a348a4220510b44aae15`. Its built archive is in `vendor/`, pinned by the npm lockfile. A separate clone is unnecessary to build Next Desk. To replace the package from the library repository, use Node 24, run `npm ci`, `npm run build`, `npm run check`, `npm test` and `npm pack --ignore-scripts`. Copy the archive into Next Desk's vendor directory and install the local archive with npm to update its integrity. Vize builds the components and the existing WindRust pass processes panel utilities. Rust serves the packaged assets. The library adds no browser compiler or server.

In Next Desk run `npm ci`, `npm run check`, `npm run package`, `cargo test --release --locked` and `CI=1 npm run e2e`. Keep the compiled executable and its matching plugins together. See [setup and pairing](OBS.md).
