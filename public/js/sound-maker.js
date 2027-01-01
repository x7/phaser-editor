import { h, icon, modal } from './ui.js';
import { editor } from './state.js';
import { SOUNDS, soundSamples, tuned, varied, wavBytes } from './sounds.js';

function slider(label, onInput) {
    const input = h('input', { type: 'range', min: -1, max: 1, step: 0.05, value: 0, 'aria-label': label });
    input.addEventListener('input', () => onInput(2 ** Number(input.value)));
    input.addEventListener('dblclick', () => {
        input.value = 0;
        onInput(1);
    });

    return { input, row: h('label', { class: 'maker-row' }, h('span', {}, label), input) };
}

function drawWave(canvas, samples) {
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent-text');
    const step = samples.length / width;
    for (let x = 0; x < width; x += 3) {
        const part = samples.subarray(Math.floor(x * step), Math.max(Math.floor((x + 3) * step), Math.floor(x * step) + 1));
        const loudest = part.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
        const size = Math.max(2, loudest * 2 * height);
        ctx.fillRect(x, (height - size) / 2, 2, size);
    }
}

// onDone gets the new file, like assets/coin.wav
export function makeSound(onDone) {
    let key = 'coin';
    let base = SOUNDS.coin;
    let pitch = 1;
    let length = 1;
    let player = null;

    const name = h('input', { type: 'text', value: key, spellcheck: 'false', 'aria-label': 'Name' });
    const wave = h('canvas', { class: 'maker-wave', width: 300, height: 72 });
    const samples = () => soundSamples(tuned(base, pitch, length));
    const file = () => new Blob([wavBytes(samples())], { type: 'audio/wav' });
    const stop = () => {
        player?.pause();
        player = null;
    };
    const play = () => {
        stop();
        drawWave(wave, samples());
        const url = URL.createObjectURL(file());
        player = new Audio(url);
        player.addEventListener('ended', () => URL.revokeObjectURL(url));
        player.play().catch(() => {});
    };

    const pitchSlider = slider('Pitch', (value) => {
        pitch = value;
        drawWave(wave, samples());
    });
    const lengthSlider = slider('Length', (value) => {
        length = value;
        drawWave(wave, samples());
    });
    for (const { input } of [pitchSlider, lengthSlider]) {
        input.addEventListener('change', play);
    }

    const buttons = Object.entries(SOUNDS).map(([id, sound]) => h('button', { class: 'maker-sound', 'data-sound': id, onclick: () => pick(id) }, icon('play'), h('span', {}, sound.label)));
    const pick = (id) => {
        if (name.value === key) {
            name.value = id;
        }
        key = id;
        base = SOUNDS[id];
        pitch = 1;
        length = 1;
        pitchSlider.input.value = 0;
        lengthSlider.input.value = 0;
        mark();
        play();
    };
    const mark = () => buttons.forEach((button) => button.classList.toggle('active', button.dataset.sound === key));
    const vary = h('button', { class: 'button', onclick: () => {
        base = varied(SOUNDS[key]);
        play();
    } }, 'Change it a little');
    const again = h('button', { class: 'button', onclick: play }, icon('play'), 'Play');

    const body = h('div', { class: 'maker' },
        h('div', { class: 'maker-sounds' }, buttons),
        h('div', { class: 'maker-side' }, wave, pitchSlider.row, lengthSlider.row,
            h('div', { class: 'row-buttons' }, again, vary),
            h('label', { class: 'maker-row' }, h('span', {}, 'Name'), name)));
    modal({
        title: 'Make a sound', width: 600, body, onClose: stop,
        actions: [{ label: 'Cancel' }, { label: 'Add sound', primary: true, run: async (close) => {
            const url = await editor.saveAsset(editor.freeAssetName(name.value || key, 'wav'), file());
            if (!url) {
                return;
            }
            close();
            onDone?.(url);
        } }],
    });
    mark();
    drawWave(wave, samples());
}
