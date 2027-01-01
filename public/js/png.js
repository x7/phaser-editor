// A drawing is saved bigger than it was drawn. How many pixels one dot takes is kept
// inside the .png, so it can be opened again dot by dot.

const KEY = 'pixel-size';
const HEADER_END = 33;

function crc32(bytes) {
    let crc = -1;
    for (const byte of bytes) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit++) {
            crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
        }
    }

    return ~crc >>> 0;
}

export function withDotSize(bytes, size) {
    const body = new TextEncoder().encode(`tEXt${KEY}\0${size}`);
    const chunk = new Uint8Array(body.length + 8);
    const view = new DataView(chunk.buffer);
    view.setUint32(0, body.length - 4);
    chunk.set(body, 4);
    view.setUint32(body.length + 4, crc32(body));

    const ret = new Uint8Array(bytes.length + chunk.length);
    ret.set(bytes.subarray(0, HEADER_END));
    ret.set(chunk, HEADER_END);
    ret.set(bytes.subarray(HEADER_END), HEADER_END + chunk.length);

    return ret;
}

// null when the picture wasn't drawn here
export function dotSize(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 8;
    while (offset + 8 <= bytes.length) {
        const length = view.getUint32(offset);
        const text = new TextDecoder('latin1').decode(bytes.subarray(offset + 4, offset + 8 + Math.min(length, 40)));
        if (text.startsWith(`tEXt${KEY}\0`)) {
            return Number(text.slice(KEY.length + 5)) || null;
        }
        offset += length + 12;
    }

    return null;
}
