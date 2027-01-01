import { h, icon, modal, confirmDialog, plural } from './ui.js';
import { editor, projectFileUrl } from './state.js';
import { withDotSize, dotSize } from './png.js';

const MAX_DOTS = 64;
const AREA = 448;
const SHAPE_FIELDS = ['fillAlpha', 'stroke', 'strokeWidth', 'strokeAlpha'];
const PALETTE = [
    '#ffffff', '#c3ccd9', '#8b98ad', '#56657d', '#2f3a4d', '#10141c',
    '#f6c6a0', '#d99a6c', '#a9683f', '#6f4327', '#43281a', '#f4e3a1',
    '#e9c23c', '#e5743a', '#d0545c', '#8f2f45', '#e68ab8', '#a566c4',
    '#5d4bb0', '#4f86c6', '#6cc7e0', '#8fd694', '#5fae74', '#2f6b4a',
];
const TOOLS = {
    pencil: { label: 'Pencil', key: 'b' },
    eraser: { label: 'Eraser', key: 'e' },
    bucket: { label: 'Fill', key: 'f' },
    picker: { label: 'Pick a colour', key: 'i' },
};

function blankDots(cols, rows) {
    return Array.from({ length: cols * rows }, () => '');
}

function paintDots(ctx, { dots, cols }, size) {
    dots.forEach((color, idx) => {
        if (color) {
            ctx.fillStyle = color;
            ctx.fillRect((idx % cols) * size, Math.floor(idx / cols) * size, size, size);
        }
    });
}

async function pngOf(picture, size) {
    const canvas = h('canvas', { width: picture.cols * size, height: picture.rows * size });
    paintDots(canvas.getContext('2d'), picture, size);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));

    return new Blob([withDotSize(new Uint8Array(await blob.arrayBuffer()), size)], { type: 'image/png' });
}

// the colour there is most of
function mainColor(dots) {
    const counts = new Map();
    for (const color of dots.filter(Boolean)) {
        counts.set(color, (counts.get(color) || 0) + 1);
    }

    return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

// every dot on the way, a fast mouse skips some
function dotsBetween(from, to) {
    const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y), 1);

    return Array.from({ length: steps + 1 }, (_, idx) => ({
        x: Math.round(from.x + (to.x - from.x) * idx / steps),
        y: Math.round(from.y + (to.y - from.y) * idx / steps),
    }));
}

class Board {
    constructor(picture, onChange) {
        this.picture = picture;
        this.onChange = onChange;
        this.undoSteps = [];
        this.redoSteps = [];
        this.tool = 'pencil';
        this.color = mainColor(picture.dots) || PALETTE[13];
        this.mirror = false;
        this.canvas = h('canvas', { class: 'draw-board', tabindex: 0 });
        this.canvas.addEventListener('pointerdown', (event) => this.press(event));
        this.canvas.addEventListener('pointermove', (event) => this.move(event));
        this.canvas.addEventListener('pointerup', () => this.release());
        this.canvas.addEventListener('pointercancel', () => this.release());
        this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
        this.render();
    }

    get isDirty() {
        return this.undoSteps.length > 0;
    }

    remember() {
        const { dots, cols, rows } = this.picture;
        this.undoSteps.push({ dots: dots.slice(), cols, rows });
        this.redoSteps = [];
    }

    travel(from, to) {
        const step = from.pop();
        if (step) {
            to.push({ ...this.picture });
            Object.assign(this.picture, step);
            this.render();
        }
    }

    dotAt(event) {
        const bounds = this.canvas.getBoundingClientRect();

        return {
            x: Math.floor((event.clientX - bounds.left) / bounds.width * this.picture.cols),
            y: Math.floor((event.clientY - bounds.top) / bounds.height * this.picture.rows),
        };
    }

    colorAt({ x, y }) {
        const { dots, cols, rows } = this.picture;

        return x >= 0 && y >= 0 && x < cols && y < rows ? dots[y * cols + x] : null;
    }

    put({ x, y }, color) {
        const { dots, cols } = this.picture;
        for (const column of this.mirror ? [x, cols - 1 - x] : [x]) {
            if (this.colorAt({ x: column, y }) !== null) {
                dots[y * cols + column] = color;
            }
        }
    }

    flood(start, color) {
        const old = this.colorAt(start);
        if (old === null || old === color) {
            return;
        }
        const open = [start];
        while (open.length) {
            const { x, y } = open.pop();
            if (this.colorAt({ x, y }) !== old) {
                continue;
            }
            this.picture.dots[y * this.picture.cols + x] = color;
            open.push({ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 });
        }
    }

    press(event) {
        event.preventDefault();
        this.canvas.focus();
        const dot = this.dotAt(event);
        if (this.tool === 'picker') {
            this.color = this.colorAt(dot) || this.color;
            this.tool = 'pencil';
            this.onChange();
            return;
        }
        const color = event.button === 2 || this.tool === 'eraser' ? '' : this.color;
        this.remember();
        if (this.tool === 'bucket') {
            this.flood(dot, color);
            this.render();
            return;
        }
        this.canvas.setPointerCapture(event.pointerId);
        this.stroke = { last: dot, color };
        this.put(dot, color);
        this.render();
    }

    move(event) {
        if (!this.stroke) {
            return;
        }
        const dot = this.dotAt(event);
        for (const step of dotsBetween(this.stroke.last, dot)) {
            this.put(step, this.stroke.color);
        }
        this.stroke.last = dot;
        this.render();
    }

    release() {
        this.stroke = null;
    }

    shift(byX, byY) {
        this.remember();
        const { dots, cols, rows } = this.picture;
        this.picture.dots = dots.map((_, idx) => this.pick(dots, idx % cols - byX, Math.floor(idx / cols) - byY, cols, rows));
        this.render();
    }

    pick(dots, x, y, cols, rows) {
        return x >= 0 && y >= 0 && x < cols && y < rows ? dots[y * cols + x] : '';
    }

    resize(cols, rows) {
        this.remember();
        const old = this.picture;
        const dots = blankDots(cols, rows).map((_, idx) => this.pick(old.dots, idx % cols, Math.floor(idx / cols), old.cols, old.rows));
        Object.assign(old, { dots, cols, rows });
        this.render();
    }

    clear() {
        this.remember();
        this.picture.dots = blankDots(this.picture.cols, this.picture.rows);
        this.render();
    }

    drawGrid(ctx, size) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
        for (let x = 1; x < this.picture.cols; x++) {
            ctx.fillRect(x * size, 0, 1, this.canvas.height);
        }
        for (let y = 1; y < this.picture.rows; y++) {
            ctx.fillRect(0, y * size, this.canvas.width, 1);
        }
    }

    render() {
        const { cols, rows } = this.picture;
        const size = Math.max(4, Math.floor(AREA / Math.max(cols, rows)));
        const ctx = this.canvas.getContext('2d');
        this.canvas.width = cols * size;
        this.canvas.height = rows * size;
        for (let idx = 0; idx < cols * rows; idx++) {
            const x = idx % cols;
            const y = Math.floor(idx / cols);
            ctx.fillStyle = (x + y) % 2 ? '#262b33' : '#20242b';
            ctx.fillRect(x * size, y * size, size, size);
        }
        paintDots(ctx, this.picture, size);
        this.drawGrid(ctx, size);
        if (this.mirror) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
            ctx.fillRect(cols * size / 2 - 0.5, 0, 1, rows * size);
        }
        this.onChange();
    }
}

function sizeInput(label, value, onChange) {
    const input = h('input', { type: 'number', min: 1, max: MAX_DOTS, value, 'aria-label': label });
    input.addEventListener('change', () => {
        input.value = Math.max(1, Math.min(MAX_DOTS, Math.round(Number(input.value)) || 1));
        onChange();
    });

    return input;
}

// keys work while the cursor isn't in a field
function bindKeys(dialog, board, redraw) {
    const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    dialog.addEventListener('keydown', (event) => {
        if (/^(INPUT|SELECT)$/.test(event.target.tagName) && event.target.type !== 'color') {
            return;
        }
        const key = event.key.toLowerCase();
        if ((event.ctrlKey || event.metaKey) && key === 'z') {
            event.preventDefault();
            board.travel(...(event.shiftKey ? [board.redoSteps, board.undoSteps] : [board.undoSteps, board.redoSteps]));
            return;
        }
        if (event.ctrlKey || event.metaKey || event.altKey) {
            return;
        }
        if (moves[event.key]) {
            event.preventDefault();
            board.shift(...moves[event.key]);
            return;
        }
        const tool = Object.keys(TOOLS).find((name) => TOOLS[name].key === key);
        if (tool) {
            board.tool = tool;
            redraw();
        }
        if (key === 'm') {
            board.mirror = !board.mirror;
            board.render();
        }
    });
}

function openBoard({ title, picture, size, isNew, name, extra, saveLabel = 'Save', onSave }) {
    let redraw = () => {};
    const board = new Board(picture, () => redraw());
    const button = (glyph, label, run) => h('button', { class: 'draw-tool', title: label, 'aria-label': label, onclick: run }, icon(glyph));
    const tools = Object.entries(TOOLS).map(([id, tool]) => {
        const ret = button(id, `${tool.label} (${tool.key.toUpperCase()})`, () => {
            board.tool = id;
            redraw();
        });
        ret.dataset.tool = id;

        return ret;
    });
    const mirror = button('mirror', 'Mirror: draw both halves at once (M)', () => {
        board.mirror = !board.mirror;
        board.render();
    });
    const undo = button('undo', 'Undo (Ctrl+Z)', () => board.travel(board.undoSteps, board.redoSteps));
    const redo = button('redo', 'Redo (Ctrl+Shift+Z)', () => board.travel(board.redoSteps, board.undoSteps));
    const clear = button('remove', 'Clear everything', () => board.clear());

    const custom = h('input', { type: 'color', class: 'draw-custom', title: 'Any other colour' });
    custom.addEventListener('input', () => setColor(custom.value));
    const swatches = PALETTE.map((color) => h('button', { class: 'draw-color', style: `background: ${color}`, title: color, 'aria-label': color, onclick: () => setColor(color) }));
    const setColor = (color) => {
        board.color = color;
        if (board.tool === 'eraser' || board.tool === 'picker') {
            board.tool = 'pencil';
        }
        redraw();
    };

    const preview = h('canvas', { class: 'draw-preview' });
    const nameInput = isNew ? h('input', { type: 'text', value: name, spellcheck: 'false', 'aria-label': 'Name' }) : null;
    const resize = () => board.resize(Number(wide.value), Number(high.value));
    const wide = sizeInput('Width in dots', picture.cols, resize);
    const high = sizeInput('Height in dots', picture.rows, resize);
    redraw = () => {
        tools.forEach((tool) => tool.classList.toggle('active', tool.dataset.tool === board.tool));
        mirror.classList.toggle('active', board.mirror);
        undo.disabled = !board.undoSteps.length;
        redo.disabled = !board.redoSteps.length;
        swatches.forEach((swatch) => swatch.classList.toggle('active', swatch.title === board.color));
        custom.value = board.color;
        wide.value = picture.cols;
        high.value = picture.rows;
        preview.width = picture.cols * size;
        preview.height = picture.rows * size;
        paintDots(preview.getContext('2d'), picture, size);
    };

    const side = h('div', { class: 'draw-side' },
        h('div', { class: 'draw-tools' }, tools, mirror),
        h('div', { class: 'draw-tools' }, undo, redo, clear),
        h('div', { class: 'draw-colors' }, swatches), custom,
        h('div', { class: 'draw-in-game' }, preview),
        isNew ? h('label', { class: 'maker-row' }, h('span', {}, 'Size'), h('span', { class: 'draw-size' }, wide, '×', high)) : null,
        isNew ? h('label', { class: 'maker-row' }, h('span', {}, 'Name'), nameInput) : null,
        extra || null);
    const { dialog } = modal({
        title, width: 730, body: h('div', { class: 'draw' }, h('div', { class: 'draw-stage' }, board.canvas), side),
        canClose: () => !board.isDirty || confirmDialog('Throw this drawing away?', 'It hasn\'t been saved.', 'Throw away'),
        actions: [{ label: 'Cancel' }, { label: saveLabel, primary: true, run: async (close) => {
            if (!picture.dots.some(Boolean)) {
                editor.setStatus('The drawing is still empty', 'error');
                return;
            }
            if (await onSave(await pngOf(picture, size), nameInput?.value.trim())) {
                close();
            }
        } }],
    });
    bindKeys(dialog, board, redraw);
    redraw();
    // the dialog puts the cursor in the first field
    setTimeout(() => board.canvas.focus(), 0);
}

export function drawPicture() {
    openBoard({
        title: 'Draw a picture', picture: { cols: 16, rows: 16, dots: blankDots(16, 16) }, size: 4, isNew: true, name: 'picture', saveLabel: 'Add to the scene',
        onSave: async (file, name) => {
            const url = await editor.saveAsset(editor.freeAssetName(name || 'picture', 'png'), file);
            if (url) {
                editor.addImage(url, editor.area.width / 2, editor.area.height / 2);
            }

            return url;
        },
    });
}

export async function editPicture(url) {
    const response = await fetch(projectFileUrl(url), { cache: 'no-store' });
    const bytes = new Uint8Array(await response.arrayBuffer());
    const image = await createImageBitmap(new Blob([bytes]), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const size = dotSize(bytes) || 1;
    const cols = Math.round(image.width / size);
    const rows = Math.round(image.height / size);
    if (cols > MAX_DOTS || rows > MAX_DOTS) {
        editor.setStatus(`This picture is ${image.width}×${image.height}. Only pictures up to ${MAX_DOTS}×${MAX_DOTS} can be edited here`, 'error');
        return;
    }
    const canvas = h('canvas', { width: image.width, height: image.height });
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const middle = Math.floor(size / 2);
    const dots = blankDots(cols, rows).map((_, idx) => {
        const [r, g, b, a] = ctx.getImageData((idx % cols) * size + middle, Math.floor(idx / cols) * size + middle, 1, 1).data;

        return a < 128 ? '' : '#' + [r, g, b].map((part) => part.toString(16).padStart(2, '0')).join('');
    });
    openBoard({
        title: 'Edit ' + url.replace('assets/', ''), picture: { cols, rows, dots }, size,
        onSave: (file) => editor.saveAsset(url.replace('assets/', ''), file),
    });
}

// long ones, like a floor, get a square that repeats
function planFor(object) {
    const { width, height } = object;
    const isLong = Math.max(width, height) / Math.min(width, height) >= 3;
    const area = isLong ? { width: Math.min(width, height), height: Math.min(width, height) } : { width, height };
    const size = Math.max(1, Math.round(Math.max(area.width, area.height) / 16));
    const dotsIn = (length) => Math.max(1, Math.min(MAX_DOTS, Math.round(length / size)));

    return { isLong, size, cols: dotsIn(area.width), rows: dotsIn(area.height) };
}

function startDots(object, { cols, rows, isLong }) {
    const isInside = (x, y) => ((x + 0.5) / cols * 2 - 1) ** 2 + ((y + 0.5) / rows * 2 - 1) ** 2 <= 1;

    return blankDots(cols, rows).map((_, idx) => (object.type === 'rectangle' || isLong || isInside(idx % cols, Math.floor(idx / cols)) ? object.fill : ''));
}

function looksLike(object, { isLong }) {
    const across = Math.min(object.width, object.height);

    return (other) => other.type === object.type && other.fill === object.fill && (isLong
        ? planFor(other).isLong && Math.min(other.width, other.height) === across
        : other.width === object.width && other.height === object.height);
}

function toImage(object, url, plan, fill) {
    const { width, height, fillAlpha = 1, alpha = 1 } = object;
    for (const key of SHAPE_FIELDS) {
        delete object[key];
    }
    // the fill stays as the colour it bursts into
    Object.assign(object, { type: 'image', asset: url, originX: object.originX ?? 0.5, originY: object.originY ?? 0.5, flipX: false, flipY: false, tint: '#ffffff', fill, alpha: alpha * fillAlpha });
    const round = (value) => Math.round(value * 10000) / 10000;
    if (plan.isLong) {
        const scale = round(Math.min(width, height) / (plan.rows * plan.size));
        Object.assign(object, { tile: true, tileScaleX: scale, tileScaleY: scale });
        return;
    }
    object.scaleX = round((object.scaleX ?? 1) * width / (plan.cols * plan.size));
    object.scaleY = round((object.scaleY ?? 1) * height / (plan.rows * plan.size));
    delete object.width;
    delete object.height;
}

// the object keeps its id, so its name, rules, behaviour and physics stay
export function drawOver(object) {
    const plan = planFor(object);
    const alike = editor.doc.objects.filter(looksLike(object, plan));
    const all = h('input', { type: 'checkbox', checked: true });
    const extra = alike.length > 1 ? h('label', { class: 'check' }, all, `Use it for all ${alike.length} that look the same`) : null;
    const name = object.name.replace(/\d+$/, '') || object.name;
    const picture = { cols: plan.cols, rows: plan.rows, dots: startDots(object, plan) };
    openBoard({
        title: 'Draw ' + (alike.length > 1 ? name : object.name), picture, size: plan.size, extra, saveLabel: 'Use this picture',
        onSave: async (file) => {
            const url = await editor.saveAsset(editor.freeAssetName(name, 'png'), file);
            if (!url) {
                return null;
            }
            const ids = new Set(extra && all.checked ? alike.map((item) => item.id) : [object.id]);
            editor.change('Draw ' + plural(ids.size, 'object'), (doc) => {
                for (const item of doc.objects.filter(({ id }) => ids.has(id))) {
                    toImage(item, url, plan, mainColor(picture.dots));
                }
            });

            return url;
        },
    });
}
