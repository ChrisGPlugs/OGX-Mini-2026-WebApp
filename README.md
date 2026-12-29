# OGX-Mini-2026-WebApp
WebApp for changing settings on your OGX-Mini, including the experimental NeoPixel status LED extension.

- [Open the ChrisGPlugs NeoPixel settings WebApp](https://chrisgplugs.github.io/OGX-Mini-2026-WebApp/)
- [Matching firmware and releases](https://github.com/ChrisGPlugs/OGX-Mini-2026/releases)
- [Upstream MegaCadeDev WebApp](https://github.com/MegaCadeDev/OGX-Mini-2026-WebApp) ([upstream website](https://megacadedev.github.io/OGX-Mini-2026-WebApp/))

## ChrisGPlugs RGB settings (development)

This fork adds a capability-gated Status LED Settings panel for the matching
[ChrisGPlugs firmware](https://github.com/ChrisGPlugs/OGX-Mini-2026/tree/ChrisGPlugs-NeoPixel-PicoW).
Connect by USB (hold Start + LB + RB for three seconds). Older firmware and
boards without RGB continue to use the existing settings page. The new panel
is hidden unless the adapter reports capability and a valid RGB settings record.

Pick a colour (or type #RRGGBB), preview temporarily, configure connected and
search brightness, and set heartbeat brightness/interval or turn the LED off.
Save explicitly and wait for confirmed read-back. Reload reads the adapter;
Load defaults only changes the form. Preview expires after two seconds.
Bluetooth configuration of RGB, per-mode colours and firmware updating for
the DynaMight hardware are not implemented here. Do not use the inherited
OGX-Mini Wireless updater to flash a DynaMight board.

Tests: `node --test tests/*.test.mjs` (Node.js 24). The contract JSON is copied
from the matching firmware. Keep the two files in sync when the protocol changes.
Both repositories compare their contract files in CI. Coordinate protocol changes
across the two branches and rerun failed checks after both copies are updated.

GitHub Actions runs the tests on pushes and pull requests to `ChrisGPlugs-NeoPixel-Settings`.
A successful push or manual workflow run on that branch deploys the static site via
GitHub Pages. Pull requests never publish.

Original WebApp by wiredopposite, 2026 fork by MegaCadeDev. RGB WebApp feature
inspiration and protocol/versioning approach from Felipearmat. Original MIT
license retained.

## Controller test and battery

The live Controller test panel shows the mapped D-pad, face/shoulder/system buttons, stick clicks and trigger presses. Each control stays marked as tested until Reset checks or a player change. Existing axis visualisers are unchanged. Controls unsupported by a particular controller may remain untested.

Use Refresh battery over USB to read the existing diagnostic report. Controllers that do not provide battery telemetry show Not reported; Bluetooth WebApp connections do not support this USB diagnostic query. No continuous diagnostics requests are made.

