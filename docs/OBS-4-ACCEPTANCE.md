# Local controls follow-up · [Next-Desk #4](https://github.com/RemakeLive/Next-Desk/issues/4)

Base [3e31317](https://github.com/RemakeLive/Next-Desk/commit/3e31317337781135ab63b85790aa62bed76aef27). Keep the issue open. A check means the stated local scope was exercised. The [existing playback results](OBS-REMOTE.md#playback-measurements) and [synthetic fixture](OBS-MONITOR-FIXTURE.md) are historical evidence from separate trials.

| Status | Item | Evidence and remaining work |
| --- | --- | --- |
| [ ] | P0 · Linux package with stock OBS | Built the release host and tested it against the synthetic v5 peer. A fresh stock OBS run with the optional module is pending. |
| [ ] | P0 · Independent review and hosted checks | Check Actions and reviews on the exact PR revision. Local tests include revocation, epoch loss, disconnect, stale replies and a failed synthetic producer. Actual RTC helper startup failure needs independent testing. |
| [x] | P0 · Local no-module fallback | Fresh temporary board, plugin shortcut, scene control, canvas and stills via packaged host without media environment variables. Existing board and shortcut tests remain in the suite. |
| [ ] | P1 · Sustained playback | Two 90 s reference trials do not establish repeated 30-minute stability at both resolutions. Keep WS default and RTC experimental. |
| [x] | P1 · Discoverability | Status and layouts, explicit Stop, separate still and meter labels, actionable module failure, keyboard and narrow Chromium viewports. |
| [ ] | P1 · Visual editing | Tested group container, crop, mirror, rotation, bounds, non-16∶9 canvas, undo/redo and ignored writes with fixtures. Native OBS UI round trips and child editing are outstanding. |
| [x] | P1 · Dock management | Program and mixer presets, keyboard resize, tab restoration, legacy fallback, reset and resolution-specific browser storage. Equal-resolution displays share preferences. |
| [ ] | P1 · Inventory and event delivery | Reproduced pinned inventory, checked event projection, grant changes and socket fallback. Fresh control latency under real playback remains unmeasured. |
| [ ] | P1 · Physical platforms | Windows and macOS interactive acceptance and physical phone testing remain open. |
| [ ] | P2 · Placement and transport | [#8067](https://github.com/obs-rust/obs-studio/issues/8067#issuecomment-8098010880) and [#8463](https://github.com/obs-rust/obs-studio/pull/8463#pullrequestreview-6590484031) require separate implementation approval. |
| [ ] | P2 · Additional media | Live Preview, isolated sources, other audio mixes and ingest each require their own consent and design decision. No added endpoint. |
| [ ] | P2 · Markdown CI | Separate upstream investigation under [#2079](https://github.com/obs-rust/obs-studio/issues/2079) and [#7170](https://github.com/obs-rust/obs-studio/issues/7170). No CI policy change here. |

## Reproduce in a clean disposable checkout

Use Node 24, stable Rust and Playwright Chromium. Keep all OBS and Next Desk media variables unset. The test suite uses synthetic inputs and creates temporary plugin and board state.

```sh
npm ci --no-audit --no-fund
npm run check
npm run package
cargo fmt --all --check
cargo test --release --locked
npx playwright install --only-shell chromium
CI=true npm run e2e
```

To check the inventory separately, run `node scripts/generate-obs-inventory.mjs /path/to/protocol.json` on the [pinned file](https://github.com/obsproject/obs-websocket/blob/920bef75e5f280ab8072e1b410ab75e7f4fd743d/docs/generated/protocol.json), then `git diff --exit-code -- server/obs/inventory.json`. Unknown advertised RPCs do not enter the UI or allowlist. Unknown events receive no projection. Missing requests stay unavailable. Permission to see a category does not imply the peer sends its events. The host bounds discrete events at 96, coalesces meters at 100 ms and the panel displays the latest 15 discrete changes. Cursor gaps, collection changes and grant changes require fresh state.

The geometry checks use two synthetic reference boxes from [OBS scene math](https://github.com/obs-rust/obs-studio/blob/5dc379b264867d70d1b09bd731ce07bc912501a2/libobs/obs-scene-item-transform-update.c.h#L143-L156). A top-left anchored 1280 × 720 source with 80 px right crop and scale (−0.5, 0.5) at (700, 100) spans x = 100…700 and y = 100…460. A 420 × 240 bounds rectangle rotated 15° at (180, 80) ends at (523.572, 420.526). The C matrix functions were checked offline. Neither fixture is a live OBS rendering test.

## Rollback

Keep a backup of the board and the previous matching executable and bundled plugins. Stop playback and exit the disposable host. Restore the complete previous package together, leaving the board in place. Earlier layout keys are retained. For optional module installation see the [A/V guide](../native/obs-av/README.md) and [video-only guide](../native/obs-preview/README.md). With the disposable OBS instance closed, move only the module directory installed for that test outside its plugin search path. Unset NEXT_DESK_OBS_AV_DIR, NEXT_DESK_OBS_AV_MODE, NEXT_DESK_OBS_RTC and NEXT_DESK_OBS_PREVIEW_DIR. Restart the disposable host without these options and verify that stills and ordinary controls work and no monitor starts.
