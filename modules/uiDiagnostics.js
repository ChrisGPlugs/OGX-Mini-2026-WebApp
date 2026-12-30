import { UIControllerTest, batteryLabel } from "./uiControllerTest.js";
import { UITabs } from "./uiTabs.js";
import { UIRumbleTest } from "./uiRumbleTest.js";
/*  "Diagnostics" panel (USB). Shows what the adapter measures for
 *  each controller (identity, link, reports per second, late and lost reports, largest gap
 *  between reports, signal and channels in use), the summary of the previous session (the mode
 *  used for playing, before the reboot into Web App mode) and saves a log report (a JSON file) to send when asking for help:
 *  the adapter's report (board, firmware, mode, controllers, recent events) plus the web app's
 *  view of the settings and the browser. */
// BLE devices may omit their name, especially on the ESP32 bridge.
// Use only observed VID/PID identities; preserve meaningful advertised names.
const CONTROLLER_NAMES = Object.freeze({
    "045e:0b20": "Xbox One S Wireless Controller (1708)",
    "045e:0b13": "Xbox Series Wireless Controller (1914)",
    "054c:0ce6": "DualSense Wireless Controller (PS5)",
});

function controllerDisplayName(controller) {
    const name = typeof controller.name === "string" ? controller.name.trim() : "";
    if (name && !/^(?:ESP32 Bluetooth controller|Bluetooth controller|Unknown controller|Unknown)$/i.test(name)) {
        return name;
    }
    const id = value => String(value ?? "").replace(/^0x/i, "").toLowerCase().padStart(4, "0");
    const key = id(controller.vid) + ":" + id(controller.pid);
    return CONTROLLER_NAMES[key] || name || "Unknown Bluetooth controller";
}

export const UIDiagnostics = {
    built: false,

    // requestFunc() resolves with the adapter's report object, or null if it did not answer.
    // extraFunc() returns the web app side of the report (settings, profile...).
    init(requestFunc, extraFunc) {
        if (this.built) {
            return;
        }
        const refresh = async () => {
            this.setStatus("Asking the adapter...");
            UIControllerTest.batteryLoading();
            const report = await requestFunc();
            UIRumbleTest.setAdapterReport(report);
            UIControllerTest.showBattery(report ? { ...report, controllers: (report.controllers || []).map(c => ({ ...c, name: controllerDisplayName(c) })) } : null);
            if (!report) {
                this.showBuild(null);
                this.setStatus("No answer: the adapter's firmware is older than this panel.");
                return null;
            }
            this.show(report);
            this.setStatus(`Updated ${new Date().toLocaleTimeString()}.`);
            return report;
        };
        this.refresh = refresh;
        document.getElementById("button-diagRefresh").addEventListener("click", refresh);
        document.getElementById("button-refreshBuild")?.addEventListener("click", refresh);
        document.getElementById("button-refreshBattery").addEventListener("click", refresh);
        document.getElementById("button-diagReport").addEventListener("click", async () => {
            const report = await refresh();
            const file = {
                generated_at: new Date().toISOString(),
                web_app: window.location.href,
                browser: navigator.userAgent,
                adapter: report,  // null when the firmware did not answer
                web_app_view: extraFunc(),
            };
            const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
            const link = document.createElement("a");
            const stamp = file.generated_at.replace(/[:.]/g, "-");
            link.href = URL.createObjectURL(blob);
            link.download = `ogx-mini-report-${stamp}.json`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(link.href);
            this.setStatus(`Report saved (${link.download}). Send this file when asking for help.`);
        });
        const toggle = document.getElementById("button-toggleDiagnostics");
        const panel = document.getElementById("diagnosticsPanel");
        if (toggle && panel) {
            toggle.addEventListener("click", () => {
                const hidden = panel.classList.toggle("hidden");
                toggle.textContent = hidden ? "Show" : "Hide";
            });
        }
        this.built = true;
    },

    showBuild(report) {
        UITabs.showReport(report, [
            ...(report?.controllers || []).map(controllerDisplayName),
            ...(report?.wired_controllers || []).map(c => `USB ${c.vid}:${c.pid}`),
        ]);
        const details = document.getElementById("adapterBuildDetails");
        if (!details) return;
        const short = sha => sha && sha !== "unknown" ? sha.slice(0, 7) : "unknown";
        if (!report) {
            details.textContent = "Firmware identification unavailable. Refresh to retry.";
            return;
        }
        const rp = `${report.chip || "Adapter"}: ${report.firmware || "unknown"} · commit ${short(report.git_commit)}`;
        const parts = [rp];
        if (report.esp32) {
            const e = report.esp32;
            parts.push(e.telemetry_available
                ? `ESP32: ${e.firmware || "unknown"} · commit ${short(e.git_commit)}`
                : "ESP32: waiting for telemetry (refresh to retry)");
            if (e.telemetry_available && /^[0-9a-f]{40}$/i.test(report.git_commit || "") && /^[0-9a-f]{40}$/i.test(e.git_commit || "")) {
                parts.push(report.git_commit.toLowerCase() === e.git_commit.toLowerCase() ? "Builds match" : "Builds differ");
            }
        }
        details.textContent = parts.join("\n");
    },

    show(report) {
        this.showBuild(report);
        const info = document.getElementById("diagInfo");
        info.textContent = `${report.board} (${report.chip}), firmware ${report.firmware} (${report.build}), ` +
            `mode ${report.output_mode}, up ${Math.round(report.uptime_ms / 1000)} s, last reset: ${report.last_reset}`;
        // Older firmware omits these fields; its existing summary remains valid.
        if (report.git_commit) {
            const commit = report.git_commit === "unknown" ? "unknown" : report.git_commit.slice(0, 7);
            const state = report.git_tree_state && report.git_tree_state !== "clean"
                ? ` (${report.git_tree_state})` : "";
            info.textContent += `. Commit: ${commit}${state}`;
        }
        if (report.build_variant) info.textContent += `. Variant: ${report.build_variant}`;
        if (report.build_date) info.textContent += `. Built (UTC): ${report.build_date}`;
        if (report.esp32) {
            const e = report.esp32;
            if (e.telemetry_available) {
                info.textContent += `. ESP32: ${e.firmware || "unknown"} (${e.git_commit?.slice(0, 7) || "unknown"}), ${e.connection_state || "unknown"}`;
            } else {
                info.textContent += ". ESP32 telemetry unavailable";
            }
        }
        if (report.last_crash) {
            const k = report.last_crash;
            info.textContent += `. Last crash (${k.when}): ${k.kind}` +
                (k.message ? ` "${k.message}"` : "") + (k.pc ? ` at ${k.pc}` : "") +
                " - include the log report when asking for help";
        }
        if (report.bluetooth && report.bluetooth.bredr_inquiry_running) {
            info.textContent += ". Searching for new Bluetooth controllers (slows down the connected ones)";
        }
        const body = document.getElementById("diagControllers");
        body.innerHTML = "";
        const addRow = (cells) => {
            const row = body.insertRow();
            for (const text of cells) {
                row.insertCell().textContent = text;
            }
        };
        const pct = (value) => value === undefined ? "-" : value === null ? "n/a" : `${value}%`;
        const controllers = report.controllers || [];
        const wired = report.wired_controllers || [];
        if (controllers.length === 0 && wired.length === 0) {
            const cell = body.insertRow().insertCell();
            cell.colSpan = 9;
            cell.textContent = "No controller connected.";
        }
        for (const c of controllers) {
            const details = [c.manufacturer, c.bt_chip_vendor && `${c.bt_chip_vendor} chip`,
                c.firmware && `fw ${c.firmware}`, c.switch_firmware && `fw ${c.switch_firmware}`,
                c.source === "ESP32" && "ESP32", c.state === "link_connected" && "HID not ready"]
                .filter(Boolean).join(", ");
            let link = c.link === "LE" && c.le_interval_ms !== undefined
                ? `LE, ${c.le_interval_ms} ms (latency ${c.le_latency})` : c.link;
            if (c.bt_version) {
                link += `, BT ${c.bt_version}`;
            }
            if (c.link_mode === "sniff") {
                link += `, power saving (sniff, ${c.sniff_interval_ms} ms)`;
            }
            // Classic links report the distance from the receiver's ideal range, not dBm.
            let signal = c.rssi_dbm !== undefined ? `${c.rssi_dbm} dBm`
                : c.rssi_golden_range_db === undefined ? "-"
                : c.rssi_golden_range_db === 0 ? "good"
                : c.rssi_golden_range_db < 0 ? `weak (${c.rssi_golden_range_db} dB)` : `strong (+${c.rssi_golden_range_db} dB)`;
            if (c.channels_total) {
                signal += `, ${c.channels_in_use}/${c.channels_total} channels`;
            }
            addRow([
                `${controllerDisplayName(c)} (${c.vid}:${c.pid})${details ? ` - ${details}` : ""}`,
                link,
                `${c.reports_per_s}`,
                pct(c.late_reports_pct),
                pct(c.lost_reports_pct),
                c.max_gap_ms_recent != null ? `${c.max_gap_ms_recent} ms` :
                    c.max_gap_ms_since_connect != null ? `${c.max_gap_ms_since_connect} ms (session)` : "-",
                signal,
                `${c.connected_s} s`,
                batteryLabel(c.battery_pct),
            ]);
        }
        for (const u of wired) {
            addRow([
                `USB ${u.vid}:${u.pid} (bcd ${u.bcd_device}, ${u.driver})`,
                `${u.connection}, ${u.speed} speed`,
                `${u.reports_per_s}`,
                pct(u.late_reports_pct),
                "-",
                `${u.max_gap_ms_recent} ms`,
                "-",
                `${u.connected_s} s`,
                "Wired",
            ]);
        }
        const previous = document.getElementById("diagPrevious");
        const p = report.previous_session;
        if (!previous) {
            return;
        }
        if (!p) {
            previous.textContent = "";
            return;
        }
        const parts = [`Previous session (${p.mode}, ${p.uptime_s} s): ${p.usb_reports_sent_per_s ?? "-"} USB reports/s`];
        if (p.input_to_output_latency && p.input_to_output_latency.samples) {
            const l = p.input_to_output_latency;
            parts.push(`adapter latency avg ${(l.avg_us / 1000).toFixed(1)} ms, max ${(l.max_us / 1000).toFixed(1)} ms`);
        }
        for (const c of p.controllers || []) {
            parts.push(`${controllerDisplayName(c)} (${c.vid}:${c.pid}) ${c.link} ${c.reports_per_s}/s, late ${pct(c.late_reports_pct)}, ` +
                `lost ${pct(c.lost_reports_pct)}, largest gap ${c.max_gap_ms} ms`);
        }
        if (p.wired) {
            parts.push(`USB ${p.wired.vid}:${p.wired.pid} ${p.wired.reports_per_s}/s, largest gap ${p.wired.max_gap_ms} ms`);
        }
        previous.textContent = parts.join("; ") + ".";
    },

    setAvailable(available) {
        UIControllerTest.setBatteryAvailable(available);
        for (const id of ["diagnosticsControl", "diagnosticsPanel", "adapterBuildInfo"]) {
            const element = document.getElementById(id);
            if (element) {
                element.classList.toggle("hidden", !available);
            }
        }
    },

    setStatus(text) {
        const status = document.getElementById("diagStatus");
        if (status) {
            status.textContent = text;
        }
    },
};

