import { $, h, icon, plural, contextMenu } from './ui.js';
import { editor, rulesFor, pictureUrl, replaced } from './state.js';
import { selectionIncludes, isHidden } from './viewport.js';
import { frameCanvas } from './frames.js';
import { imageKind } from './shared.js';

let signature = '';
let dragging = null;
let pressed = false;
let waiting = false;

// this many copies in a row become one line
const GROUP_SIZE = 4;
const openGroups = new Set();

function ruleCount(kind, ref) {
    return rulesFor(kind, ref).length;
}

function ruleBadge(count) {
    return count ? h('span', { class: 'badge', title: plural(count, 'interaction') }, String(count)) : null;
}

function flag(name, on, title, run, extraClass = '') {
    const button = h('button', { class: 'flag ' + extraClass + (on ? ' on' : ''), title });
    button.append(icon(name));
    button.addEventListener('click', (event) => {
        event.stopPropagation();
        run();
    });

    return button;
}

const TYPE_NAMES = { image: 'Image', text: 'Text', rectangle: 'Rectangle', ellipse: 'Ellipse', zone: 'Zone', point: 'Point' };

function imagePic(object) {
    const atlas = editor.atlasByUrl(object.asset);
    const frame = atlas && atlas.frames.find((item) => item.name === object.frame);
    if(frame) {
        return frameCanvas(frame, 64);
    }

    return object.asset ? h('img', { src: pictureUrl(object.asset), alt: '', draggable: 'false' }) : null;
}

const PICS = {
    image: imagePic,
    rectangle: (object) => h('span', { class: 'pic-shape', style: `background: ${object.fill}` }),
    ellipse: (object) => h('span', { class: 'pic-shape round', style: `background: ${object.fill}` }),
    text: (object) => h('span', { class: 'pic-text', style: `color: ${object.color}` }, 'Aa'),
};

function objectPic(object) {
    const make = PICS[object.type];
    const pic = make ? make(object) : null;

    return h('span', { class: 'row-pic ' + object.type }, pic || h('span', { class: 'glyph ' + object.type }, icon(object.type)));
}

// what changes the thumbnail, so the outline knows to redraw it
function picKey(object) {
    return [object.asset, replaced.get(object.asset), object.frame, object.fill, object.color, isHidden(object)].join(',');
}

function guides(depth) {
    return h('span', { class: 'guides' }, Array.from({ length: depth }, () => h('span', { class: 'guide' })));
}

function startRename(object) {
    // selecting an object redraws the rows, so the one that was clicked may be gone by now
    const name = [...$('#outline').children].find((row) => row.dataset.id === object.id)?.querySelector('.name');
    if (!name) {
        return;
    }
    const input = h('input', { class: 'rename', value: object.name, spellcheck: 'false' });
    name.replaceWith(input);
    input.focus();
    input.select();
    let done = false;
    let pressed = false;
    const finish = (save) => {
        if (done) {
            return;
        }
        done = true;
        $('#outline').removeEventListener('pointerdown', press);
        // the outline doesn't redraw while the field is there
        const value = input.value;
        input.replaceWith(name);
        if (!save || !editor.renameObject(object, value)) {
            renderOutline(true);
        }
    };
    // a click or drag on another row has to land before the rows get redrawn
    const release = () => setTimeout(() => finish(true), 0);
    const press = (event) => {
        if (event.target === input) {
            return;
        }
        pressed = true;
        window.addEventListener('pointerup', release, { once: true });
        window.addEventListener('dragend', release, { once: true });
    };
    input.addEventListener('keydown', (event) => {
        event.stopPropagation();
        if (event.key === 'Enter') {
            finish(true);
        }
        if (event.key === 'Escape') {
            finish(false);
        }
    });
    input.addEventListener('blur', () => {
        if (!pressed) {
            finish(true);
        }
    });
    $('#outline').addEventListener('pointerdown', press);
}

// a group is one row for several objects, from the top one to the bottom one
function bindDrop(row, top, bottom = top) {
    const clear = () => row.classList.remove('drop-before', 'drop-after');
    row.addEventListener('dragover', (event) => {
        if (!dragging || dragging === top.id) {
            return;
        }
        event.preventDefault();
        const bounds = row.getBoundingClientRect();
        const above = event.clientY < bounds.top + bounds.height / 2;
        row.classList.toggle('drop-before', above);
        row.classList.toggle('drop-after', !above);
    });
    row.addEventListener('dragleave', clear);
    row.addEventListener('drop', (event) => {
        event.preventDefault();
        const above = row.classList.contains('drop-before');
        clear();
        if (!dragging || dragging === top.id) {
            return;
        }
        const list = editor.doc.objects;
        const next = list[list.findIndex((item) => item.id === top.id) + 1];
        const beforeId = above ? (next ? next.id : null) : bottom.id;
        if (beforeId !== dragging) {
            editor.moveObject(dragging, beforeId);
        }
        dragging = null;
    });
}

function bindReorder(row, object) {
    row.addEventListener('dragstart', (event) => {
        dragging = object.id;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', object.name);
    });
    row.addEventListener('dragend', () => {
        dragging = null;
    });
    bindDrop(row, object);
}

function stem(object) {
    return object.name.replace(/\d+$/, '');
}

// objects that look the same, are named the same and lie right on top of each other in the list
function groupsOf(objects) {
    const alike = (object) => [object.type, object.asset, object.frame, object.fill, stem(object)].join('|');
    const groups = [];
    for (const object of objects) {
        const last = groups[groups.length - 1];
        if (last && last.key === alike(object)) {
            last.objects.push(object);
        } else {
            groups.push({ key: alike(object), name: stem(object), objects: [object] });
        }
    }

    return groups;
}

function groupRow({ key, name, objects }, isOpen) {
    const ids = objects.map((object) => object.id);
    const isSelected = ids.every((id) => selectionIncludes(editor.selection, { kind: 'object', id }));
    const pick = (event) => editor.selectObjects(ids, event.shiftKey || event.ctrlKey || event.metaKey);
    const toggle = (event) => {
        event.stopPropagation();
        openGroups[isOpen ? 'delete' : 'add'](key);
        renderOutline(true);
    };
    const row = h('div', { class: 'row group-row' + (isSelected ? ' selected' : ''), title: 'Selects all ' + ids.length, onclick: pick, ondblclick: toggle },
        h('button', { class: 'group-toggle' + (isOpen ? ' open' : ''), 'aria-expanded': String(isOpen), 'aria-label': (isOpen ? 'Close ' : 'Open ') + name, onclick: toggle },
            h('span', { html: '<svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6" class="line"/></svg>' })),
        objectPic(objects[0]), h('span', { class: 'name' }, name), h('span', { class: 'group-count' }, '×' + ids.length),
        h('span', { class: 'kind' }, imageKind(objects[0]) || TYPE_NAMES[objects[0].type]));
    row.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        editor.selectObjects(ids);
        contextMenu(event.clientX, event.clientY, [{ label: isOpen ? 'Close' : 'Show each one', run: () => toggle(event) }, '-', ...editor.objectMenuItems()]);
    });
    bindDrop(row, objects[0], objects[objects.length - 1]);

    return row;
}

// a closed group still shows the ones that are selected, as long as it isn't all of them
function shownInGroup(group) {
    const selected = group.objects.filter((object) => selectionIncludes(editor.selection, { kind: 'object', id: object.id }));

    return selected.length < group.objects.length ? selected : [];
}

function objectRow(object) {
    const target = { kind: 'object', id: object.id };
    const hidden = object.visible === false;
    const faded = isHidden(object);
    const row = h('div', {
        class: 'row object-row' + (selectionIncludes(editor.selection, target) ? ' selected' : '') + (faded ? ' dim' : ''),
        'data-id': object.id,
        draggable: 'true',
        onclick: (event) => (event.shiftKey || event.ctrlKey ? editor.toggleObjectSelection(object.id) : editor.select(target)),
        ondblclick: () => startRename(object),
    },
    guides(1), h('span', { class: 'twisty' }),
    objectPic(object),
    h('span', { class: 'name' }, object.name),
    ruleBadge(ruleCount('object', object.id)),
    h('span', { class: 'kind' }, imageKind(object) || TYPE_NAMES[object.type]),
    h('span', { class: 'flags' },
        flag(object.locked ? 'lock' : 'unlock', object.locked, object.locked ? 'Unlock' : 'Lock (can\'t be clicked in the scene)', () => editor.toggleObjectFlag(object.id, 'locked')),
        flag(hidden ? 'eyeOff' : 'eye', hidden, hidden ? 'Show' : 'Hide', () => editor.toggleObjectFlag(object.id, 'visible'), 'off-eye')));
    row.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        if (!selectionIncludes(editor.selection, target)) {
            editor.select(target);
        }
        contextMenu(event.clientX, event.clientY, [{ label: 'Rename', shortcut: 'Dbl-click', run: () => startRename(object) }, '-', ...editor.objectMenuItems()]);
    });
    bindReorder(row, object);

    return row;
}

// new rows under a pressed mouse button would swallow the click or drag that is on its way
export function watchOutline() {
    const release = () => {
        pressed = false;
        if (waiting) {
            waiting = false;
            renderOutline(true);
        }
    };
    $('#outline').addEventListener('pointerdown', () => {
        pressed = true;
    }, true);
    for (const type of ['pointerup', 'pointercancel']) {
        window.addEventListener(type, () => setTimeout(() => dragging || release(), 0), true);
    }
    window.addEventListener('dragend', release);
}

export function renderOutline(force) {
    const container = $('#outline');
    if (!editor.doc || !editor.viewport || !editor.viewport.area) {
        return;
    }
    const filter = $('#outline-filter').value.trim().toLowerCase();
    const doc = editor.doc;
    const rows = [{ key: '#scene', build: () => h('div', { class: 'row scene-row' + (editor.selection ? '' : ' selected'), onclick: () => editor.select(null) },
        h('span', { class: 'twisty' }), h('span', { class: 'row-pic scene' }, h('span', { class: 'glyph scene' }, icon('scene'))), h('span', { class: 'name' }, editor.active)) }];

    const objects = doc.objects.slice().reverse().filter((object) => !filter || object.name.toLowerCase().includes(filter));
    const addRow = (object) => {
        rows.push({ key: 'o:' + object.id + ':' + object.name + object.locked + object.visible + ruleCount('object', object.id) + picKey(object), build: () => objectRow(object) });
    };
    for (const group of groupsOf(objects)) {
        if (filter || group.objects.length < GROUP_SIZE) {
            group.objects.forEach(addRow);
            continue;
        }
        const isOpen = openGroups.has(group.key);
        rows.push({ key: 'g:' + group.key + group.objects.length + isOpen, build: () => groupRow(group, isOpen) });
        (isOpen ? group.objects : shownInGroup(group)).forEach(addRow);
    }

    const next = rows.map((row) => row.key).join('|') + '#' + JSON.stringify(editor.selection) + '#' + editor.active;
    if ((!force && next === signature) || container.querySelector('.rename')) {
        return;
    }
    if (pressed) {
        waiting = true;
        return;
    }
    signature = next;
    const fragment = document.createDocumentFragment();
    fragment.append(...rows.map((row) => row.build()));
    if (!objects.length) {
        fragment.append(h('p', { class: 'outline-empty' }, filter ? 'Nothing has that name.' : 'Nothing here yet. Draw with the tools under the scene, or drop an image onto it.'));
    }
    const scroll = container.scrollTop;
    container.replaceChildren(fragment);
    container.scrollTop = scroll;
    const selected = container.querySelector('.row.selected');
    if (selected && force) {
        selected.scrollIntoView({ block: 'nearest' });
    }
}
