# OBS Studio controls

Enable the OBS WebSocket v5 server from **Tools → WebSocket Server Settings** in OBS. Set `NEXT_DESK_OBS_PORT` to the OBS port and `NEXT_DESK_OBS_PASSWORD` to the configured password before starting Next Desk. Next Desk connects to IPv4 loopback. The password stays in the host process. It is absent from boards, request arguments and client responses.

## Put the plugin on your board

1. Keep the bundled `plugins/obs` folder with its matching Next Desk executable. Check **Settings → Plugins** to enable it. The plugin ships with the application.
2. In **Edit board**, choose a page or create one. Choose **New folder → Screen → OBS Studio · Open controls**, set a label and color, then **Add screen → Save**. You can also search for `@obs "Open controls"` in **Add button**.
3. To reach that page from another key, add **Open folder or page** and select the destination. Use the page arrows to move between pages. Press the screen button to open OBS. **Back**, Escape or a swipe returns to the same page.

A configured host offers an OBS shortcut when there is no saved OBS screen. It does not change your layout or occupy a key. A paired phone needs a grant to open OBS. Removing a button does not revoke grants. Use the pairing dialog to change access.

## Operate OBS

Open the screen from the board. **Scenes** shows Program and Studio Preview, one-shot stills, the scene item editor and transitions. **Audio** shows input peaks and mixer controls. **Outputs** covers recording, streaming, replay, virtual camera and media playback. **Operations** groups the full protocol inventory, builds arguments from the schema, runs bounded batches and lists events. OBS versions vary. Unsupported entries remain visible with their status. The [CLI](CLI.md#control-obs) uses the same native authorization and session. Existing OBS buttons keep their action IDs and saved arguments.

See [remote coverage and limitations](OBS-REMOTE.md) for the tested OBS version, platform differences and how to rebuild the bundled components.

### Editing the canvas

Open **Scenes** and select **Edit canvas** on the owner machine. This may take a still. In Studio Mode edit Preview. Outside Studio Mode, changes affect Program immediately. Drag a source, resize from a corner, rotate with the upper round handle, or nudge with arrows. Hold Shift to stretch or nudge ten pixels and Alt to bypass snapping. Escape cancels the gesture. The selection and the source list stay linked. The monitor is a timed still unless the separate local Program monitor is active. The outline moves immediately and a new still follows an acknowledged edit.

The visual tool uses the OBS base canvas aspect ratio. It outlines visible items, including mirrored sources and the outer rectangle of a group. Select an item and choose **Transform** beside **Edit canvas** to enter position, rotation, crop in source pixels and signed scale. Existing bounded items expose the bounds width and height instead of scale. The outline follows the outer bounds, even when the content is letterboxed. Use OBS for editing individual group children, changing the bounds mode or adjusting its alignment. A zero scale, empty crop or missing dimensions prevents applying an edit. Integer rounding of native anchors can differ by a pixel. Locked sources can be selected. Use the operation form for other transforms. Dragging writes once on release. Arrow keys coalesce for 260 ms. The host still restricts transform writes to the owner. Before writing, the plugin rechecks the bus, Studio Mode, base dimensions, source identity, lock and transform. One undo and redo are available after matching readback. A new gesture replaces this history. A mismatched readback invalidates it. OBS has no atomic compare-and-set here. Avoid simultaneous edits from other controllers.

**Status and layouts** (panels icon beside Docks) shows the control channel, available operations, permitted events and still dimensions. These counts reflect the host inventory and current grants. They cannot prove that a particular event has arrived. Check **Operations** for individual restrictions. A separate Program monitor requires local setup. Studio Preview uses a named scene still and the meters report levels only.

Choose **Program** for a larger stage or **Audio Mixer** for a wider mixer. Changing presets stops any running monitor. **Previous layout** swaps back during the same session. The saved layout key includes the plugin, screen instance and display resolution when opened. Displays with the same resolution share this preference. Earlier per-instance layouts remain as a fallback.

**Docks** manages five singleton panels. Drag a header onto a highlighted edge to split a pane horizontally or vertically, or onto the center to group tabs. Drag a tab back onto an edge to separate it. A stage edge creates a split around the monitors. Use × to close a panel and check its name in Docks to reopen it. Closing the last tab removes the empty pane. Desktop separators accept dragging, arrow keys and double-click.

For touch or keyboard, open **Docks** and under **Move** choose a panel, destination and direction or **Group**. Choose OBS to place beside the monitor area. Below 1000 px, the workspace stacks the groups in reading order and uses the menu for movement. Wider layouts preserve minimum pane sizes and can scroll when heavily split. The previous order, visibility and main split preferences migrate automatically. An invalid saved tree falls back to defaults. **Reset layout** restores the defaults. Settings are local to each browser and screen key. No native Qt windows move.

### Using the surface

- **Scenes** stages Preview in Studio Mode. **Transition** takes it to Program. With Studio Mode off, choosing a scene changes Program directly. The selector below **Program** always changes Program.
- **Sources** follows Preview in Studio Mode and Program otherwise. Use its scene selector to inspect a different scene until the active bus changes. Select an item to inspect properties or filters. The eye and lock act immediately. The transform button opens the operation form.
- Choose **Snapshot** on either monitor to request one 640×360 still. The time on the image is the local receipt time. Select the image to enlarge the cached still and press Escape to close it. Zooming makes no extra OBS request. No audio is included.
- Select a channel name to open its input in **Audio**. The compact mixer reads mute and gain on up to six metered inputs per refresh. Use **Audio** for other channels. The compact fader covers −60 to 0 dB.
- **Controls** opens output requests for review. Check the command before choosing **Run**. A dash indicates unavailable status. The status bar shows OBS statistics on refresh, with an idle refresh approximately every ten seconds on the Scenes page.
- On the host, open **LAN → Pair phone**. A new invitation starts with all OBS permissions off. After changing the selection, generate a new code. An older code can still work until replaced, used or expired. Use **paired devices** to save changes for one phone or revoke its access.

## Inventory and access

The [complete machine-readable inventory](../server/obs/inventory.json) is generated from the [pinned upstream protocol](https://github.com/obsproject/obs-websocket/blob/920bef75e5f280ab8072e1b410ab75e7f4fd743d/docs/generated/protocol.json). It contains all 151 requests and 60 events. Of 149 active requests, 136 have validated dispatch and 13 are restricted. The two deprecated monitor-type requests are compatibility entries and are only dispatched when OBS advertises them. The host also lists every event, projects allowed payloads and discards arbitrary vendor and custom events.

| Access | Behavior |
| --- | --- |
| Owner | Local access to scoped controls and advanced settings, including source/filter editing, profile changes, named hotkeys, output controls and projector management. |
| Paired device | No OBS permissions by default. The owner can grant read/meter, scene, scene-item, audio, media, transition, record, stream, replay and virtual-camera permissions separately while pairing or editing the grant. Stream permission can start and stop a public broadcast configured in OBS. |
| Restricted for every client | Vendor passthrough, custom events, generic persistent or profile keys, stream-service settings and credentials, absolute recording and replay paths, arbitrary screenshot file destinations, and blocking protocol sleeps. Use OBS itself for these operations. |

The panel takes a capability and state snapshot, then opens a same-origin read-only WebSocket to the host with its event cursor. One-use upgrade tickets expire after five seconds and require an active panel, board revision and read grant. The host checks Host and Origin, keeps device credentials outside the sandbox and allows one unacknowledged delivery per reader. It closes stale sessions on revocation. There are at most 32 pending tickets and 32 active feeds. RPCs remain on the authenticated request path and are never replayed by the subscription. On loss the panel resynchronizes, uses the bounded HTTP fallback and retries the socket after five seconds. Discrete events wake readers. The latest meter sample replaces older samples. The host caps a fallback wait at 3 s, allows 32 outstanding waits, and retains 96 discrete events. CLI events still return immediately by default. The plugin applies common mixer and item changes locally and reconciles snapshots on gaps and reconnects. Owner panel pages check the board every four seconds and paired pages retain the two-second grant check. Permission changes refresh an open phone screen automatically. Disabling the plugin closes the OBS session and clears grants and pending invitations. Remove saved references before disabling.

The host validates each operation and arguments before dispatch. A queued operation whose grant has expired or been revoked is dropped. Revoking a grant also discards its pending responses. If a permission changes after a write or a batch containing a write starts sending, the host returns HTTP 403 with `uncertain: true` and withholds the result. Check OBS before retrying. Denials before dispatch and revoked reads carry no such warning. Next Desk reconnects on demand and never automatically replays writes. The existing LAN transport uses HTTP on a trusted private network. OBS credentials remain local regardless of the device grant.

A default paired phone can still read its board. OBS status and meters require the separate read grant. Stream-service settings are restricted even with that grant. A batch is validated in full before dispatch. Results distinguish `succeeded`, `failed` and `skipped`. A write batch halts on the first failure. Earlier successful operations stay applied.

The host pauses all OBS requests during a scene-collection change. The panel checks the host's cached status and refreshes OBS capabilities and state after completion. A lost WebSocket also invalidates the previous collection. The panel discards old snapshots, staged batches and item edits. It sends the observed `collectionEpoch` on calls and batches so the host can reject stale work even when OBS reuses a scene name and item ID. If the connection closes during the change, the host can identify again and listen for completion before sending requests. If it missed that completion event, restart Next Desk after confirming in OBS that the switch has finished.

Still images are owner-only, limited to PNG/JPEG/WebP at up to 960×540 and one request per 650 ms across the host. Payloads and event history are bounded, meter events are coalesced, and known secret fields and paths are removed from results. Source, filter and transition setting edits apply patches; manage credentials and full replacements inside OBS.

## Continuous preview

See [playback measurements](OBS-REMOTE.md#playback-measurements). The [optional Linux sender](../native/obs-rtc/README.md) now adds an experimental WebRTC choice under Program. WS stays selected by default. After failure, select WS and start manually.

For video **with sound**, the [experimental Linux A/V module](../native/obs-av/README.md) uses a separate owner-only binary WebSocket through Next Desk. It is disabled by default. **A/V** starts or stops the complete Program mix, including routed audio. Use only a synthetic profile in an isolated environment. Leaving the page, hiding the tab, losing either channel or changing the OBS session stops playback. Reconnecting does not start it. Preview remains a manual still.

For video **without sound**, Linux owners can opt in to the [local Program monitor](../native/obs-preview/README.md). It requires a separate OBS module and a private runtime directory on both processes. Open the **Scenes** screen and choose **Watch** on Program to start. Choose **Stop** to end it. The 480×270 silent monitor targets up to 10 FPS. It is unavailable to paired phones. The Preview bus and default installations keep manual snapshots. See the [measurements](OBS-REMOTE.md#measurement).

WebSocket v5 carries still images and level telemetry. A continuous synchronized preview requires another transport. The [synthetic browser example](../examples/obs-deck-synthetic.html) exercises WebRTC between peers in one tab. Open the file locally, opt in to the generated tone if wanted, and press **Start preview**. **Revoke preview** stops the generated tracks and clears the player. The example uses no OBS capture, physical device, relay or public service. It does not measure OBS capture-to-display latency or A/V skew.

## Verify

Run `npm run check`, `npm run build`, `cargo test --locked` and `npm run e2e`. The OBS browser test uses the real Next Desk server with a local synthetic WebSocket peer. To repeat the real Linux smoke check, use a disposable OBS profile and synthetic color sources, then exercise inventory, scene switching, events and still images through the CLI or panel. Leave streaming and recording inactive.
