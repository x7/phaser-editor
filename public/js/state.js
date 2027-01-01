export const editor = {
    project: null,
    assets: [],
    atlases: [],
    sounds: [],
    scenes: new Map(),
    active: null,
    doc: null,
    area: null,
    selection: null,
    tool: 'select',
    showGrid: false,
    snap: false,
    expanded: new Set(['#objects']),
    collapsedSections: new Set(),
    viewport: null,
};

export const TYPE_NAMES = { image: 'Image', text: 'Text', rectangle: 'Rectangle', ellipse: 'Ellipse', zone: 'Zone', point: 'Spawn point' };
export const EVENTS = { pointerover: 'Mouse enters', pointerout: 'Mouse leaves', pointerdown: 'Mouse down', pointerup: 'Click', touch: 'Touched by', stomp: 'Jumped on by', after: 'After some time', every: 'Again and again', key: 'Key is pressed', reach: 'Its number reaches' };
export const KEY_NAMES = { SPACE: 'Space', ENTER: 'Enter', ESC: 'Esc', E: 'E', F: 'F', P: 'P', R: 'R', X: 'X' };
export const COMPARE_NAMES = { atLeast: 'is at least', atMost: 'is at most', exactly: 'is exactly' };
export const ACTIONS = {
    show: { label: 'Show', target: 'any' },
    hide: { label: 'Hide', target: 'any' },
    toggle: { label: 'Toggle visible', target: 'any' },
    remove: { label: 'Remove from the scene', target: 'any' },
    add: { label: 'Add to a number', target: 'text', value: '1' },
    set: { label: 'Set a number', target: 'text', value: '0' },
    move: { label: 'Move to a place', target: 'any', place: true },
    burst: { label: 'Burst into pieces', target: 'any' },
    shake: { label: 'Shake the camera' },
    sound: { label: 'Play sound', value: 'Sound' },
    scene: { label: 'Go to scene', value: 'Scene' },
    launch: { label: 'Open scene on top', value: 'Scene' },
    close: { label: 'Close this scene' },
    reset: { label: 'Forget kept numbers' },
    url: { label: 'Open link', value: 'https://…' },
    log: { label: 'Log message', value: 'Message' },
};

export function round(value, places = 2) {
    const factor = 10 ** places;
    return Math.round(value * factor) / factor;
}

export function rulesFor(kind, ref) {
    return editor.doc.interactions.filter((rule) => rule.source.kind === kind && rule.source.ref === ref);
}

// how often a file was replaced while the editor is open
export const replaced = new Map();

// the browser keeps showing the old picture under the same address
export function pictureUrl(path) {
    return projectFileUrl(path) + (replaced.has(path) ? '?v=' + replaced.get(path) : '');
}

export function projectFileUrl(path = '') {
    return '/projects/' + encodeURIComponent(editor.project.slug) + '/' + path;
}
