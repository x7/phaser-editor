// Small game sounds, made from numbers instead of recordings.

const RATE = 22050;

export const SOUNDS = {
    coin: { label: 'Coin', wave: 'square', notes: [988, 1319, 1319, 1319], slide: 1, noise: 0, seconds: 0.28 },
    jump: { label: 'Jump', wave: 'square', notes: [300], slide: 2.2, noise: 0, seconds: 0.18 },
    hurt: { label: 'Hurt', wave: 'saw', notes: [300], slide: 0.35, noise: 0.4, seconds: 0.3 },
    stomp: { label: 'Stomp', wave: 'sine', notes: [260], slide: 0.35, noise: 0.15, seconds: 0.16 },
    boom: { label: 'Explosion', wave: 'sine', notes: [110], slide: 0.3, noise: 0.85, seconds: 0.6 },
    laser: { label: 'Laser', wave: 'square', notes: [1100], slide: 0.18, noise: 0, seconds: 0.2 },
    powerup: { label: 'Power up', wave: 'square', notes: [392, 523, 659, 784, 1047], slide: 1, noise: 0, seconds: 0.5 },
    click: { label: 'Click', wave: 'triangle', notes: [700], slide: 0.7, noise: 0, seconds: 0.06 },
    win: { label: 'Win', wave: 'square', notes: [523, 659, 784, 1047, 784, 1047, 1047], slide: 1, noise: 0, seconds: 1 },
    lose: { label: 'Lose', wave: 'triangle', notes: [392, 349, 311, 262, 262], slide: 1, noise: 0, seconds: 1.1 },
};

const WAVES = {
    square: (phase) => (phase < 0.5 ? 0.6 : -0.6),
    saw: (phase) => (phase * 2 - 1) * 0.8,
    sine: (phase) => Math.sin(phase * Math.PI * 2),
    triangle: (phase) => 1 - 4 * Math.abs(phase - 0.5),
};

// the same settings always sound the same
function noiseSource() {
    let seed = 7919;

    return () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 1073741823.5 - 1;
    };
}

export function soundSamples({ wave, notes, slide, noise, seconds }) {
    const ret = new Float32Array(Math.max(1, Math.round(seconds * RATE)));
    const random = noiseSource();
    const shape = WAVES[wave] || WAVES.square;
    let phase = 0;
    let hiss = 0;
    for (let idx = 0; idx < ret.length; idx++) {
        const progress = idx / ret.length;
        const note = notes[Math.floor(progress * notes.length)];
        phase = (phase + note * slide ** progress / RATE) % 1;
        hiss = hiss * 0.6 + random() * 0.4;
        const fadeIn = Math.min(1, idx / (RATE * 0.004));
        const fadeOut = (1 - progress) ** 1.5;
        ret[idx] = (shape(phase) * (1 - noise) + hiss * 1.6 * noise) * fadeIn * fadeOut * 0.45;
    }

    return ret;
}

export function wavBytes(samples) {
    const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
    const text = (offset, value) => [...value].forEach((letter, idx) => view.setUint8(offset + idx, letter.charCodeAt(0)));
    text(0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    text(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, RATE, true);
    view.setUint32(28, RATE * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    text(36, 'data');
    view.setUint32(40, samples.length * 2, true);
    samples.forEach((sample, idx) => view.setInt16(44 + idx * 2, Math.round(Math.max(-1, Math.min(1, sample)) * 32767), true));

    return new Uint8Array(view.buffer);
}

// pitch and length are factors, 1 leaves the sound as it is
export function tuned(sound, pitch, length) {
    return { ...sound, notes: sound.notes.map((note) => note * pitch), seconds: sound.seconds * length };
}

export function varied(sound) {
    const around = (value, spread) => value * (1 + (Math.random() * 2 - 1) * spread);
    const shift = around(1, 0.25);

    return { ...sound, notes: sound.notes.map((note) => note * shift * around(1, 0.06)), slide: around(sound.slide, 0.2), seconds: around(sound.seconds, 0.2) };
}
