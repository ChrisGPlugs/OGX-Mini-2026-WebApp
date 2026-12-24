import test from 'node:test';
import assert from 'node:assert/strict';
import { initRgbSettings } from '../modules/uiRgbSettings.js';
import { RGB } from '../modules/rgbProtocol.js';

function mockDom() {
    const controls = new Map();
    globalThis.document = { getElementById(id) {
        if (!controls.has(id)) controls.set(id, {
            value:'', checked:false, disabled:false, textContent:'',
            classList: { hidden:true, remove() { this.hidden=false; } },
            events:{}, addEventListener(name, cb) { this.events[name]=cb; }
        });
        return controls.get(id);
    }};
    return id => document.getElementById(id);
}
const info = Uint8Array.from([1,3,...new TextEncoder().encode('PI_PICOW\0v1\0')]);
test('old adapter: no settings read or writes', async () => {
    const $ = mockDom();
    await initRgbSettings({info: async () => null, read: () => assert.fail('unexpected read')});
    assert.equal($('rgbPanel').classList.hidden,true);
});
test('supported adapter: read first, preview separately, explicit confirmed save', async () => {
    const $ = mockDom();
    const calls = [];
    await initRgbSettings({
        info: async () => info, read: async () => Uint8Array.from(RGB.defaults),
        preview: async data => { calls.push(['preview',...data]); return new Uint8Array(); },
        save: async data => { calls.push(['save',...data]); return data; }
    });
    assert.equal($('rgbPanel').classList.hidden,false);
    assert.equal(calls.length,0);
    $('rgbHex').value='#123456';
    await $('rgbPreview').events.click();
    assert.deepEqual(calls,[['preview',1,18,52,86]]);
    await $('rgbSave').events.click();
    assert.equal(calls[1][0],'save');
    assert.deepEqual(calls[1].slice(1,5),[1,18,52,86]);
    assert.equal($('rgbStatus').textContent,'Saved to adapter.');
    $('rgbHex').value='#bad';
    await $('rgbSave').events.click();
    assert.equal(calls.length,2);
});
test('unconfirmed save is not reported as success', async () => {
    const $ = mockDom();
    await initRgbSettings({info: async () => info, read: async () => Uint8Array.from(RGB.defaults),
        save: async () => null});
    await $('rgbSave').events.click();
    assert.match($('rgbStatus').textContent,/not confirmed/);
});
