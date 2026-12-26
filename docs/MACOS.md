# macOS 26 verification backlog

Pushes and pull requests verify Linux and Windows. Hosted Mac availability varies. Run native checks on demand when preparing a Mac package or changing platform-specific behavior.

- [ ] Apple silicon (arm64, `macos-26`) — pending native evidence.
- [ ] Intel (x86_64, `macos-26-intel`) — pending native evidence.

## Collect evidence

1. Open [CI → Run workflow](https://github.com/RemakeLive/Next-Desk/actions/workflows/ci.yml), choose the ref, then select `arm64`, `x86_64` or `both`. Run just the missing architecture if the other one already passed for that commit.
2. Record the SHA, runner, macOS version and run URL. Attach the `evidence-…` archive with the environment and available Playwright captures. Check the logs for the Rust, build and browser results. A queued or cancelled run leaves that architecture pending.
3. On a Mac with the matching CPU, unpack the native archive, launch `./next-desk` beside `plugins/` and open the local URL. Verify paging, nested folders, application launch and audio controls with a test app. Record permission prompts, observed behavior and a screenshot or short clip. Remove identifying information before sharing evidence.

If no hosted Mac is available, use a native checkout with Node 24 and stable Rust. Record `git rev-parse HEAD`, `sw_vers` and `uname -m`. Run `npm ci`, `npm run check`, `npm run package`, `cargo test --locked --release`, `npx playwright install --only-shell chromium` and `CI=true npm run e2e`. Save the output and complete the device checks above. Link each result beside its architecture when verified.
