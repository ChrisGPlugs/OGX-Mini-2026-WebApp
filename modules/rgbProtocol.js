// RGB extension for ChrisGPlugs firmware. Match tests/contract/rgb_webapp_contract.json.
export const RGB = Object.freeze({
    version: 1,
    commands: Object.freeze({getInfo: 0x90, getSettings: 0x91, setSettings: 0x92, preview: 0x93, error: 0xff}),
    capabilities: Object.freeze({rgb: 1, preview: 2}),
    defaults: Object.freeze([1, 0, 0, 255, 1, 25, 50, 1, 5, 3]),
});

export function decodeSettings(bytes) {
    if (!bytes || bytes.length !== 10 || [...bytes].some(v => !Number.isInteger(v) || v < 0 || v > 255)) return null;
    const [version, r, g, b, enabled, connectedPercent, searchPercent, heartbeatEnabled, heartbeatPercent, heartbeatSeconds] = bytes;
    if (version !== RGB.version || enabled > 1 || heartbeatEnabled > 1 ||
        connectedPercent < 1 || connectedPercent > 100 || searchPercent < 1 || searchPercent > 100 ||
        heartbeatPercent < 1 || heartbeatPercent > 25 || heartbeatSeconds < 1 || heartbeatSeconds > 10) return null;
    return {version, r, g, b, enabled, connectedPercent, searchPercent, heartbeatEnabled, heartbeatPercent, heartbeatSeconds};
}
export function encodeSettings(s) {
    const values = [s.version, s.r, s.g, s.b, s.enabled, s.connectedPercent, s.searchPercent,
        s.heartbeatEnabled, s.heartbeatPercent, s.heartbeatSeconds];
    if (!decodeSettings(values)) throw new Error("Invalid RGB settings");
    return Uint8Array.from(values);
}
export function decodeInfo(bytes) {
    if (!bytes || bytes.length < 4 || bytes[0] !== RGB.version || bytes[bytes.length - 1] !== 0) return null;
    const zero = bytes.indexOf(0, 2);
    if (zero < 3 || zero >= bytes.length - 1 || bytes.indexOf(0, zero + 1) !== bytes.length - 1) return null;
    const decoder = new TextDecoder();
    return {version: bytes[0], flags: bytes[1], board: decoder.decode(bytes.slice(2, zero)),
        firmware: decoder.decode(bytes.slice(zero + 1, -1))};
}
export function hexColour(s) {
    return '#' + [s.r,s.g,s.b].map(v => v.toString(16).padStart(2,'0')).join('');
}
export function parseColour(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error('Enter a colour in #RRGGBB format.');
    return {r: parseInt(hex.slice(1,3),16), g: parseInt(hex.slice(3,5),16), b: parseInt(hex.slice(5,7),16)};
}
