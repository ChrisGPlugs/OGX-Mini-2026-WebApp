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

The live Controller test panel arranges the mapped D-pad in a cross, face buttons in a diamond, triggers and bumpers above each side, system buttons in the centre and both stick plots below. Trigger percentages and stick X/Y positions update from the same pad reports, with the original button-press threshold and 18-control observation count. Pressed controls are blue; observed controls stay green until Reset checks, a player change, adapter disconnect or a controller change detected by USB diagnostics. The last received input is shown (a quiet controller is not necessarily disconnected). Existing axis setting visualisers are unchanged.

Choose Generic mapped, Xbox, PlayStation or Nintendo labels, or Auto to use a recognized controller from the last USB diagnostics report. Use Refresh battery or firmware info after switching controllers to update automatic labels; unknown/ambiguous controllers use the generic layout. Layout labels are a positional guide to mapped input, not raw hardware button identities; custom mappings can differ. Controls unsupported by a controller may remain unobserved. Additional physical buttons beyond the mapped Misc bit are not exposed by the existing report format.

Use Refresh battery over USB to read the existing diagnostic report. Controllers that do not provide battery telemetry show Not reported; Bluetooth WebApp connections do not support this USB diagnostic query. No continuous diagnostics requests are made.


### Rumble test

With the WebApp connected by USB and diagnostics confirming a single-player adapter and one connected controller, select left/strong and right/weak motor strengths and a 0.5–2 second duration. Test either motor or both, or press Stop. The first deliberate test checks the inherited SET_GP_OUT (0x81) acknowledgement using a zero-strength command; no motors are activated during that check. The firmware limits the pulse independently of the browser. An acknowledgement confirms command acceptance, not motor operation; verify the vibration physically. Controllers may combine, map differently or lack motors. Older unsupported firmware times out without acknowledgement. Bluetooth settings transport and multi-player adapters are not supported by this tester. No persistent settings are written.

## Settings tabs

Once connected, the WebApp has four tabs:

- **Adapter**: output controller type, installed firmware details and NeoPixel settings (where supported).
- **Profile**: profile selection, reload/defaults, analogue tuning and button mapping.
- **Testing**: live controller input, observation checks, battery information and bounded rumble tests.
- **Diagnostics**: USB report statistics, previous session and JSON report export.

The header shows the adapter connection, firmware and controller identity from the last available USB diagnostics report. Refresh firmware information, battery or diagnostics to update it; a tab switch does not send a request, disconnect the adapter or discard settings. The selected gamepad, Save profile & mode and Disconnect controls remain available on every tab. LED settings still have their own explicit save action. Bluetooth WebApp connections retain profile and input testing but do not provide USB-only diagnostic, battery or rumble features.
