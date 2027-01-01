const { className, codeName, DEFAULT_SETTINGS, DEFAULT_BACKGROUND, SLICE_KEYS, hasOwnSize, textShadow, textPadding, BLEND_NAMES, blendMode, cornerAlpha, BODY_MOTION, PADDING_KEYS, fullHex, isTinted, sceneKey, SCENE_ACTIONS, ANIMATION_RATE, atlasAnimations, animationOf, motionOf, controlsOf, followedObject, isPlayer, isTouch, isTimer, isNumberAction, numberInText, COMPARES } = require('./public/js/shared.js');

const USER_BLOCKS = {
    head: [null, '/* START OF COMPILED CODE */'],
    constructor: ['/* START-USER-CTR-CODE */', '/* END-USER-CTR-CODE */'],
    body: ['/* START-USER-CODE */', '/* END-USER-CODE */'],
    tail: ['/* END OF COMPILED CODE */', null],
};

const DEFAULT_BLOCKS = {
    head: '\n// You can write more code here\n\n',
    constructor: '\n\t\t// Write your code here.\n\t\t',
    body: `

	// Write your code here

	preload() {
		this.editorPreload();
	}

	create() {
		this.editorCreate();
	}

	`,
    tail: '\n\n// You can write more code here\n',
};

function projectSettings(project) {
    return { ...DEFAULT_SETTINGS, ...((project && project.settings) || {}) };
}

function reindent(code, settings) {
    if (settings.indent === 'tab') {
        return code;
    }
    const unit = ' '.repeat(Number(settings.indent) || 4);

    return code.replace(/^\t+/gm, (tabs) => unit.repeat(tabs.length));
}

function identifier(name, used) {
    const result = codeName(name);
    let unique = result;
    for (let index = 2; used.has(unique); index++) {
        unique = result + '_' + index;
    }
    used.add(unique);

    return unique;
}

function js(value) {
    return JSON.stringify(value);
}

function num(value) {
    // 6 places keeps imported scales exact without printing float noise like 0.30000000000000004
    return String(Math.round(Number(value) * 1e6) / 1e6);
}

function hexColor(value) {
    return '0x' + fullHex(value || '#ffffff').slice(1).padStart(6, '0');
}

function extractUserBlocks(source) {
    const blocks = { ...DEFAULT_BLOCKS };
    if (!source) {
        return blocks;
    }
    for (const [key, [start, end]] of Object.entries(USER_BLOCKS)) {
        const from = start === null ? 0 : source.indexOf(start);
        if (from < 0) {
            continue;
        }
        const begin = start === null ? 0 : from + start.length;
        const until = end === null ? source.length : source.indexOf(end, begin);
        if (until < 0) {
            continue;
        }
        blocks[key] = source.slice(begin, until);
    }

    return blocks;
}

const TEXT_STYLE_NUMBERS = ['fixedWidth', 'fixedHeight', 'maxLines', 'resolution'];

const TEXT_SPACING = [
    ['lineSpacing', 'setLineSpacing'],
    ['letterSpacing', 'setLetterSpacing'],
];

const PHASER_TYPES = {
    image: 'Phaser.GameObjects.Image', text: 'Phaser.GameObjects.Text', zone: 'Phaser.GameObjects.Zone',
    rectangle: 'Phaser.GameObjects.Rectangle', ellipse: 'Phaser.GameObjects.Ellipse', point: '{ x: number, y: number }',
    tile: 'Phaser.GameObjects.TileSprite', slice: 'Phaser.GameObjects.NineSlice', sprite: 'Phaser.GameObjects.Sprite',
};

function phaserType(object) {
    if(object.slice) {
        return PHASER_TYPES.slice;
    }

    if(object.animation) {
        return PHASER_TYPES.sprite;
    }

    return PHASER_TYPES[object.tile ? 'tile' : object.type];
}

function atlasLoad(url, info) {
    if (info && info.kind === 'atlas') {
        return [`this.load.atlas(${js(url)}, ${js(info.images[0])}, ${js(url)});`];
    }

    return [
        `if(!this.textures.exists(${js(url)})) {`,
        `\tthis.load.multiatlas(${js(url)}, ${js(url)}, "assets/");`,
        '}',
    ];
}

function preloadLines(doc, atlases) {
    const images = doc.objects.filter((object) => object.type === 'image');
    const single = new Set(images.filter((object) => !object.frame).map((object) => object.asset));
    const packed = new Set(images.filter((object) => object.frame).map((object) => object.asset));
    const sounds = new Set((doc.interactions || []).filter((rule) => rule.action === 'sound' && rule.value).map((rule) => rule.value));
    if(doc.settings && doc.settings.music) {
        sounds.add(doc.settings.music);
    }

    doc.objects.filter((object) => object.controlSound && object.controls).forEach((object) => sounds.add(object.controlSound));

    const ret = [
        ...[...single].map((asset) => `this.load.image(${js(asset)}, ${js(asset)});`),
        ...[...packed].flatMap((url) => atlasLoad(url, atlases[url])),
        ...[...sounds].map((url) => `this.load.audio(${js(url)}, ${js(url)});`),
    ];

    return ret.length ? ret : ['// nothing to load'];
}

// starts at the top left of the scene, so what's fixed on screen can be laid out there
function followLines(scene, zoom) {
    return [
        `// ${scene.width}×${scene.height} scene, the camera moves through it`,
        'const camera = this.cameras.main;',
        `camera.setBackgroundColor(${js(scene.background || DEFAULT_BACKGROUND)});`,
        `camera.setZoom(Math.max(camera.width / ${scene.width}, camera.height / ${scene.height})${zoom === 1 ? '' : ' * ' + num(zoom)});`,
        'camera.centerOn(camera.width / camera.zoom / 2, camera.height / camera.zoom / 2);',
    ];
}

function cameraLines(scene, doc) {
    if(followedObject(doc)) {
        return followLines(scene, doc.settings.followZoom || 1);
    }

    return [
        `// ${scene.width}×${scene.height} scene, scaled to fit the game`,
        'const camera = this.cameras.main;',
        `camera.setBackgroundColor(${js(scene.background || DEFAULT_BACKGROUND)});`,
        `camera.setZoom(Math.min(camera.width / ${scene.width}, camera.height / ${scene.height}));`,
        `camera.centerOn(${num(scene.width / 2)}, ${num(scene.height / 2)});`,
    ];
}

function textStyle(object) {
    const style = [`fontFamily: ${js(object.font || 'Arial')}`, `fontSize: ${js((object.fontSize || 20) + 'px')}`, `color: ${js(object.color || '#ffffff')}`];
    if (object.fontStyle) {
        style.push(`fontStyle: ${js(object.fontStyle)}`);
    }
    if (object.strokeThickness) {
        style.push(`stroke: ${js(object.stroke || '#000000')}`, `strokeThickness: ${num(object.strokeThickness)}`);
    }
    if (object.align && object.align !== 'left') {
        style.push(`align: ${js(object.align)}`);
    }
    if (object.wrapWidth) {
        style.push(`wordWrap: { width: ${num(object.wrapWidth)} }`);
    }
    if(object.backgroundColor) {
        style.push(`backgroundColor: ${js(object.backgroundColor)}`);
    }

    for(const key of TEXT_STYLE_NUMBERS.filter((item) => object[item])) {
        style.push(`${key}: ${num(object[key])}`);
    }

    if(PADDING_KEYS.some((key) => object[key])) {
        const parts = Object.entries(textPadding(object)).map(([key, value]) => `${key}: ${num(value)}`);
        style.push(`padding: { ${parts.join(', ')} }`);
    }

    const shadow = textShadow(object);
    if(shadow) {
        const parts = Object.entries(shadow).map(([key, value]) => `${key}: ${typeof value === 'number' ? num(value) : js(value)}`);
        style.push(`shadow: { ${parts.join(', ')} }`);
    }

    return style.join(', ');
}

// a tile sprite repeats its texture over width x height, Phaser Editor's TileSprite
function tileLines(object, v, pos, frame) {
    const ret = [`const ${v} = this.add.tileSprite(${pos}, ${num(object.width)}, ${num(object.height)}, ${js(object.asset)}${frame});`];
    if(object.tilePositionX || object.tilePositionY) {
        ret.push(`${v}.setTilePosition(${num(object.tilePositionX || 0)}, ${num(object.tilePositionY || 0)});`);
    }

    if((object.tileScaleX ?? 1) !== 1 || (object.tileScaleY ?? 1) !== 1) {
        ret.push(`${v}.setTileScale(${num(object.tileScaleX ?? 1)}, ${num(object.tileScaleY ?? 1)});`);
    }

    return ret;
}

function sliceLines(object, v, pos, frame) {
    const margins = SLICE_KEYS.map((key) => num(object[key] || 0)).join(', ');

    return [`const ${v} = this.add.nineslice(${pos}, ${js(object.asset)}, ${frame ? js(object.frame) : 'undefined'}, ${num(object.width)}, ${num(object.height)}, ${margins});`];
}

function imageLines(object, v, pos, frame) {
    if(object.slice) {
        return sliceLines(object, v, pos, frame);
    }

    if(object.tile) {
        return tileLines(object, v, pos, frame);
    }

    return [`const ${v} = this.add.${object.animation ? 'sprite' : 'image'}(${pos}, ${js(object.asset)}${frame});`];
}

function spacingLines(object, v) {
    return TEXT_SPACING.filter(([key]) => object[key]).map(([key, method]) => `${v}.${method}(${num(object[key])});`);
}

function createLines(object, v) {
    const pos = `${num(object.x)}, ${num(object.y)}`;
    if (object.type === 'text') {
        return [
            `const ${v} = this.add.text(${pos}, ${js(object.text || '')}, { ${textStyle(object)} });`,
            `${v}.setOrigin(${num(object.originX ?? 0.5)}, ${num(object.originY ?? 0.5)});`,
            ...spacingLines(object, v),
        ];
    }
    if (object.type === 'zone') {
        return [`const ${v} = this.add.zone(${pos}, ${num(object.width)}, ${num(object.height)});`];
    }
    if (object.type === 'rectangle' || object.type === 'ellipse') {
        const ret = [`const ${v} = this.add.${object.type}(${pos}, ${num(object.width)}, ${num(object.height)}, ${hexColor(object.fill)}, ${num(object.fillAlpha ?? 1)});`];
        if (object.strokeWidth) {
            ret.push(`${v}.setStrokeStyle(${num(object.strokeWidth)}, ${hexColor(object.stroke)}, ${num(object.strokeAlpha ?? 1)});`);
        }

        return ret;
    }
    const frame = object.frame ? ', ' + js(object.frame) : '';
    const ret = imageLines(object, v, pos, frame);
    if ((object.originX ?? 0.5) !== 0.5 || (object.originY ?? 0.5) !== 0.5) {
        ret.push(`${v}.setOrigin(${num(object.originX ?? 0.5)}, ${num(object.originY ?? 0.5)});`);
    }
    if(object.flipX && !object.slice) {
        ret.push(`${v}.flipX = true;`);
    }
    if(object.flipY && !object.slice) {
        ret.push(`${v}.flipY = true;`);
    }

    return [...ret, ...tintLines(object, v)];
}

// every animation of an atlas that's in use, so the game's own code can switch between them
function animationLines(doc, atlases) {
    const urls = new Set(doc.objects.filter((object) => object.animation).map((object) => object.asset));
    if(!urls.size) {
        return [];
    }

    const ret = ['', '// animations'];
    for(const url of urls) {
        for(const { key, frames } of atlasAnimations(atlases[url])) {
            ret.push(`if(!this.anims.exists(${js(key)})) {`,
                `\tconst frames = [${frames.map(js).join(', ')}].map((frame) => ({ key: ${js(url)}, frame }));`,
                `\tthis.anims.create({ key: ${js(key)}, frames, frameRate: ${ANIMATION_RATE}, repeat: -1 });`,
                '}');
        }
    }

    return ret;
}

function playLines(object, v) {
    if(!object.animation) {
        return [];
    }

    return [`${v}.play({ key: ${js(object.animation.key)}, frameRate: ${num(object.animRate || ANIMATION_RATE)}, repeat: ${object.animOnce ? 0 : -1} });`];
}

function canFlip(object) {
    return object.type === 'image' && !object.slice;
}

// the sizes are in screen pixels, whatever the camera's zoom is
function padLines(pad, hasDown) {
    const buttons = hasDown
        ? ['addButton("left", -90, size * 1.4, camera.height - size * 3.2);', 'addButton("right", 90, size * 5, camera.height - size * 3.2);',
            'addButton("up", 0, size * 3.2, camera.height - size * 5);', 'addButton("down", 180, size * 3.2, camera.height - size * 1.4);']
        : ['addButton("left", -90, size * 1.5, camera.height - size * 1.5);', 'addButton("right", 90, size * 4, camera.height - size * 1.5);',
            'addButton("up", 0, camera.width - size * 1.5, camera.height - size * 1.5);'];

    return [
        '', '// buttons for touch screens',
        `const ${pad} = { left: false, right: false, up: false, down: false };`,
        'if(this.sys.game.device.input.touch) {',
        '\tthis.input.addPointer(2);',
        '\tconst size = Math.min(camera.width, camera.height) * 0.09;',
        '\tconst addButton = (key, angle, left, top) => {',
        '\t\tconst x = (left - camera.width / 2) / camera.zoom + camera.width / 2;',
        '\t\tconst y = (top - camera.height / 2) / camera.zoom + camera.height / 2;',
        '\t\tconst circle = this.add.circle(x, y, size / camera.zoom, 0xffffff, 0.2).setScrollFactor(0).setDepth(1000000).setInteractive();',
        '\t\tthis.add.triangle(x, y, 0, 2, 2, 2, 1, 0, 0xffffff, 0.8).setScrollFactor(0).setDepth(1000000).setAngle(angle).setScale(size * 0.35 / camera.zoom);',
        `\t\tcircle.on("pointerdown", () => { ${pad}[key] = true; });`,
        `\t\tcircle.on("pointerover", (pointer) => { ${pad}[key] = pointer.isDown; });`,
        `\t\tcircle.on("pointerup", () => { ${pad}[key] = false; });`,
        `\t\tcircle.on("pointerout", () => { ${pad}[key] = false; });`,
        '\t};',
        ...buttons.map((line) => '\t' + line),
        '}',
    ];
}

function patrolLines(object, v, way, { speed }) {
    return [
        `if(${v}.body) {`,
        `\tconst { left, right, bottom, blocked, touching } = ${v}.body;`,
        `\tconst isAtEdge = blocked.down && !this.physics.overlapRect(${way} > 0 ? right : left - 2, bottom + 1, 2, 4, false, true).length;`,
        '\tif(blocked.left || touching.left) {',
        `\t\t${way} = 1;`,
        '\t} else if(blocked.right || touching.right) {',
        `\t\t${way} = -1;`,
        '\t} else if(isAtEdge) {',
        `\t\t${way} = -${way};`,
        '\t}',
        `\t${v}.body.setVelocityX(${way} * ${num(speed)});`,
        ...(canFlip(object) ? [`\t${v}.flipX = ${way} ${object.flipX ? '>' : '<'} 0;`] : []),
        '}',
    ];
}

function chaseLines(object, v, player, { speed, range }) {
    return [
        `if(${v}.body) {`,
        `\tconst distance = ${player}.active ? Phaser.Math.Distance.BetweenPoints(${v}, ${player}) : Infinity;`,
        `\tif(distance > 4 && distance < ${num(range)}) {`,
        `\t\tthis.physics.moveToObject(${v}, ${player}, ${num(speed)});`,
        ...(canFlip(object) ? [`\t\t${v}.flipX = ${player}.x ${object.flipX ? '>' : '<'} ${v}.x;`] : []),
        '\t} else {',
        `\t\t${v}.body.setVelocity(0, 0);`,
        '\t}',
        '}',
    ];
}

function enemyLines(doc, vars, used, physics) {
    const player = doc.objects.find((object) => isPlayer(object) && controlsOf(object, physics));
    const setup = [];
    const update = [];
    for(const object of doc.objects.filter((item) => !isPlayer(item))) {
        const controls = controlsOf(object, physics);
        const v = vars.get(object.id);
        if(!controls || (controls.kind === 'chase' && !player)) {
            continue;
        }

        // the player can't shove it away
        setup.push(`${v}.body.pushable = false;`);
        if(controls.kind === 'chase') {
            setup.push(`${v}.body.setAllowGravity(false);`);
            update.push(...chaseLines(object, v, vars.get(player.id), controls));
            continue;
        }

        const way = identifier(v + 'Way', used);
        setup.push(`let ${way} = 1;`);
        update.push(...patrolLines(object, v, way, controls));
    }

    return { setup: setup.length ? ['', '// enemies', ...setup] : [], update };
}

function steerLines(object, v, { kind, speed, jump }) {
    const isPlatformer = kind === 'platformer';
    const ret = isPlatformer
        ? [
            `${v}.body.setVelocityX(x * ${num(speed)});`,
            `if(isJumping && (${v}.body.blocked.down || ${v}.body.touching.down)) {`,
            `\t${v}.body.setVelocityY(${num(-jump)});`,
            ...(object.controlSound ? ['\t' + playSound(object.controlSound)] : []),
            '}',
        ]
        : [
            `const direction = new Phaser.Math.Vector2(x, y).normalize().scale(${num(speed)});`,
            `${v}.body.setVelocity(direction.x, direction.y);`,
        ];
    if(canFlip(object)) {
        ret.push('if(x) {', `\t${v}.flipX = x ${object.flipX ? '>' : '<'} 0;`, '}');
    }

    if(object.animation && object.controlAnim) {
        ret.push(`${v}.anims[${isPlatformer ? 'x' : 'x || y'} ? "resume" : "pause"]();`);
    }

    return [`if(${v}.body) {`, ...ret.map((line) => '\t' + line), '}'];
}

// arrow keys or WASD
function controlLines(doc, vars, used, physics) {
    const players = doc.objects.map((object) => ({ object, controls: controlsOf(object, physics) })).filter((item) => item.controls && isPlayer(item.object));
    if(!players.length) {
        return { setup: [], update: [] };
    }

    const keys = identifier('keys', used);
    const hasPad = players.some((item) => item.object.controlTouch !== false);
    const pad = hasPad ? identifier('pad', used) : null;
    const isDown = (button, ...names) => [...names.map((name) => `${keys}.${name}.isDown`), ...(hasPad ? [`${pad}.${button}`] : [])].join(' || ');
    const setup = [
        '', '// controls: arrow keys or WASD',
        `const ${keys} = this.input.keyboard.addKeys("LEFT,RIGHT,UP,DOWN,A,D,W,S,SPACE");`,
        ...players.filter((item) => item.controls.kind === 'topdown').map(({ object }) => `${vars.get(object.id)}.body.setAllowGravity(false);`),
        ...(hasPad ? padLines(pad, players.some((item) => item.controls.kind === 'topdown')) : []),
    ];
    const update = [
        `const x = Number(${isDown('right', 'RIGHT', 'D')}) - Number(${isDown('left', 'LEFT', 'A')});`,
        ...(players.some((item) => item.controls.kind === 'topdown') ? [`const y = Number(${isDown('down', 'DOWN', 'S')}) - Number(${isDown('up', 'UP', 'W')});`] : []),
        ...(players.some((item) => item.controls.kind === 'platformer') ? [`const isJumping = ${isDown('up', 'UP', 'W', 'SPACE')};`] : []),
        ...players.flatMap(({ object, controls }) => steerLines(object, vars.get(object.id), controls)),
    ];

    return { setup, update };
}

// landing on something counts as that alone, so jumping on an enemy doesn't hurt
const STOMP_LINES = [
    'const isOnTop = (touch) => touch.b.getBounds().bottom <= touch.a.getBounds().centerY;',
    'const stomped = started.filter((touch) => touch.isStomp && isOnTop(touch));',
    'const touched = started.filter((touch) => !touch.isStomp && !stomped.some((other) => other.a === touch.a && other.b === touch.b));',
    'for(const { b } of stomped.filter((touch) => touch.b.body && touch.b.body.setVelocityY)) {',
    '\tb.body.setVelocityY(-320);',
    '}',
    '[...stomped, ...touched].forEach((touch) => touch.run());',
];

// each pair counts once, when they start to touch. What already touches as the scene opens doesn't count
function touchLines(doc, project, vars, used) {
    const sceneNames = new Map(project.scenes.map((item) => [item.name, sceneKey(item)]));
    const canTouch = (id) => vars.has(id) && doc.objects.some((object) => object.id === id && object.type !== 'point');
    const entries = (doc.interactions || []).filter((rule) => isTouch(rule.event) && canTouch(rule.source.ref) && canTouch(rule.by)).map((rule) => {
        const source = vars.get(rule.source.ref);
        const action = compileRule(rule, doc, vars, sceneNames);

        return action && `\t{ a: ${source}, b: ${vars.get(rule.by)},${rule.event === 'stomp' ? ' isStomp: true,' : ''} run: () => ${action} },`;
    }).filter(Boolean);
    if(!entries.length) {
        return { setup: [], update: [] };
    }

    const touches = identifier('touches', used);
    const setup = ['', '// what happens when objects touch', `const ${touches} = [`, ...entries, '];'];
    const update = [
        `const started = ${touches}.filter((touch) => {`,
        '\tconst before = touch.isTouching;',
        '\tconst isThere = touch.a.active && touch.b.active && touch.a.visible && touch.b.visible;',
        '\ttouch.isTouching = isThere && Phaser.Geom.Intersects.RectangleToRectangle(Phaser.Geom.Rectangle.Inflate(touch.a.getBounds(), 1, 1), touch.b.getBounds());',
        '\treturn touch.isTouching && before === false;',
        '});',
        ...(entries.some((line) => line.includes(' isStomp: true,')) ? STOMP_LINES : ['started.forEach((touch) => touch.run());']),
    ];

    return { setup, update };
}

// a goal counts when the number gets there, and again only after it has been away
function goalLines(doc, project, vars, used) {
    const sceneNames = new Map(project.scenes.map((item) => [item.name, sceneKey(item)]));
    const entries = (doc.interactions || []).filter((rule) => rule.event === 'reach').map((rule) => {
        const object = doc.objects.find((item) => item.id === rule.source.ref && item.type === 'text');
        const action = object && compileRule(rule, doc, vars, sceneNames);
        if(!action) {
            return null;
        }

        const goal = Number(rule.number) || 0;
        const start = numberInText(object.text) || 0;

        return `\t{ text: ${vars.get(object.id)}, isThere: (number) => number ${goal < start ? '<=' : '>='} ${num(goal)}, wasThere: ${goal === start}, run: () => ${action} },`;
    }).filter(Boolean);
    if(!entries.length) {
        return { setup: [], update: [] };
    }

    const goals = identifier('goals', used);

    return {
        setup: ['', '// what happens when a number gets somewhere', `const ${goals} = [`, ...entries, '];'],
        update: [
            `const reached = ${goals}.filter((goal) => {`,
            '\tconst before = goal.wasThere;',
            `\tgoal.wasThere = goal.text.active && goal.isThere(${NUMBER_IN}(goal.text));`,
            '\treturn goal.wasThere && !before;',
            '});',
            'reached.forEach((goal) => goal.run());',
        ],
    };
}

function everyFrameLines(doc, project, vars, used, physics) {
    const parts = [controlLines(doc, vars, used, physics), enemyLines(doc, vars, used, physics), touchLines(doc, project, vars, used), goalLines(doc, project, vars, used)];
    const setup = parts.flatMap((part) => part.setup);
    if(!setup.length) {
        return [];
    }

    const update = identifier('everyFrame', used);

    return [
        ...setup, '',
        `const ${update} = () => {`, ...parts.flatMap((part) => part.update).map((line) => '\t' + line), '};',
        `this.events.on("update", ${update});`,
        `this.events.once("shutdown", () => this.events.off("update", ${update}));`,
    ];
}

function startFollowLines(doc, scene, vars) {
    const object = followedObject(doc);
    if(!object) {
        return [];
    }

    return [
        '', `// the camera follows ${object.name}`,
        `camera.setBounds(0, 0, ${num(scene.width)}, ${num(scene.height)});`,
        `camera.startFollow(${vars.get(object.id)}, false, 0.15, 0.15);`,
    ];
}

function motionProps(object, { kind, amount }) {
    const angle = object.angle || 0;
    const by = (value) => js((value < 0 ? '-=' : '+=') + num(Math.abs(value)));
    const times = (value) => js('*=' + num(value));
    const props = {
        float: () => `y: ${by(-amount)}`,
        slide: () => `x: ${by(amount)}`,
        pulse: () => `scaleX: ${times(1 + amount / 100)}, scaleY: ${times(1 + amount / 100)}`,
        sway: () => `angle: { from: ${num(angle - amount)}, to: ${num(angle + amount)} }`,
        fade: () => `alpha: ${times(1 - amount / 100)}`,
        spin: () => 'angle: "+=360"',
        spinBack: () => 'angle: "-=360"',
    };

    return props[kind]();
}

function motionLines(object, v, physics) {
    const motion = motionOf(object, physics);
    if(!motion) {
        return [];
    }

    const isSpin = motion.kind === 'spin' || motion.kind === 'spinBack';
    const delay = motion.delay ? `, delay: ${num(motion.delay * 1000)}` : '';
    const ease = isSpin ? 'repeat: -1' : 'ease: "Sine.easeInOut", yoyo: true, repeat: -1';

    return [`this.tweens.add({ targets: ${v}, ${motionProps(object, motion)}, duration: ${num(motion.seconds * 1000)}${delay}, ${ease} });`];
}

// a file that's missing must not stop the scene, Phaser throws when it's asked to play one
function musicLines(doc, used) {
    const { music, musicVolume } = doc.settings || {};
    if(!music) {
        return [];
    }

    const v = identifier('music', used);

    return [
        '', '// music, for as long as this scene is open',
        `if(this.cache.audio.exists(${js(music)})) {`,
        `\tconst ${v} = this.sound.add(${js(music)}, { loop: true, volume: ${num(musicVolume ?? 0.5)} });`,
        `\t${v}.play();`,
        `\tthis.events.once("shutdown", () => ${v}.destroy());`,
        '}',
    ];
}

function withAnimations(doc, atlases) {
    return { ...doc, objects: doc.objects.map((object) => ({ ...object, animation: animationOf(object, atlases[object.asset]) })) };
}

function tintLines(object, v) {
    if(object.tintFill) {
        return [
            `${v}.setTint(${hexColor(object.tint)});`,
            '// fill tint: tintFill is Phaser 3, tintMode (Phaser.TintModes.FILL) is Phaser 4',
            `${v}.tintFill = true;`,
            `${v}.tintMode = 1;`,
        ];
    }

    if(isTinted(object)) {
        return [`${v}.setTint(${hexColor(object.tint)});`];
    }

    return [];
}

function scrollLines(object, v) {
    const sx = object.scrollFactorX ?? 1;
    const sy = object.scrollFactorY ?? 1;
    if(sx === 1 && sy === 1) {
        return [];
    }

    return [
        `${v}.setScrollFactor(${num(sx)}, ${num(sy)});`,
        `${v}.setPosition(${v}.x - camera.scrollX * ${num(1 - sx)}, ${v}.y - camera.scrollY * ${num(1 - sy)});`,
    ];
}

function displayLines(object, v) {
    const ret = [];
    const scalable = object.type === 'image' || object.type === 'text';
    if (scalable && (object.scaleX !== 1 || object.scaleY !== 1)) {
        ret.push(`${v}.setScale(${num(object.scaleX)}, ${num(object.scaleY)});`);
    }
    if (object.angle) {
        ret.push(`${v}.angle = ${num(object.angle)};`);
    }
    ret.push(...scrollLines(object, v));

    if (object.type !== 'zone' && (object.alpha ?? 1) !== 1) {
        ret.push(`${v}.alpha = ${num(object.alpha)};`);
    }
    const corners = cornerAlpha(object);
    if(corners) {
        ret.push(`${v}.setAlpha(${corners.map(num).join(', ')});`);
    }

    if(object.type !== 'zone' && blendMode(object)) {
        ret.push(`${v}.blendMode = Phaser.BlendModes.${BLEND_NAMES[blendMode(object)]};`);
    }

    if (object.visible === false) {
        ret.push(`${v}.visible = false;`);
    }

    return ret;
}

// numbers and true/false keep their type, anything else is a string
function dataValue(text) {
    const value = String(text ?? '').trim();
    if(value === 'true' || value === 'false') {
        return value;
    }

    if(isPlainNumber(value)) {
        return String(Number(value));
    }

    return js(String(text ?? ''));
}

function isPlainNumber(value) {
    if(!/^[-+]?(0|[1-9]\d*)?(\.\d+)?(e[-+]?\d+)?$/i.test(value) || !/\d/.test(value)) {
        return false;
    }

    const number = Number(value);
    if(!Number.isFinite(number)) {
        return false;
    }

    return !Number.isInteger(number) || Number.isSafeInteger(number);
}

function dataLines(object, v) {
    const entries = (object.data || []).filter((entry) => String(entry.key || '').trim());
    if(!entries.length) {
        return [];
    }

    const pairs = entries.map((entry) => `${js(entry.key.trim())}: ${dataValue(entry.value)}`);

    return [`${v}.setData({ ${pairs.join(', ')} });`];
}

function bodySizeLines(object, v) {
    const ret = [];
    if(object.bodyOffsetX || object.bodyOffsetY) {
        ret.push(`${v}.body.setOffset(${num(object.bodyOffsetX || 0)}, ${num(object.bodyOffsetY || 0)});`);
    }

    if(object.bodyCircle) {
        ret.push(`${v}.body.setCircle(${object.bodyRadius ? num(object.bodyRadius) : `${v}.width / 2`});`);
        return ret;
    }

    if(object.bodyWidth || object.bodyHeight) {
        const width = object.bodyWidth ? num(object.bodyWidth) : `${v}.width`;
        const height = object.bodyHeight ? num(object.bodyHeight) : `${v}.height`;
        ret.push(`${v}.body.setSize(${width}, ${height}, false);`);
    }

    return ret;
}

function bodyLines(object, v) {
    const isStatic = object.body === 'static';
    const ret = [`this.physics.add.existing(${v}, ${isStatic});`, ...bodySizeLines(object, v)];
    if (isStatic) {
        return ret;
    }
    if (object.worldBounds) {
        ret.push(`${v}.body.setCollideWorldBounds(true);`);
    }
    if (object.bounce) {
        ret.push(`${v}.body.setBounce(${num(object.bounce)});`);
    }
    if (object.noGravity) {
        ret.push(`${v}.body.setAllowGravity(false);`);
    }

    if(object.immovable) {
        ret.push(`${v}.body.setImmovable(true);`);
    }

    if(object.notPushable) {
        ret.push(`${v}.body.pushable = false;`);
    }

    if(object.mass && object.mass !== 1) {
        ret.push(`${v}.body.setMass(${num(object.mass)});`);
    }

    for(const { setter, keys } of BODY_MOTION.filter((item) => item.keys.some((key) => object[key]))) {
        ret.push(`${v}.body.${setter}(${keys.map((key) => num(object[key] || 0)).join(', ')});`);
    }

    return ret;
}

// Phaser's own world is the size of the game, which stops bodies short in a bigger scene
function worldEdgeLines(doc, scene) {
    if(!doc.objects.some((object) => object.body === 'dynamic' && object.worldBounds)) {
        return [];
    }

    return ['', '// physics: the world edges are the edges of the scene', `this.physics.world.setBounds(0, 0, ${num(scene.width)}, ${num(scene.height)});`];
}

function colliderLines(dynamicBodies, staticBodies) {
    const ret = [];
    if (dynamicBodies.length && staticBodies.length) {
        ret.push('', '// physics: moving bodies land on the static ones');
        ret.push(`this.physics.add.collider([${dynamicBodies.join(', ')}], [${staticBodies.join(', ')}]);`);
    }
    dynamicBodies.forEach((a, idx) => {
        for (const b of dynamicBodies.slice(idx + 1)) {
            ret.push(`this.physics.add.collider(${a}, ${b});`);
        }
    });

    return ret;
}

const KEY_EVENTS = ['SPACE', 'ENTER', 'ESC', 'E', 'F', 'P', 'R', 'X'];

// timers and keys belong to an object too, and stop when it's gone
function signalLines(rule, source, action) {
    if(rule.event === 'key') {
        const key = pick(rule.key, KEY_EVENTS);

        return [`this.input.keyboard.on("keydown-${key}", (event) => { if(${source}.active && !event.repeat) { ${action}; } });`];
    }

    const delay = num(Math.max(Number(rule.seconds) || 1, 0.05) * 1000);

    return [`this.time.addEvent({ delay: ${delay}, loop: ${rule.event === 'every'}, callback: () => { if(${source}.active) { ${action}; } } });`];
}

function interactionLines(doc, project, vars) {
    const rules = doc.interactions || [];
    const ret = rules.length ? ['', '// interactions'] : [];
    const interactive = new Set();
    const sceneNames = new Map(project.scenes.map((item) => [item.name, sceneKey(item)]));
    for (const rule of rules) {
        const source = vars.get(rule.source.ref);
        const object = doc.objects.find((item) => item.id === rule.source.ref);
        if (!source || !object || object.type === 'point' || isTouch(rule.event) || rule.event === 'reach') {
            continue;
        }
        if (isTimer(rule.event) || rule.event === 'key') {
            const action = compileRule(rule, doc, vars, sceneNames);
            ret.push(...(action ? signalLines(rule, source, action) : []));
            continue;
        }
        if (!interactive.has(source)) {
            interactive.add(source);
            ret.push(`${source}.setInteractive(${object.type === 'image' && !hasOwnSize(object) ? '{ useHandCursor: true, pixelPerfect: true }' : '{ useHandCursor: true }'});`);
        }
        const action = compileRule(rule, doc, vars, sceneNames);
        if (action) {
            ret.push(`${source}.on(${js(rule.event)}, () => ${action});`);
        }
    }

    return ret;
}

// object lists become array fields, like this.coins = [coin, coin_2]
function listFields(doc, vars, used) {
    const types = new Map(doc.objects.map((object) => [object.id, object.type === 'point' ? null : phaserType(object)]));

    return (doc.lists || []).map((list) => {
        const members = (list.objects || []).filter((id) => vars.has(id) && types.get(id));
        const kinds = new Set(members.map((id) => types.get(id)));
        const type = kinds.size === 1 ? [...kinds][0] : 'Phaser.GameObjects.GameObject';

        return { name: identifier(list.name, used), type: `Array<${type}>`, scope: list.scope || 'class', members: members.map((id) => vars.get(id)) };
    });
}

function userBlocks(doc, previous, settings) {
    const blocks = extractUserBlocks(previous);
    if (previous) {
        return blocks;
    }
    Object.assign(blocks, doc.starterCode || {});
    for (const key of Object.keys(blocks)) {
        blocks[key] = reindent(blocks[key], settings);
    }

    return blocks;
}

function compileScene(project, scene, source, previous, atlases = {}) {
    const doc = withAnimations(source, atlases);
    const cls = className(scene.name);
    const settings = projectSettings(project);
    const blocks = userBlocks(doc, previous, settings);
    const used = new Set();
    const fields = [];
    const assignFields = [];
    const vars = new Map(doc.objects.map((object) => [object.id, identifier(object.name, used)]));
    const create = cameraLines(scene, doc);

    create.push(...animationLines(doc, atlases));

    const points = [];
    const staticBodies = [];
    const dynamicBodies = [];
    const physics = settings.physics === 'arcade';
    if(physics) {
        create.push(...worldEdgeLines(doc, scene));
    }

    for (const object of doc.objects) {
        const v = vars.get(object.id);
        if (object.type === 'point') {
            points.push(`${js(object.name)}: { x: ${num(object.x)}, y: ${num(object.y)} }`);
            continue;
        }
        create.push('', `// ${object.name}`, ...createLines(object, v), ...displayLines(object, v), ...playLines(object, v), ...motionLines(object, v, settings.physics), ...dataLines(object, v));
        if (physics && object.body && object.body !== 'none') {
            create.push(...bodyLines(object, v));
            (object.body === 'static' ? staticBodies : dynamicBodies).push(v);
        }
        if (object.scope === 'class' || object.scope === 'public') {
            fields.push([v, phaserType(object)]);
            assignFields.push(`this.${v} = ${v};`);
        }
    }
    create.push(...withHelpers([
        ...keptLines(doc, vars),
        ...interactionLines(doc, project, vars),
        ...colliderLines(dynamicBodies, staticBodies),
        ...everyFrameLines(doc, project, vars, used, settings.physics),
    ], used));
    create.push(...startFollowLines(doc, scene, vars));
    if (points.length) {
        create.push('', '// spawn points', `this.points = { ${points.join(', ')} };`);
        fields.push(['points', 'Object<string, { x: number, y: number }>']);
    }

    const lists = listFields(doc, vars, used);
    if(lists.length) {
        create.push('', '// lists', ...lists.map((list) => `const ${list.name} = [${list.members.join(', ')}];`));
    }

    for(const list of lists.filter((item) => item.scope !== 'local')) {
        fields.push([list.name, list.type]);
        assignFields.push(`this.${list.name} = ${list.name};`);
    }
    create.push(...musicLines(doc, used));
    create.push('', ...assignFields, '', 'this.events.emit("scene-awake");');

    const indent = (lines, tabs) => lines.map((line) => (line ? '\t'.repeat(tabs) + line : '')).join('\n');
    const fieldLines = fields.map(([name, type]) => `\t/** @type {${type}} */\n\t${name};`).join('\n');

    const kept = [];
    const keep = (text) => {
        kept.push(text);
        return '\u0000' + (kept.length - 1) + '\u0000';
    };
    const code = `${keep(blocks.head)}/* START OF COMPILED CODE */

${settings.format === 'module' ? 'export default ' : ''}class ${cls} extends Phaser.Scene {
	constructor() {
		super(${js(sceneKey(scene))});

		/* START-USER-CTR-CODE */${keep(blocks.constructor)}/* END-USER-CTR-CODE */
	}

	/** Loads the images and atlases this scene uses. */
	editorPreload() {
${indent(preloadLines(doc, atlases), 2)}
	}

	/** Builds the scene as laid out in Phaser Scene Editor. */
	editorCreate() {
${indent(create, 2)}
	}

${fieldLines}

	/* START-USER-CODE */${keep(blocks.body)}/* END-USER-CODE */
}

/* END OF COMPILED CODE */${keep(blocks.tail)}`;

    return reindent(code, settings).replace(/\u0000(\d+)\u0000/g, (match, idx) => kept[Number(idx)]);
}

function sceneAction(rule, sceneNames) {
    if(!sceneNames.has(rule.value)) {
        return null;
    }

    const key = js(sceneNames.get(rule.value));
    const call = `this.scene.${SCENE_ACTIONS[rule.action]}(${key})`;

    // Phaser draws scenes in the order main.js lists them, so launch alone can open one behind this scene
    return rule.action === 'launch' ? `${call}.bringToTop(${key})` : call;
}

const LAST_NUMBER = '/-?\\d+(?!.*\\d)/';

// a kept number is there again in the next scene
function keepLine(object, v) {
    return object.keepNumber ? ` this.registry.set(${js(object.name)}, ${NUMBER_IN}(${v}));` : '';
}

// Score: 9 becomes Score: 10, the rest of the text stays
function changeNumber(rule, object, v) {
    const amount = Number(rule.value);
    if(!Number.isFinite(amount) || rule.value === '' || rule.value === undefined) {
        return null;
    }

    const change = rule.action === 'set'
        ? js(num(amount).toString())
        : `(number) => Number(number) + ${amount < 0 ? `(${num(amount)})` : num(amount)}`;

    return `{ if(${v}.active) { ${v}.setText(${v}.text.replace(${LAST_NUMBER}, ${change}));${keepLine(object, v)} } }`;
}

function moveAction(rule, target, doc, vars) {
    const place = doc.objects.find((object) => object.id === rule.to);
    if(!place || vars.get(place.id) === target) {
        return null;
    }

    const spot = place.type === 'point' ? `${num(place.x)}, ${num(place.y)}` : `${vars.get(place.id)}.x, ${vars.get(place.id)}.y`;

    return `{ if(${target}.active) { ${target}.setPosition(${spot}); if(${target}.body) { ${target}.body.reset(${spot}); } } }`;
}

// what a rule does, with its condition around it
function compileRule(rule, doc, vars, sceneNames) {
    const isSelf = !rule.target || rule.target.kind === 'self';
    const object = doc.objects.find((item) => item.id === (isSelf ? rule.source.ref : rule.target.ref));
    const target = object && vars.get(object.id);
    if(!target || (isNumberAction(rule.action) && object.type !== 'text')) {
        return null;
    }

    const action = compileAction(rule, object, target, sceneNames, doc, vars);
    if(!action || !rule.onlyIf) {
        return action;
    }

    const { ref, is, value } = rule.onlyIf;
    const text = doc.objects.find((item) => item.id === ref && item.type === 'text');
    if(!text) {
        return null;
    }

    return `{ if(${NUMBER_IN}(${vars.get(ref)}) ${COMPARES[is] || COMPARES.atLeast} ${num(Number(value) || 0)}) ${action.startsWith('{') ? action : `{ ${action}; }`} }`;
}

const NUMBER_IN = '\u0001numberIn\u0001';
const BURST = '\u0001burst\u0001';

const HELPERS = {
    [NUMBER_IN]: ['numberIn', [
        '', '// the last number in a text',
        `const ${NUMBER_IN} = (text) => Number((text.text.match(${LAST_NUMBER}) || [0])[0]);`,
    ]],
    [BURST]: ['burst', [
        '', '// little pieces that fly apart',
        `const ${BURST} = (object, color) => {`,
        '\tconst { x, y } = object.getCenter();',
        '\tconst size = Math.min(Math.max(object.displayWidth, object.displayHeight), this.cameras.main.height * 0.2);',
        '\tfor(let i = 0; i < 12; i++) {',
        '\t\tconst way = new Phaser.Math.Vector2().setToPolar(Math.PI * i / 6, size * Phaser.Math.FloatBetween(0.7, 1.6));',
        '\t\tconst side = size * Phaser.Math.FloatBetween(0.12, 0.3);',
        '\t\tconst piece = this.add.rectangle(x, y, side, side, color).setDepth(object.depth).setScrollFactor(object.scrollFactorX, object.scrollFactorY);',
        '\t\tthis.tweens.add({ targets: piece, x: x + way.x, y: y + way.y, angle: 180, alpha: 0, duration: 450, ease: "Cubic.easeOut", onComplete: () => piece.destroy() });',
        '\t}',
        '};',
    ]],
};

// the helpers the lines call, under names nothing else in the scene has
function withHelpers(lines, used) {
    const text = lines.join('\n');
    const needed = Object.keys(HELPERS).filter((mark) => text.includes(mark));
    const all = [...needed.flatMap((mark) => HELPERS[mark][1]), ...lines];
    const names = new Map(needed.map((mark) => [mark, identifier(HELPERS[mark][0], used)]));

    return all.map((line) => needed.reduce((ret, mark) => ret.replaceAll(mark, names.get(mark)), line));
}

function keptLines(doc, vars) {
    const texts = doc.objects.filter((object) => object.type === 'text' && object.keepNumber);
    if(!texts.length) {
        return [];
    }

    return ['', '// numbers from the scene before', ...texts.flatMap((object) => {
        const v = vars.get(object.id);

        return [`if(this.registry.has(${js(object.name)})) {`, `\t${v}.setText(${v}.text.replace(${LAST_NUMBER}, () => this.registry.get(${js(object.name)})));`, '}'];
    })];
}

function playSound(url) {
    return `if(this.cache.audio.exists(${js(url)})) { this.sound.play(${js(url)}); }`;
}

function compileAction(rule, object, target, sceneNames, doc, vars) {
    const value = rule.value;
    if(SCENE_ACTIONS[rule.action]) {
        return sceneAction(rule, sceneNames);
    }

    switch (rule.action) {
        case 'show': return `{ ${target}.visible = true; }`;
        case 'hide': return `{ ${target}.visible = false; }`;
        case 'toggle': return `{ ${target}.visible = !${target}.visible; }`;
        case 'remove': return `{ this.tweens.killTweensOf(${target}); ${target}.destroy(); }`;
        case 'add':
        case 'set': return changeNumber(rule, object, target);
        case 'move': return moveAction(rule, target, doc, vars);
        case 'burst': return `${BURST}(${target}, ${hexColor(object.fill || object.color)})`;
        case 'shake': return 'this.cameras.main.shake(180, 0.008)';
        case 'reset': return 'this.registry.reset()';
        case 'close': return 'this.scene.stop()';
        case 'url': return value ? `window.open(${js(value)}, "_blank")` : null;
        case 'sound': return value ? `{ ${playSound(value)} }` : null;
        case 'log': return `console.log(${js(value ?? '')})`;
        default: return null;
    }
}

function pick(value, allowed) {
    return allowed.includes(value) ? value : allowed[0];
}

function gameConfig(settings, size) {
    const renderer = { auto: 'Phaser.AUTO', webgl: 'Phaser.WEBGL', canvas: 'Phaser.CANVAS' }[settings.renderer] || 'Phaser.AUTO';
    const fps = Number(settings.fps);
    const config = [
        `type: ${renderer},`,
        `width: ${settings.width || size.width},`,
        `height: ${settings.height || size.height},`,
        `backgroundColor: ${js(settings.backgroundColor || '#000000')},`,
        'parent: "game-container",',
    ];
    if (settings.pixelArt) {
        config.push('pixelArt: true,');
    }
    if (!settings.pixelArt && settings.antialias === false) {
        config.push('antialias: false,');
    }
    if (!settings.pixelArt && settings.roundPixels) {
        config.push('roundPixels: true,');
    }
    if (settings.disableContextMenu) {
        config.push('disableContextMenu: true,');
    }
    if (fps && fps !== 60) {
        config.push(`fps: { target: ${fps}, forceSetTimeOut: ${fps < 60} },`);
    }
    const scaleMode = pick(settings.scaleMode, ['FIT', 'ENVELOP', 'RESIZE', 'NONE']);
    const autoCenter = pick(settings.autoCenter, ['CENTER_BOTH', 'CENTER_HORIZONTALLY', 'CENTER_VERTICALLY', 'NO_CENTER']);
    config.push('scale: {', `\tmode: Phaser.Scale.${scaleMode},`, `\tautoCenter: Phaser.Scale.${autoCenter}`, '},');
    if (settings.physics === 'arcade') {
        config.push('physics: {', '\tdefault: "arcade",', '\tarcade: {',
            `\t\tgravity: { x: ${num(settings.gravityX || 0)}, y: ${num(settings.gravityY || 0)} },`,
            `\t\tdebug: ${Boolean(settings.physicsDebug)}`, '\t}', '},');
    }
    config.push('scene: scenes');

    return config;
}

function compileMain(project, scenes, size) {
    const settings = projectSettings(project);
    const order = [...scenes].sort((a, b) => (b.name === project.startScene) - (a.name === project.startScene));
    const classes = order.map((scene) => className(scene.name));
    const config = gameConfig(settings, size);
    const module = settings.format === 'module';
    const code = `// Generated by Phaser Scene Editor - recreated on every export.
// Change these values in the editor: Project > Project settings.
${module ? '\n' + classes.map((cls) => `import ${cls} from "./scenes/${cls}.js";`).join('\n') + '\n' : ''}
window.addEventListener("load", function () {
	// ?scene=Name starts the game from that scene (the editor's Play button uses it).
	const first = new URLSearchParams(window.location.search).get("scene");
	const scenes = [${classes.join(', ')}];
	scenes.sort((a, b) => (b.name === first) - (a.name === first));

	const game = new Phaser.Game({
${config.map((line) => '\t\t' + line).join('\n')}
	});

	window.game = game;
});
`;

    return reindent(code, settings);
}

function compileIndex(project, scenes) {
    const settings = projectSettings(project);
    const module = settings.format === 'module';
    const scripts = module ? '' : scenes.map((scene) => `<script src="scenes/${className(scene.name)}.js"></script>`).join('\n') + '\n';
    const page = /^#[0-9a-f]{6}$/i.test(settings.pageBackground || '') ? settings.pageBackground : '#000000';

    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:,">
<title>${project.name.replace(/[<>&"]/g, '')}</title>
<style>
	html, body { margin: 0; height: 100%; background: ${page}; overflow: hidden; }
	#game-container { width: 100vw; height: 100vh; }
</style>
</head>
<body>
<div id="game-container"></div>
<script src="lib/phaser.min.js"></script>
${scripts}<script ${module ? 'type="module" ' : ''}src="main.js"></script>
</body>
</html>
`;
}

module.exports = { compileScene, compileMain, compileIndex, className, extractUserBlocks, DEFAULT_SETTINGS, projectSettings };
