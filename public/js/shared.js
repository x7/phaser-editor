export const SCENE_SIZES = [
    [1280, 720, 'HD landscape'], [1920, 1080, 'Full HD'], [960, 540, 'Small landscape'], [800, 600, '4:3'],
    [720, 1280, 'Portrait'], [1080, 1920, 'Portrait Full HD'], [640, 360, 'Retro'], [320, 180, 'Pixel'],
];

// a scene class is a global in script mode, class Image would replace the browser's Image that Phaser loads with
const GLOBAL_NAMES = new Set(['Phaser', 'Image', 'Audio', 'Video', 'Text', 'Map', 'Set', 'Array', 'Object', 'Function',
    'Error', 'TypeError', 'Date', 'Math', 'JSON', 'Number', 'String', 'Boolean', 'Symbol', 'Promise', 'RegExp', 'Proxy',
    'Reflect', 'Event', 'Node', 'Element', 'Document', 'Window', 'Option', 'Blob', 'File', 'URL', 'Worker', 'FontFace',
    'ArrayBuffer', 'DOMParser', 'XMLSerializer', 'XMLHttpRequest', 'Request', 'Response', 'Headers', 'Storage', 'Screen',
    'History', 'Location', 'Selection', 'Range', 'Animation', 'Touch', 'Gamepad', 'Notification', 'NaN', 'Infinity']);

export function className(name) {
    const words = String(name).replace(/[^A-Za-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
    const ret = words.map((word) => word[0].toUpperCase() + word.slice(1)).join('') || 'Scene';
    if(GLOBAL_NAMES.has(ret)) {
        return ret + 'Scene';
    }

    return /^\d/.test(ret) ? 'Scene' + ret : ret;
}

export const SCENE_ACTIONS = { scene: 'start', launch: 'launch' };

export function sceneKey(scene) {
    return scene.key || className(scene.name);
}

export function keyOwner(scenes, key, except) {
    return scenes.find((scene) => scene.name !== except && sceneKey(scene) === key) || null;
}

// Level2 and LEVEL2 are the same file on Windows and macOS, so scene names clash whatever their case
export function sceneNamed(scenes, name, except) {
    const wanted = String(name).toLowerCase();

    return scenes.find((scene) => scene.name !== except && scene.name.toLowerCase() === wanted) || null;
}

// js keywords plus everything Phaser.Scene already uses, a this.time or this.events field would replace the scene's own
const RESERVED = new Set(['points', 'this', 'class', 'const', 'let', 'var', 'new', 'function', 'return', 'scene',
    'default', 'delete', 'debugger', 'in', 'of', 'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'try',
    'catch', 'finally', 'throw', 'typeof', 'instanceof', 'void', 'with', 'yield', 'await', 'import', 'export', 'super',
    'extends', 'static', 'enum', 'null', 'true', 'false', 'undefined', 'NaN', 'Infinity', 'window', 'document', 'Phaser', 'Math', 'console',
    'sys', 'game', 'anims', 'cache', 'registry', 'sound', 'textures', 'events', 'cameras', 'add', 'make', 'children',
    'lights', 'data', 'input', 'load', 'time', 'tweens', 'physics', 'matter', 'scale', 'plugins', 'renderer',
    'constructor', 'init', 'preload', 'create', 'update', 'editorPreload', 'editorCreate', 'camera', 'arguments', 'eval',
    'implements', 'interface', 'package', 'private', 'protected', 'public']);

// the variable / field name an object gets in the generated code
export function codeName(name) {
    let ret = String(name).replace(/[^\w$]/g, '_');
    if(!/^[A-Za-z_$]/.test(ret)) {
        ret = '_' + ret;
    }

    return RESERVED.has(ret) ? ret + '_' : ret;
}

export function slugify(name) {
    return String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'project';
}

export function fullHex(value) {
    const text = String(value).trim().replace(/^#?/, '#').toLowerCase();
    if(/^#[0-9a-f]{8}$/.test(text)) {
        return text.slice(0, 7);
    }

    if(!/^#[0-9a-f]{3}$/.test(text)) {
        return text;
    }

    return '#' + [...text.slice(1)].map((digit) => digit + digit).join('');
}

export function isTinted(object) {
    return Boolean(object.tint) && fullHex(object.tint) !== '#ffffff';
}

export const DEFAULT_BACKGROUND = '#1e2229';

export const SLICE_KEYS = ['leftWidth', 'rightWidth', 'topHeight', 'bottomHeight'];

export function hasOwnSize(object) {
    return Boolean(object.tile || object.slice);
}

export function isThreeSlice(object) {
    return Boolean(object.slice && !object.topHeight && !object.bottomHeight);
}

export function imageKind(object) {
    if(object.slice) {
        return 'Nine slice';
    }

    if(object.tile) {
        return 'Tile sprite';
    }

    if(object.anim) {
        return 'Sprite';
    }

    return null;
}

export const ANIMATION_RATE = 12;

// run_01, run_02 and run_03 in an atlas are the frames of one animation called run
export function atlasAnimations(atlas) {
    const groups = new Map();
    for(const { name } of (atlas && atlas.frames) || []) {
        const match = /^(.*?)[\s_.-]*\(?(\d+)\)?$/.exec(name.replace(/\.(png|jpe?g|webp|gif)$/i, ''));
        if(!match) {
            continue;
        }

        const group = match[1] || 'frames';
        groups.set(group, [...(groups.get(group) || []), { name, number: Number(match[2]) }]);
    }

    const file = ((atlas && atlas.url) || '').split('/').pop().replace(/\.json$/i, '');

    return [...groups].filter(([, frames]) => frames.length > 1).map(([name, frames]) => ({
        name,
        // every scene of a game shares its animations, so the atlas is part of the key
        key: `${file}:${name}`,
        frames: frames.sort((a, b) => a.number - b.number).map((frame) => frame.name),
    }));
}

export function animationOf(object, atlas) {
    if(object.type !== 'image' || !object.anim || !object.frame || hasOwnSize(object)) {
        return null;
    }

    return atlasAnimations(atlas).find((animation) => animation.name === object.anim) || null;
}

// ready-made movements: an object goes there and back again for as long as the scene runs
export const MOTIONS = {
    float: { label: 'Up and down', amount: 12, unit: 'px', seconds: 1.5 },
    slide: { label: 'Side to side', amount: 60, unit: 'px', seconds: 2 },
    pulse: { label: 'Grow and shrink', amount: 10, unit: '%', seconds: 0.8 },
    sway: { label: 'Rock', amount: 8, unit: '°', seconds: 1.2 },
    fade: { label: 'Fade out and in', amount: 60, unit: '%', seconds: 1 },
    spin: { label: 'Spin', seconds: 4 },
    spinBack: { label: 'Spin backwards', seconds: 4 },
};

export function canMove(object) {
    return object.type !== 'point' && object.type !== 'zone';
}

// a static body stays where it is when its object moves, so the two would come apart
export function isHeldByBody(object, physics) {
    return physics === 'arcade' && object.body === 'static' && ['float', 'slide'].includes(object.motion);
}

export function motionOf(object, physics) {
    const motion = MOTIONS[object.motion];
    const isFadeTaken = object.motion === 'fade' && cornerAlpha(object);
    if(!motion || !canMove(object) || isFadeTaken || isHeldByBody(object, physics)) {
        return null;
    }

    return {
        kind: object.motion,
        amount: object.motionAmount ?? motion.amount,
        seconds: object.motionTime || motion.seconds,
        delay: object.motionDelay || 0,
    };
}

export const CONTROLS = {
    platformer: { label: 'Player: run and jump', isPlayer: true, speed: 220, jump: 520 },
    topdown: { label: 'Player: walk in every direction', isPlayer: true, speed: 200 },
    patrol: { label: 'Enemy: walk back and forth', speed: 60 },
    chase: { label: 'Enemy: chase the player', speed: 90, range: 320 },
};

// the player needs a body that can move, without one there is nothing to steer
export function isPlayer(object) {
    return Boolean(CONTROLS[object.controls] && CONTROLS[object.controls].isPlayer);
}

// everything a rule names besides the object it belongs to
export function ruleRefs(rule) {
    const target = rule.target && rule.target.kind === 'object' ? rule.target.ref : null;

    return [target, rule.by, rule.to, rule.onlyIf && rule.onlyIf.ref].filter(Boolean);
}

export function renameRuleRefs(rule, ids) {
    const renamed = (id) => ids.get(id) || id;
    if(rule.target && rule.target.kind === 'object') {
        rule.target.ref = renamed(rule.target.ref);
    }

    if(rule.by) {
        rule.by = renamed(rule.by);
    }

    if(rule.to) {
        rule.to = renamed(rule.to);
    }

    if(rule.onlyIf) {
        rule.onlyIf.ref = renamed(rule.onlyIf.ref);
    }
}

// both change a number inside a text
export function isNumberAction(action) {
    return action === 'add' || action === 'set';
}

export const COMPARES = { atLeast: '>=', atMost: '<=', exactly: '===' };

export function isTimer(event) {
    return event === 'after' || event === 'every';
}

// the last number in a text, or null
export function numberInText(text) {
    const found = String(text || '').match(/-?\d+(?!.*\d)/);

    return found ? Number(found[0]) : null;
}

// both are about one object meeting another
export function isTouch(event) {
    return event === 'touch' || event === 'stomp';
}

export function controlsOf(object, physics) {
    const controls = CONTROLS[object.controls];
    if(!controls || !canMove(object) || physics !== 'arcade' || object.body !== 'dynamic') {
        return null;
    }

    return {
        kind: object.controls,
        speed: object.controlSpeed || controls.speed,
        jump: object.controlJump || controls.jump,
        range: object.controlRange || controls.range,
    };
}

export function followedObject(doc) {
    const id = doc.settings && doc.settings.follow;

    return (id && doc.objects.find((object) => object.id === id && object.type !== 'point')) || null;
}

export const PADDING_KEYS = ['paddingLeft', 'paddingTop', 'paddingRight', 'paddingBottom'];

export function textPadding(object) {
    const [left, top, right, bottom] = PADDING_KEYS.map((key) => object[key] || 0);

    return { left, top, right, bottom };
}

export const BLEND_NAMES = ['NORMAL', 'ADD', 'MULTIPLY', 'SCREEN', 'OVERLAY', 'DARKEN', 'LIGHTEN', 'COLOR_DODGE', 'COLOR_BURN', 'HARD_LIGHT',
    'SOFT_LIGHT', 'DIFFERENCE', 'EXCLUSION', 'HUE', 'SATURATION', 'COLOR', 'LUMINOSITY', 'ERASE', 'SOURCE_IN', 'SOURCE_OUT', 'SOURCE_ATOP',
    'DESTINATION_OVER', 'DESTINATION_IN', 'DESTINATION_OUT', 'DESTINATION_ATOP', 'LIGHTER', 'COPY', 'XOR'];

export const BODY_MOTION = [
    { label: 'Velocity', setter: 'setVelocity', keys: ['bodyVelocityX', 'bodyVelocityY'], paths: ['velocity.x', 'velocity.y'] },
    { label: 'Acceleration', setter: 'setAcceleration', keys: ['bodyAccelerationX', 'bodyAccelerationY'], paths: ['acceleration.x', 'acceleration.y'] },
    { label: 'Drag', setter: 'setDrag', keys: ['bodyDragX', 'bodyDragY'], paths: ['drag.x', 'drag.y'], min: 0 },
    { label: 'Body gravity', setter: 'setGravity', keys: ['bodyGravityX', 'bodyGravityY'], paths: ['gravity.x', 'gravity.y'] },
    { label: 'Spin', setter: 'setAngularVelocity', keys: ['bodyAngularVelocity'], paths: ['angularVelocity'], axes: ['°/s'] },
    { label: 'Spin accel', setter: 'setAngularAcceleration', keys: ['bodyAngularAcceleration'], paths: ['angularAcceleration'], axes: ['°/s²'] },
    { label: 'Spin drag', setter: 'setAngularDrag', keys: ['bodyAngularDrag'], paths: ['angularDrag'], axes: ['°/s²'], min: 0 },
];

export const CORNER_ALPHA_KEYS = ['alphaTopLeft', 'alphaTopRight', 'alphaBottomLeft', 'alphaBottomRight'];

export function hasCornerAlpha(object) {
    return object.type === 'text' || (object.type === 'image' && !object.slice);
}

export function cornerAlpha(object) {
    if(!hasCornerAlpha(object) || CORNER_ALPHA_KEYS.every((key) => object[key] === undefined)) {
        return null;
    }

    return CORNER_ALPHA_KEYS.map((key) => object[key] ?? object.alpha ?? 1);
}

export function blendMode(object) {
    const idx = BLEND_NAMES.indexOf(object.blendMode);

    return idx > 0 ? idx : 0;
}

export function textShadow(object) {
    if(!object.shadowFill && !object.shadowStroke) {
        return null;
    }

    return {
        offsetX: object.shadowX || 0,
        offsetY: object.shadowY || 0,
        color: object.shadowColor || '#000000',
        blur: object.shadowBlur || 0,
        stroke: Boolean(object.shadowStroke),
        fill: Boolean(object.shadowFill),
    };
}

export function emptyScene() {
    return { version: 2, nextId: 1, objects: [], interactions: [], lists: [], settings: {} };
}

export const DEFAULT_SETTINGS = {
    renderer: 'auto',
    width: 0,
    height: 0,
    backgroundColor: '#000000',
    pageBackground: '#000000',
    pixelArt: false,
    antialias: true,
    roundPixels: false,
    fps: 60,
    scaleMode: 'FIT',
    autoCenter: 'CENTER_BOTH',
    physics: 'none',
    gravityX: 0,
    gravityY: 0,
    physicsDebug: false,
    disableContextMenu: false,
    format: 'script',
    indent: 'tab',
};
