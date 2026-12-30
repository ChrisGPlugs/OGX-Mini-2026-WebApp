import test from "node:test";
import assert from "node:assert/strict";
import { UIRumbleTest, canTestRumble, encodeRumble, strengthByte, RUMBLE_COMMAND } from "../modules/uiRumbleTest.js";
test("rumble protocol has independent motor bytes, bounded LE duration and a neutral stop",()=>{
    assert.equal(RUMBLE_COMMAND,0x81);
    assert.equal(strengthByte(50),128);
    assert.deepEqual([...encodeRumble(128,0,1000)],[128,0,232,3]);
    assert.deepEqual([...encodeRumble(0,255,2000)],[0,255,208,7]);
    assert.deepEqual([...encodeRumble(5,0,0)],[0,0,0,0]);
    assert.deepEqual([...encodeRumble(0,0,1000)],[0,0,0,0]);
    for(const args of [[-1,0,1000],[0,256,1000],[0,1,2001],[0,1,1.2],[NaN,0,1]])
        assert.throws(()=>encodeRumble(...args),RangeError);
    assert.throws(()=>strengthByte(101),RangeError);
});
test("only confirmed single-player USB diagnostic records with one ready controller enable tests",()=>{
    assert.equal(canTestRumble(null),false);
    assert.equal(canTestRumble({max_gamepads:4,controllers:[{state:"ready"}]}),false);
    assert.equal(canTestRumble({max_gamepads:1,controllers:[{state:"link_connected"}]}),false);
    assert.equal(canTestRumble({max_gamepads:1,controllers:[{state:"ready"}],wired_controllers:[{}]}),false);
    assert.equal(canTestRumble({max_gamepads:1,controllers:[]}),false);
    assert.equal(canTestRumble({max_gamepads:1,controllers:[{state:"ready"}]}),true);
    assert.equal(canTestRumble({max_gamepads:1,wired_controllers:[{}]}),true);
});
test("user-initiated neutral probe, independent pulses, stop, cancellation, rejected ACK and refresh", async()=>{
    const elements = new Map();
    globalThis.document = {getElementById(id) {
        if(!elements.has(id)) elements.set(id,{textContent:"",value:"50",disabled:true,events:{},addEventListener(name,cb){this.events[name]=cb;}});
        return elements.get(id);
    }};
    const $ = id => document.getElementById(id);
    $("rumbleLeftStrength").value="25";$("rumbleRightStrength").value="75";$("rumbleDuration").value="1000";
    const calls=[]; let outcome=new Uint8Array(); let heldResolve;
    UIRumbleTest.init(async data=>{
        calls.push([...data]);
        if(outcome==="held") return new Promise(resolve=>{heldResolve=resolve;});
        return outcome;
    });
    const click = id => $(id).events.click();
    const ready={max_gamepads:1,controllers:[{state:"ready"}]};
    assert.equal($("button-rumbleLeft").disabled,true);
    UIRumbleTest.setAdapterReport(ready);
    assert.equal(calls.length,0);
    assert.equal($("button-rumbleLeft").disabled,false);
    // Unsupported firmware: only the neutral probe is sent.
    outcome=null;
    await click("button-rumbleLeft");
    assert.deepEqual(calls,[[0,0,0,0]]);
    assert.match($("controllerRumbleStatus").textContent,/not acknowledged/);
    outcome=new Uint8Array();
    await click("button-rumbleLeft");
    assert.deepEqual(calls.slice(-2),[[0,0,0,0],[64,0,232,3]]);
    assert.equal($("button-rumbleBoth").disabled,true);
    assert.equal($("button-rumbleStop").disabled,false);
    await click("button-rumbleStop");
    assert.deepEqual(calls.at(-1),[0,0,0,0]);
    await click("button-rumbleRight");
    assert.deepEqual(calls.at(-1),[0,191,232,3]);
    await click("button-rumbleStop");
    await click("button-rumbleBoth");
    assert.deepEqual(calls.at(-1),[64,191,232,3]);
    await click("button-rumbleStop");
    outcome=null;
    await click("button-rumbleBoth");
    assert.equal($("button-rumbleStop").disabled,false);
    // While a fresh capability probe is pending, Stop prevents the motor pulse.
    outcome="held";
    const start=click("button-rumbleBoth");
    const probeResolve=heldResolve;
    outcome=new Uint8Array();
    await click("button-rumbleStop");
    probeResolve(new Uint8Array());
    await start;
    assert.deepEqual(calls.slice(-2),[[0,0,0,0],[0,0,0,0]]);
    UIRumbleTest.setAdapterReport({max_gamepads:4,controllers:[{}]});
    assert.equal($("button-rumbleBoth").disabled,true);
    assert.equal($("button-rumbleStop").disabled,true);
});
