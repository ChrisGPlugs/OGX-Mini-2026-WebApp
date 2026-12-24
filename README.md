# OGX-Mini-2026-WebApp
WebApp for changing settings on your OGX-Mini ([https://github.com/MegaCadeDev/OGX-Mini-2026](Repo here)).

Visit: ([https://megacadedev.github.io/OGX-Mini-2026-WebApp/](https://megacadedev.github.io/OGX-Mini-2026-WebApp/))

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

Tests: `node --test tests/rgbProtocol.test.mjs`. The contract JSON is copied
from the matching firmware. Keep the two files in sync when the protocol changes.

Original WebApp by wiredopposite, 2026 fork by MegaCadeDev. RGB WebApp feature
inspiration and protocol/versioning approach from Felipearmat. Original MIT
license retained.
