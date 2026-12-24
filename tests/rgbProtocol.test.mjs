import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RGB, decodeSettings, encodeSettings, decodeInfo, hexColour, parseColour } from '../modules/rgbProtocol.js';
const contract = JSON.parse(fs.readFileSync(new URL('./contract/rgb_webapp_contract.json', import.meta.url)));
test('protocol agrees with firmware contract', () => {
    assert.equal(RGB.version, contract.version);
    assert.deepEqual(RGB.commands, contract.commands);
    assert.deepEqual(RGB.capabilities, contract.capabilities);
    assert.deepEqual(RGB.defaults, contract.defaults);
    const s = decodeSettings(RGB.defaults);
    assert.deepEqual([...encodeSettings(s)], contract.defaults);
    assert.equal(hexColour(s), '#0000ff');
});
test('invalid records never become valid through byte truncation', () => {
    assert.equal(decodeSettings([1,0,0]), null);
    for (const [index,value] of [[0,2],[1,-1],[4,2],[5,0],[6,101],[7,2],[8,26],[9,0]]) {
        const bytes = [...RGB.defaults]; bytes[index] = value;
        assert.equal(decodeSettings(bytes), null);
    }
    assert.throws(() => encodeSettings({...decodeSettings(RGB.defaults), r:256}));
    assert.throws(() => encodeSettings({...decodeSettings(RGB.defaults), heartbeatSeconds:1.5}));
});
test('capability and board discovery', () => {
    const data = Uint8Array.from([1,3,...new TextEncoder().encode('DYNAMIGHT_DVD_DONGLE\0v1\0')]);
    assert.deepEqual(decodeInfo(data), {version:1,flags:3,board:'DYNAMIGHT_DVD_DONGLE',firmware:'v1'});
    assert.equal(decodeInfo(null), null);
    assert.equal(decodeInfo(data.slice(0,-1)), null);
});
test('hex colours', () => {
    assert.deepEqual(parseColour('#12abff'), {r:18,g:171,b:255});
    assert.throws(() => parseColour('#1234'));
});
