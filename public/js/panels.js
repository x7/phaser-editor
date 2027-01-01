import { $, store } from './ui.js';

// the side panels: dragging their edges, hiding them, and the Blocks and Files tabs

const KEY = 'pse:panels';
const LIMITS = { left: [200, 520], right: [260, 560], split: [18, 82] };
const SPLITTERS = {
    '#split-left': { key: 'left', axis: 'clientX', direction: 1, fallback: 268, keys: ['ArrowLeft', 'ArrowRight'] },
    '#split-right': { key: 'right', axis: 'clientX', direction: -1, fallback: 332, keys: ['ArrowLeft', 'ArrowRight'] },
    '#split-side': { key: 'split', axis: 'clientY', direction: 1, fallback: 58, keys: ['ArrowUp', 'ArrowDown'] },
};
const STEP = 16;

let sizes = store.get(KEY, {}) || {};
let onLayout = () => {};

function clamp(key, value) {
    const [min, max] = LIMITS[key];

    return Math.min(max, Math.max(min, value));
}

function setVariable(name, value) {
    const style = $('#workspace').style;
    if (value === null) {
        style.removeProperty(name);
        return;
    }
    style.setProperty(name, value);
}

function apply() {
    const width = (key) => (sizes[key] ? clamp(key, sizes[key]) + 'px' : null);
    const split = sizes.split ? clamp('split', sizes.split) : null;
    setVariable('--left', width('left'));
    setVariable('--right', width('right'));
    setVariable('--top', split && split + 'fr');
    setVariable('--bottom', split && 100 - split + 'fr');
    $('#workspace').classList.toggle('alone', Boolean(sizes.hidden));
    $('#panels-toggle').classList.toggle('active', Boolean(sizes.hidden));
    onLayout();
}

function change(key, value) {
    sizes = { ...sizes, [key]: value };
    apply();
}

function currentSize(key, fallback) {
    if (key === 'split') {
        return sizes.split || fallback;
    }

    return $(key === 'left' ? '#side' : '#inspector-panel').getBoundingClientRect().width;
}

function bindSplitter(selector, { key, axis, direction, fallback, keys }) {
    const splitter = $(selector);
    // the outline height is a share of the column, the widths are pixels
    const scale = () => (key === 'split' ? 100 / $('#side').clientHeight : 1);
    const moveBy = (start, pixels) => change(key, clamp(key, start + pixels * direction * scale()));

    splitter.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) {
            return;
        }
        event.preventDefault();
        splitter.setPointerCapture(event.pointerId);
        splitter.classList.add('dragging');
        const from = event[axis];
        const start = currentSize(key, fallback);
        const move = (moveEvent) => moveBy(start, moveEvent[axis] - from);
        const stop = () => {
            splitter.classList.remove('dragging');
            splitter.removeEventListener('pointermove', move);
            splitter.removeEventListener('pointerup', stop);
            splitter.removeEventListener('pointercancel', stop);
            store.set(KEY, sizes);
        };
        splitter.addEventListener('pointermove', move);
        splitter.addEventListener('pointerup', stop);
        splitter.addEventListener('pointercancel', stop);
    });
    splitter.addEventListener('dblclick', () => {
        change(key, null);
        store.set(KEY, sizes);
    });
    splitter.addEventListener('keydown', (event) => {
        const side = keys.indexOf(event.key);
        if (side < 0) {
            return;
        }
        // the arrow keys would also nudge the selected object
        event.preventDefault();
        event.stopPropagation();
        moveBy(currentSize(key, fallback), side ? STEP : -STEP);
        store.set(KEY, sizes);
    });
}

export function panelsHidden() {
    return Boolean(sizes.hidden);
}

export function togglePanels() {
    change('hidden', !sizes.hidden);
    store.set(KEY, sizes);
}

export function showLibrary(pane, remember = true) {
    for (const button of $('#side-tabs').children) {
        button.setAttribute('aria-selected', String(button.dataset.pane === pane));
    }
    for (const element of document.querySelectorAll('[data-for]')) {
        element.hidden = element.dataset.for !== pane;
    }
    if (remember) {
        sizes = { ...sizes, pane };
        store.set(KEY, sizes);
    }
}

// a project without images has nothing in Blocks yet, its files say more
export function pickLibrary(hasBlocks) {
    showLibrary(sizes.pane || (hasBlocks ? 'blocks' : 'files'), false);
}

export function bindPanels(layoutChanged) {
    onLayout = layoutChanged;
    for (const [selector, options] of Object.entries(SPLITTERS)) {
        bindSplitter(selector, options);
    }
    for (const button of $('#side-tabs').children) {
        button.addEventListener('click', () => showLibrary(button.dataset.pane));
    }
    $('#panels-toggle').addEventListener('click', togglePanels);
    pickLibrary(false);
    apply();
}
