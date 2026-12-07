// core/ledger-node-hid.js
// Node.js USB HID transport for Ledger Hardware Wallets (Nano S Plus / Flex / Stax / Nano S / Nano X).
// Drop-in transport compatible with core/ledger-protocol.js -> LedgerQuaiSession.

const LedgerProtocol = require('./ledger-protocol');

const LEDGER_HID_CHANNEL = 0x0101;
const LEDGER_HID_TAG_APDU = 0x05;
const LEDGER_WINDOWS_USAGE_PAGE = 0xffa0;

function loadNodeHid() {
    try {
        return require('node-hid');
    } catch (err) {
        throw new Error(
            `Pacote 'node-hid' não disponível (${err.message}). Execute 'npm install' para habilitar Ledger USB no CLI.`
        );
    }
}

/**
 * Selects the proper APDU HID interface among enumerated Ledger USB endpoints.
 * On Windows/macOS, Ledger exposes multiple HID collections; the APDU interface uses usagePage 0xffa0.
 */
function selectLedgerHidDevice(devices = []) {
    const ledgerDevs = devices.filter(d => Number(d.vendorId) === LedgerProtocol.LEDGER_VENDOR_ID);
    if (ledgerDevs.length === 0) return null;

    const apduEndpoint = ledgerDevs.find(d => Number(d.usagePage) === LEDGER_WINDOWS_USAGE_PAGE);
    if (apduEndpoint) return apduEndpoint;

    const iface0 = ledgerDevs.find(d => Number(d.interface) === 0);
    return iface0 || ledgerDevs[0];
}

function listLedgerDevices(hidModule = null) {
    const HID = hidModule || loadNodeHid();
    return HID.devices().filter(d => Number(d.vendorId) === LedgerProtocol.LEDGER_VENDOR_ID);
}

class LedgerNodeHIDTransport {
    constructor({ hidModule = null, deviceDescriptor = null, onLog = null } = {}) {
        this._hidModule = hidModule;
        this._descriptor = deviceDescriptor;
        this._hid = null;
        this.onLog = typeof onLog === 'function' ? onLog : () => {};
        this._queue = Promise.resolve();
    }

    async open() {
        const HID = this._hidModule || loadNodeHid();
        const desc = this._descriptor || selectLedgerHidDevice(HID.devices());
        if (!desc || !desc.path) {
            throw new Error(
                'Nenhuma Ledger encontrada na porta USB. Plugue sua Ledger, desbloqueie com o PIN e feche o Ledger Live / navegador.'
            );
        }

        if (this._hid) {
            await this.close();
        }

        this._descriptor = desc;
        try {
            this._hid = new HID.HID(desc.path);
        } catch (err) {
            throw new Error(
                `Falha ao abrir porta USB da Ledger (${err.message}). Verifique se o Ledger Live ou a Carteira Web não está usando a Ledger.`
            );
        }

        this.onLog(`NodeHID connected: ${desc.product || 'Ledger'} (PID 0x${(desc.productId || 0).toString(16)})`);
        return this.getDeviceInfo();
    }

    async close() {
        if (this._hid) {
            try {
                this._hid.removeAllListeners && this._hid.removeAllListeners('data');
                this._hid.removeAllListeners && this._hid.removeAllListeners('error');
                this._hid.close();
            } catch (_) {}
            this._hid = null;
        }
    }

    isOpen() {
        return this._hid !== null;
    }

    getDeviceInfo() {
        if (!this._descriptor) return null;
        const detected = LedgerProtocol.detectLedgerModel(
            this._descriptor.productId,
            this._descriptor.product || ''
        );
        return {
            vendorId: this._descriptor.vendorId,
            productId: this._descriptor.productId,
            productName: this._descriptor.product || detected.model,
            model: detected.model,
            apduFile: detected.apduFile,
            qiApduFile: detected.qiApduFile || null,
            supportsSideload: detected.supportsSideload,
            path: this._descriptor.path
        };
    }

    async exchange(apdu, timeoutMs = 30000) {
        const run = async () => {
            if (!this._hid) {
                throw new Error('Ledger NodeHID transport is not open');
            }

            const apduBytes = apdu instanceof Uint8Array ? apdu : LedgerProtocol.hexToBytes(apdu);

            return new Promise((resolve, reject) => {
                const frames = [];
                let expectedLength = null;
                let settled = false;

                const cleanup = () => {
                    clearTimeout(timer);
                    try {
                        if (this._hid) {
                            this._hid.removeListener('data', handleData);
                            this._hid.removeListener('error', handleError);
                        }
                    } catch (_) {}
                };

                const timer = setTimeout(() => {
                    if (settled) return;
                    settled = true;
                    cleanup();
                    reject(new Error(`Ledger response timeout (${Math.round(timeoutMs / 1000)}s)`));
                }, timeoutMs);

                const handleError = (err) => {
                    if (settled) return;
                    settled = true;
                    cleanup();
                    reject(err instanceof Error ? err : new Error(String(err)));
                };

                const handleData = (rawBuf) => {
                    if (settled) return;
                    const raw = rawBuf instanceof Uint8Array ? rawBuf : new Uint8Array(rawBuf);
                    // Some platforms prepend a 1-byte Report ID (0x00) to the 64-byte HID frame
                    const frame = (raw.length === 65 && raw[0] === 0x00) ? raw.subarray(1) : raw;
                    if (frame.length < 7) return;

                    const ch = (frame[0] << 8) | frame[1];
                    if (ch !== LEDGER_HID_CHANNEL || frame[2] !== LEDGER_HID_TAG_APDU) return;

                    frames.push(new Uint8Array(frame));
                    if (frames.length === 1) {
                        expectedLength = (frame[5] << 8) | frame[6];
                    }
                    if (expectedLength === null) return;

                    let received = 0;
                    for (let i = 0; i < frames.length; i++) {
                        received += i === 0
                            ? Math.min(expectedLength, 57)
                            : Math.min(expectedLength - received, 59);
                    }

                    if (received >= expectedLength) {
                        settled = true;
                        cleanup();
                        resolve(LedgerProtocol.unwrapHidApduFrames(frames));
                    }
                };

                this._hid.on('data', handleData);
                this._hid.on('error', handleError);

                try {
                    const outFrames = LedgerProtocol.wrapHidApduFrames(apduBytes, LEDGER_HID_CHANNEL);
                    for (const frame64 of outFrames) {
                        // Prepend 0x00 Report ID (required by node-hid on Windows and safe on macOS/Linux)
                        const packet = [0x00];
                        for (let i = 0; i < frame64.length; i++) {
                            packet.push(frame64[i]);
                        }
                        this._hid.write(packet);
                    }
                } catch (writeErr) {
                    if (!settled) {
                        settled = true;
                        cleanup();
                        reject(writeErr);
                    }
                }
            });
        };

        const next = this._queue.then(run, run);
        this._queue = next.catch(() => {});
        return next;
    }

    async send(cla, ins, p1, p2, data = new Uint8Array(0), timeoutMs = 30000) {
        const payload = data instanceof Uint8Array ? data : LedgerProtocol.hexToBytes(data);
        const apdu = new Uint8Array(5 + payload.length);
        apdu[0] = cla & 0xff;
        apdu[1] = ins & 0xff;
        apdu[2] = p1 & 0xff;
        apdu[3] = p2 & 0xff;
        apdu[4] = payload.length & 0xff;
        if (payload.length > 0) apdu.set(payload, 5);

        const res = await this.exchange(apdu, timeoutMs);
        if (!res || res.length < 2) {
            throw new Error('Empty response from Ledger device');
        }
        const sw = (res[res.length - 2] << 8) | res[res.length - 1];
        if (sw !== 0x9000) {
            throw new LedgerProtocol.LedgerStatusError(sw);
        }
        return res.subarray(0, res.length - 2);
    }
}

module.exports = {
    LEDGER_WINDOWS_USAGE_PAGE,
    selectLedgerHidDevice,
    listLedgerDevices,
    LedgerNodeHIDTransport
};
