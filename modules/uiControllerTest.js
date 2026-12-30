// Live controller input tester. Consumes the existing mapped pad reports; no extra polling.
export const CONTROLS = Object.freeze([
    ["Up","dpad",0x01], ["Down","dpad",0x02], ["Left","dpad",0x04], ["Right","dpad",0x08],
    ["A","buttons",0x0001], ["B","buttons",0x0002], ["X","buttons",0x0004], ["Y","buttons",0x0008],
    ["L3","buttons",0x0010], ["R3","buttons",0x0020], ["Back","buttons",0x0040], ["Start","buttons",0x0080],
    ["LB","buttons",0x0100], ["RB","buttons",0x0200], ["Guide","buttons",0x0400], ["Misc","buttons",0x0800],
    ["LT","triggerL",32], ["RT","triggerR",32],
]);

// Names describe positions in OGX-Mini's mapped input, not raw controller reports.
const DIRECTION_LABELS = Object.freeze({Up:"↑", Down:"↓", Left:"←", Right:"→"});
const PROFILES = Object.freeze({
    mapped: {name:"Generic mapped", labels:{}},
    xbox: {name:"Xbox", labels:{Back:"View", Start:"Menu", Guide:"Xbox", Misc:"Extra / Share"}},
    playstation: {name:"PlayStation", labels:{A:"✕", B:"○", X:"□", Y:"△", LB:"L1", RB:"R1",
        LT:"L2", RT:"R2", Back:"Share / Create", Start:"Options", Guide:"PS", Misc:"Extra"}},
    nintendo: {name:"Nintendo", labels:{A:"B", B:"A", X:"Y", Y:"X", LB:"L", RB:"R",
        LT:"ZL", RT:"ZR", Back:"−", Start:"+", Guide:"Home", Misc:"Capture"}},
});
const PROFILE_IDS = Object.freeze({
    "045e:0b20":"xbox", "045e:0b13":"xbox", "045e:02e0":"xbox", "045e:02fd":"xbox",
    "045e:02ea":"xbox", "045e:0b12":"xbox", "20d6:2006":"xbox",
    "054c:05c4":"playstation", "054c:09cc":"playstation", "054c:0ba0":"playstation",
    "054c:0ce6":"playstation", "054c:0df2":"playstation",
    "057e:2009":"nintendo",
});
function normalizedId(value) {
    const id = typeof value === "number" ? value.toString(16) : String(value ?? "").replace(/^0x/i, "");
    return /^[0-9a-f]{1,4}$/i.test(id) ? id.toLowerCase().padStart(4,"0") : "";
}
export function controllerProfile(controller) {
    if (!controller || (controller.state && controller.state !== "ready")) return "mapped";
    return PROFILE_IDS[normalizedId(controller.vid) + ":" + normalizedId(controller.pid)] || "mapped";
}
function controllerForPlayer(report, idx) {
    if (!report) return null;
    const bt = Array.isArray(report.controllers) ? report.controllers : [];
    const wired = Array.isArray(report.wired_controllers) ? report.wired_controllers : [];
    // Only label an explicitly identified slot, or a single-pad adapter with exactly one controller.
    // USB diagnostic records do not carry slot indices on current firmware.
    if (Number(report.max_gamepads) === 1 && idx === 0 && bt.length + wired.length === 1)
        return bt[0] || wired[0];
    const matches = bt.filter(c => c.slot !== undefined && Number(c.slot) === idx);
    return matches.length === 1 && wired.length === 0 ? matches[0] : null;
}
export function pressedControls(report) {
    return CONTROLS.filter(([,field,mask]) => field.startsWith("trigger")
        ? report[field] >= mask : (report[field] & mask) !== 0).map(([label]) => label);
}
export function batteryLabel(value) {
    return Number.isFinite(value) && value >= 0 && value <= 100 ? Math.round(value) + "%" : "Not reported";
}
export function triggerFraction(value) {
    return Number.isFinite(value) ? Math.min(1, Math.max(0, value / 255)) : null;
}
export function stickFraction(value) {
    return Number.isFinite(value) ? Math.max(-1, Math.min(1, value / (value < 0 ? 32768 : 32767))) : null;
}
export function inputPercent(value) {
    return value === null ? "—" : Math.round(value * 100) + "%";
}

const seen = new Set();
const tiles = new Map();
const axes = new Map();
let player = null;
let ready = false;
let lastDiagnostics = null;
let profileChoice = "auto";
let activeProfile = "mapped";
let lastControllerKey = null;
let hasInput = false;

function element(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
}
function setText(node, value) {
    if (node && node.textContent !== value) node.textContent = value;
}
function updateProgress() {
    const progress = document.getElementById("controllerTestProgress");
    const label = (player === null ? "" : "Player " + (player + 1) + " · ") + seen.size + "/" + CONTROLS.length + " observed";
    setText(progress, label);
    setText(document.getElementById("controllerInputStatus"), hasInput ? "Last received input" : "Waiting for input");
}
function applyProfile() {
    if (!ready) return;
    const controller = player === null ? null : controllerForPlayer(lastDiagnostics, player);
    const profile = profileChoice === "auto" ? controllerProfile(controller) : profileChoice;
    activeProfile = PROFILES[profile] ? profile : "mapped";
    const labels = PROFILES[activeProfile].labels;
    for (const [id, tile] of tiles) {
        const label = id in DIRECTION_LABELS ? DIRECTION_LABELS[id] : (labels[id] || id);
        setText(tile.name, label);
        const mapped = id !== label ? " (mapped " + id + ")" : "";
        tile.title = (id in DIRECTION_LABELS ? id : label + mapped);
        updateTileState(tile, id, tile.active);
    }
    const name = PROFILES[activeProfile].name;
    setText(document.getElementById("controllerLayoutStatus"), profileChoice === "auto"
        ? (controller && activeProfile !== "mapped" ? name + " · last USB diagnostics" : "Generic mapped · no verified controller profile")
        : name + " · manual labels");
}
function updateTileState(tile, id, active) {
    tile.active = active;
    tile.node.classList.toggle("pressed", active);
    tile.node.classList.toggle("tested", seen.has(id));
    const state = active ? "Pressed" : seen.has(id) ? "Tested" : "Not tested";
    setText(tile.state, state);
    const accessible = tile.title + ": " + state;
    if (tile.node.title !== accessible) {
        tile.node.title = accessible;
        tile.node.setAttribute("aria-label", accessible);
    }
}
function reset(playerIdx = null) {
    if (player !== playerIdx) lastControllerKey = null;
    player = playerIdx;
    hasInput = false;
    seen.clear();
    for (const [id, tile] of tiles) updateTileState(tile, id, false);
    for (const id of ["LT","RT"]) drawTrigger(id, null);
    for (const id of ["L3","R3"]) drawStick(id, null, null);
    if (ready) {
        applyProfile();
        updateProgress();
    }
}
function tile(id, kind = "") {
    const node = element("div", "controllerTestTile" + (kind ? " " + kind : ""));
    node.dataset.control = id;
    node.setAttribute("role", "img");
    const name = element("strong", "controllerButtonLabel", id);
    const state = element("small", "controllerButtonState", "Not tested");
    node.append(name, state);
    tiles.set(id, {node, name, state, title:id, active:false});
    return node;
}
function cluster(heading, cls, ids) {
    const group = element("div", "controllerCluster " + cls);
    group.append(element("h4", "controllerGroupLabel", heading));
    const pad = element("div", "controllerCross");
    for (const [id, pos] of ids) {
        const button = tile(id, "controllerCompactButton");
        button.style.gridArea = pos;
        pad.append(button);
    }
    group.append(pad);
    return group;
}
function trigger(id) {
    const node = tile(id, "controllerTrigger");
    const value = element("span", "controllerAxisValue", "—");
    const track = element("div", "controllerTriggerTrack");
    const fill = element("div", "controllerTriggerFill");
    track.append(fill);
    node.append(value, track);
    axes.set(id, {value, fill});
    return node;
}
function stick(id, side) {
    const node = tile(id, "controllerStick");
    const name = tiles.get(id).name;
    name.textContent = id;
    const header = element("span", "controllerStickLabel", side + " stick");
    const plot = element("div", "controllerStickPlot");
    const dot = element("span", "controllerStickDot");
    plot.append(dot);
    const value = element("span", "controllerStickValues", "X — · Y —");
    node.append(header, plot, value);
    axes.set(id, {dot, value, plot});
    return node;
}
function drawTrigger(id, value) {
    const axis = axes.get(id);
    if (!axis) return;
    setText(axis.value, inputPercent(value));
    const width = (value === null ? 0 : value * 100) + "%";
    if (axis.fill.style.width !== width) axis.fill.style.width = width;
}
function drawStick(id, x, y) {
    const axis = axes.get(id);
    if (!axis) return;
    setText(axis.value, "X " + inputPercent(x) + " · Y " + inputPercent(y));
    const left = (50 + (x ?? 0) * 40) + "%";
    // Match the existing Axis Settings visualiser: positive Y is down.
    const top = (50 + (y ?? 0) * 40) + "%";
    if (axis.dot.style.left !== left) axis.dot.style.left = left;
    if (axis.dot.style.top !== top) axis.dot.style.top = top;
    axis.plot.classList.toggle("unavailable", x === null || y === null);
}
function updateIdentity(report) {
    lastDiagnostics = report;
    if (!ready) return;
    const controller = player === null ? null : controllerForPlayer(report, player);
    const controllerKey = controller && (!controller.state || controller.state === "ready")
        ? [normalizedId(controller.vid), normalizedId(controller.pid), controller.source || "", controller.name || ""].join(":")
        : null;
    const empty = report && Array.isArray(report.controllers) && Array.isArray(report.wired_controllers)
        && report.controllers.length === 0 && report.wired_controllers.length === 0;
    if (empty || (controllerKey && lastControllerKey && controllerKey !== lastControllerKey)) reset(player);
    // An unanswered request does not prove that the controller disconnected.
    if (report) lastControllerKey = controllerKey;
    applyProfile();
}
export const UIControllerTest = {
    init() {
        if (ready) return;
        const grid = document.getElementById("controllerTestGrid");
        if (!grid) return;
        const leftShoulder = element("div", "controllerShoulder controllerShoulderLeft");
        leftShoulder.append(trigger("LT"), tile("LB", "controllerBumper"));
        const rightShoulder = element("div", "controllerShoulder controllerShoulderRight");
        rightShoulder.append(trigger("RT"), tile("RB", "controllerBumper"));
        const dpad = cluster("D-pad", "controllerDpad", [["Up","up"],["Left","left"],["Right","right"],["Down","down"]]);
        const faces = cluster("Face buttons", "controllerFaces", [["Y","up"],["X","left"],["B","right"],["A","down"]]);
        const centre = element("div", "controllerSystem");
        centre.append(element("h4", "controllerGroupLabel", "System"));
        const systemButtons = element("div", "controllerSystemButtons");
        systemButtons.append(tile("Back"), tile("Start"), tile("Guide"), tile("Misc"));
        centre.append(systemButtons);
        const leftStick = stick("L3", "Left");
        leftStick.classList.add("controllerStickLeft");
        const rightStick = stick("R3", "Right");
        rightStick.classList.add("controllerStickRight");
        grid.append(leftShoulder, rightShoulder, dpad, centre, faces, leftStick, rightStick);
        ready = true;
        const select = document.getElementById("controllerLayoutProfile");
        select.addEventListener("change", e => {
            profileChoice = e.target.value;
            applyProfile();
        });
        document.getElementById("button-resetControllerTest").addEventListener("click", () => reset(player));
        document.getElementById("dropdown-playerIdx").addEventListener("change", e => reset(Number(e.target.value)));
        reset();
    },
    draw(report, playerIdx) {
        if (!ready || !report) return;
        if (player !== playerIdx) {
            reset(playerIdx);
            updateIdentity(lastDiagnostics);
        }
        hasInput = true;
        const pressed = new Set(pressedControls(report));
        for (const id of pressed) seen.add(id);
        for (const [id,tile] of tiles) updateTileState(tile, id, pressed.has(id));
        drawTrigger("LT", triggerFraction(report.triggerL));
        drawTrigger("RT", triggerFraction(report.triggerR));
        drawStick("L3", stickFraction(report.joystickLx), stickFraction(report.joystickLy));
        drawStick("R3", stickFraction(report.joystickRx), stickFraction(report.joystickRy));
        updateProgress();
    },
    clear() {
        lastDiagnostics = null;
        lastControllerKey = null;
        reset();
    },
    setBatteryAvailable(available) {
        const button = document.getElementById("button-refreshBattery");
        if (button) button.disabled = !available;
        const status = document.getElementById("controllerBatteryStatus");
        if (status) status.textContent = available
            ? "Refresh to read the connected controller's battery."
            : "Battery readings require USB diagnostics.";
        if (!available) updateIdentity(null);
    },
    batteryLoading() {
        setText(document.getElementById("controllerBatteryStatus"), "Reading battery...");
    },
    showBattery(report) {
        updateIdentity(report);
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
