// Existing USB WebApp protocol: SET_GP_OUT = 0x81, left/strong, right/weak,
// little-endian duration in milliseconds. ACK confirms acceptance, not vibration.
export const RUMBLE_COMMAND = 0x81;
export const MAX_RUMBLE_MS = 2000;
export function encodeRumble(left, right, duration) {
    if (![left, right].every(v => Number.isInteger(v) && v >= 0 && v <= 255)
        || !Number.isInteger(duration) || duration < 0 || duration > MAX_RUMBLE_MS)
        throw new RangeError("Invalid rumble test");
    // A zero-duration or zero-strength request is always an explicit stop.
    if (duration === 0 || (left === 0 && right === 0)) return new Uint8Array(4);
    return Uint8Array.of(left, right, duration & 255, duration >> 8);
}
export function strengthByte(percent) {
    if (!Number.isInteger(percent) || percent < 0 || percent > 100) throw new RangeError("Invalid motor strength");
    return Math.round(percent * 255 / 100);
}
export function canTestRumble(report) {
    // Inherited firmware handles a request in the currently serviced pad slot
    // and uses one timeout. Do not assume multi-pad targeting is reliable.
    if (!report || report.max_gamepads !== 1) return false;
    const bt = report.controllers ?? [];
    const wired = report.wired_controllers ?? [];
    return Array.isArray(bt) && Array.isArray(wired) && bt.length + wired.length === 1
        && (wired.length === 1 || !bt[0].state || bt[0].state === "ready");
}
function acknowledged(answer) {
    return answer instanceof Uint8Array && answer.length === 0;
}

let request = null;
let eligible = false;
let confirmed = false;
let busy = false;
let active = false;
let stopping = false;
let generation = 0;
let finishTimer = null;
const $ = id => document.getElementById(id);
const stopPayload = () => encodeRumble(0, 0, 0);
function setStatus(text) { $("controllerRumbleStatus").textContent = text; }
function updateButtons() {
    for (const id of ["button-rumbleLeft","button-rumbleRight","button-rumbleBoth"])
        $(id).disabled = !request || !eligible || busy || active;
    $("button-rumbleStop").disabled = !request || stopping || !(busy || active || eligible);
}
function clearTimer() { if (finishTimer !== null) clearTimeout(finishTimer); finishTimer = null; }
function idle() { busy = false; active = false; stopping = false; updateButtons(); }
async function send(payload) {
    try { return acknowledged(await request(payload)); }
    catch { return false; }
}
async function testMotors(which) {
    if (!eligible || !request || busy || active) return;
    let payload;
    try {
        const left = which === "right" ? 0 : strengthByte(Number($("rumbleLeftStrength").value));
        const right = which === "left" ? 0 : strengthByte(Number($("rumbleRightStrength").value));
        payload = encodeRumble(left,right,Number($("rumbleDuration").value));
        if (payload[0] === 0 && payload[1] === 0) {
            setStatus("Set a non-zero motor strength and duration first.");
            return;
        }
    } catch {
        setStatus("Invalid motor strength or duration.");
        return;
    }
    const run = ++generation;
    busy = true;
    updateButtons();
    if (!confirmed) {
        setStatus("Checking firmware rumble support…");
        const ok = await send(stopPayload());
        if (run !== generation) return;
        if (!ok) {
            setStatus("Rumble command not acknowledged. Firmware may not support it.");
            idle();
            return;
        }
        confirmed = true;
    }
    if (!eligible) { setStatus("Controller diagnostics changed; refresh before testing again."); idle(); return; }
    setStatus("Sending timed rumble pulse…");
    const ok = await send(payload);
    if (run !== generation) return;
    if (!ok) {
        confirmed = false;
        setStatus("Pulse not acknowledged. Any accepted pulse is time-limited; use Stop if needed.");
        idle();
        return;
    }
    busy = false;
    active = true;
    updateButtons();
    const duration = payload[2] | (payload[3] << 8);
    setStatus("Adapter acknowledged pulse — confirm vibration by feel.");
    // This timer updates the UI only. The firmware owns the real pulse end.
    finishTimer = setTimeout(() => {
        if (run !== generation) return;
        finishTimer = null;
        idle();
        setStatus("Test interval ended. Choose another motor test or Stop.");
    }, duration);
}
async function stop() {
    if (!request || stopping || !(busy || active || eligible)) return;
    const run = ++generation; // cancel an in-flight support probe or completion callback
    clearTimer();
    busy = true; active = false; stopping = true;
    updateButtons();
    setStatus("Sending stop…");
    const ok = await send(stopPayload());
    if (run !== generation) return;
    idle();
    setStatus(ok ? "Stop acknowledged." : "Stop not acknowledged. The firmware pulse is time-limited.");
}
export const UIRumbleTest = {
    init(requestFunc) {
        if (request) return;
        request = requestFunc;
        for (const [id,which] of [["button-rumbleLeft","left"],["button-rumbleRight","right"],["button-rumbleBoth","both"]])
            $(id).addEventListener("click", () => testMotors(which));
        $("button-rumbleStop").addEventListener("click", stop);
        for (const side of ["Left","Right"]) {
            const slider = $("rumble"+side+"Strength");
            slider.addEventListener("input", () => { $("rumble"+side+"Value").textContent = slider.value + "%"; });
        }
        updateButtons();
        setStatus("Refresh USB diagnostics with one controller connected to enable testing.");
    },
    setAdapterReport(report) {
        if (!request) return; // Bluetooth WebApp transport and older pages remain inactive.
        eligible = canTestRumble(report);
        updateButtons();
        if (busy || active) return;
        if (!report || report.max_gamepads !== 1)
            setStatus("Rumble testing requires USB diagnostics on a single-player adapter.");
        else if (!eligible)
            setStatus("Connect one controller and refresh diagnostics to enable rumble testing.");
        else
            setStatus("Choose a motor. The first test checks firmware support without vibrating.");
    },
};
