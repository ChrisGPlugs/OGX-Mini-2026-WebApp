// Live controller input tester. Consumes the existing mapped pad reports; no extra polling.
export const CONTROLS = Object.freeze([
    ["Up","dpad",0x01], ["Down","dpad",0x02], ["Left","dpad",0x04], ["Right","dpad",0x08],
    ["A","buttons",0x0001], ["B","buttons",0x0002], ["X","buttons",0x0004], ["Y","buttons",0x0008],
    ["L3","buttons",0x0010], ["R3","buttons",0x0020], ["Back","buttons",0x0040], ["Start","buttons",0x0080],
    ["LB","buttons",0x0100], ["RB","buttons",0x0200], ["Guide","buttons",0x0400], ["Misc","buttons",0x0800],
    ["LT","triggerL",32], ["RT","triggerR",32],
]);
export function pressedControls(report) {
    return CONTROLS.filter(([,field,mask]) => field.startsWith("trigger")
        ? report[field] >= mask : (report[field] & mask) !== 0).map(([label]) => label);
}
export function batteryLabel(value) {
    return Number.isFinite(value) && value >= 0 && value <= 100 ? Math.round(value) + "%" : "Not reported";
}

const seen = new Set();
const tiles = new Map();
let player = null;
let ready = false;

function updateProgress() {
    const progress = document.getElementById("controllerTestProgress");
    const text = (player === null ? "" : "Player " + (player + 1) + " · ") + seen.size + "/" + CONTROLS.length + " observed";
    if (progress.textContent !== text) progress.textContent = text;
}
function reset(playerIdx = null) {
    player = playerIdx;
    seen.clear();
    for (const tile of tiles.values()) {
        tile.classList.remove("pressed", "tested");
        tile.querySelector("small").textContent = "Not tested";
    }
    if (ready) updateProgress();
}
export const UIControllerTest = {
    init() {
        if (ready) return;
        const grid = document.getElementById("controllerTestGrid");
        if (!grid) return;
        for (const [label] of CONTROLS) {
            const tile = document.createElement("div");
            tile.className = "controllerTestTile";
            const name = document.createElement("strong");
            name.textContent = label;
            const state = document.createElement("small");
            state.textContent = "Not tested";
            tile.append(name, state);
            grid.appendChild(tile);
            tiles.set(label, tile);
        }
        ready = true;
        document.getElementById("button-resetControllerTest").addEventListener("click", () => reset(player));
        document.getElementById("dropdown-playerIdx").addEventListener("change", e => reset(Number(e.target.value)));
        reset();
    },
    draw(report, playerIdx) {
        if (!ready) return;
        if (player !== playerIdx) reset(playerIdx);
        const pressed = new Set(pressedControls(report));
        for (const label of pressed) seen.add(label);
        for (const [label,tile] of tiles) {
            const active = pressed.has(label);
            tile.classList.toggle("pressed", active);
            tile.classList.toggle("tested", seen.has(label));
            const state = active ? "Pressed" : seen.has(label) ? "Tested" : "Not tested";
            const text = tile.querySelector("small");
            if (text.textContent !== state) text.textContent = state;
        }
        updateProgress();
    },
    clear() { reset(); },
    setBatteryAvailable(available) {
        const button = document.getElementById("button-refreshBattery");
        if (button) button.disabled = !available;
        const status = document.getElementById("controllerBatteryStatus");
        if (status) status.textContent = available
            ? "Refresh to read the connected controller's battery."
            : "Battery readings require USB diagnostics.";
    },
    batteryLoading() {
        const status = document.getElementById("controllerBatteryStatus");
        if (status) status.textContent = "Reading battery...";
    },
    showBattery(report) {
        const status = document.getElementById("controllerBatteryStatus");
        if (!status) return;
        if (!report) {
            status.textContent = "Battery information unavailable; the adapter did not answer.";
            return;
        }
        const controllers = report.controllers || [];
        status.textContent = controllers.length
            ? controllers.map(c => ((c.name || (c.vid + ":" + c.pid)) + " — " + batteryLabel(c.battery_pct))).join(" · ")
                + " (" + new Date().toLocaleTimeString() + ")"
            : (report.wired_controllers || []).length ? "Wired controller — battery not reported." : "No Bluetooth controller connected.";
    },
};
