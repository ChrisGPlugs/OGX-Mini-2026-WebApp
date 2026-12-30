import test from "node:test";
import assert from "node:assert/strict";
import { Gamepad } from "../modules/gamepad.js";
import { pressedControls, batteryLabel, UIControllerTest, CONTROLS, controllerProfile, triggerFraction, stickFraction, inputPercent } from "../modules/uiControllerTest.js";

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
test("profile selection only recognizes supported identities; axis scaling preserves bounds", () => {
    assert.equal(controllerProfile({vid:"045e",pid:"0b13"}),"xbox");
    assert.equal(controllerProfile({vid:0x054c,pid:0x0ce6}),"playstation");
    assert.equal(controllerProfile({vid:"0x057e",pid:"2009"}),"nintendo");
    assert.equal(controllerProfile({vid:"0955",pid:"7214",name:"NVIDIA"}),"mapped");
    assert.equal(controllerProfile({vid:"045e",pid:"0b13",state:"link_connected"}),"mapped");
    assert.equal(controllerProfile({vid:"045e",pid:"ffff",name:"Xbox"}),"mapped");
    assert.equal(triggerFraction(255),1);
    assert.equal(triggerFraction(128),128/255);
    assert.equal(triggerFraction(-1),0);
    assert.equal(stickFraction(-32768),-1);
    assert.equal(stickFraction(32767),1);
    assert.equal(stickFraction(0),0);
    assert.equal(stickFraction(undefined),null);
    assert.equal(inputPercent(triggerFraction(undefined)),"—");
});
test("positional layout, analogue input, profiles, observation reset and battery", () => {
    const elements = new Map();
    function element() {
        const classes = new Set();
        return { textContent:"", title:"", children:[], events:{}, disabled:false, dataset:{}, style:{},
            classList:{add(c){classes.add(c)},remove(...c){c.forEach(x=>classes.delete(x))},
                contains(c){return classes.has(c)},toggle(c,on){if(on)classes.add(c);else classes.delete(c)}},
            append(...children){this.children.push(...children)}, appendChild(c){this.children.push(c)},
            setAttribute(k,v){this[k]=v}, addEventListener(event,fn){this.events[event]=fn;} };
    }
    globalThis.document = {createElement:element,getElementById(id) {
        if(!elements.has(id)) elements.set(id,element());
        return elements.get(id);
    }};
    const $ = id => document.getElementById(id);
    const walk = e => [e,...e.children.flatMap(walk)];
    UIControllerTest.init();
    const nodes = walk($("controllerTestGrid"));
    const tiles = Object.fromEntries(nodes.filter(c=>c.dataset.control).map(c=>[c.dataset.control,c]));
    assert.equal(Object.keys(tiles).length,18);
    assert.equal(tiles.Up.style.gridArea,"up");
    assert.equal(tiles.Left.style.gridArea,"left");
    assert.equal(tiles.A.style.gridArea,"down");
    assert.equal(tiles.Y.style.gridArea,"up");
    const tile = tiles.A;
    const state = () => tile.children[1].textContent;
    UIControllerTest.draw({buttons:1,dpad:9,triggerL:128,triggerR:255,joystickLx:32767,joystickLy:-32768,joystickRx:0,joystickRy:0},0);
    assert.equal(state(),"Pressed");
    assert.equal(tiles.LT.children[2].textContent,"50%");
    assert.equal(tiles.RT.children[2].textContent,"100%");
    assert.equal(tiles.LT.children[3].children[0].style.width,(128/255*100)+"%");
    assert.equal(tiles.L3.children[3].children[0].style.left,"90%");
    assert.equal(tiles.L3.children[3].children[0].style.top,"10%");
    assert.equal(tiles.L3.children[4].textContent,"X 100% · Y -100%");
    assert.equal($("controllerTestProgress").textContent,"Player 1 · 5/18 observed");
    UIControllerTest.draw({buttons:0,dpad:0,triggerL:0,triggerR:0},0);
    assert.equal(state(),"Tested");
    assert.equal(tiles.L3.children[4].textContent,"X — · Y —");
    $("button-resetControllerTest").events.click();
    assert.equal(state(),"Not tested");
    UIControllerTest.draw({buttons:1},0);
    UIControllerTest.draw({buttons:0},1);
    assert.equal(state(),"Not tested");
    UIControllerTest.draw({buttons:1},0);
    UIControllerTest.setBatteryAvailable(true);
    const report = {max_gamepads:1,controllers:[{slot:0,vid:"054c",pid:"0ce6",name:"DualSense",battery_pct:72}],wired_controllers:[]};
    UIControllerTest.showBattery(report);
    assert.equal(tiles.A.children[0].textContent,"✕");
    assert.match($("controllerLayoutStatus").textContent,/PlayStation.*last USB/);
    assert.match($("controllerBatteryStatus").textContent,/DualSense.*72%/);
    assert.equal($("button-refreshBattery").disabled,false);
    $("controllerLayoutProfile").events.change({target:{value:"nintendo"}});
    assert.equal(tiles.A.children[0].textContent,"B");
    assert.equal(state(),"Pressed"); // labels don't modify the input mask or observed state
    $("controllerLayoutProfile").events.change({target:{value:"auto"}});
    UIControllerTest.showBattery({max_gamepads:1,controllers:[{slot:0,vid:"0955",pid:"7214"}],wired_controllers:[]});
    assert.equal(tiles.A.children[0].textContent,"A");
    assert.equal(state(),"Not tested"); // controller identity changed
    UIControllerTest.draw({buttons:1,triggerL:255,joystickLx:1000,joystickLy:0},0);
    UIControllerTest.showBattery({max_gamepads:1,controllers:[],wired_controllers:[]});
    assert.equal(state(),"Not tested");
    assert.equal(tiles.LT.children[2].textContent,"—");
    assert.equal($("controllerInputStatus").textContent,"Waiting for input");
    UIControllerTest.showBattery({max_gamepads:1,controllers:[],wired_controllers:[{vid:"20d6",pid:"2006"}]});
    assert.equal(tiles.Back.children[0].textContent,"View");
    assert.match($("controllerBatteryStatus").textContent,/Wired controller/);
    UIControllerTest.showBattery({max_gamepads:4,controllers:[{slot:1,vid:"054c",pid:"0ce6"}],wired_controllers:[{vid:"20d6",pid:"2006"}]});
    assert.equal(tiles.A.children[0].textContent,"A"); // ambiguous assignment
    UIControllerTest.showBattery(null);
    assert.match($("controllerBatteryStatus").textContent,/unavailable/);
    UIControllerTest.clear();
    assert.equal($("controllerTestProgress").textContent,"0/18 observed");
    assert.equal(tiles.RT.children[2].textContent,"—");
});
