import { $, h, icon, plural, contextMenu } from './ui.js';
import { editor, TYPE_NAMES, EVENTS, ACTIONS, KEY_NAMES, COMPARE_NAMES, round, rulesFor, pictureUrl } from './state.js';
import { SHAPE_TYPES } from './viewport.js';
import { frameCanvas } from './frames.js';
import { drawOver, editPicture } from './draw.js';
import { makeSound } from './sound-maker.js';
import { codeName, className, hasOwnSize, imageKind, isThreeSlice, textShadow, fullHex, isTinted, SCENE_ACTIONS, PADDING_KEYS, hasCornerAlpha, cornerAlpha, CORNER_ALPHA_KEYS, BODY_MOTION, ANIMATION_RATE, atlasAnimations, animationOf, MOTIONS, canMove, isHeldByBody, CONTROLS, followedObject, isPlayer, isTouch, isTimer, isNumberAction, numberInText } from './shared.js';

const FONTS = ['Arial', 'Arial Black', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Georgia, serif', 'Times New Roman', 'Courier New', 'monospace', 'Impact', 'Comic Sans MS', 'system-ui', 'sans-serif', 'serif'];
const BLEND_OPTIONS = { NORMAL: 'Normal', ADD: 'Add', MULTIPLY: 'Multiply', SCREEN: 'Screen', ERASE: 'Erase' };
const NEW_SOUND = 'new';
const BODY_TYPES = ['image', 'rectangle', 'ellipse', 'zone', 'text'];
const BODY_NOTES = {
    none: 'No body: physics ignores this object.',
    static: 'Static: never moves; dynamic bodies land on it.',
    dynamic: 'Dynamic: falls with gravity and collides with static bodies.',
};
const ALIGNS = [['left', 'alignLeft', 'Align left'], ['center', 'alignCenter', 'Align centres horizontally'], ['right', 'alignRight', 'Align right'],
    ['top', 'alignTop', 'Align top'], ['middle', 'alignMiddle', 'Align centres vertically'], ['bottom', 'alignBottom', 'Align bottom']];

const DISTRIBUTES = [['x', 'spreadX', 'Distribute horizontally, equal gaps (3 or more objects)'], ['y', 'spreadY', 'Distribute vertically, equal gaps (3 or more objects)']];

const SECTION_ICONS = {
    Variable: ['tag', 'blue'],
    Transform: ['move', 'teal'],
    Visibility: ['eye', 'blue'],
    Texture: ['image', 'amber'],
    Text: ['text', 'green'],
    Shape: ['rectangle', 'violet'],
    Physics: ['weight', 'pink'],
    Animation: ['play', 'pink'],
    Motion: ['motion', 'teal'],
    Behaviour: ['controls', 'blue'],
    Camera: ['camera', 'teal'],
    Music: ['sound', 'green'],
    'Spawn point': ['point', 'teal'],
    Lists: ['list', 'green'],
    Data: ['braces', 'amber'],
    Interactions: ['bolt', 'violet'],
    Align: ['alignLeft', 'teal'],
    'Align to scene': ['alignLeft', 'teal'],
    Arrange: ['layers', 'blue'],
    Scene: ['scene', 'blue'],
    Editor: ['grid', 'teal'],
    Project: ['sliders', 'violet'],
    Contents: ['info', 'amber'],
};

const SCOPES = { local: 'Local', class: 'Class', public: 'Public' };

function projectFonts() {
    const fonts = new Set();
    for(const { doc } of editor.scenes.values()) {
        for(const object of doc.objects) {
            if(object.type === 'text' && object.font) {
                fonts.add(object.font);
            }
        }
    }

    return [...fonts].filter((font) => !FONTS.includes(font)).sort();
}

function fontItem(font, current, set) {
    return { label: h('span', { style: `font-family: ${font}` }, font), checked: font === current, run: () => set(font) };
}

function fontMenuItems(current, set) {
    const used = projectFonts().map((font) => fontItem(font, current, set));
    const common = FONTS.map((font) => fontItem(font, current, set));
    if(!used.length) {
        return common;
    }

    return [...used, '-', ...common];
}

function miniButton(label, run, extra = {}) {
    return h('button', { class: 'mini-button' + (extra.danger ? ' danger' : ''), onclick: run, title: extra.title }, label);
}

function isTextField(field) {
    return field.tagName === 'TEXTAREA' || (field.tagName === 'INPUT' && field.type === 'text');
}

// every draw makes new fields, so a field is found again by its section, its label and its place there
function fieldPlace(panel, field) {
    const name = (item) => [item.closest('.section')?.querySelector('.section-header').textContent, item.closest('.prop')?.firstChild.textContent].join('/');
    const wanted = name(field);
    const matches = (root) => [...root.querySelectorAll('input, select, textarea, button')].filter((item) => name(item) === wanted);
    const index = matches(panel).indexOf(field);

    return () => matches(panel)[index];
}

export const inspector = {
    bindings: [],
    drawn: {},
    // done once the last field that was left has been applied
    applying: null,

    // leaving a field applies it, and that redraws the panel: wait until the click or Tab that left it has landed
    watch() {
        const panel = $('#inspector');
        const later = () => setTimeout(() => this.settle(), 0);
        panel.addEventListener('change', (event) => {
            if (this.drawing) {
                event.stopPropagation();
                return;
            }
            this.held = true;
            this.changed = event.target;
            this.typing = null;
            if (event.target.tagName === 'SELECT') {
                this.pressed = false;
            }
            later();
        }, true);
        panel.addEventListener('input', (event) => {
            this.typing = isTextField(event.target) ? event.target : null;
        }, true);
        panel.addEventListener('focusout', () => {
            if (!this.drawing) {
                this.typing = null;
                later();
            }
        });
        window.addEventListener('pointerdown', (event) => {
            this.pressed = panel.contains(event.target);
        }, true);
        for (const type of ['pointerup', 'pointercancel']) {
            window.addEventListener(type, () => {
                this.pressed = false;
                later();
            }, true);
        }
    },

    settle() {
        this.held = false;
        if (this.stale) {
            this.render(true);
        }
    },

    focused() {
        const field = document.activeElement;
        return field && $('#inspector').contains(field) ? field : null;
    },

    // half typed text and an open list or colour picker don't survive a redraw
    busy() {
        const field = this.focused();
        return Boolean(field) && (field === this.typing || (field !== this.changed && field.matches('select, input[type=color]')));
    },

    render(moved = false) {
        const same = this.drawn.doc === editor.doc && this.drawn.selection === editor.selection;
        if (same && (this.held || this.pressed || this.busy())) {
            this.stale = true;
            return;
        }
        const field = same ? this.focused() : null;
        const find = field && (isTextField(field) || (moved && field !== this.changed)) ? fieldPlace($('#inspector'), field) : null;
        this.drawing = true;
        try {
            this.draw();
        } finally {
            this.drawing = false;
        }
        this.stale = false;
        this.typing = null;
        this.drawn = { doc: editor.doc, selection: editor.selection };
        const next = find && find();
        if (next) {
            next.focus({ preventScroll: true });
            if (isTextField(next) && isTextField(field)) {
                next.setSelectionRange(field.selectionStart, field.selectionEnd);
            }
        }
    },

    draw() {
        const panel = $('#inspector');
        this.bindings = [];
        panel.replaceChildren();
        if (!editor.doc) {
            return;
        }
        this.renderSelection(panel, editor.selection);
        this.refreshValues();
    },

    renderSelection(panel, selection) {
        if (!selection) {
            this.renderScene(panel);
            return;
        }
        if (selection.kind === 'objects') {
            this.renderMany(panel, editor.selectedObjects());
            return;
        }
        if (editor.selectedObject()) {
            this.renderObject(panel, editor.selectedObject());
        }
    },

    refreshValues() {
        const bindings = this.bindings.filter((binding) => document.activeElement !== binding.input && !binding.input.dataset.scrubbing);
        for (const binding of bindings) {
            const value = binding.get();
            if (binding.isMixed) {
                binding.input.placeholder = binding.isMixed() ? 'Mixed' : '';
            }
            if (binding.input.type === 'checkbox') {
                binding.input.checked = Boolean(value);
                binding.input.indeterminate = Boolean(binding.isMixed && binding.isMixed());
                continue;
            }
            const text = value === undefined || value === null ? '' : typeof value === 'number' ? String(round(value, binding.places ?? 2)) : String(value);
            if (binding.input.value !== text) {
                binding.input.value = text;
            }
        }
    },

    section(title, body, extra) {
        const collapsed = editor.collapsedSections.has(title);
        const toggle = () => {
            const now = section.classList.toggle('collapsed');
            editor.collapsedSections[now ? 'add' : 'delete'](title);
            section.querySelector('.twisty').textContent = now ? '▸' : '▾';
        };
        const section = h('div', { class: 'section' + (collapsed ? ' collapsed' : '') },
            h('div', { class: 'section-header', onclick: toggle },
                h('span', { class: 'twisty' }, collapsed ? '▸' : '▾'), icon(...(SECTION_ICONS[title] || ['info', ''])), title,
                extra ? h('span', { class: 'extra', onclick: (event) => event.stopPropagation() }, extra) : null),
            h('div', { class: 'section-body' }, body));

        return section;
    },

    scrubber(label, { get, set, live, step, places, title, axis, clamp, input, isMixed, begin }) {
        label.addEventListener('pointerdown', (event) => {
            event.preventDefault();
            label.setPointerCapture(event.pointerId);
            const startX = event.clientX;
            // objects with different values each move by what's dragged, so they start from 0
            const relative = Boolean(isMixed && isMixed());
            const startValue = Number(get()) || 0;
            const before = editor.snapshot();
            begin?.();
            let last = null;
            const move = (moveEvent) => {
                const factor = moveEvent.shiftKey ? 10 : moveEvent.altKey ? 0.1 : 1;
                const moved = round(startValue + (moveEvent.clientX - startX) * step * factor, places);
                const value = relative ? moved : clamp(moved);
                if(live) {
                    live(value, relative);
                    return;
                }

                // no live preview (scene size, grid): show the number now, apply once on release
                last = value;
                input.dataset.scrubbing = '1';
                input.value = String(value);
            };
            const up = () => {
                label.removeEventListener('pointermove', move);
                label.removeEventListener('pointerup', up);
                delete input.dataset.scrubbing;
                if(live) {
                    editor.endChange(before, 'Change ' + (title || axis || 'value'));
                    return;
                }

                if(last !== null && last !== startValue) {
                    set(last);
                }
            };
            label.addEventListener('pointermove', move);
            label.addEventListener('pointerup', up);
        });
    },

    number(opts) {
        const { axis, get, set, step = 1, places = 2, min, max, title, isMixed } = opts;
        const input = h('input', { type: 'text', inputmode: 'decimal', spellcheck: 'false', title });
        const clamp = (value) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, value));
        this.bindings.push({ input, get, places, isMixed });
        input.addEventListener('change', () => {
            const value = parseFloat(input.value);
            if (!Number.isFinite(value)) {
                this.refreshValues();
                return;
            }
            this.applying = set(clamp(value));
        });
        input.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                input.blur();
            }
            if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                event.preventDefault();
                const delta = (event.key === 'ArrowUp' ? 1 : -1) * step * (event.shiftKey ? 10 : 1);
                this.typing = null;
                if (isMixed && isMixed()) {
                    opts.add(delta);
                    return;
                }
                set(clamp(round((parseFloat(input.value) || 0) + delta, places)));
            }
        });
        const label = h('span', { class: 'axis' + (axis === 'X' ? ' x' : axis === 'Y' ? ' y' : ''), title: 'Drag to change' }, axis || '');
        this.scrubber(label, { ...opts, step, places, clamp, input });

        return h('div', { class: 'input' }, label, input);
    },

    numberPair(label, keys, fields, opts = {}) {
        const axes = opts.axes || ['X', 'Y'];
        return this.prop(label, ...keys.map((key, idx) => this.number({ axis: axes[idx], title: key, ...fields(key), ...opts })));
    },

    text({ get, set, placeholder, readonly, isMixed }) {
        const input = h('input', { type: 'text', spellcheck: 'false', placeholder, readonly });
        this.bindings.push({ input, get, isMixed });
        input.addEventListener('change', () => {
            this.applying = set(input.value);
        });
        input.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                input.blur();
            }
        });

        return h('div', { class: 'input' + (readonly ? ' readonly' : '') }, input);
    },

    fontInput(get, set, isMixed) {
        const field = this.text({ get, set, isMixed });
        const arrow = h('button', { class: 'font-arrow', title: 'Pick a font' }, '▾');
        arrow.addEventListener('click', () => {
            const bounds = field.getBoundingClientRect();
            const menu = contextMenu(bounds.left, bounds.bottom + 2, fontMenuItems(get(), set), 'font-menu');
            menu.style.minWidth = bounds.width + 'px';
        });
        field.append(arrow);

        return field;
    },

    readonly(get) {
        return this.text({ get, set: () => {}, readonly: true });
    },

    select(options, value, onChange) {
        const select = h('select', {}, Object.entries(options).map(([key, label]) => h('option', { value: key }, label)));
        select.value = value;
        select.addEventListener('change', () => onChange(select.value));

        return h('div', { class: 'input' }, select);
    },

    color(value, onChange, mixed = false) {
        const start = fullHex(value || '#ffffff');
        const input = h('input', { type: 'color', value: start });
        const hex = h('input', { class: 'hex', value: mixed ? '' : start, placeholder: mixed ? 'Mixed' : '', spellcheck: 'false', maxlength: 7 });
        input.addEventListener('input', () => {
            hex.value = input.value;
        });
        input.addEventListener('change', () => onChange(input.value));
        hex.addEventListener('change', () => {
            const full = fullHex(hex.value);
            if (!/^#[0-9a-f]{6}$/.test(full)) {
                hex.value = mixed ? '' : input.value;
                return;
            }
            input.value = full;
            this.applying = onChange(full);
        });

        return h('div', { class: 'input color-input' }, input, hex);
    },

    checkbox(label, get, onChange, isMixed) {
        const input = h('input', { type: 'checkbox' });
        this.bindings.push({ input, get, isMixed });
        input.addEventListener('change', () => onChange(input.checked));

        return h('label', { class: 'check' }, input, label);
    },

    segmented(options, value, onChange) {
        return h('div', { class: 'segmented' }, Object.entries(options).map(([key, label]) =>
            h('button', { class: key === value ? 'active' : '', onclick: () => onChange(key) }, label)));
    },

    prop(label, ...controls) {
        const list = controls.filter(Boolean);
        return h('div', { class: 'prop' }, h('label', { title: label }, label), list.length > 1 ? h('div', { class: 'pair' }, list) : list[0]);
    },

    card(glyphClass, glyph, title, subtitle) {
        return h('div', { class: 'card' }, h('span', { class: 'glyph ' + glyphClass }, glyph),
            h('div', {}, h('div', { class: 'title' }, title), h('div', { class: 'subtitle' }, subtitle)));
    },

    alpha(get, set, live) {
        const range = h('input', { type: 'range', min: 0, max: 1, step: 0.01 });
        this.bindings.push({ input: range, get, places: 2 });
        let before = null;
        range.addEventListener('input', () => {
            before = before || editor.snapshot();
            live(Number(range.value));
        });
        range.addEventListener('change', () => {
            const snap = before;
            before = null;
            if (snap) {
                editor.endChange(snap, 'Alpha');
                return;
            }
            set(Number(range.value));
        });

        return h('div', { class: 'slider-row' }, range, this.number({ axis: 'α', get, set, live, step: 0.01, places: 2, min: 0, max: 1, title: 'alpha' }));
    },

    blankSceneProps(meta) {
        const sizeField = (key) => ({ get: () => (editor.sceneMeta(editor.active) || meta)[key], set: (value) => editor.setSceneProps({ [key]: Math.round(value) }), min: 16 });
        return [
            this.numberPair('Size', ['width', 'height'], sizeField, { axes: ['W', 'H'] }),
            this.prop('Background', this.color(meta.background, (value) => editor.setSceneProps({ background: value }))),
        ];
    },

    async renameSceneTo(value) {
        if (!await editor.applySceneName(editor.active, value)) {
            this.refreshValues();
        }
    },

    sceneProps(meta) {
        const props = [
            this.prop('Class', this.text({ get: () => editor.active, set: (value) => this.renameSceneTo(value), placeholder: 'Scene class name' })),
            this.prop('Key', this.text({ get: () => (editor.sceneMeta(editor.active) || meta).key || '', set: (value) => editor.setSceneKey(value), placeholder: className(editor.active) })),
        ];
        props.push(...this.blankSceneProps(meta));
        const isStart = editor.project.startScene === editor.active;
        props.push(this.prop('Start', isStart
            ? this.readonly(() => 'The game starts in this scene')
            : miniButton('Start the game here', () => editor.setStartScene(editor.active))));

        return props;
    },

    projectFacts() {
        const settings = editor.project.settings || {};
        return [
            settings.physics === 'arcade' ? `Arcade physics, gravity ${settings.gravityX || 0}, ${settings.gravityY || 0}` : 'No physics',
            settings.pixelArt ? 'Pixel art' : null,
            `Scale ${(settings.scaleMode || 'FIT').toLowerCase()}`,
            settings.format === 'module' ? 'ES modules' : 'Script tags',
        ].filter(Boolean).join(' · ');
    },

    renderScene(panel) {
        const doc = editor.doc;
        const meta = editor.sceneMeta(editor.active);
        const data = editor.area;
        panel.append(this.card('scene', icon('scene'), editor.active, `Scene · ${data.width}×${data.height}`));
        panel.append(this.section('Scene', this.sceneProps(meta)));

        const editorProps = [this.prop('Grid size', this.number({ axis: 'px', get: () => doc.settings.gridSize || 5, set: (value) => editor.setSetting('gridSize', Math.max(1, Math.round(value)), 'Grid size'), min: 1, title: 'grid size' }))];
        panel.append(this.cameraSection(doc));
        panel.append(this.musicSection(doc));
        panel.append(this.section('Editor', editorProps));
        panel.append(this.section('Project', h('div', { class: 'hint' },
            h('div', {}, this.projectFacts()),
            h('div', { class: 'row-buttons' }, miniButton('Project settings…', () => editor.showProjectSettings())))));

        panel.append(this.sceneListsSection(doc));

        const counts = [plural(doc.objects.length, 'object'), plural(doc.interactions.length, 'interaction')];
        panel.append(this.section('Contents', h('div', { class: 'hint' },
            h('div', {}, counts.filter(Boolean).join(' · ')),
            h('div', { class: 'row-buttons' }, miniButton('View generated code', () => editor.viewCode())))));
    },

    alignSection(title, count = 1) {
        const grid = h('div', { class: 'align-grid' }, ALIGNS.map(([mode, glyph, tip]) =>
            h('button', { title: tip, 'aria-label': tip, onclick: () => editor.align(mode) }, icon(glyph))));
        if(count < 3) {
            return this.section(title, grid);
        }

        const spread = h('div', { class: 'align-grid distribute' }, DISTRIBUTES.map(([axis, glyph, tip]) =>
            h('button', { title: tip, 'aria-label': tip, onclick: () => editor.distribute(axis) }, icon(glyph))));

        return this.section(title, [grid, spread]);
    },

    sceneListsSection(doc) {
        const rows = doc.lists.map((list) => {
            const count = list.objects.filter((id) => editor.objectById(id)).length;
            const scope = list.scope || 'class';
            const rename = (value) => {
                if(!editor.renameList(list.id, value)) {
                    this.refreshValues();
                }
            };
            const inCode = scope === 'local' ? `${codeName(list.name)} (local)` : `this.${codeName(list.name)}`;

            return h('div', { class: 'rule' },
                h('button', { class: 'remove', title: 'Delete the list (keeps the objects)', onclick: () => editor.deleteList(list.id) }, icon('remove')),
                this.prop('Name', this.text({ get: () => list.name, set: rename })),
                this.prop('Scope', this.segmented(SCOPES, scope, (value) => editor.setListScope(list.id, value))),
                this.prop('Code', this.readonly(() => inCode)),
                this.prop('Has', h('div', { class: 'pair list-pair' }, h('span', { class: 'note' }, plural(count, 'object')),
                    miniButton('Select', () => editor.selectList(list.id), { title: 'Select everything in ' + list.name }))));
        });
        const empty = h('p', { class: 'note' }, 'Lists group objects into an array field, like ', h('code', {}, 'this.coins'), '. Select objects and add them from the inspector.');

        return this.section('Lists', rows.length ? rows : empty, miniButton('New', () => editor.newList([])));
    },

    // which lists the selected objects are in, ticking one adds or removes all of them
    objectListsSection(objects) {
        const ids = objects.filter((object) => object.type !== 'point').map((object) => object.id);
        if(!ids.length) {
            return null;
        }

        const lists = editor.doc.lists;
        const checks = lists.map((list) => this.checkbox(list.name, () => ids.every((id) => list.objects.includes(id)),
            (value) => editor.setListMembers(list.id, ids, value)));
        const body = checks.length ? h('div', { class: 'checks stacked' }, checks) : h('p', { class: 'note' }, 'Not in any list yet.');

        return this.section('Lists', body, miniButton('New', () => editor.newList(ids)));
    },

    // one field for all of them: shows the value they share, or Mixed when they differ
    sharedFields(objects) {
        const valueOf = (object, key, fallback) => object[key] ?? fallback;
        const now = () => objects.map((object) => editor.objectById(object.id)).filter(Boolean);
        const isMixed = (key, fallback) => () => new Set(now().map((object) => valueOf(object, key, fallback))).size > 1;
        const get = (key, fallback) => () => (isMixed(key, fallback)() || !now().length ? undefined : valueOf(now()[0], key, fallback));
        const update = (label, makeValue, key) => editor.change(label, () => {
            for(const object of now()) {
                object[key] = makeValue(object);
            }
        });
        const set = (key, label) => (value) => update(label, () => value, key);
        const field = (key, label, fallback, { min = -Infinity, max = Infinity, places = 2 } = {}) => {
            const starts = new Map();
            const moved = (value, delta) => Math.min(max, Math.max(min, round(value + delta, places)));

            return {
                min: Number.isFinite(min) ? min : undefined,
                max: Number.isFinite(max) ? max : undefined,
                places,
                get: get(key, fallback),
                set: set(key, label),
                isMixed: isMixed(key, fallback),
                add: (delta) => update(label, (object) => moved(valueOf(object, key, fallback), delta), key),
                begin: () => now().forEach((object) => starts.set(object.id, valueOf(object, key, fallback))),
                live: (value, relative) => editor.setObjectsValuesLive(new Map(now().map((object) => [object.id, { [key]: relative ? moved(starts.get(object.id), value) : value }]))),
            };
        };
        const color = (key, label, fallback) => this.color(get(key, fallback)() || now()[0][key] || fallback, set(key, label), isMixed(key, fallback)());

        return { get, set, field, color, isMixed };
    },

    // a choice that differs between them starts out as Mixed
    sharedSelect(options, value, onChange) {
        return value === undefined ? this.select({ mixed: 'Mixed', ...options }, 'mixed', (picked) => picked !== 'mixed' && onChange(picked)) : this.select(options, value, onChange);
    },

    sharedSections(objects) {
        const every = (...types) => objects.every((object) => types.includes(object.type));
        const some = (...types) => objects.some((object) => types.includes(object.type));
        const fields = this.sharedFields(objects);

        return [
            this.sharedTransform(objects, fields, every, some),
            some('point', 'zone') ? null : this.sharedVisibility(fields),
            every('rectangle', 'ellipse') ? this.sharedShape(fields) : null,
            every('text') ? this.sharedText(fields) : null,
            every('image') ? this.section('Texture', this.prop('Tint', fields.color('tint', 'Tint', '#ffffff'))) : null,
            every(...BODY_TYPES) ? this.sharedPhysics(objects, fields) : null,
            objects.every(canMove) ? this.motionSection(objects, fields) : null,
            some('point') ? null : this.section('Variable', this.prop('Scope', this.segmented(SCOPES, fields.get('scope', 'local')(), fields.set('scope', 'Scope')))),
        ];
    },

    sharedTransform(objects, { field }, every, some) {
        const pair = (label, keys, change, fallback, limits = {}, opts = {}) => this.numberPair(label, keys, (key) => field(key, change, fallback, limits), opts);
        const fine = { step: 0.01, places: 3 };

        return this.section('Transform', [
            pair('Position', ['x', 'y'], 'Move', 0),
            objects.every((object) => SHAPE_TYPES.includes(object.type) || (hasOwnSize(object) && !isThreeSlice(object))) ? pair('Size', ['width', 'height'], 'Resize', 1, { min: 1 }, { axes: ['W', 'H'] }) : null,
            every('image', 'text') ? pair('Scale', ['scaleX', 'scaleY'], 'Scale', 1, { places: 3 }, fine) : null,
            some('point') ? null : this.prop('Angle', this.number({ axis: '°', title: 'angle', ...field('angle', 'Rotate', 0) })),
            some('point') ? null : pair('Scroll', ['scrollFactorX', 'scrollFactorY'], 'Scroll factor', 1, { places: 3 }, fine),
        ].filter(Boolean));
    },

    sharedVisibility({ get, set, field, isMixed }) {
        return this.section('Visibility', [
            this.prop('Visible', this.checkbox('Shown at the start', get('visible', true), (value) => set('visible', value ? 'Show' : 'Hide')(value), isMixed('visible', true))),
            this.prop('Alpha', this.number({ axis: 'α', title: 'alpha', step: 0.01, ...field('alpha', 'Alpha', 1, { min: 0, max: 1 }) })),
            this.prop('Blend', this.sharedSelect(BLEND_OPTIONS, get('blendMode', 'NORMAL')(), (value) => set('blendMode', 'Blend mode')(value === 'NORMAL' ? undefined : value))),
        ]);
    },

    sharedShape({ field, color }) {
        return this.section('Shape', [
            this.prop('Fill', color('fill', 'Fill', '#ffffff'), this.number({ axis: 'α', step: 0.01, title: 'fill alpha', ...field('fillAlpha', 'Fill alpha', 1, { min: 0, max: 1 }) })),
            this.prop('Stroke', color('stroke', 'Stroke', '#ffffff'), this.number({ axis: 'px', title: 'stroke width', ...field('strokeWidth', 'Stroke width', 0, { min: 0 }) })),
        ]);
    },

    sharedText({ get, set, field, color, isMixed }) {
        return this.section('Text', [
            this.prop('Style', this.segmented({ '': 'Regular', bold: 'Bold', italic: 'Italic', 'bold italic': 'Both' }, get('fontStyle', '')(), (value) => set('fontStyle', 'Font style')(value || undefined))),
            this.prop('Font', this.fontInput(get('font', 'Arial'), set('font', 'Font'), isMixed('font', 'Arial'))),
            this.prop('Size', this.number({ axis: 'px', title: 'font size', ...field('fontSize', 'Font size', 20, { min: 4 }) }), color('color', 'Text color', '#ffffff')),
            this.prop('Outline', this.number({ axis: 'px', title: 'outline', ...field('strokeThickness', 'Outline', 0, { min: 0 }) }), color('stroke', 'Outline color', '#000000')),
            this.prop('Align', this.segmented({ left: 'Left', center: 'Center', right: 'Right' }, get('align', 'left')(), set('align', 'Align text'))),
        ]);
    },

    sharedPhysics(objects, { get, set, field }) {
        if((editor.project.settings || {}).physics !== 'arcade') {
            return null;
        }

        const body = get('body', 'none')();

        return this.section('Physics', [
            this.prop('Body', this.segmented({ none: 'None', dynamic: 'Dynamic', static: 'Static' }, body, (value) => set('body', 'Physics body')(value === 'none' ? undefined : value))),
            body === 'dynamic' ? this.prop('Bounce', this.number({ axis: '↥', title: 'bounce (0 to 1)', step: 0.05, ...field('bounce', 'Bounce', 0, { min: 0, max: 1 }) })) : null,
        ].filter(Boolean));
    },

    renderMany(panel, objects) {
        panel.append(this.card('scene', String(objects.length), `${objects.length} objects`, objects.map((object) => object.name).join(', ')));
        panel.append(this.alignSection('Align', editor.selectedIds().length));
        panel.append(...this.sharedSections(objects).filter(Boolean));
        const lists = this.objectListsSection(objects);
        if(lists) {
            panel.append(lists);
        }

        panel.append(this.section('Arrange', h('div', { class: 'row-buttons' },
            miniButton('Duplicate', () => editor.duplicateSelection()),
            miniButton('To front', () => editor.reorderSelection('front')),
            miniButton('To back', () => editor.reorderSelection('back')),
            miniButton('Lock', () => editor.setFlagOnSelection('locked', true)),
            miniButton('Delete', () => editor.deleteSelection(), { danger: true }))));
        panel.append(h('p', { class: 'note' }, 'Drag any of them in the scene to move them together, or use the arrow keys.'));
    },

    objectFields(object) {
        const set = (key, label) => (value) => editor.change(label || 'Change ' + key, () => {
            object[key] = value;
        });
        const get = (key, fallback) => () => object[key] ?? fallback;
        const live = (key) => (value) => editor.setObjectsValuesLive(new Map([[object.id, { [key]: value }]]));
        const field = (key, label, fallback) => ({ get: get(key, fallback), set: set(key, label), live: live(key) });

        return { set, get, live, field };
    },

    variableSection(object, { get }) {
        const isField = object.scope === 'class' || object.scope === 'public';
        const inCode = () => (object.type === 'point' ? `this.points.${object.name}` : isField ? `this.${codeName(object.name)}` : `${codeName(object.name)} (local)`);
        const rename = (value) => {
            if (!editor.renameObject(object, value)) {
                this.refreshValues();
            }
        };
        const scope = this.segmented(SCOPES, object.scope || 'local', (value) => editor.change('Scope', () => {
            object.scope = value;
        }));

        return this.section('Variable', [
            this.prop('Name', this.text({ get: get('name'), set: rename })),
            object.type === 'point' ? null : this.prop('Scope', scope),
            this.prop('In code', this.readonly(inCode)),
        ]);
    },

    transformSection(object, { field }) {
        const scaled = object.type === 'image' || object.type === 'text';
        const rows = [this.numberPair('Position', ['x', 'y'], (key) => field(key, 'Move'))];
        if (scaled) {
            rows.push(this.numberPair('Scale', ['scaleX', 'scaleY'], (key) => field(key, 'Scale', 1), { step: 0.01, places: 3 }));
        }
        if(SHAPE_TYPES.includes(object.type) || hasOwnSize(object)) {
            const keys = isThreeSlice(object) ? ['width'] : ['width', 'height'];
            rows.push(this.numberPair('Size', keys, (key) => field(key, 'Resize'), { axes: ['W', 'H'], min: 1 }));
        }
        if (object.type !== 'point') {
            rows.push(this.prop('Angle', this.number({ axis: '°', title: 'angle', ...field('angle', 'Rotate', 0) })));
        }
        if (scaled) {
            rows.push(this.numberPair('Origin', ['originX', 'originY'], (key) => field(key, 'Origin', 0.5), { step: 0.01, places: 3 }));
            rows.push(this.prop('Set origin', this.originGrid(object)));
        }

        if(object.type !== 'point') {
            rows.push(this.numberPair('Scroll', ['scrollFactorX', 'scrollFactorY'], (key) => field(key, 'Scroll factor', 1), { step: 0.01, places: 3 }));
        }

        return this.section('Transform', rows);
    },

    originGrid(object) {
        const spots = [0, 0.5, 1].flatMap((oy) => [0, 0.5, 1].map((ox) => [ox, oy]));

        return h('div', { class: 'origin-grid' }, spots.map(([ox, oy]) => {
            const on = (object.originX ?? 0.5) === ox && (object.originY ?? 0.5) === oy;
            const tip = `Origin ${ox}, ${oy} without moving the object`;

            return h('button', { class: on ? 'on' : '', title: tip, onclick: () => editor.setOriginKeepPlace(ox, oy) });
        }));
    },

    blendOptions(object) {
        const ret = { ...BLEND_OPTIONS };
        if(object.blendMode && !ret[object.blendMode]) {
            ret[object.blendMode] = object.blendMode.toLowerCase().replace(/_/g, ' ') + ' (canvas only)';
        }

        return ret;
    },

    cornerAlphaRows(object, { field }) {
        if(!hasCornerAlpha(object)) {
            return [];
        }

        const pair = (keys) => keys.map((key, idx) => this.number({ axis: idx ? 'R' : 'L', title: key, step: 0.01, places: 2, min: 0, max: 1, ...field(key, 'Corner alpha', object.alpha ?? 1) }));
        const reset = () => editor.change('Reset corner alpha', () => CORNER_ALPHA_KEYS.forEach((key) => delete object[key]));

        return [
            this.prop('Alpha top', ...pair(['alphaTopLeft', 'alphaTopRight']), cornerAlpha(object) ? miniButton('Reset', reset) : null),
            this.prop('Alpha bottom', ...pair(['alphaBottomLeft', 'alphaBottomRight'])),
        ];
    },

    visibilitySection(object, fields) {
        const { set, get, live } = fields;
        const rows = [this.prop('Visible', this.checkbox('Shown at the start', () => object.visible !== false, (value) => set('visible', value ? 'Show' : 'Hide')(value)))];
        if (object.type !== 'zone' && object.type !== 'point') {
            rows.push(this.prop('Alpha', this.alpha(get('alpha', 1), set('alpha', 'Alpha'), live('alpha'))));
            rows.push(...this.cornerAlphaRows(object, fields));
            rows.push(this.prop('Blend', this.select(this.blendOptions(object), object.blendMode || 'NORMAL', (value) => set('blendMode', 'Blend mode')(value === 'NORMAL' ? undefined : value))));
        }
        rows.push(this.prop('Editor', this.checkbox('Locked, can\'t be clicked', () => object.locked, (value) => set('locked', value ? 'Lock' : 'Unlock')(value))));

        return this.section('Visibility', rows);
    },

    textureSources(object) {
        const options = Object.fromEntries([
            ...editor.assets.map((asset) => [asset.url, asset.name]),
            ...editor.atlases.map((atlas) => [atlas.url, atlas.name + ' (atlas)']),
        ]);
        options[object.asset] = options[object.asset] || object.asset;

        return options;
    },

    setTexture(object, asset, frame) {
        editor.change(frame ? 'Change frame' : 'Change texture', () => {
            object.asset = asset;
            object.frame = frame;
            if (!frame) {
                delete object.frame;
            }
            const animation = animationOf(object, editor.atlasByUrl(asset));
            if (!animation || !animation.frames.includes(frame)) {
                this.clearAnimation(object);
            }
        });
    },

    clearAnimation(object) {
        for(const key of ['anim', 'animRate', 'animOnce']) {
            delete object[key];
        }
    },

    animationSection(object, { set, field }) {
        const atlas = editor.atlasByUrl(object.asset);
        if(!atlas || !object.frame || hasOwnSize(object)) {
            return null;
        }

        const animations = atlasAnimations(atlas);
        if(!animations.length) {
            return this.section('Animation', h('p', { class: 'note' }, 'This atlas has no numbered frames. Name them like ', h('code', {}, 'run_01'), ' and ', h('code', {}, 'run_02'), ' and you can play them here.'));
        }

        const pick = (value) => editor.change(value ? 'Animation' : 'Remove animation', () => {
            if(!value) {
                this.clearAnimation(object);
                return;
            }

            object.anim = value;
            object.frame = animations.find((animation) => animation.name === value).frames[0];
        });
        const options = { '': 'None', ...Object.fromEntries(animations.map(({ name, frames }) => [name, `${name} (${plural(frames.length, 'frame')})`])) };
        if(object.anim && !options[object.anim]) {
            options[object.anim] = object.anim + ' (missing)';
        }

        const rows = [this.prop('Play', this.select(options, object.anim || '', pick))];
        const animation = animationOf(object, atlas);
        if(animation) {
            const other = animations.find((item) => item !== animation) || animation;
            const owner = (object.scope === 'class' || object.scope === 'public' ? 'this.' : '') + codeName(object.name);
            rows.push(this.prop('Speed', this.number({ axis: 'fps', title: 'frames per second', min: 1, max: 120, ...field('animRate', 'Animation speed', ANIMATION_RATE) })));
            rows.push(this.prop('Loop', this.checkbox('Starts over when it ends', () => !object.animOnce, (value) => set('animOnce', 'Loop')(value ? undefined : true))));
            rows.push(h('p', { class: 'note' }, 'Switch in code with ', h('code', {}, `${owner}.play('${other.key}')`), '.'));
        }

        return this.section('Animation', rows);
    },

    // works for one object and for several
    motionSection(objects, { get, field }) {
        const kind = get('motion', '')();
        const options = { '': 'None', ...Object.fromEntries(Object.entries(MOTIONS).map(([key, { label }]) => [key, label])) };
        if(objects.some((object) => cornerAlpha(object))) {
            delete options.fade;
        }

        const pick = (value) => editor.change(value ? 'Motion' : 'Remove motion', () => {
            for(const object of objects.map((item) => editor.objectById(item.id))) {
                for(const key of ['motion', 'motionAmount', 'motionTime', 'motionDelay']) {
                    delete object[key];
                }

                if(value) {
                    object.motion = value;
                }
            }
        });
        const rows = [this.prop('Move', this.sharedSelect(options, kind, pick))];
        const motion = MOTIONS[kind];
        if(!motion) {
            return this.section('Motion', rows);
        }

        const limits = { min: 0.05, max: 600 };
        const amount = motion.unit === '%' ? { min: kind === 'fade' ? 0 : -90, max: kind === 'fade' ? 100 : 900 } : {};
        if(motion.unit) {
            rows.push(this.prop('Amount', this.number({ axis: motion.unit, title: 'how far it goes', ...amount, ...field('motionAmount', 'Motion amount', motion.amount, amount) })));
        }

        rows.push(this.prop('Time', this.number({ axis: 's', title: motion.unit ? 'seconds each way' : 'seconds for one turn', step: 0.05, ...limits, ...field('motionTime', 'Motion time', motion.seconds, limits) })));
        rows.push(this.prop('Starts after', this.number({ axis: 's', title: 'seconds before it starts', step: 0.05, min: 0, ...field('motionDelay', 'Motion delay', 0, { min: 0 }) })));
        if(objects.some((object) => isHeldByBody(object, (editor.project.settings || {}).physics))) {
            rows.push(h('p', { class: 'note' }, 'A static body stays where it is. Make the body Dynamic, tick Immovable and turn off its gravity to move it.'));
        }

        return this.section('Motion', rows);
    },

    async pickControls(object, value) {
        const settings = editor.project.settings || {};
        editor.change(value ? 'Behaviour' : 'Remove behaviour', () => {
            for(const key of ['controls', 'controlSpeed', 'controlJump', 'controlAnim', 'controlRange', 'controlTouch', 'controlSound']) {
                delete object[key];
            }

            if(value) {
                Object.assign(object, { controls: value, body: 'dynamic', worldBounds: true });
            }
        });
        const needsGravity = value === 'platformer' && !settings.gravityY;
        if(value && (settings.physics !== 'arcade' || needsGravity)) {
            await editor.setProjectSettings({ physics: 'arcade', ...(needsGravity ? { gravityY: 900 } : {}) });
            editor.setStatus('Turned on Arcade physics' + (needsGravity ? ' with gravity' : '') + ' for this project', 'ok');
        }
    },

    controlsSection(object, { set, field }) {
        const options = { '': 'Nothing special', ...Object.fromEntries(Object.entries(CONTROLS).map(([key, { label }]) => [key, label])) };
        const rows = [this.prop('Is', this.select(options, object.controls || '', (value) => this.pickControls(object, value)))];
        const controls = CONTROLS[object.controls];
        if(!controls) {
            return this.section('Behaviour', rows);
        }

        const isReady = (editor.project.settings || {}).physics === 'arcade' && object.body === 'dynamic';
        if(!isReady) {
            rows.push(h('p', { class: 'note' }, 'This needs Arcade physics and a Dynamic body.'));
            rows.push(h('div', { class: 'row-buttons' }, miniButton('Turn them on', () => this.pickControls(object, object.controls))));

            return this.section('Behaviour', rows);
        }

        rows.push(this.prop('Speed', this.number({ axis: 'px/s', title: 'speed in pixels per second', min: 1, ...field('controlSpeed', 'Speed', controls.speed) })));
        if(controls.jump) {
            rows.push(this.prop('Jump', this.number({ axis: 'px/s', title: 'speed of a jump', min: 1, ...field('controlJump', 'Jump', controls.jump) })));
            rows.push(this.prop('Jump sound', this.select(this.soundOptions(object.controlSound, 'None'), object.controlSound || '', (value) => this.pickSound(value, (url) => set('controlSound', 'Jump sound')(url || undefined)))));
        }

        if(!controls.isPlayer) {
            return this.section('Behaviour', [...rows, ...this.enemyRows(object, controls, field)]);
        }

        rows.push(this.prop('Phones', this.checkbox('Shows buttons on touch screens', () => object.controlTouch !== false, (value) => set('controlTouch', 'Touch buttons')(value ? undefined : false))));
        if(object.anim) {
            rows.push(this.prop('Animation', this.checkbox('Plays only while moving', () => object.controlAnim, (value) => set('controlAnim', 'Animation while moving')(value || undefined))));
        }

        rows.push(h('p', { class: 'note' }, controls.jump
            ? 'Arrow keys or WASD, Space jumps too. It stands on objects with a Static body.'
            : 'Arrow keys or WASD. Objects with a Static body stop it.'));

        return this.section('Behaviour', rows);
    },

    enemyRows(object, controls, field) {
        const player = editor.doc.objects.find((item) => isPlayer(item) && item !== object);
        const rows = [];
        if(controls.range) {
            rows.push(this.prop('Sees', this.number({ axis: 'px', title: 'how far it sees the player', min: 1, ...field('controlRange', 'Sight', controls.range) })));
        }

        rows.push(h('p', { class: 'note' }, controls.range
            ? 'Heads straight for the player once it is close enough. Objects with a Static body stop it.'
            : 'Turns around at walls and at the end of the floor it walks on.'));
        if(!player) {
            rows.push(h('p', { class: 'note' }, 'This scene has no player yet. Pick another object and make it one here.'));
            return rows;
        }

        const has = (event) => rulesFor('object', object.id).some((rule) => rule.event === event);
        const buttons = [
            has('touch') ? null : miniButton('Touching it starts over', () => this.addEnemyRule(object, player, { event: 'touch', action: 'scene', target: null, value: editor.active })),
            has('stomp') ? null : miniButton('Jumping on it removes it', () => this.addEnemyRule(object, player, { event: 'stomp', action: 'remove', target: { kind: 'self' } })),
        ].filter(Boolean);
        if(buttons.length) {
            rows.push(h('div', { class: 'row-buttons' }, buttons));
        }

        return rows;
    },

    addEnemyRule(object, player, rule) {
        editor.change('Add interaction', (doc) => {
            doc.interactions.push({ id: 'r' + doc.nextId++, source: { kind: 'object', ref: object.id }, by: player.id, ...rule });
        });
    },

    cameraSection(doc) {
        const followed = followedObject(doc);
        const options = { '': 'Nothing, shows the whole scene' };
        for(const object of doc.objects.filter((item) => item.type !== 'point')) {
            options[object.id] = object.name;
        }

        const rows = [this.prop('Follows', this.select(options, followed ? followed.id : '', (value) => editor.setSetting('follow', value || undefined, 'Camera')))];
        if(!followed) {
            return this.section('Camera', rows);
        }

        rows.push(this.prop('Zoom', this.number({
            axis: '×', title: 'zoom', step: 0.05, min: 0.1, max: 20,
            get: () => doc.settings.followZoom ?? 1, set: (value) => editor.setSetting('followZoom', value, 'Camera zoom'),
        })));
        const view = editor.firstView();
        const { width, height } = editor.area;
        if(view.width < width - 1 || view.height < height - 1) {
            rows.push(h('p', { class: 'note' }, `Shows ${Math.round(Math.min(view.width, width))}×${Math.round(Math.min(view.height, height))} at a time. The green outline is the start: put a score or buttons inside it and set their Scroll to 0 to keep them on screen.`));

            return this.section('Camera', rows);
        }

        rows.push(h('p', { class: 'note' }, 'The whole scene fits on screen, so there is nowhere to go. Make the scene larger than the game, or zoom in.'));
        const size = width >= height ? { width: Math.round(height * 16 / 9), height } : { width, height: Math.round(width * 16 / 9) };
        if(size.width < width || size.height < height) {
            rows.push(h('div', { class: 'row-buttons' }, miniButton(`Set the game size to ${size.width}×${size.height}`, () => editor.setProjectSettings(size))));
        }

        return this.section('Camera', rows);
    },

    musicSection(doc) {
        const { music } = doc.settings;
        if(!editor.sounds.length && !music) {
            return this.section('Music', h('p', { class: 'note' }, 'Add an mp3, ogg, wav or m4a file to Blocks and it can play while this scene is open.'));
        }

        const rows = [this.prop('Play', this.select(this.soundOptions(music, 'None', false), music || '', (value) => editor.setSetting('music', value || undefined, 'Music')))];
        if(music) {
            rows.push(this.prop('Volume', this.number({
                axis: 'vol', title: 'volume (0 to 1)', step: 0.05, min: 0, max: 1,
                get: () => doc.settings.musicVolume ?? 0.5, set: (value) => editor.setSetting('musicVolume', value, 'Music volume'),
            })));
            rows.push(h('p', { class: 'note' }, 'Loops until the scene closes. Browsers only start sound after the first click or key.'));
        }

        return this.section('Music', rows);
    },

    // the last choice in every list of sounds makes a new one
    pickSound(value, use) {
        if(value !== NEW_SOUND) {
            use(value);
            return;
        }

        this.render();
        makeSound(use);
    },

    soundOptions(current, none, canMake = true) {
        const options = { ...(none ? { '': none } : {}), ...Object.fromEntries(editor.sounds.map((sound) => [sound.url, sound.name])) };
        if(current && !options[current]) {
            options[current] = current.replace('assets/', '') + ' (missing)';
        }
        if(canMake) {
            options[NEW_SOUND] = 'Make a sound…';
        }

        return options;
    },

    texturePreview(object, atlas) {
        const frame = atlas && atlas.frames.find((item) => item.name === object.frame);
        const picture = frame ? frameCanvas(frame, 200) : h('img', { src: pictureUrl(object.asset), alt: '' });

        return h('div', { class: 'texture-preview' }, picture);
    },

    // turning it on starts the tile sprite or nine slice at the size the image has now
    setImageKind(object, kind, value) {
        const view = editor.viewport.views.get(object.id);
        editor.change(value ? 'Make ' + (kind === 'tile' ? 'tile sprite' : 'nine slice') : 'Make image', () => {
            delete object.tile;
            delete object.slice;
            if(!value) {
                return;
            }

            object[kind] = true;
            object.width = object.width || Math.round(view && !view.pending ? view.width : 64);
            object.height = object.height || Math.round(view && !view.pending ? view.height : 64);
            if(kind === 'slice' && object.leftWidth === undefined) {
                Object.assign(object, { leftWidth: 10, rightWidth: 10, topHeight: 10, bottomHeight: 10 });
            }
        });
    },

    textureSection(object, fields) {
        const { set } = fields;
        const atlas = /\.json$/i.test(object.asset) ? editor.atlasByUrl(object.asset) : null;
        const pickSource = (value) => {
            const next = editor.atlasByUrl(value);
            this.setTexture(object, value, next && next.frames[0] ? next.frames[0].name : undefined);
        };
        const rows = [this.prop('Texture', this.select(this.textureSources(object), object.asset, pickSource))];
        if (atlas) {
            const frames = Object.fromEntries(atlas.frames.map((frame) => [frame.name, frame.name]));
            frames[object.frame] = frames[object.frame] || object.frame + ' (missing)';
            rows.push(this.prop('Frame', this.select(frames, object.frame, (value) => this.setTexture(object, object.asset, value))));
        }
        const tinted = isTinted(object);
        rows.push(this.prop('Tile sprite', this.checkbox('Repeat to fill its size', () => object.tile, (value) => this.setImageKind(object, 'tile', value))));
        if(object.tile) {
            rows.push(this.numberPair('Tile offset', ['tilePositionX', 'tilePositionY'], (key) => fields.field(key, 'Tile offset', 0)));
            rows.push(this.numberPair('Tile scale', ['tileScaleX', 'tileScaleY'], (key) => fields.field(key, 'Tile scale', 1), { step: 0.01, places: 3 }));
        }

        rows.push(this.prop('Nine slice', this.checkbox('Corners keep their size', () => object.slice, (value) => this.setImageKind(object, 'slice', value))));
        if(object.slice) {
            rows.push(this.numberPair('Left / right', ['leftWidth', 'rightWidth'], (key) => fields.field(key, 'Slice', 0), { axes: ['L', 'R'], min: 0 }));
            rows.push(this.numberPair('Top / bottom', ['topHeight', 'bottomHeight'], (key) => fields.field(key, 'Slice', 0), { axes: ['T', 'B'], min: 0 }));
        }

        if(!object.slice) {
            rows.push(this.prop('Flip', h('div', { class: 'checks' },
                this.checkbox('X', () => object.flipX, set('flipX', 'Flip')),
                this.checkbox('Y', () => object.flipY, set('flipY', 'Flip')))));
        }

        return this.section('Texture', [
            ...rows,
            this.prop('Tint', this.color(object.tint, set('tint', 'Tint')), tinted ? miniButton('Clear', () => set('tint', 'Clear tint')('#ffffff')) : null),
            this.prop('Tint fill', this.checkbox('Paint it one solid colour', () => object.tintFill, (value) => set('tintFill', 'Tint fill')(value || undefined))),
            this.texturePreview(object, atlas),
            !atlas && /\.png$/i.test(object.asset) ? h('div', { class: 'row-buttons' }, miniButton('Edit picture', () => editPicture(object.asset))) : null,
        ]);
    },

    setShadow(object, part, value) {
        editor.change('Text shadow', () => {
            object[part] = value || undefined;
            if(value && object.shadowX === undefined && object.shadowY === undefined) {
                Object.assign(object, { shadowX: 3, shadowY: 3, shadowColor: '#000000' });
            }
        });
    },

    shadowRows(object, { set, field }) {
        const rows = [this.prop('Shadow', h('div', { class: 'checks' },
            this.checkbox('Fill', () => object.shadowFill, (value) => this.setShadow(object, 'shadowFill', value)),
            this.checkbox('Outline', () => object.shadowStroke, (value) => this.setShadow(object, 'shadowStroke', value))))];
        if(!textShadow(object)) {
            return rows;
        }

        rows.push(this.numberPair('Shadow offset', ['shadowX', 'shadowY'], (key) => field(key, 'Shadow offset', 0)));
        rows.push(this.prop('Shadow blur', this.number({ axis: 'px', min: 0, title: 'shadow blur', ...field('shadowBlur', 'Shadow blur', 0) }),
            this.color(object.shadowColor || '#000000', set('shadowColor', 'Shadow color'))));

        return rows;
    },

    textSection(object, { set, get, field }) {
        const textarea = h('textarea', { class: 'text-area', rows: 2, spellcheck: 'false' });
        this.bindings.push({ input: textarea, get: get('text', '') });
        textarea.addEventListener('change', () => set('text', 'Edit text')(textarea.value));
        const wrap = field('wrapWidth', 'Word wrap', 0);

        return this.section('Text', [
            this.prop('Text', textarea),
            ...(numberInText(object.text) === null && !object.keepNumber ? [] : [this.prop('Number', this.checkbox('Kept in the next scene', () => Boolean(object.keepNumber), (value) => set('keepNumber', 'Keep number')(value || undefined)))]),
            object.keepNumber ? h('p', { class: 'note' }, 'A text with the same name in another scene, also set to kept, shows the same number.') : null,
            this.prop('Style', this.segmented({ '': 'Regular', bold: 'Bold', italic: 'Italic', 'bold italic': 'Both' }, object.fontStyle || '', (value) => set('fontStyle', 'Font style')(value || undefined))),
            this.prop('Font', this.fontInput(get('font', 'Arial'), set('font', 'Font'))),
            this.prop('Size', this.number({ axis: 'px', min: 4, title: 'font size', ...field('fontSize', 'Font size', 20) }), this.color(object.color, set('color', 'Text color'))),
            this.prop('Outline', this.number({ axis: 'px', min: 0, title: 'outline', ...field('strokeThickness', 'Outline', 0) }), this.color(object.stroke || '#000000', set('stroke', 'Outline color'))),
            this.prop('Background', this.checkbox('Fill', () => Boolean(object.backgroundColor), (value) => set('backgroundColor', 'Text background')(value ? '#000000' : undefined)),
                object.backgroundColor ? this.color(object.backgroundColor, set('backgroundColor', 'Text background')) : null),
            this.prop('Align', this.segmented({ left: 'Left', center: 'Center', right: 'Right' }, object.align || 'left', set('align', 'Align text'))),
            this.prop('Wrap', this.number({ axis: 'W', min: 0, title: 'wrap width (0 = off)', ...wrap, set: (value) => wrap.set(value || 0) })),
            this.numberPair('Fixed size', ['fixedWidth', 'fixedHeight'], (key) => field(key, 'Fixed size', 0), { axes: ['W', 'H'], min: 0 }),
            this.numberPair('Padding', PADDING_KEYS, (key) => field(key, 'Padding', 0), { axes: ['L', 'T', 'R', 'B'] }),
            this.prop('Max lines', this.number({ axis: '≡', min: 0, title: 'max lines (0 = no limit)', ...field('maxLines', 'Max lines', 0) })),
            this.prop('Resolution', this.number({ axis: '×', min: 0, title: 'resolution (0 = game default)', ...field('resolution', 'Resolution', 0) })),
            this.prop('Line spacing', this.number({ axis: 'px', title: 'extra space between lines', ...field('lineSpacing', 'Line spacing', 0) })),
            this.prop('Letter spacing', this.number({ axis: 'px', title: 'extra space between letters', ...field('letterSpacing', 'Letter spacing', 0) })),
            ...this.shadowRows(object, { set, field }),
        ]);
    },

    shapeSection(object, { set, field }) {
        return this.section('Shape', [
            this.prop('Fill', this.color(object.fill, set('fill', 'Fill')),
                this.number({ axis: 'α', step: 0.01, min: 0, max: 1, title: 'fill alpha', ...field('fillAlpha', 'Fill alpha', 1) })),
            this.prop('Stroke', this.color(object.stroke, set('stroke', 'Stroke')),
                this.number({ axis: 'px', min: 0, title: 'stroke width', ...field('strokeWidth', 'Stroke width', 0) }),
                this.number({ axis: 'α', step: 0.01, min: 0, max: 1, title: 'stroke alpha', ...field('strokeAlpha', 'Stroke alpha', 1) })),
            h('div', { class: 'row-buttons' }, miniButton('Draw a picture for it', () => drawOver(object))),
        ]);
    },

    physicsSection(object, { set, get, field }) {
        if ((editor.project.settings || {}).physics !== 'arcade') {
            return this.section('Physics', h('div', { class: 'hint' },
                h('div', {}, 'Arcade physics is off for this project.'),
                h('div', { class: 'row-buttons' }, miniButton('Turn on Arcade physics', () => editor.setProjectSettings({ physics: 'arcade' })))));
        }
        const body = object.body || 'none';
        const setOrClear = (key, label) => (value) => set(key, label)(value && value !== 'none' ? value : undefined);
        const rows = [this.prop('Body', this.segmented({ none: 'None', dynamic: 'Dynamic', static: 'Static' }, body, setOrClear('body', 'Physics body')))];
        if(body !== 'none') {
            rows.push(this.prop('Shape', this.segmented({ box: 'Box', circle: 'Circle' }, object.bodyCircle ? 'circle' : 'box', (value) => set('bodyCircle', 'Body shape')(value === 'circle' || undefined))));
            rows.push(object.bodyCircle
                ? this.prop('Radius', this.number({ axis: 'R', title: 'radius, 0 uses half the width', min: 0, ...field('bodyRadius', 'Body radius', 0) }))
                : this.numberPair('Body size', ['bodyWidth', 'bodyHeight'], (key) => field(key, 'Body size', 0), { axes: ['W', 'H'], min: 0 }));
            rows.push(this.numberPair('Body offset', ['bodyOffsetX', 'bodyOffsetY'], (key) => field(key, 'Body offset', 0)));
        }

        if (body === 'dynamic') {
            rows.push(this.prop('Bounce', this.number({ axis: '↥', get: get('bounce', 0), set: set('bounce', 'Bounce'), step: 0.05, places: 2, min: 0, max: 1, title: 'bounce (0 to 1)' })));
            rows.push(this.prop('Options', h('div', { class: 'checks stacked' },
                this.checkbox('Collide with the world edges', () => object.worldBounds, setOrClear('worldBounds', 'World bounds')),
                this.checkbox('Ignore gravity', () => object.noGravity, setOrClear('noGravity', 'Gravity')),
                this.checkbox('Immovable', () => object.immovable, setOrClear('immovable', 'Immovable')),
                this.checkbox('Can be pushed', () => !object.notPushable, (value) => setOrClear('notPushable', 'Pushable')(!value)))));
            rows.push(this.prop('Mass', this.number({ get: get('mass', 1), set: set('mass', 'Mass'), step: 0.1, places: 2, min: 0.01, title: 'mass, used when bodies push each other' })));
            for(const { label, keys, axes, min } of BODY_MOTION) {
                rows.push(this.numberPair(label, keys, (key) => field(key, label, 0), { axes, min }));
            }
        }
        rows.push(h('p', { class: 'note' }, BODY_NOTES[body]));

        return this.section('Physics', rows);
    },

    // key / value pairs the game reads back with object.getData('hp')
    dataSection(object) {
        const entries = object.data || [];
        const add = () => editor.change('Add data', () => {
            const keys = new Set(entries.map((entry) => entry.key));
            let idx = 1;
            while(keys.has('key' + idx)) {
                idx++;
            }

            object.data = [...entries, { key: 'key' + idx, value: '0' }];
        });
        const remove = (idx) => editor.change('Remove data', () => {
            object.data = entries.filter((entry, pos) => pos !== idx);
        });
        const setKey = (entry) => (value) => {
            const key = value.trim();
            if(!key || entries.some((item) => item.key === key)) {
                this.refreshValues();
                return;
            }

            editor.change('Rename data', () => {
                entry.key = key;
            });
        };
        const setValue = (entry) => (value) => editor.change('Change data', () => {
            entry.value = value;
        });

        const rows = entries.map((entry, idx) => h('div', { class: 'data-row' },
            this.text({ get: () => entry.key, set: setKey(entry), placeholder: 'key' }),
            this.text({ get: () => entry.value, set: setValue(entry), placeholder: 'value' }),
            h('button', { class: 'remove', title: 'Remove', onclick: () => remove(idx) }, icon('remove'))));
        const owner = (object.scope === 'class' || object.scope === 'public' ? 'this.' : '') + codeName(object.name);
        const note = h('p', { class: 'note' }, 'Read in code with ', h('code', {}, `${owner}.getData('key')`), '. Numbers and true/false keep their type.');

        return this.section('Data', [...rows, note], miniButton('Add', add));
    },

    renderObject(panel, object) {
        const fields = this.objectFields(object);
        const assetName = object.asset ? ' · ' + (object.frame || object.asset.replace('assets/', '')) : '';
        panel.append(this.card(object.type, icon(object.type), object.name, (imageKind(object) || TYPE_NAMES[object.type]) + assetName));
        panel.append(this.variableSection(object, fields));
        panel.append(this.transformSection(object, fields));
        panel.append(this.visibilitySection(object, fields));
        if (object.type === 'image') {
            panel.append(this.textureSection(object, fields));
            const animation = this.animationSection(object, fields);
            if (animation) {
                panel.append(animation);
            }
        }
        if (object.type === 'text') {
            panel.append(this.textSection(object, fields));
        }
        if (canMove(object)) {
            panel.append(this.motionSection([object], fields));
            panel.append(this.controlsSection(object, fields));
        }
        if (object.type === 'rectangle' || object.type === 'ellipse') {
            panel.append(this.shapeSection(object, fields));
        }
        if (BODY_TYPES.includes(object.type)) {
            panel.append(this.physicsSection(object, fields));
        }
        if (object.type === 'point') {
            panel.append(this.section('Spawn point', h('p', { class: 'note' }, 'In the generated scene: ', h('code', {}, `this.points.${object.name}`), ' → ', h('code', {}, '{ x, y }'), '.')));
        }
        if (object.type !== 'point') {
            panel.append(this.objectListsSection([object]));
            panel.append(this.dataSection(object));
            panel.append(this.interactions({ kind: 'object', ref: object.id }));
        }

        panel.append(this.alignSection('Align to scene'));
        panel.append(this.section('Arrange', h('div', { class: 'row-buttons' },
            miniButton('Forward', () => editor.reorderSelection('forward'), { title: ']' }),
            miniButton('Backward', () => editor.reorderSelection('backward'), { title: '[' }),
            miniButton('Duplicate', () => editor.duplicateSelection(), { title: 'Ctrl+D' }),
            miniButton('Delete', () => editor.deleteSelection(), { title: 'Delete', danger: true }))));
    },

    addInteraction(source) {
        editor.change('Add interaction', (doc) => {
            doc.interactions.push({
                id: 'r' + doc.nextId++, source, event: 'pointerup', action: 'log', target: null,
                value: 'clicked ' + ((editor.objectById(source.ref) || {}).name || ''),
            });
        });
        editor.collapsedSections.delete('Interactions');
        this.render();
    },

    interactions(source) {
        const rules = rulesFor(source.kind, source.ref);
        const body = rules.length ? rules.map((rule) => this.ruleCard(rule)) : [h('p', { class: 'note' }, 'Nothing happens here yet. Add a click, a touch, a timer or a key.')];

        return this.section('Interactions', body, miniButton('Add', () => this.addInteraction(source)));
    },

    targetOptions(action) {
        const options = action.target === 'text' ? {} : { self: 'This one' };
        if (action.target) {
            for (const object of editor.doc.objects.filter((item) => (action.target === 'text' ? item.type === 'text' : item.type !== 'point'))) {
                options['object:' + object.id] = object.name + ' (object)';
            }
        }

        return options;
    },

    changeAction(item, value) {
        const previous = item.action;
        item.action = value;
        const action = ACTIONS[value];
        const text = action.target === 'text' ? editor.doc.objects.find((object) => object.type === 'text') : null;
        item.target = action.target ? (action.target === 'text' || isNumberAction(previous) ? null : item.target) || { kind: 'self' } : null;
        if (text) {
            item.target = { kind: 'object', ref: text.id };
        }
        if (!action.value) {
            delete item.value;
        }
        // a sound, a scene and a message don't make sense as each other
        if (isNumberAction(value)) {
            item.value = ACTIONS[value].value;
        }
        if (isNumberAction(previous) && !isNumberAction(value)) {
            item.value = undefined;
        }
        if (!action.place) {
            delete item.to;
        }
        if (action.place && !item.to) {
            const moved = item.target.kind === 'object' ? item.target.ref : item.source.ref;
            const place = editor.doc.objects.find((object) => object.type === 'point') || editor.doc.objects.find((object) => object.id !== moved);
            item.to = place && place.id;
        }
        if (value === 'sound' || previous === 'sound') {
            item.value = value === 'sound' ? (editor.sounds[0] || {}).url : undefined;
        }
        if (SCENE_ACTIONS[value] && !item.value) {
            item.value = (editor.project.scenes.find((scene) => scene.name !== editor.active) || editor.project.scenes[0]).name;
        }
    },

    targetProp(rule, action, update) {
        const options = this.targetOptions(action);
        if (action.target === 'text' && !Object.keys(options).length) {
            return h('p', { class: 'note' }, 'Add a text with a number in it first, like ', h('code', {}, 'Score: 0'), '.');
        }
        const value = !rule.target || rule.target.kind === 'self' ? 'self' : rule.target.kind + ':' + rule.target.ref;
        options[value] = options[value] || value.replace(/^\w+:/, '');

        return this.prop('On', this.select(options, value, (selected) => update('Change target', (item) => {
            const [kind, ...ref] = selected.split(':');
            item.target = kind === 'self' ? { kind: 'self' } : { kind, ref: ref.join(':') };
        })));
    },

    valueProp(rule, action, update) {
        if (rule.action === 'sound') {
            return this.prop('File', this.select(this.soundOptions(rule.value, rule.value ? null : 'Pick one'), rule.value || '', (value) => this.pickSound(value, (url) => update('Change sound', (item) => {
                item.value = url;
            }))));
        }
        if (!SCENE_ACTIONS[rule.action]) {
            const setValue = (value) => update('Change value', (item) => {
                item.value = value;
            });
            return this.prop(rule.action === 'url' ? 'To' : rule.action === 'add' ? 'Add' : rule.action === 'set' ? 'To' : 'With', this.text({ get: () => rule.value ?? '', placeholder: action.value, set: setValue }));
        }
        const options = Object.fromEntries(editor.project.scenes.map((scene) => [scene.name, scene.name]));
        if (rule.value && !options[rule.value]) {
            options[rule.value] = rule.value + ' (missing)';
        }

        return this.prop('To', this.select(options, rule.value || '', (value) => update('Change scene', (item) => {
            item.value = value;
        })));
    },

    byProp(rule, update) {
        const options = Object.fromEntries(editor.doc.objects.filter((item) => item.type !== 'point' && item.id !== rule.source.ref).map((item) => [item.id, item.name]));
        if (!options[rule.by]) {
            options[rule.by || ''] = rule.by ? 'Missing object' : 'Pick one';
        }

        return this.prop('By', this.select(options, rule.by || '', (value) => update('Change who touches it', (item) => {
            item.by = value;
        })));
    },

    placeProp(rule, update) {
        const moved = !rule.target || rule.target.kind === 'self' ? rule.source.ref : rule.target.ref;
        const places = editor.doc.objects.filter((item) => item.id !== moved).sort((a, b) => (b.type === 'point') - (a.type === 'point'));
        const options = Object.fromEntries(places.map((item) => [item.id, item.name + (item.type === 'point' ? ' (spawn point)' : '')]));
        if (!options[rule.to]) {
            options[rule.to || ''] = rule.to ? 'Missing object' : 'Pick one';
        }

        return this.prop('To', this.select(options, rule.to || '', (value) => update('Change place', (item) => {
            item.to = value;
        })));
    },

    eventProp(rule, update) {
        if (isTouch(rule.event)) {
            return this.byProp(rule, update);
        }
        if (isTimer(rule.event)) {
            const set = (value) => update('Change time', (item) => {
                item.seconds = value;
            });

            return this.prop(rule.event === 'every' ? 'Every' : 'Wait', this.number({ axis: 's', title: 'time in seconds', min: 0.05, step: 0.1, get: () => rule.seconds ?? 1, set }));
        }
        if (rule.event === 'key') {
            return this.prop('Key', this.select(KEY_NAMES, rule.key || 'SPACE', (value) => update('Change key', (item) => {
                item.key = value;
            })));
        }
        if (rule.event === 'reach') {
            const set = (value) => update('Change goal', (item) => {
                item.number = value;
            });

            return this.prop('Goal', this.number({ title: 'the number to reach, counting up or down', get: () => rule.number ?? 0, set }));
        }

        return null;
    },

    // a condition is about a number in one of the scene's texts
    conditionProps(rule, update) {
        const texts = editor.doc.objects.filter((item) => item.type === 'text' && numberInText(item.text) !== null);
        const options = { '': 'Always', ...Object.fromEntries(texts.map((item) => [item.id, item.name])) };
        const { ref, is, value } = rule.onlyIf || {};
        if (!texts.length && !ref) {
            return [];
        }
        if (ref && !options[ref]) {
            options[ref] = (editor.objectById(ref) || { name: 'Missing object' }).name;
        }

        const pick = (picked) => update('Change condition', (item) => {
            if (!picked) {
                delete item.onlyIf;
                return;
            }
            item.onlyIf = { is: 'atLeast', value: 1, ...item.onlyIf, ref: picked };
        });
        const change = (key) => (changed) => update('Change condition', (item) => {
            item.onlyIf[key] = changed;
        });
        const rows = [this.prop('Only if', this.select(options, ref || '', pick))];
        if (ref) {
            const compare = this.select(COMPARE_NAMES, is, change('is'));
            compare.classList.add('compare');
            rows.push(this.prop('', compare, this.number({ title: 'number to compare with', get: () => value, set: change('value') })));
        }

        return rows;
    },

    changeEvent(item, value) {
        const wasNumber = { after: 'seconds', every: 'seconds', key: 'key', reach: 'number' };
        for (const key of Object.values(wasNumber)) {
            if (wasNumber[value] !== key) {
                delete item[key];
            }
        }
        if (value === 'reach' && item.number === undefined) {
            item.number = numberInText((editor.objectById(item.source.ref) || {}).text) > 0 ? 0 : 10;
        }
        item.event = value;
        if (!isTouch(value)) {
            delete item.by;
            return;
        }
        if (item.by) {
            return;
        }
        // most often it's the player
        const others = editor.doc.objects.filter((object) => object.type !== 'point' && object.id !== item.source.ref);
        const player = others.find(isPlayer) || others.find((object) => object.name === 'player') || others[0];
        if (player) {
            item.by = player.id;
        }
    },

    ruleCard(rule) {
        const update = (label, mutate) => editor.change(label, (doc) => mutate(doc.interactions.find((item) => item.id === rule.id)));
        const action = ACTIONS[rule.action] || ACTIONS.log;
        const actionLabels = Object.fromEntries(Object.entries(ACTIONS).map(([key, value]) => [key, value.label]));
        const source = editor.objectById(rule.source.ref) || {};
        const events = Object.fromEntries(Object.entries(EVENTS).filter(([key]) => key !== 'reach' || source.type === 'text' || rule.event === 'reach'));
        const remove = () => editor.change('Remove interaction', (doc) => {
            doc.interactions = doc.interactions.filter((item) => item.id !== rule.id);
        });

        return h('div', { class: 'rule' },
            h('button', { class: 'remove', title: 'Remove', onclick: remove }, icon('remove')),
            this.prop('When', this.select(events, rule.event, (value) => update('Change event', (item) => this.changeEvent(item, value)))),
            this.eventProp(rule, update),
            ...this.conditionProps(rule, update),
            this.prop('Do', this.select(actionLabels, rule.action, (value) => update('Change action', (item) => this.changeAction(item, value)))),
            action.target ? this.targetProp(rule, action, update) : null,
            action.place ? this.placeProp(rule, update) : null,
            action.value ? this.valueProp(rule, action, update) : null);
    },
};
