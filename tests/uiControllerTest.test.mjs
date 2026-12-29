import test from "node:test";
import assert from "node:assert/strict";
import { Gamepad } from "../modules/gamepad.js";
import { pressedControls, batteryLabel, UIControllerTest, CONTROLS } from "../modules/uiControllerTest.js";

test("legacy input reports decode all button and D-pad bits", () => {
    for (const len of [13, 23]) {
        const bytes = new Uint8Array(len);
        bytes[0] = 0x09; // diagonal up/right
        bytes[1] = 0x81; // A / Start
        bytes[2] = 0x06; // RB / Guide
        bytes[3] = 255;
        const gp = new Gamepad();
        gp.setReportFromBytes(bytes);
        assert.deepEqual(pressedControls(gp.report), ["Up","Right","A","Start","RB","Guide","LT"]);
    }
    const report = {dpad: 15, buttons: 4095, triggerL: 255, triggerR: 255};
    assert.equal(pressedControls(report).length, CONTROLS.length);
    assert.deepEqual(pressedControls({dpad:0,buttons:0,triggerL:31,triggerR:0}), []);
});
test("battery data is never guessed", () => {
    assert.equal(batteryLabel(0), "0%");
    assert.equal(batteryLabel(100), "100%");
    for (const value of [undefined, null, "", -1, 101, NaN])
        assert.equal(batteryLabel(value), "Not reported");
});
test("live button / tested state, reset, player isolation and battery status", () => {
    const elements = new Map();
    function element() {
        const classes = new Set();
        return { textContent:"", children:[], events:{}, disabled:false,
            classList:{add(c){classes.add(c)},remove(...c){c.forEach(x=>classes.delete(x))},
                contains(c){return classes.has(c)},toggle(c,on){if(on)classes.add(c);else classes.delete(c)}},
            append(...children){this.children.push(...children)}, appendChild(c){this.children.push(c)},
            querySelector(){return this.children[1]}, addEventListener(event,fn){this.events[event]=fn;} };
    }
    globalThis.document = {createElement:element,getElementById(id) {
        if(!elements.has(id)) elements.set(id,element());
        return elements.get(id);
    }};
    const $ = id => document.getElementById(id);
    UIControllerTest.init();
    const tile = $("controllerTestGrid").children[4];
    UIControllerTest.draw({buttons:1,dpad:0,triggerL:0,triggerR:0},0);
    assert.equal(tile.querySelector().textContent,"Pressed");
    UIControllerTest.draw({buttons:0,dpad:0,triggerL:0,triggerR:0},0);
    assert.equal(tile.querySelector().textContent,"Tested");
    $("button-resetControllerTest").events.click();
    assert.equal(tile.querySelector().textContent,"Not tested");
    UIControllerTest.draw({buttons:1},0);
    UIControllerTest.draw({buttons:0},1);
    assert.equal(tile.querySelector().textContent,"Not tested");
    UIControllerTest.setBatteryAvailable(true);
    assert.equal($("button-refreshBattery").disabled,false);
    UIControllerTest.showBattery({controllers:[{name:"Controller",battery_pct:72},{vid:"045e",pid:"0b20"}]});
    assert.match($("controllerBatteryStatus").textContent,/72%.*Not reported/);
    UIControllerTest.showBattery(null);
    assert.match($("controllerBatteryStatus").textContent,/unavailable/);
});
