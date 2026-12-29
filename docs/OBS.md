# OBS Studio controls

Enable the OBS WebSocket v5 server from **Tools → WebSocket Server Settings** in OBS. Set `NEXT_DESK_OBS_PORT` to the OBS port and `NEXT_DESK_OBS_PASSWORD` to the configured password before starting Next Desk. Next Desk connects to IPv4 loopback. The password stays in the host process. It is absent from boards, request arguments and client responses.

## Put the plugin on your board

1. Keep the bundled `plugins/obs` folder with its matching Next Desk executable. Check **Settings → Plugins** to enable it. The plugin ships with the application.
2. In **Edit board**, choose a page or create one. Choose **New folder → Screen → OBS Studio · Open controls**, set a label and color, then **Add screen → Save**. You can also search for `@obs "Open controls"` in **Add button**.
3. To reach that page from another key, add **Open folder or page** and select the destination. Use the page arrows to move between pages. Press the screen button to open OBS. **Back**, Escape or a swipe returns to the same page.

A configured host offers an OBS shortcut when there is no saved OBS screen. It does not change your layout or occupy a key. A paired phone needs a grant to open OBS. Removing a button does not revoke grants. Use the pairing dialog to change access.

## Operate OBS

Open the screen from the board. **Scenes** shows Program and Studio Preview, one-shot stills, the scene item editor and transitions. **Audio** shows input peaks and mixer controls. **Outputs** covers recording, streaming, replay, virtual camera and media playback. **Operations** groups the full protocol inventory, builds arguments from the schema, runs bounded batches and lists events. OBS versions vary. Unsupported entries remain visible with their status. The [CLI](CLI.md#control-obs) uses the same native authorization and session. Existing OBS buttons keep their action IDs and saved arguments.

### Using the surface

- Select a scene below **Program** to change the live output. Use **Preview** with Studio Mode enabled to stage a different scene. **Run transition** takes that selection to Program. The source editor has a separate scene selector.
- Choose **Snapshot** on either monitor to request one 640×360 still. The time on the image is the local receipt time. Select the image to enlarge the cached still and press Escape to close it. Zooming makes no extra OBS request. No audio is included.
- Select a meter to open its input in **Audio**. A dash in the output summary means the state is unknown. Start actions open the operation form for review before you run them.
- On the host, open **LAN → Pair phone**. A new invitation starts with all OBS permissions off. After changing the selection, generate a new code. An older code can still work until replaced, used or expired. Use **paired devices** to save changes for one phone or revoke its access.

## Inventory and access

The [complete machine-readable inventory](../server/obs/inventory.json) is generated from the [pinned upstream protocol](https://github.com/obsproject/obs-websocket/blob/920bef75e5f280ab8072e1b410ab75e7f4fd743d/docs/generated/protocol.json). It contains all 151 requests and 60 events. Of 149 active requests, 136 have validated dispatch and 13 are restricted. The two deprecated monitor-type requests are compatibility entries and are only dispatched when OBS advertises them. The host also lists every event, projects allowed payloads and discards arbitrary vendor and custom events.

| Access | Behavior |
| --- | --- |
| Owner | Local access to scoped controls and advanced settings, including source/filter editing, profile changes, named hotkeys, output controls and projector management. |
| Paired device | No OBS permissions by default. The owner can grant read/meter, scene, scene-item, audio, media, transition, record, stream, replay and virtual-camera permissions separately while pairing or editing the grant. Stream permission can start and stop a public broadcast configured in OBS. |
| Restricted for every client | Vendor passthrough, custom events, generic persistent or profile keys, stream-service settings and credentials, absolute recording and replay paths, arbitrary screenshot file destinations, and blocking protocol sleeps. Use OBS itself for these operations. |

Permission changes refresh an open phone screen automatically. Disabling the plugin closes the OBS session and clears grants and pending invitations. Remove saved references before disabling.

The host validates each operation and arguments before dispatch. A queued operation whose grant has expired or been revoked is dropped. Revoking a grant also discards its pending responses. If a permission changes after a write or a batch containing a write starts sending, the host returns HTTP 403 with `uncertain: true` and withholds the result. Check OBS before retrying. Denials before dispatch and revoked reads carry no such warning. Next Desk reconnects on demand and never automatically replays writes. The existing LAN transport uses HTTP on a trusted private network. OBS credentials remain local regardless of the device grant.

A default paired phone can still read its board. OBS status and meters require the separate read grant. Stream-service settings are restricted even with that grant. A batch is validated in full before dispatch. Results distinguish `succeeded`, `failed` and `skipped`. A write batch halts on the first failure. Earlier successful operations stay applied.

The host pauses all OBS requests during a scene-collection change. The panel checks the host's cached status and refreshes OBS capabilities and state after completion. A lost WebSocket also invalidates the previous collection. The panel discards old snapshots, staged batches and item edits. It sends the observed `collectionEpoch` on calls and batches so the host can reject stale work even when OBS reuses a scene name and item ID. If the connection closes during the change, the host can identify again and listen for completion before sending requests. If it missed that completion event, restart Next Desk after confirming in OBS that the switch has finished.

Still images are owner-only, limited to PNG/JPEG/WebP at up to 960×540 and one request per 650 ms across the host. Payloads and event history are bounded, meter events are coalesced, and known secret fields and paths are removed from results. Source, filter and transition setting edits apply patches; manage credentials and full replacements inside OBS.

## Continuous preview

WebSocket v5 carries still images and level telemetry. A continuous synchronized preview requires another transport. The [synthetic browser example](../examples/obs-deck-synthetic.html) exercises WebRTC between peers in one tab. Open the file locally, opt in to the generated tone if wanted, and press **Start preview**. **Revoke preview** stops the generated tracks and clears the player. The example uses no OBS capture, physical device, relay or public service. It does not measure OBS capture-to-display latency or A/V skew.

## Verify

Run `npm run check`, `npm run build`, `cargo test --locked` and `npm run e2e`. The OBS browser test uses the real Next Desk server with a local synthetic WebSocket peer. To repeat the real Linux smoke check, use a disposable OBS profile and synthetic color sources, then exercise inventory, scene switching, events and still images through the CLI or panel. Leave streaming and recording inactive.
