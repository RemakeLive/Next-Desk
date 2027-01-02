# Control Next Desk from a terminal

The desktop package includes `desk.mjs`. Run it with Node.js 24 or later beside a running Next Desk server. In a source checkout use `node scripts/desk.mjs` or `npm run --silent desk --` followed by a command. The tool uses the loopback API on port 5178 and never starts a server. To choose a different port set `NEXT_DESK_PORT` in the environment.

## Inspect the board

```sh
node desk.mjs status
node desk.mjs catalog
node desk.mjs search "myth & roid" song
node desk.mjs queue
node desk.mjs home
```

`status` lists pages, button IDs, actions and live values. `catalog` returns installed manifests and field schemas. `search` asks Sonora for matches without playing them. Omit the filter for all results or choose `song`, `album`, `artist` or `playlist`. `queue` reads playback and upcoming tracks. These commands require Sonora on the host.

`home` reads up to 24 sections of 24 items each from the active provider's cached Home screen. It requires a Sonora build with the `home` request on protocol 2. While Home loads or if the provider has no sections, the result is an empty array. Run the command again to refresh it. The panel requests Home only when you open that tab. Older players can still use search and the queue.

## Edit with an agent

1. Export a snapshot to a private working file. It may include links, button arguments and images.
2. Edit only the `board` object. Keep existing IDs, `revision`, `catalogVersion` and the icon map. The first page uses `board.pads`. The entries in `board.pages` have `kind` set to `page` or `folder`. A folder button points to the child ID through `value`.
3. Validate the proposed layout using the same rules as the editor. Review the diff and apply it once.

```sh
node desk.mjs export > board.json
node -e "const fs=require('node:fs'),s=JSON.parse(fs.readFileSync('board.json','utf8')); s.board.title='Studio'; fs.writeFileSync('draft.json',JSON.stringify(s,null,2))"
node desk.mjs apply draft.json --dry-run
node desk.mjs apply draft.json
node desk.mjs status
```

Use `apply -` to read JSON from standard input. An outdated revision or catalog fails with a nonzero exit. Export again and reapply the intended changes to the new snapshot. To undo, copy the old `board` into a fresh snapshot and validate it again.

## Trigger a saved button

```sh
node desk.mjs run counter
```

The starter counter increments immediately. Other saved controls may start playback, launch applications or send keystrokes. An agent should inspect the action and have authorization before invoking it. Browser navigation, plugin screens and clipboard operations require the UI.

Successful commands write JSON to stdout. Failures write JSON to stderr and return a nonzero exit code. A timeout on a control leaves its outcome uncertain. Inspect state before trying again.

## Control OBS

`obs inventory` lists the pinned operations and events, their access rules and what the connected OBS supports. Calls and batches use the same validators as the [OBS panel](OBS.md).

```sh
node desk.mjs obs inventory
node desk.mjs obs call GetSceneList
node desk.mjs obs call SetCurrentProgramScene '{"sceneName":"Studio"}'
node desk.mjs obs batch '[{"operation":"GetRecordStatus"},{"operation":"GetStreamStatus"}]'
node desk.mjs obs events 0
```

Pass `@file.json` or `-` to read arguments or a batch from disk or standard input. Use the returned cursor with `obs events` to poll incrementally. Each batch accepts up to 16 operations. Read-only batches continue after a rejected request. A batch containing a write stops at the first rejection and reports skipped operations. The CLI prints batch rows to stdout and exits nonzero if a row fails or is skipped. It prints OBS status codes when available and flags uncertain writes after a transport failure.
