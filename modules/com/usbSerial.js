import { USBInterface } from "./usbInterface.js";
import { Gamepad } from "../gamepad.js";
import { UI } from "../uiSettings.js";
import { UserSettings } from "../userSettings.js";
import { UIDiagnostics } from "../uiDiagnostics.js";
import { RGB } from "../rgbProtocol.js";
import { initRgbSettings } from "../uiRgbSettings.js";
import { UIRumbleTest, RUMBLE_COMMAND } from "../uiRumbleTest.js";

class USBManager {
    static #PACKET_LENGTH = Object.freeze(64);
    static #HEADER_LENGTH = Object.freeze(9);
    static #BAUDRATE = Object.freeze(9600); 
    static #BUFFER_LEN = Object.freeze(16384);  // diagnostics reports are up to ~14 KB

    static #PACKET_ID = Object.freeze({
        NONE: 0,
        GET_PROFILE_BY_ID: 0x50,
        GET_PROFILE_BY_IDX: 0x55,
        SET_PROFILE_START: 0x60,
        SET_PROFILE: 0x61,
        GET_DIAGNOSTICS: 0x74,
        SET_GP_IN: 0x80,
        SET_GP_OUT: 0x81,
        GET_RGB_INFO: RGB.commands.getInfo,
        GET_RGB_SETTINGS: RGB.commands.getSettings,
        SET_RGB_SETTINGS: RGB.commands.setSettings,
        RGB_PREVIEW: RGB.commands.preview,
        RESP_ERROR: 0xFF
    });

    static #PACKET_HEADER = Object.freeze([
        { key: "packetLen",   size: 1 },
        { key: "packetId",    size: 1 },
        { key: "deviceMode",  size: 1 },
        { key: "maxGamepads", size: 1 },
        { key: "playerIdx",   size: 1 },
        { key: "profileId",   size: 1 },
        { key: "chunksTotal", size: 1 },
        { key: "chunkIdx",    size: 1 },
        { key: "chunkLen",    size: 1 },
    ]);

    #interface = null;
    #currentBufferInOffset = 0;
    #expectedChunk = 0;
    #bufferIn = null;
    #userSettings = null;
    #diagnosticsResolve = null;
    #rgbPending = null;
    #commandTail = Promise.resolve();

    constructor() {
        this.#interface = new USBInterface();
        this.#bufferIn = new Uint8Array(USBManager.#BUFFER_LEN);
    }

    async init(userSettings) {
        try {
            this.#userSettings = userSettings;

            if (await this.#interface.connect(USBManager.#BAUDRATE)) {
                this.#interface.registerDisconnectCb(() => {
                    window.location.reload();
                });

                const ids = new Set(Object.values(USBManager.#PACKET_ID));
                // A packet starts with its length (64) and a known ID; chunk fields in range.
                const isPacketStart = (b) => b[0] === USBManager.#PACKET_LENGTH && ids.has(b[1]) &&
                    b[7] < Math.max(1, b[6]) && b[8] <= USBManager.#PACKET_LENGTH - USBManager.#HEADER_LENGTH;
                this.#interface.readTask(USBManager.#PACKET_LENGTH, this.#processPacketIn.bind(this), isPacketStart);
                await this.#sleep(1000);
                return true;
            }
        } catch (error) {
            console.warn('Connection error:', error);
            await this.#interface.disconnect();
            return false;
        }
    }

    async saveProfile() { return this.#queueCommand(() => this.#saveProfile()); }

    async #saveProfile() {
        let header = this.#headerFromUi(USBManager.#PACKET_ID.SET_PROFILE_START);
        await this.#writeToDevice(
            header, 
            new Uint8Array([0xFF])
        );
        await this.#sleep(100);

        const data = this.#userSettings.getProfileBytes();
        header.packetId = USBManager.#PACKET_ID.SET_PROFILE;
        await this.#writeToDevice(
            header, 
            data
        );
    }

    async getProfileById() { return this.#queueCommand(() => this.#getProfileById()); }

    async #getProfileById() {
        let header = this.#headerFromUi(USBManager.#PACKET_ID.GET_PROFILE_BY_ID);
        await this.#writeToDevice(
            header, 
            new Uint8Array([0xFF])
        );
    }

    async getProfileByIdx() { return this.#queueCommand(() => this.#getProfileByIdx()); }

    async #getProfileByIdx() {
        let header = this.#headerFromUi(USBManager.#PACKET_ID.GET_PROFILE_BY_IDX);
        await this.#writeToDevice(
            header, 
            new Uint8Array([0xFF])
        );
    }

    // Diagnostics report: the parsed JSON, or null after 3 s without an answer (older firmware
    // ignores the request).
    async getDiagnostics() { return this.#queueCommand(() => this.#getDiagnostics()); }

    async #getDiagnostics() {
        const answer = new Promise((resolve) => {
            this.#diagnosticsResolve = resolve;
            setTimeout(() => {
                if (this.#diagnosticsResolve === resolve) {
                    this.#diagnosticsResolve = null;
                    resolve(null);
                }
            }, 3000);
        });
        let header = this.#headerFromUi(USBManager.#PACKET_ID.GET_DIAGNOSTICS);
        await this.#writeToDevice(header, new Uint8Array([0xFF]));
        return answer;
    }

    #queueCommand(action) {
        const result = this.#commandTail.then(action);
        this.#commandTail = result.catch(() => {});
        return result;
    }

    rgbRequest(id, replyId, payload = Uint8Array.of(0)) {
        return this.#queueCommand(async () => {
            if (!this.#interface.isConnected()) return null;
            let pending;
            const answer = new Promise(resolve => {
                pending = {replyId, resolve};
                this.#rgbPending = pending;
                pending.timer = setTimeout(() => {
                    if (this.#rgbPending === pending) this.#rgbPending = null;
                    resolve(null);
                }, 3000);
            });
            try { await this.#writeToDevice(this.#headerFromUi(id), payload); }
            catch {
                clearTimeout(pending.timer);
                if (this.#rgbPending === pending) this.#rgbPending = null;
                pending.resolve(null);
            }
            return answer;
        });
    }

    rumbleRequest(payload) {
        // Current SET_GP_OUT routing/timeout is single-player only.
        if (this.#userSettings.maxGamepads !== 1 || UI.getSelectedPlayerIdx() !== 0)
            return Promise.resolve(null);
        return this.rgbRequest(RUMBLE_COMMAND, RUMBLE_COMMAND, payload);
    }

    async disconnect() {
        await this.#interface.disconnect();
    }

    #headerFromUi(packetId) {
        return {
            packetLen: USBManager.#PACKET_LENGTH,
            packetId: packetId,
            deviceMode: UI.getSelectedDeviceMode(),
            maxGamepads: this.#userSettings.maxGamepads,
            playerIdx: UI.getSelectedPlayerIdx(),
            profileId: UI.getSelectedProfileId(),
            chunksTotal: 1,
            chunkIdx: 0,
            chunkLen: 0
        }
    }

    #deserializeHeader(packetData) {
        if (packetData.length < USBManager.#HEADER_LENGTH) {
            console.error("Invalid packet data length.");
            return;
        }
        const header = {};
        let offset = 0;
        USBManager.#PACKET_HEADER.forEach(field => {
            header[field.key] = packetData[offset];
            offset += field.size;
        });
        return header;
    }

    #serializeHeader(header) {
        const buffer = new Uint8Array(USBManager.#HEADER_LENGTH);
        let offset = 0;
        USBManager.#PACKET_HEADER.forEach(field => {
            buffer[offset] = header[field.key];
            offset += field.size;
        });
        return buffer;
    }

    #processPacketInData(header, bufferIn, dataLen) {
        if (this.#rgbPending && (header.packetId === this.#rgbPending.replyId || header.packetId === RGB.commands.error)) {
            const pending = this.#rgbPending;
            this.#rgbPending = null;
            clearTimeout(pending.timer);
            pending.resolve(header.packetId === RGB.commands.error ? null : bufferIn.slice(0,dataLen));
            return;
        }
        switch (header.packetId) {
            case USBManager.#PACKET_ID.GET_PROFILE_BY_IDX:   
                console.log("Received profile data.");
                this.#userSettings.setProfileFromBytes(bufferIn.subarray(0, dataLen));
                this.#userSettings.maxGamepads = header.maxGamepads;
                this.#userSettings.playerIdx = header.playerIdx;
                this.#userSettings.deviceMode = header.deviceMode;
                UI.updateAll(this.#userSettings);
                break;

            case USBManager.#PACKET_ID.GET_PROFILE_BY_ID:
                console.log("Received profile data.");
                this.#userSettings.setProfileFromBytes(bufferIn.subarray(0, dataLen));
                this.#userSettings.maxGamepads = header.maxGamepads;
                this.#userSettings.deviceMode = header.deviceMode;
                UI.updateAll(this.#userSettings);
                break; 

            case USBManager.#PACKET_ID.SET_GP_IN:
                const gamepad = new Gamepad();
                gamepad.setReportFromBytes(bufferIn.subarray(0, dataLen));
                UI.drawGamepadInput(gamepad, this.#userSettings, header.playerIdx);
                break;

            case USBManager.#PACKET_ID.GET_DIAGNOSTICS: {
                let report = null;
                try {
                    report = JSON.parse(new TextDecoder().decode(bufferIn.slice(0, dataLen)));
                } catch (error) {
                    console.warn("Diagnostics: bad JSON", error);
                }
                if (this.#diagnosticsResolve) {
                    this.#diagnosticsResolve(report);
                    this.#diagnosticsResolve = null;
                }
                break;
            }

            default:
                console.warn(`Unknown packet ID: ${header.packetId}`);
                break;
        }
    }

    #processPacketIn(data) {
        if (data[0] !== USBManager.#PACKET_LENGTH) {
            console.warn(`Invalid packet length: ${data[0]}`);
            return;
        }
        const header = this.#deserializeHeader(data);
        // Messages are used only when every chunk arrived, in order (a resync may have cut one).
        if (header.chunkIdx === 0) {
            this.#currentBufferInOffset = 0;
            this.#expectedChunk = 0;
        }
        if (header.chunkIdx !== this.#expectedChunk) {
            this.#expectedChunk = -1;  // wait for the next message's first chunk
            return;
        }
        this.#expectedChunk++;

        this.#bufferIn.set(
            data.subarray(
                USBManager.#HEADER_LENGTH, 
                USBManager.#HEADER_LENGTH + header.chunkLen
            ), this.#currentBufferInOffset
        );

        this.#currentBufferInOffset += header.chunkLen;

        if (header.chunksTotal > 1) {  // not for every live input packet
            console.log("Received packet: " + (header.chunkIdx + 1) + " of " + header.chunksTotal);
        }

        if (header.chunkIdx + 1 === header.chunksTotal) {
            this.#processPacketInData(header, this.#bufferIn, this.#currentBufferInOffset);
            this.#currentBufferInOffset = 0;
            this.#expectedChunk = 0;
        }
    }

    async #writeToDevice(header, data) {
        const dataLen = data.length;
        const lenLimit = USBManager.#PACKET_LENGTH - USBManager.#HEADER_LENGTH;
        const chunksTotal = Math.ceil(dataLen / lenLimit);;
        let currentOffset = 0;

        header.chunksTotal = chunksTotal;

        for (let i = 0; i < chunksTotal; i++) {
            const isLastChunk = (i === chunksTotal - 1);
            const chunkLen = isLastChunk ? dataLen - currentOffset : lenLimit;
            header.chunkIdx = i;
            header.chunkLen = chunkLen;

            const buffer = new Uint8Array(USBManager.#PACKET_LENGTH);

            buffer.set(this.#serializeHeader(header), 0);
            buffer.set(
                data.subarray(currentOffset, currentOffset + chunkLen), 
                USBManager.#HEADER_LENGTH
            );

            console.log("Writing packet: " + (i + 1) + " of " + chunksTotal);

            await this.#interface.write(buffer);
            currentOffset += chunkLen;
        }
    }

    async #sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

export const USB = {

    async connect() {
        if (!("serial" in navigator)) {
            console.error("Web Serial API not supported.");
            return;
        }

        const userSettings = new UserSettings();
        UI.init(userSettings);
        const usbManager = new USBManager();

        try {
            UI.connectButtonsEnabled(false);

            if (!(await usbManager.init(userSettings))) {
                throw new Error("Connection failed.");
            }

            await usbManager.getProfileByIdx();

            UI.updateAll(userSettings);
            UI.toggleConnected(true, "USB");
            UI.setSubheaderText("Settings");

            UI.addCallbackLoadProfile(async () => {
                await usbManager.getProfileById();
                UI.updateAll(userSettings);
            }, userSettings);

            UI.addCallbackSaveProfile(async () => {
                await usbManager.saveProfile();
            }, userSettings);

            UIRumbleTest.init(payload => usbManager.rumbleRequest(payload));
            UIDiagnostics.init(() => usbManager.getDiagnostics(), () => ({
                connection: "USB",
                device_mode: userSettings.deviceMode,
                max_gamepads: userSettings.maxGamepads,
            }));
            UIDiagnostics.setAvailable(true);
            // Reuse the serialized diagnostics request; refresh manually if ESP32 is still booting.
            UIDiagnostics.refresh().catch(error => {
                UIDiagnostics.showBuild(null);
                console.warn("Firmware identification unavailable:", error);
            });

            // Capability read only on USB. Old firmware ignores the query;
            // leave its existing controls usable and hide the new section.
            initRgbSettings({
                info: () => usbManager.rgbRequest(RGB.commands.getInfo, RGB.commands.getInfo),
                read: () => usbManager.rgbRequest(RGB.commands.getSettings, RGB.commands.getSettings),
                save: data => usbManager.rgbRequest(RGB.commands.setSettings, RGB.commands.getSettings, data),
                preview: data => usbManager.rgbRequest(RGB.commands.preview, RGB.commands.preview, data)
            }).catch(error => console.warn('RGB settings unavailable:', error));

            UI.addCallbackDisconnect(async () => {
                await usbManager.disconnect();
                UI.toggleConnected(false);
                window.location.reload();
            });

        } catch (error) {
            console.warn('Connection error:', error);
            usbManager.disconnect();
            window.location.reload();
        }
    }
};
