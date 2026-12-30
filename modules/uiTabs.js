const tabs = ["adapter", "profile", "testing", "diagnostics"];
const $ = id => document.getElementById(id);
let initialized = false;
let connected = false;

// Switching tabs only changes visibility. Never recreate controls or request data.
export const UITabs = {
    init() {
        if (initialized) return;
        for (const [index, name] of tabs.entries()) {
            const button = $("tab-" + name);
            button.addEventListener("click", () => this.select(name));
            button.addEventListener("keydown", event => {
                let next;
                if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
                else if (event.key === "ArrowLeft") next = (index + tabs.length - 1) % tabs.length;
                else if (event.key === "Home") next = 0;
                else if (event.key === "End") next = tabs.length - 1;
                else return;
                event.preventDefault();
                this.select(tabs[next]);
                $("tab-" + tabs[next]).focus();
            });
        }
        initialized = true;
        this.select("adapter");
    },

    select(name) {
        if (!initialized || !tabs.includes(name)) return;
        for (const key of tabs) {
            const active = key === name;
            const button = $("tab-" + key);
            button.setAttribute("aria-selected", String(active));
            button.tabIndex = active ? 0 : -1;
            $("panel-" + key).hidden = !active;
        }
    },

    setConnected(value, transport) {
        if (!initialized) return;
        if (value && !connected) this.select("adapter");
        connected = value;
        $("sessionConnection").textContent = value ? `Connected via ${transport || "adapter"}` : "Disconnected";
        const usb = value && transport === "USB";
        $("diagnosticsUnavailable").hidden = usb;
        $("sessionBoard").textContent = "Adapter";
        $("sessionFirmware").textContent = usb ? "Firmware identification pending" : "Firmware identification requires USB";
        $("sessionController").textContent = usb ? "Controller information pending" : "Controller identification requires USB";
    },

    showReport(report, controllerNames = []) {
        if (!initialized || !connected) return;
        $("sessionBoard").textContent = report?.board || report?.chip || "Adapter";
        const commit = report?.git_commit;
        $("sessionFirmware").textContent = report
            ? [report.firmware || "Unknown firmware", commit && commit !== "unknown" ? commit.slice(0, 7) : null].filter(Boolean).join(" · ")
            : "Firmware identification unavailable";
        $("sessionController").textContent = report
            ? `Last diagnostics: ${controllerNames.length ? controllerNames.join(", ") : "No controller connected"}`
            : "Controller identification unavailable";
    },
};
