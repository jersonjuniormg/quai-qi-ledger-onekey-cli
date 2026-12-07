// core/qrcode.js
// Standards-compliant ISO/IEC 18004 QR Code encoder (Byte mode, Error Correction Level M, Versions 1..6)
// Zero external dependencies; UMD export works in both Node.js (CLI ASCII) and Browser (HTML5 Canvas).
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.QuaiQRCode = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    // Version specifications for Error Correction Level M (ISO/IEC 18004 Table 9)
    // Supports UTF-8 byte payloads up to 106 bytes (Quai addresses are 42 bytes -> Version 3, 29x29)
    const VERSION_SPECS_M = [
        null,
        { version: 1, size: 21, dataCodewords: 16, ecPerBlock: 10, blocks: [[1, 16]], align: [] },
        { version: 2, size: 25, dataCodewords: 28, ecPerBlock: 16, blocks: [[1, 28]], align: [6, 18] },
        { version: 3, size: 29, dataCodewords: 44, ecPerBlock: 26, blocks: [[1, 44]], align: [6, 22] },
        { version: 4, size: 33, dataCodewords: 64, ecPerBlock: 18, blocks: [[2, 32]], align: [6, 26] },
        { version: 5, size: 37, dataCodewords: 86, ecPerBlock: 24, blocks: [[2, 43]], align: [6, 30] },
        { version: 6, size: 41, dataCodewords: 108, ecPerBlock: 16, blocks: [[4, 27]], align: [6, 34] }
    ];

    // GF(256) tables with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11D)
    const GF_EXP = new Uint8Array(512);
    const GF_LOG = new Uint8Array(256);
    (function initGaloisField() {
        let x = 1;
        for (let i = 0; i < 255; i++) {
            GF_EXP[i] = x;
            GF_LOG[x] = i;
            x <<= 1;
            if (x & 0x100) x ^= 0x11d;
        }
        for (let i = 255; i < 512; i++) {
            GF_EXP[i] = GF_EXP[i - 255];
        }
    })();

    function gfMul(a, b) {
        if (a === 0 || b === 0) return 0;
        return GF_EXP[GF_LOG[a] + GF_LOG[b]];
    }

    function rsGeneratorPoly(degree) {
        let poly = [1];
        for (let i = 0; i < degree; i++) {
            const next = new Array(poly.length + 1).fill(0);
            const root = GF_EXP[i];
            for (let j = 0; j < poly.length; j++) {
                next[j] ^= poly[j];
                next[j + 1] ^= gfMul(poly[j], root);
            }
            poly = next;
        }
        return poly;
    }

    function rsComputeRemainder(data, ecLength) {
        const gen = rsGeneratorPoly(ecLength);
        const rem = new Uint8Array(ecLength);
        for (let i = 0; i < data.length; i++) {
            const factor = data[i] ^ rem[0];
            for (let j = 0; j < ecLength - 1; j++) {
                rem[j] = rem[j + 1] ^ gfMul(gen[j + 1], factor);
            }
            rem[ecLength - 1] = gfMul(gen[ecLength], factor);
        }
        return rem;
    }

    function toUtf8Bytes(str) {
        if (typeof TextEncoder !== 'undefined') {
            return Array.from(new TextEncoder().encode(str));
        }
        if (typeof Buffer !== 'undefined') {
            return Array.from(Buffer.from(str, 'utf8'));
        }
        const bytes = [];
        for (let i = 0; i < str.length; i++) {
            bytes.push(str.charCodeAt(i) & 0xff);
        }
        return bytes;
    }

    function selectVersion(byteLen) {
        // Byte mode overhead for versions 1..6: 4 bits mode + 8 bits length = 12 bits
        for (let v = 1; v < VERSION_SPECS_M.length; v++) {
            const spec = VERSION_SPECS_M[v];
            if (12 + byteLen * 8 <= spec.dataCodewords * 8) {
                return spec;
            }
        }
        throw new Error('Payload too long for QR Code versions 1..6');
    }

    function encodeDataCodewords(bytes, spec) {
        const bits = [];
        const pushBits = (val, len) => {
            for (let i = len - 1; i >= 0; i--) {
                bits.push((val >>> i) & 1);
            }
        };

        // Mode indicator: Byte mode (0100)
        pushBits(0b0100, 4);
        // Character count indicator (8 bits for versions 1..9)
        pushBits(bytes.length, 8);
        // Data bytes
        for (let i = 0; i < bytes.length; i++) {
            pushBits(bytes[i], 8);
        }

        const totalDataBits = spec.dataCodewords * 8;
        // Terminator (up to 4 zero bits)
        const terminatorLen = Math.min(4, totalDataBits - bits.length);
        for (let i = 0; i < terminatorLen; i++) bits.push(0);

        // Pad to byte boundary
        while (bits.length % 8 !== 0) bits.push(0);

        const codewords = [];
        for (let i = 0; i < bits.length; i += 8) {
            let b = 0;
            for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
            codewords.push(b);
        }

        // Pad codewords alternating 0xEC and 0x11
        let padToggle = true;
        while (codewords.length < spec.dataCodewords) {
            codewords.push(padToggle ? 0xec : 0x11);
            padToggle = !padToggle;
        }

        return codewords;
    }

    function buildInterleavedBitStream(dataCodewords, spec) {
        const dataBlocks = [];
        const ecBlocks = [];
        let offset = 0;

        for (let g = 0; g < spec.blocks.length; g++) {
            const [count, blockDataLen] = spec.blocks[g];
            for (let b = 0; b < count; b++) {
                const slice = dataCodewords.slice(offset, offset + blockDataLen);
                offset += blockDataLen;
                dataBlocks.push(slice);
                ecBlocks.push(rsComputeRemainder(slice, spec.ecPerBlock));
            }
        }

        const finalBytes = [];
        const maxDataLen = Math.max(...dataBlocks.map(b => b.length));
        for (let i = 0; i < maxDataLen; i++) {
            for (let b = 0; b < dataBlocks.length; b++) {
                if (i < dataBlocks[b].length) finalBytes.push(dataBlocks[b][i]);
            }
        }
        for (let i = 0; i < spec.ecPerBlock; i++) {
            for (let b = 0; b < ecBlocks.length; b++) {
                finalBytes.push(ecBlocks[b][i]);
            }
        }

        const bitStream = [];
        for (let i = 0; i < finalBytes.length; i++) {
            for (let bit = 7; bit >= 0; bit--) {
                bitStream.push((finalBytes[i] >>> bit) & 1);
            }
        }
        return bitStream;
    }

    function computeFormatBits(maskPattern) {
        // EC Level M = 00 (2 bits) + 3-bit mask pattern
        const data = (0b00 << 3) | (maskPattern & 0b111);
        let rem = data << 10;
        const poly = 0x537;
        for (let i = 14; i >= 10; i--) {
            if ((rem >>> i) & 1) {
                rem ^= poly << (i - 10);
            }
        }
        return ((data << 10) | rem) ^ 0x5412;
    }

    function applyFormatBits(modules, isFunction, size, maskPattern) {
        const format = computeFormatBits(maskPattern);
        const setFn = (r, c, dark) => {
            modules[r][c] = dark;
            isFunction[r][c] = true;
        };

        // Copy 1 (top-left): bit 14 (MSB) -> bit 0 (LSB)
        const copy1Coords = [
            [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
            [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
        ];
        // Copy 2 (bottom-left & top-right): bit 14 (MSB) -> bit 0 (LSB)
        const copy2Coords = [
            [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8],
            [size - 5, 8], [size - 6, 8], [size - 7, 8],
            [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5],
            [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1]
        ];

        for (let i = 0; i < 15; i++) {
            const dark = Boolean((format >>> (14 - i)) & 1);
            const [r1, c1] = copy1Coords[i];
            const [r2, c2] = copy2Coords[i];
            setFn(r1, c1, dark);
            setFn(r2, c2, dark);
        }
    }

    function setupFunctionPatterns(spec) {
        const size = spec.size;
        const modules = Array.from({ length: size }, () => new Array(size).fill(false));
        const isFunction = Array.from({ length: size }, () => new Array(size).fill(false));

        const setFn = (r, c, dark) => {
            if (r >= 0 && r < size && c >= 0 && c < size) {
                modules[r][c] = dark;
                isFunction[r][c] = true;
            }
        };

        // Timing patterns
        for (let i = 0; i < size; i++) {
            setFn(6, i, i % 2 === 0);
            setFn(i, 6, i % 2 === 0);
        }

        // Finder patterns + 1-module white separators
        const drawFinder = (topR, topC) => {
            for (let dr = -1; dr <= 7; dr++) {
                for (let dc = -1; dc <= 7; dc++) {
                    const r = topR + dr;
                    const c = topC + dc;
                    if (r < 0 || r >= size || c < 0 || c >= size) continue;
                    const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
                    const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
                    const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
                    setFn(r, c, inOuter && (onBorder || inCenter));
                }
            }
        };

        drawFinder(0, 0);
        drawFinder(0, size - 7);
        drawFinder(size - 7, 0);

        // Alignment patterns
        const align = spec.align;
        for (let i = 0; i < align.length; i++) {
            for (let j = 0; j < align.length; j++) {
                const cr = align[i];
                const cc = align[j];
                // Skip alignment patterns overlapping the three finder regions
                if ((cr <= 8 && cc <= 8) || (cr <= 8 && cc >= size - 9) || (cr >= size - 9 && cc <= 8)) {
                    continue;
                }
                for (let dr = -2; dr <= 2; dr++) {
                    for (let dc = -2; dc <= 2; dc++) {
                        const dist = Math.max(Math.abs(dr), Math.abs(dc));
                        setFn(cr + dr, cc + dc, dist === 0 || dist === 2);
                    }
                }
            }
        }

        // Fixed dark module
        setFn(size - 8, 8, true);

        // Reserve format info slots
        applyFormatBits(modules, isFunction, size, 0);

        return { modules, isFunction };
    }

    function placeDataBits(modules, isFunction, size, bitStream) {
        let bitIdx = 0;
        let upward = true;

        for (let right = size - 1; right >= 1; right -= 2) {
            if (right === 6) right = 5; // Skip vertical timing pattern column
            for (let step = 0; step < size; step++) {
                const r = upward ? (size - 1 - step) : step;
                for (let dx = 0; dx < 2; dx++) {
                    const c = right - dx;
                    if (!isFunction[r][c]) {
                        modules[r][c] = bitIdx < bitStream.length ? Boolean(bitStream[bitIdx]) : false;
                        bitIdx++;
                    }
                }
            }
            upward = !upward;
        }
    }

    function shouldInvert(mask, r, c) {
        switch (mask) {
            case 0: return (r + c) % 2 === 0;
            case 1: return r % 2 === 0;
            case 2: return c % 3 === 0;
            case 3: return (r + c) % 3 === 0;
            case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
            case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
            case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
            case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
            default: return false;
        }
    }

    function applyMask(baseModules, isFunction, size, mask) {
        const out = Array.from({ length: size }, (_, r) =>
            baseModules[r].map((val, c) => (!isFunction[r][c] && shouldInvert(mask, r, c)) ? !val : val)
        );
        applyFormatBits(out, isFunction, size, mask);
        return out;
    }

    function penaltyScore(modules) {
        const size = modules.length;
        let penalty = 0;

        // Rule 1: Adjacent modules in row/column with same color
        for (let r = 0; r < size; r++) {
            let runColor = modules[r][0];
            let runLen = 1;
            for (let c = 1; c < size; c++) {
                if (modules[r][c] === runColor) {
                    runLen++;
                } else {
                    if (runLen >= 5) penalty += 3 + (runLen - 5);
                    runColor = modules[r][c];
                    runLen = 1;
                }
            }
            if (runLen >= 5) penalty += 3 + (runLen - 5);
        }
        for (let c = 0; c < size; c++) {
            let runColor = modules[0][c];
            let runLen = 1;
            for (let r = 1; r < size; r++) {
                if (modules[r][c] === runColor) {
                    runLen++;
                } else {
                    if (runLen >= 5) penalty += 3 + (runLen - 5);
                    runColor = modules[r][c];
                    runLen = 1;
                }
            }
            if (runLen >= 5) penalty += 3 + (runLen - 5);
        }

        // Rule 2: 2x2 blocks of same color
        for (let r = 0; r < size - 1; r++) {
            for (let c = 0; c < size - 1; c++) {
                const v = modules[r][c];
                if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
                    penalty += 3;
                }
            }
        }

        // Rule 3: Finder-like 1:1:3:1:1 patterns
        const matchPattern = (arr, start) => {
            const p1 = [true, false, true, true, true, false, true, false, false, false, false];
            const p2 = [false, false, false, false, true, false, true, true, true, false, true];
            let m1 = true;
            let m2 = true;
            for (let k = 0; k < 11; k++) {
                if (arr[start + k] !== p1[k]) m1 = false;
                if (arr[start + k] !== p2[k]) m2 = false;
            }
            return (m1 ? 40 : 0) + (m2 ? 40 : 0);
        };
        for (let r = 0; r < size; r++) {
            for (let c = 0; c <= size - 11; c++) {
                penalty += matchPattern(modules[r], c);
            }
        }
        for (let c = 0; c < size; c++) {
            const colArr = new Array(size);
            for (let r = 0; r < size; r++) colArr[r] = modules[r][c];
            for (let r = 0; r <= size - 11; r++) {
                penalty += matchPattern(colArr, r);
            }
        }

        // Rule 4: Dark/light ratio balance
        let darkCount = 0;
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                if (modules[r][c]) darkCount++;
            }
        }
        const percent = (darkCount * 100) / (size * size);
        const k = Math.floor(Math.abs(percent - 50) / 5);
        penalty += k * 10;

        return penalty;
    }

    function generateMatrix(text) {
        const bytes = toUtf8Bytes(String(text || ''));
        const spec = selectVersion(bytes.length);
        const dataCodewords = encodeDataCodewords(bytes, spec);
        const bitStream = buildInterleavedBitStream(dataCodewords, spec);
        const { modules, isFunction } = setupFunctionPatterns(spec);
        placeDataBits(modules, isFunction, spec.size, bitStream);

        let bestMatrix = null;
        let bestPenalty = Infinity;
        for (let mask = 0; mask < 8; mask++) {
            const candidate = applyMask(modules, isFunction, spec.size, mask);
            const score = penaltyScore(candidate);
            if (score < bestPenalty) {
                bestPenalty = score;
                bestMatrix = candidate;
            }
        }
        return bestMatrix;
    }

    function renderCanvas(canvas, text, options) {
        const opts = options || {};
        const quietZone = typeof opts.quietZone === 'number' ? opts.quietZone : 4;
        const darkColor = opts.darkColor || '#000000';
        const lightColor = opts.lightColor || '#FFFFFF';

        const matrix = generateMatrix(text);
        const count = matrix.length;
        const totalModules = count + quietZone * 2;

        const ctx = canvas.getContext('2d');
        const size = Math.min(canvas.width, canvas.height);
        const scale = Math.floor(size / totalModules);
        const actualSize = scale * totalModules;
        const offset = Math.floor((size - actualSize) / 2);

        ctx.fillStyle = lightColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = darkColor;
        for (let r = 0; r < count; r++) {
            for (let c = 0; c < count; c++) {
                if (matrix[r][c]) {
                    ctx.fillRect(
                        offset + (c + quietZone) * scale,
                        offset + (r + quietZone) * scale,
                        scale,
                        scale
                    );
                }
            }
        }
    }

    // Compact UTF-8 half-block renderer for terminal display (white background / black modules via inverse)
    function renderAscii(text, quietZone) {
        const qz = typeof quietZone === 'number' ? quietZone : 2;
        const matrix = generateMatrix(text);
        const size = matrix.length;
        const total = size + qz * 2;

        const isDark = (r, c) => {
            const mr = r - qz;
            const mc = c - qz;
            if (mr < 0 || mr >= size || mc < 0 || mc >= size) return false;
            return matrix[mr][mc];
        };

        // Light modules rendered as filled bright blocks so phones scan cleanly on dark terminals
        const lines = [];
        for (let r = 0; r < total; r += 2) {
            let line = '';
            for (let c = 0; c < total; c++) {
                const topLight = !isDark(r, c);
                const bottomLight = r + 1 < total ? !isDark(r + 1, c) : true;
                if (topLight && bottomLight) line += '█';
                else if (topLight && !bottomLight) line += '▀';
                else if (!topLight && bottomLight) line += '▄';
                else line += ' ';
            }
            lines.push(line);
        }
        return lines.join('\n');
    }

    return {
        generateMatrix,
        renderCanvas,
        renderAscii
    };
}));
