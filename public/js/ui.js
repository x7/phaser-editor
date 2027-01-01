import { fullHex } from './shared.js';

export const $ = (selector, root = document) => root.querySelector(selector);

const PROPS = { class: 'className', html: 'innerHTML', value: 'value' };

function setAttribute(node, key, value) {
    if (key.startsWith('on')) {
        node.addEventListener(key.slice(2), value);
        return;
    }
    if (key === 'checked') {
        node.checked = Boolean(value);
        return;
    }
    if (PROPS[key]) {
        node[PROPS[key]] = value;
        return;
    }
    node.setAttribute(key, value === true ? '' : value);
}

export function h(tag, attributes = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attributes || {})) {
        if (value === undefined || value === null || value === false) {
            continue;
        }
        setAttribute(node, key, value);
    }
    for (const child of children.flat(Infinity)) {
        if (child !== null && child !== undefined && child !== false) {
            node.append(child instanceof Node ? child : document.createTextNode(child));
        }
    }

    return node;
}

const PATHS = {
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" class="line"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.4 6.4C3.7 8.2 2 12 2 12s4 7 10 7c1.6 0 3-.4 4.3-1" class="line"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" class="line"/>',
    unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2" class="line"/>',
    plus: '<path d="M12 5v14M5 12h14" class="line"/>',
    remove: '<path d="M7 7l10 10M17 7 7 17" class="line"/>',
    close: '<path d="M6 6l12 12M18 6L6 18" class="line"/>',
    play: '<path d="M7 4.5l12 7.5-12 7.5z"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    sound: '<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" class="line"/>',
    muted: '<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4zM16 9.5l5 5M21 9.5l-5 5" class="line"/>',
    phone: '<rect x="7" y="3" width="10" height="18" rx="2.5" class="line"/><path d="M11 18h2" class="line"/>',
    pencil: '<path d="M5 19l1-4.2L16.2 4.6a1.6 1.6 0 0 1 2.3 0l.9.9a1.6 1.6 0 0 1 0 2.3L9.2 18zM14 7l3 3" class="line"/>',
    eraser: '<path d="M9 19l-4.3-4.3a1.6 1.6 0 0 1 0-2.3l7.8-7.8a1.6 1.6 0 0 1 2.3 0l4.6 4.6a1.6 1.6 0 0 1 0 2.3L12 19zM9 8l7 7M8 19h12" class="line"/>',
    bucket: '<path d="M11 4.5 4.5 11a1.4 1.4 0 0 0 0 2l5.5 5.5a1.4 1.4 0 0 0 2 0L18.5 12zM5 12h13" class="line"/><path d="M20 14.5c1 1.5 1.6 2.4 1.6 3.2a1.6 1.6 0 0 1-3.2 0c0-.8.6-1.7 1.6-3.2z"/>',
    picker: '<path d="M13 7l4 4M14.5 8.5 6 17l-1.5 2.5L7 18l8.5-8.5M14 6l2-2a1.8 1.8 0 0 1 2.6 0l1.4 1.4a1.8 1.8 0 0 1 0 2.6l-2 2z" class="line"/>',
    mirror: '<path d="M12 4v16M9 8l-5 8h5zM15 8l5 8h-5z" class="line"/>',
    undo: '<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" class="line"/>',
    redo: '<path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" class="line"/>',
    controls: '<path d="M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z" class="line"/>',
    camera: '<rect x="3" y="7" width="12" height="10" rx="2" class="line"/><path d="m15 11 6-3.5v9L15 13z" class="line"/>',
    motion: '<path d="M3 12c2.5-7 5-7 7 0s4.5 7 7 0l1-2.5M21 12.5 18.2 9l-3.7 2.3" class="line"/>',
    code: '<path d="M9 7l-5 5 5 5M15 7l5 5-5 5" class="line"/>',
    dots: '<circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5" class="line"/><circle cx="9" cy="10" r="1.6" class="line"/><path d="m4 17 4.5-4 3.5 3 3-2.5 5 4" class="line"/>',
    text: '<path d="M5 7.5V5h14v2.5M12 5v14M9.5 19h5" class="line"/>',
    rectangle: '<rect x="4" y="5.5" width="16" height="13" rx="1.5" class="line"/>',
    ellipse: '<circle cx="12" cy="12" r="8" class="line"/>',
    zone: '<rect x="4" y="5.5" width="16" height="13" rx="1.5" class="dashed"/>',
    point: '<circle cx="12" cy="12" r="5" class="line"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4" class="line"/>',
    move: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M21 12l-3-3M21 12l-3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3" class="line"/>',
    tag: '<path d="M4 11.5V5a1 1 0 0 1 1-1h6.5L20 12.5 12.5 20z" class="line"/><circle cx="8.3" cy="8.3" r="1.2"/>',
    braces: '<path d="M9 4c-3 0-3 2-3 4s0 4-2.5 4C6 12 6 14 6 16s0 4 3 4M15 4c3 0 3 2 3 4s0 4 2.5 4C18 12 18 14 18 16s0 4-3 4" class="line"/>',
    bolt: '<path d="M13 3 5 13.5h6L10.5 21 19 10.5h-6z" class="line"/>',
    weight: '<circle cx="12" cy="14.5" r="5" class="line"/><path d="M12 3v3.5M7.5 5v3M16.5 5v3M5 21h14" class="line"/>',
    layers: '<path d="m12 3.5 8.5 4.5-8.5 4.5L3.5 8zM3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5" class="line"/>',
    sliders: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9" class="line"/><circle cx="16" cy="7" r="2.5" class="line"/><circle cx="8" cy="17" r="2.5" class="line"/>',
    info: '<circle cx="12" cy="12" r="8.5" class="line"/><path d="M12 11v5M12 8h.01" class="line"/>',
    alignLeft: '<path d="M4 4v16M8 8h12M8 16h7" class="line"/>',
    alignCenter: '<path d="M12 4v16M6 8h12M8.5 16h7" class="line"/>',
    alignRight: '<path d="M20 4v16M4 8h12M9 16h7" class="line"/>',
    alignTop: '<path d="M4 4h16M8 8v12M16 8v7" class="line"/>',
    alignMiddle: '<path d="M4 12h16M8 6v12M16 8.5v7" class="line"/>',
    alignBottom: '<path d="M4 20h16M8 4v12M16 9v7" class="line"/>',
    spreadX: '<path d="M4 4v16M20 4v16M12 8v8" class="line"/>',
    spreadY: '<path d="M4 4h16M4 20h16M8 12h8" class="line"/>',
    folder: '<path d="M3 6h7l2 2h9v11H3z" class="line"/>',
    scene: '<rect x="3" y="5" width="18" height="14" rx="2" class="line"/><path d="M3 9h18" class="line"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" class="line"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1" class="line"/><rect x="13.5" y="3.5" width="7" height="7" rx="1" class="line"/><rect x="3.5" y="13.5" width="7" height="7" rx="1" class="line"/><rect x="13.5" y="13.5" width="7" height="7" rx="1" class="line"/>',
    template: '<rect x="3" y="3" width="18" height="18" rx="2" class="line"/><path d="M3 9h18M9 9v12" class="line"/>',
    book: '<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5zM4 19.5A1.5 1.5 0 0 0 5.5 21H20v-3" class="line"/>',
    gear: '<circle cx="12" cy="12" r="3" class="line"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" class="thin"/>',
    search: '<circle cx="11" cy="11" r="6.5" class="line"/><path d="M20 20l-4.2-4.2" class="line"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" class="line"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
};

export function icon(name, className = '') {
    const span = document.createElement('span');
    span.className = 'icon ' + className;
    span.innerHTML = `<svg viewBox="0 0 24 24">${PATHS[name] || ''}</svg>`;

    return span;
}

export const api = {
    async request(method, url, body, headers) {
        const response = await fetch(url, { method, body, headers });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.error || response.statusText);
        }

        return data;
    },
    get(url) {
        return this.request('GET', url);
    },
    send(method, url, value) {
        return this.request(method, url, JSON.stringify(value ?? {}), { 'Content-Type': 'application/json' });
    },
    upload(url, blob) {
        return this.request('PUT', url, blob);
    },
};

const IS_MAC = /^Mac/.test(navigator.platform);

// shortcuts are written the Windows way, a Mac shows its own symbols
export function keyText(text) {
    if (!IS_MAC) {
        return text;
    }

    return text.replace(/Ctrl\+Shift\+/g, '⇧⌘').replace(/Ctrl\+/g, '⌘').replace(/Shift\+/g, '⇧').replace(/⌘Enter/g, '⌘↵');
}

export const store = {
    get(key, fallback = null) {
        try {
            const raw = localStorage.getItem(key);
            return raw === null ? fallback : JSON.parse(raw);
        } catch (error) {
            return fallback;
        }
    },
    set(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (error) {
        }
    },
};

export function plural(count, word) {
    return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export function shortPath(path, max = 48) {
    return path && path.length > max ? '…' + path.slice(-(max - 1)) : path || '';
}

export function hexNumber(hex, fallback = 0xffffff) {
    return hex ? parseInt(fullHex(hex).slice(1), 16) : fallback;
}

export function hexToRgb(hex) {
    const value = hexNumber(hex);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function rgba(hex, alpha) {
    return `rgba(${hexToRgb(hex).join(', ')}, ${alpha})`;
}

export function relativeTime(iso) {
    if (!iso) {
        return '';
    }
    const seconds = (Date.now() - new Date(iso).getTime()) / 1000;
    if (seconds < 60) {
        return 'just now';
    }
    const units = [[60, 'minute'], [24, 'hour'], [30, 'day'], [12, 'month'], [Infinity, 'year']];
    let value = seconds / 60;
    for (const [size, unit] of units) {
        if (value < size) {
            return plural(Math.floor(value), unit) + ' ago';
        }
        value /= size;
    }

    return '';
}

// canClose can ask first, before Cancel, Escape or a click outside closes it
export function modal({ title, body, actions = [], width = 440, onClose, canClose }) {
    const close = () => {
        overlay.remove();
        document.removeEventListener('keydown', onKey, true);
        if (onClose) {
            onClose();
        }
    };
    const leave = async () => {
        if (!canClose || await canClose()) {
            close();
        }
    };
    const primary = actions.find((action) => action.primary);
    const onKey = (event) => {
        // another dialog can be open on top of this one
        if ([...document.querySelectorAll('.overlay')].pop() !== overlay) {
            return;
        }
        if (event.key === 'Escape') {
            event.stopPropagation();
            leave();

            return;
        }
        const submits = event.key === 'Enter' && !event.shiftKey && event.target.tagName !== 'TEXTAREA';
        if (submits && primary && !primary.disabled) {
            event.preventDefault();
            event.stopPropagation();
            primary.run(close);
        }
    };
    const footer = h('div', { class: 'modal-actions' }, actions.map((action) => h('button', {
        class: 'button' + (action.primary ? ' primary' : '') + (action.danger ? ' danger' : ''),
        onclick: () => (action.run ? action.run(close) : leave()),
    }, action.label)));
    const dialog = h('div', { class: 'modal', style: `width: ${width}px`, role: 'dialog' },
        h('div', { class: 'modal-header' }, h('span', {}, title), h('button', { class: 'icon-button', onclick: leave, title: 'Close' }, icon('close'))),
        h('div', { class: 'modal-body' }, body),
        actions.length ? footer : null);
    const overlay = h('div', { class: 'overlay', onmousedown: (event) => {
        if (event.target === overlay) {
            leave();
        }
    } }, dialog);
    document.body.append(overlay);
    document.addEventListener('keydown', onKey, true);

    const focus = dialog.querySelector('input, select, textarea');
    if (focus) {
        setTimeout(() => {
            focus.focus();
            focus.select?.();
        }, 0);
    }

    return { close, dialog };
}

function askDialog(title, body, confirm, getValue, cancelled, danger = false) {
    return new Promise((resolve) => {
        let answered = false;
        modal({
            title, width: 400, body,
            onClose: () => {
                if (!answered) {
                    resolve(cancelled);
                }
            },
            actions: [
                { label: 'Cancel', run: (close) => close() },
                { label: confirm, primary: true, danger, run: (close) => {
                    answered = true;
                    resolve(getValue());
                    close();
                } },
            ],
        });
    });
}

export function confirmDialog(title, message, label = 'Delete', danger = true) {
    return askDialog(title, h('p', { class: 'modal-text' }, message), label, () => true, false, danger);
}

export function promptDialog(title, label, value, confirm = 'OK') {
    const input = h('input', { class: 'text-input', value, spellcheck: 'false' });
    return askDialog(title, h('label', { class: 'field-label' }, label, input), confirm, () => input.value.trim(), null);
}

let openMenu = null;

export function closeMenu() {
    if (openMenu) {
        openMenu.remove();
    }
    openMenu = null;
}

function menuItem(item, checks) {
    if (item === '-') {
        return h('div', { class: 'menu-separator' });
    }
    const run = () => {
        closeMenu();
        item.run();
    };

    return h('button', { class: 'menu-item' + (item.danger ? ' danger' : '') + (item.className ? ' ' + item.className : ''), disabled: item.disabled, role: 'menuitem', onclick: run },
        h('span', { class: 'menu-label' }, checks ? h('span', { class: 'menu-check' }, item.checked ? '✓' : '') : null, item.label),
        item.shortcut ? h('span', { class: 'shortcut' }, keyText(item.shortcut)) : null);
}

export function contextMenu(x, y, items, className = '') {
    closeMenu();
    const checks = items.some((item) => item && item.checked !== undefined);
    const menu = h('div', { class: 'context-menu ' + className, role: 'menu' }, items.filter(Boolean).map((item) => menuItem(item, checks)));
    document.body.append(menu);
    const bounds = menu.getBoundingClientRect();
    menu.style.left = Math.min(x, window.innerWidth - bounds.width - 6) + 'px';
    menu.style.top = Math.min(y, window.innerHeight - bounds.height - 6) + 'px';
    openMenu = menu;

    return menu;
}

window.addEventListener('mousedown', (event) => {
    if (openMenu && !openMenu.contains(event.target)) {
        closeMenu();
    }
}, true);
window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
        closeMenu();
    }
});
window.addEventListener('blur', closeMenu);
