import test from "node:test";
import assert from "node:assert/strict";
import { UIDiagnostics } from "../modules/uiDiagnostics.js";

test("controller battery refresh preserves build identity and controller names", async () => {
    const elements = new Map();
    const element = () => ({
        textContent: "", innerHTML: "", rows: [], disabled: false, events: {},
        classList: { toggle() {} },
        addEventListener(name, fn) { this.events[name] = fn; },
        insertRow() {
            const row = { cells: [], insertCell() { const cell = {}; this.cells.push(cell); return cell; } };
            this.rows.push(row); return row;
        }
    });
    globalThis.document = { getElementById(id) {
        if (!elements.has(id)) elements.set(id, element());
        return elements.get(id);
    }};
    const sha = "a".repeat(40);
    const report = {
        chip: "RP2040", board: "DYNAMIGHT_DVD_DONGLE", firmware: "v1.1.0-pre.1",
        git_commit: sha, build: "Release", uptime_ms: 1000, output_mode: "WEBAPP",
        esp32: { telemetry_available: true, firmware: "v1.1.0-pre.1", git_commit: sha },
        controllers: [
            { name: "ESP32 Bluetooth controller", vid: "045e", pid: "0b13", battery_pct: 76, link: "LE", connected_s: 1 },
            { name: "Other pad", vid: "1234", pid: "5678", link: "BR/EDR", connected_s: 1 },
        ],
    };
    UIDiagnostics.init(async () => report, () => ({}));
    UIDiagnostics.setAvailable(true);
    await UIDiagnostics.refresh();
    const $ = id => document.getElementById(id);
    assert.match($("adapterBuildDetails").textContent, /RP2040: v1\.1\.0-pre\.1.*commit aaaaaaa/);
    assert.match($("adapterBuildDetails").textContent, /ESP32: v1\.1\.0-pre\.1/);
    assert.match($("adapterBuildDetails").textContent, /Builds match/);
    assert.match($("controllerBatteryStatus").textContent, /Xbox Series Wireless Controller \(1914\).*76%.*Not reported/);
    assert.equal($("diagControllers").rows[0].cells.length, 9);
    assert.equal($("diagControllers").rows[0].cells[8].textContent, "76%");
    assert.equal($("diagControllers").rows[1].cells[8].textContent, "Not reported");
    assert.equal(typeof $("button-refreshBuild").events.click, "function");
    assert.equal(typeof $("button-refreshBattery").events.click, "function");
});
