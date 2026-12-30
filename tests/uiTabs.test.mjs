import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { UITabs } from "../modules/uiTabs.js";

const names = ["adapter", "profile", "testing", "diagnostics"];
test("tab navigation preserves mounted state, uses accessible selection and resets session summary", () => {
    const elements = new Map();
    globalThis.document = { getElementById(id) {
        if (!elements.has(id)) elements.set(id, {
            events: {}, attributes: {}, hidden: false, textContent: "",
            addEventListener(event, fn) { this.events[event] = fn; },
            setAttribute(name, value) { this.attributes[name] = value; },
            focus() { this.focused = true; },
        });
        return elements.get(id);
    }};
    const $ = id => document.getElementById(id);
    const verifySelection = active => {
        for (const name of names) {
            assert.equal($("panel-" + name).hidden, name !== active);
            assert.equal($("tab-" + name).attributes["aria-selected"], String(name === active));
            assert.equal($("tab-" + name).tabIndex, name === active ? 0 : -1);
        }
    };
    UITabs.init();
    UITabs.setConnected(true, "USB");
    verifySelection("adapter");
    assert.equal($("sessionConnection").textContent, "Connected via USB");
    assert.equal($("diagnosticsUnavailable").hidden, true);
    const rgb = $("rgbColour"), mode = $("dropdown-deviceMode"), profile = $("dropdown-profileId");
    rgb.value = "#abc123"; mode.value = "3"; profile.value = "2";
    $("tab-profile").events.click();
    verifySelection("profile");
    $("tab-profile").events.keydown({ key: "ArrowRight", preventDefault() {} });
    verifySelection("testing");
    assert.equal($("tab-testing").focused, true);
    $("tab-testing").events.keydown({ key: "End", preventDefault() {} });
    verifySelection("diagnostics");
    $("tab-diagnostics").events.keydown({ key: "ArrowRight", preventDefault() {} });
    verifySelection("adapter");
    assert.equal($("rgbColour"), rgb);
    assert.equal(rgb.value, "#abc123");
    assert.equal(mode.value, "3");
    assert.equal(profile.value, "2");
    UITabs.showReport({ board: "PI_PICOW", firmware: "v1.1.0-pre.1", git_commit: "abcdef0123456" }, ["Xbox 1914"]);
    assert.equal($("sessionBoard").textContent, "PI_PICOW");
    assert.equal($("sessionFirmware").textContent, "v1.1.0-pre.1 · abcdef0");
    assert.equal($("sessionController").textContent, "Last diagnostics: Xbox 1914");
    UITabs.showReport(null);
    assert.match($("sessionFirmware").textContent, /unavailable/);
    UITabs.select("testing");
    UITabs.setConnected(false);
    UITabs.showReport({ board: "STALE" }, ["Stale"]);
    assert.equal($("sessionBoard").textContent, "Adapter");
    UITabs.setConnected(true, "Bluetooth");
    verifySelection("adapter");
    assert.equal($("sessionConnection").textContent, "Connected via Bluetooth");
    assert.equal($("diagnosticsUnavailable").hidden, false);
    assert.match($("sessionController").textContent, /requires USB/);
});

test("HTML contains one set of controls in four tab panels with shared connection actions", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
    assert.equal(new Set(ids).size, ids.length);
    for (const name of names) {
        assert.ok(html.includes(`id="tab-${name}" role="tab" aria-controls="panel-${name}"`));
        assert.ok(html.includes(`id="panel-${name}" role="tabpanel" aria-labelledby="tab-${name}"`));
    }
    const start = html.indexOf('id="panel-adapter"');
    const profile = html.indexOf('id="panel-profile"');
    const testing = html.indexOf('id="panel-testing"');
    const diagnostics = html.indexOf('id="panel-diagnostics"');
    const check = (from, to, controls) => {
        for (const id of controls) {
            const position = html.indexOf(`id="${id}"`);
            assert.ok(position >= from && position < to, id);
        }
    };
    check(0, start, ["dropdown-playerIdx", "button-disconnect", "button-saveProfile", "sessionBoard"]);
    check(start, profile, ["dropdown-deviceMode", "adapterBuildInfo", "rgbPanel", "rgbSave"]);
    check(profile, testing, ["dropdown-profileId", "axisSettingsPanel", "digitalButtonsPanel", "analogButtonsPanel", "button-loadDefaults"]);
    check(testing, diagnostics, ["controllerTestGrid", "controllerBatteryStatus", "button-rumbleBoth", "button-rumbleStop"]);
    check(diagnostics, html.length, ["diagnosticsPanel", "button-diagRefresh", "button-diagReport"]);
});
