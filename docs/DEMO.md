# Record the demo with Playwright

[Watch the video](demo/next-desk.mp4) · [Automation script](../scripts/demo.mjs) · [Presentation layout](../scripts/demo.html)

The seven-scene walkthrough has Spanish captions. Playwright drives Chromium, records the production interface and takes screenshots for the Spanish guide. FFmpeg converts the WebM recording into a silent 1440 × 900 H.264 MP4. Duration varies by machine.

## First recording

Install the [build tools](DEVELOPMENT.md) and FFmpeg with `libx264` support. Run these commands from the repository root.

```sh
npm ci
npx playwright install chromium
ffmpeg -version
npm run demo
```

On Linux, `npx playwright install --with-deps chromium` can install missing browser libraries. It may require administrator privileges. The recording command builds the production app, starts Rust on an available local port and closes the process when finished. You can leave your usual board running.

If the app is already built and you changed only the script or captions, run `node scripts/demo.mjs`. After changing Vue, Rust or styles, run `npm run demo` again.

## Scenes

| Scene | Interaction | Guide screenshot |
| --- | --- | --- |
| 1. Your board | Open the Media folder. | [Board](demo/board.png) and [folder](demo/media.png) |
| 2. Per-app audio | Raise one output by five points and mute another. | [Mixer](demo/mixer.png) |
| 3. Mobile search | Open Plugins, select OBS Studio and type “grabacion”. | [Plugins](demo/plugins.png) and [search](demo/search.png) |
| 4. Save favorites | Star an action, open it from Favorites and discard the draft. | Video only |
| 5. Choose a language | Switch to Japanese, French and Spanish without reloading. | [Settings](demo/settings.png) |
| 6. Customize the theme | Select Indigo in the temporary browser. | [Theme](demo/theme.png) |
| 7. Organize pages | Change pages and expand the layout controls. | [Editor](demo/editor.png) |

The script uses a temporary board, a fresh Chromium profile and simulated audio sessions. It intercepts mixer commands, allows local queries needed by the interface and blocks other APIs and external traffic. It avoids connecting to OBS or exposing personal applications and pairing codes.

## Adapt the walkthrough

- Edit the text in each `chapter` call. Its last argument switches between the 820 × 600 desktop board and a phone-sized 356 × 768 Chromium viewport.
- Locate controls by role and accessible name. The `click` helper moves the pointer, clicks and leaves time to see the change. Use the `panel` locator for the second iframe to interact inside a plugin.
- Call `shot` after verifying the target state. Add any new filename to the list copied to `docs/demo/`. If the scene count changes, update both the progress maximum and the caption total.
- Conversion replaces the screenshots and MP4. Review `git status --short docs/demo` before publishing.

Export filters out white startup frames and gray flashes from Chromium screenshots. If you change the presentation from dark to light, adjust the `blackframe` filter and `metadata` threshold in the FFmpeg step.

## Verify the result

Open the [MP4](demo/next-desk.mp4). Check text readability, pointer movement at each click and the final scene. Inspect the format and duration with this command.

```sh
ffprobe -v error -show_entries stream=codec_name,width,height:format=duration,size docs/demo/next-desk.mp4
```

If Chromium is missing, reinstall it with the project’s Playwright version. For `Unknown encoder 'libx264'`, choose an FFmpeg build that includes that encoder. If a control was renamed, check the last scene title in the log and update its locator. After building, run `npm run e2e -- -g "mobile editor"` to check the layout.
