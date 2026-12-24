import { RGB, decodeInfo, decodeSettings, encodeSettings, hexColour, parseColour } from './rgbProtocol.js';

const $ = id => document.getElementById(id);
const ids = ['rgbEnabled','rgbColour','rgbHex','rgbConnected','rgbSearch','rgbHeartbeat','rgbIdle','rgbInterval','rgbSave','rgbReload','rgbDefaults','rgbPreview'];

export async function initRgbSettings(transport) {
    const panel = $('rgbPanel');
    const info = decodeInfo(await transport.info());
    if (!info || !(info.flags & RGB.capabilities.rgb)) return;
    const saved = decodeSettings(await transport.read());
    if (!saved) return; // Never write unless we first read the firmware.
    let settings = saved;
    let busy = false;
    let previewTimer;
    const status = text => { $('rgbStatus').textContent = text; };
    const controls = () => {
        for (const id of ids) $(id).disabled = busy;
        $('rgbPreview').disabled = busy || !(info.flags & RGB.capabilities.preview);
    };
    const draw = s => {
        $('rgbEnabled').checked = !!s.enabled;
        $('rgbColour').value = $('rgbHex').value = hexColour(s);
        $('rgbConnected').value = s.connectedPercent;
        $('rgbSearch').value = s.searchPercent;
        $('rgbHeartbeat').checked = !!s.heartbeatEnabled;
        $('rgbIdle').value = s.heartbeatPercent;
        $('rgbInterval').value = s.heartbeatSeconds;
        for (const [id,value] of [['rgbConnected',s.connectedPercent],['rgbSearch',s.searchPercent],['rgbIdle',s.heartbeatPercent]]) {
            $(id+'Value').textContent = value+'%';
        }
    };
    const readForm = () => ({
        version: RGB.version, ...parseColour($('rgbHex').value),
        enabled: Number($('rgbEnabled').checked),
        connectedPercent: Number($('rgbConnected').value),
        searchPercent: Number($('rgbSearch').value),
        heartbeatEnabled: Number($('rgbHeartbeat').checked),
        heartbeatPercent: Number($('rgbIdle').value),
        heartbeatSeconds: Number($('rgbInterval').value)
    });
    const preview = async () => {
        if (busy || !(info.flags & RGB.capabilities.preview)) return;
        try {
            const c = parseColour($('rgbHex').value);
            const reply = await transport.preview(Uint8Array.of(1,c.r,c.g,c.b));
            if (reply === null) status('Preview unavailable; settings unchanged.');
            else status('Temporary LED preview; save to keep the settings.');
        } catch (err) { status(err.message); }
    };
    const schedulePreview = () => {
        clearTimeout(previewTimer);
        if (info.flags & RGB.capabilities.preview) previewTimer = setTimeout(preview, 180);
    };
    $('rgbDevice').textContent = info.board + ' · firmware ' + info.firmware;
    draw(settings);
    panel.classList.remove('hidden');
    controls();
    $('rgbColour').addEventListener('input', () => {
        $('rgbHex').value = $('rgbColour').value;
        schedulePreview();
    });
    $('rgbHex').addEventListener('change', () => {
        try { $('rgbColour').value = hexColour(parseColour($('rgbHex').value)); schedulePreview(); }
        catch (err) { status(err.message); }
    });
    for (const id of ['rgbConnected','rgbSearch','rgbIdle']) {
        $(id).addEventListener('input', () => { $(id+'Value').textContent = $(id).value + '%'; });
    }
    $('rgbPreview').addEventListener('click', preview);
    $('rgbDefaults').addEventListener('click', () => {
        clearTimeout(previewTimer);
        draw(decodeSettings(RGB.defaults));
        status('Defaults loaded into the form. Save to apply them.');
    });
    $('rgbReload').addEventListener('click', async () => {
        if (busy) return;
        clearTimeout(previewTimer);
        busy = true; controls();
        try {
            const s = decodeSettings(await transport.read());
            if (!s) throw new Error('Could not read the settings. No changes saved.');
            settings = s; draw(settings); status('Settings read from adapter.');
        } catch (err) { status(err.message); }
        finally { busy = false; controls(); }
    });
    $('rgbSave').addEventListener('click', async () => {
        if (busy) return;
        clearTimeout(previewTimer);
        busy = true; controls();
        try {
            const request = encodeSettings(readForm());
            const reply = await transport.save(request);
            const s = decodeSettings(reply);
            if (!s || request.some((v,i) => v !== reply[i])) throw new Error('Save not confirmed. Reload to check the adapter.');
            settings = s; draw(settings); status('Saved to adapter.');
        } catch (err) { status(err.message); }
        finally { busy = false; controls(); }
    });
}
