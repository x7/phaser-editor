const { DEFAULT_BACKGROUND } = require('./public/js/shared.js');

function builder() {
    let next = 1;
    const base = () => ({ id: 'o' + next++, scaleX: 1, scaleY: 1, angle: 0, alpha: 1, visible: true, scope: 'local' });
    const make = {
        rect: (name, x, y, width, height, fill, extra = {}) => ({ ...base(), type: 'rectangle', name, x, y, width, height, fill, fillAlpha: 1, stroke: '#ffffff', strokeWidth: 0, ...extra }),
        ellipse: (name, x, y, width, height, fill, extra = {}) => ({ ...base(), type: 'ellipse', name, x, y, width, height, fill, fillAlpha: 1, stroke: '#ffffff', strokeWidth: 0, ...extra }),
        text: (name, x, y, text, fontSize, color, extra = {}) => ({ ...base(), type: 'text', name, x, y, text, font: 'Arial', fontSize, color, stroke: '#000000', strokeThickness: 0, align: 'center', originX: 0.5, originY: 0.5, ...extra }),
        image: (name, x, y, file, extra = {}) => ({ ...base(), type: 'image', name, x, y, asset: `assets/${file}.png`, originX: 0.5, originY: 0.5, flipX: false, flipY: false, tint: '#ffffff', ...extra }),
        zone: (name, x, y, width, height, extra = {}) => ({ ...base(), type: 'zone', name, x, y, width, height, ...extra }),
        point: (name, x, y) => ({ ...base(), type: 'point', name, x, y }),
    };
    let rule = 1;
    make.on = (source, event, action, target, value) => ({ id: 'i' + rule++, source: { kind: 'object', ref: source.id }, event, action,
        target: target ? { kind: 'object', ref: target.id } : null, value });
    make.doc = (objects, interactions = [], extra = {}) => ({ version: 2, nextId: next, objects, interactions, settings: { gridSize: extra.gridSize || 5 }, ...(extra.code ? { starterCode: extra.code } : {}) });

    return make;
}

function button(make, name, x, y, label, fill, width = 260, height = 64) {
    const back = make.rect(name, x, y, width, height, fill, { scope: 'class' });
    const glow = make.rect(name + 'Hover', x, y, width + 10, height + 10, '#ffffff', { fillAlpha: 0.18, visible: false });
    const text = make.text(name + 'Label', x, y, label, Math.round(height * 0.42), '#ffffff', { fontStyle: 'bold' });

    return { back, glow, text, objects: [glow, back, text], rules: [make.on(back, 'pointerover', 'show', glow), make.on(back, 'pointerout', 'hide', glow)] };
}

const PLATFORMER_CODE = `

	// Arrow keys move the player; up jumps when standing on something.

	create() {

		this.editorCreate();
		this.cursors = this.input.keyboard.createCursorKeys();
	}

	update() {

		const body = this.player.body;
		const keys = this.cursors;
		body.setVelocityX((keys.right.isDown - keys.left.isDown) * 240);
		if (keys.up.isDown && body.blocked.down) {
			body.setVelocityY(-520);
		}
	}

	`;

const TEMPLATES = {
    empty: {
        name: 'Empty',
        description: 'One blank scene. Pick the size yourself.',
        custom: true,
        build: ({ width, height, background }) => ({
            scenes: [{ name: 'Level', width, height, background, doc: builder().doc([]) }],
        }),
    },

    title: {
        name: 'Title screen',
        description: 'A menu with a Play button that starts the level, and a Back button.',
        build: () => {
            const make = builder();
            const title = make.text('title', 640, 250, 'MY GAME', 96, '#ffffff', { fontStyle: 'bold', stroke: '#11131a', strokeThickness: 10, scope: 'class' });
            const tag = make.text('tagline', 640, 345, 'a game made with Phaser', 26, '#9aa4b8');
            const play = button(make, 'playButton', 640, 470, 'PLAY', '#4f86c6');
            const ground = make.rect('floor', 640, 690, 1280, 60, '#232a38');
            const titleDoc = make.doc([ground, title, tag, ...play.objects],
                [...play.rules, make.on(play.back, 'pointerup', 'scene', null, 'Level')]);
            const level = builder();
            const heading = level.text('heading', 640, 70, 'Level 1', 40, '#ffffff', { fontStyle: 'bold' });
            const floor = level.rect('ground', 640, 680, 1280, 80, '#3a4458');
            const block = level.rect('crate', 900, 600, 80, 80, '#b7793e', { stroke: '#7a4f27', strokeWidth: 4 });
            const hero = level.rect('player', 300, 600, 48, 80, '#e8a13a', { scope: 'class' });
            const start = level.point('playerStart', 300, 600);
            const back = button(level, 'backButton', 110, 50, 'BACK', '#4b5566', 160, 44);
            const levelDoc = level.doc([floor, block, hero, heading, start, ...back.objects],
                [...back.rules, level.on(back.back, 'pointerup', 'scene', null, 'Title')]);

            return {
                start: 'Title',
                scenes: [
                    { name: 'Title', width: 1280, height: 720, background: '#161a24', doc: titleDoc },
                    { name: 'Level', width: 1280, height: 720, background: '#1d2433', doc: levelDoc },
                ],
            };
        },
    },

    platformer: {
        name: 'Platformer',
        description: 'Arcade physics with gravity, platforms, coins and a player you move with the arrow keys.',
        build: () => {
            const make = builder();
            const objects = [
                make.rect('ground', 480, 520, 960, 40, '#3f4b5f', { body: 'static' }),
                make.rect('ledgeLeft', 190, 400, 220, 24, '#56657d', { body: 'static' }),
                make.rect('ledgeMiddle', 500, 300, 200, 24, '#56657d', { body: 'static' }),
                make.rect('ledgeRight', 790, 200, 200, 24, '#56657d', { body: 'static' }),
            ];
            for (const [index, [x, y]] of [[150, 365], [190, 365], [230, 365], [470, 265], [530, 265], [770, 165], [810, 165]].entries()) {
                objects.push(make.ellipse('coin' + (index + 1), x, y, 20, 20, '#e9c23c', { stroke: '#9a6a1c', strokeWidth: 2 }));
            }
            objects.push(make.rect('player', 80, 460, 32, 48, '#e5743a', { scope: 'class', body: 'dynamic', worldBounds: true }));
            objects.push(make.point('playerStart', 80, 460));
            objects.push(make.text('score', 20, 20, 'SCORE 0', 22, '#ffffff', { fontStyle: 'bold', align: 'left', originX: 0, originY: 0, scope: 'class' }));
            objects.push(make.text('help', 940, 20, '← → move   ↑ jump', 16, '#8b98ad', { align: 'right', originX: 1, originY: 0 }));

            return {
                settings: { physics: 'arcade', gravityY: 900 },
                scenes: [{ name: 'Level', width: 960, height: 540, background: '#1a2130', doc: make.doc(objects, [], { code: { body: PLATFORMER_CODE } }) }],
            };
        },
    },

    runner: {
        name: 'Side scroller',
        description: 'A level to run through, with coins, enemies, three lives and a goal. Made without any code.',
        build: () => {
            const make = builder();
            const solid = { body: 'static' };
            const back = [[260, 150, 320, '#202b3d'], [820, 190, 460, '#1d2738'], [1500, 160, 380, '#202b3d'], [2200, 200, 480, '#1d2738'], [2700, 150, 300, '#202b3d']]
                .map(([x, height, width, fill], idx) => make.rect('hill' + (idx + 1), x, 500 - height / 2, width, height, fill, { scrollFactorX: 0.6 }));
            const ground = [[400, 800], [1330, 860], [2330, 1100]].map(([x, width], idx) => make.image('ground' + (idx + 1), x, 521, 'ground', { ...solid, tile: true, width, height: 42 }));
            const walls = [-10, 2890].map((x, idx) => make.rect('wall' + (idx + 1), x, 270, 20, 1080, '#3f4b5f', solid));
            const ledges = [[560, 400, 160], [850, 330, 140], [1180, 400, 160], [1480, 300, 180], [1840, 390, 130], [2240, 390, 180]]
                .map(([x, y, width], idx) => make.image('ledge' + (idx + 1), x, y + 1, 'ledge', { ...solid, tile: true, width, height: 24 }));
            const coins = [[300, 460], [560, 360], [850, 290], [1180, 360], [1440, 260], [1520, 260], [1840, 350], [2210, 350], [2270, 350]]
                .map(([x, y], idx) => make.image('coin' + (idx + 1), x, y, 'coin', { fill: '#e9c23c', motion: 'float', motionAmount: 8, motionDelay: (idx % 3) * 0.2 }));
            const spikes = [[1000, 491], [1620, 491], [2460, 491]].map(([x, y], idx) => make.image('spikes' + (idx + 1), x, y, 'spikes'));
            const walkers = [[1480, 271], [2200, 482]].map(([x, y], idx) => make.image('walker' + (idx + 1), x, y, 'walker', { fill: '#a566c4', body: 'dynamic', worldBounds: true, controls: 'patrol' }));
            const pit = make.zone('pit', 1440, 620, 4000, 60);
            const goal = make.image('goal', 2780, 440, 'flag');
            const player = make.image('player', 80, 460, 'hero', { scope: 'class', body: 'dynamic', controls: 'platformer', controlSound: 'assets/jump.wav' });
            const start = make.point('start', 80, 460);
            const corner = { fontStyle: 'bold', align: 'left', originX: 0, originY: 0, scrollFactorX: 0, scrollFactorY: 0 };
            const score = make.text('score', 20, 18, 'Coins: 0', 24, '#ffffff', { ...corner, keepNumber: true });
            const lives = make.text('lives', 160, 18, 'Lives: 3', 24, '#ffffff', corner);
            const sign = make.text('sign', 2760, 340, 'Bring 5 coins', 18, '#8b98ad');
            const help = make.text('help', 940, 22, '← → move   ↑ jump', 16, '#8b98ad', { align: 'right', originX: 1, originY: 0, scrollFactorX: 0, scrollFactorY: 0 });
            const touched = (source, action, target, value) => ({ ...make.on(source, 'touch', action, target, value), by: player.id });
            const sound = (name) => ['sound', null, `assets/${name}.wav`];
            const hurts = (danger) => [touched(danger, ...sound('hurt')), touched(danger, 'shake'), touched(danger, 'add', lives, '-1'), { ...touched(danger, 'move', player), to: start.id }];
            const rules = [
                ...coins.flatMap((coin) => [touched(coin, ...sound('coin')), touched(coin, 'add', score, '1'), touched(coin, 'burst', coin), touched(coin, 'remove', coin)]),
                ...[...spikes, pit, ...walkers].flatMap(hurts),
                ...walkers.flatMap((walker) => [touched(walker, ...sound('stomp')), touched(walker, 'burst', walker), touched(walker, 'remove', walker)].map((rule) => ({ ...rule, event: 'stomp' }))),
                ...[touched(goal, ...sound('win')), touched(goal, 'scene', null, 'Finish')].map((rule) => ({ ...rule, onlyIf: { ref: score.id, is: 'atLeast', value: 5 } })),
                ...[make.on(lives, 'reach', ...sound('lose')), make.on(lives, 'reach', 'scene', null, 'GameOver')].map((rule) => ({ ...rule, number: 0 })),
            ];
            const level = make.doc([...back, ...ground, ...walls, ...ledges, ...coins, ...spikes, pit, sign, goal, ...walkers, start, player, score, lives, help], rules);
            level.settings.follow = player.id;

            const ending = (name, words) => {
                const end = builder();
                const title = end.text('title', 480, 180, words, 64, '#ffffff', { fontStyle: 'bold', motion: 'pulse', motionAmount: 4 });
                const coinsLeft = end.text('score', 480, 262, 'Coins: 0', 28, '#e9c23c', { fontStyle: 'bold', keepNumber: true });
                const again = button(end, 'againButton', 480, 370, 'AGAIN', '#4f86c6');
                const restart = [end.on(again.back, 'pointerup', 'reset'), end.on(again.back, 'pointerup', 'scene', null, 'Level')];

                return { name, width: 960, height: 540, background: '#1a2130', doc: end.doc([title, coinsLeft, ...again.objects], [...again.rules, ...restart]) };
            };

            return {
                settings: { physics: 'arcade', gravityY: 900, width: 960, height: 540 },
                start: 'Level',
                assets: 'starters/runner/assets',
                scenes: [
                    { name: 'Level', width: 2880, height: 540, background: '#1a2130', doc: level },
                    ending('Finish', 'You made it!'),
                    ending('GameOver', 'Game over'),
                ],
            };
        },
    },

    adventure: {
        name: 'Point & click',
        description: 'Two rooms joined by doors, with hover labels on the hotspots.',
        build: () => {
            const room = (name, wall, floorColor, doorX, label, other) => {
                const make = builder();
                const doorFrame = make.rect('doorFrame', doorX, 390, 170, 290, '#2b1d14');
                const door = make.rect('door', doorX, 400, 140, 270, '#7c4a2a', { stroke: '#4a2c19', strokeWidth: 4 });
                const knob = make.ellipse('knob', doorX + 45, 410, 14, 14, '#e5c07b');
                const hotspot = make.zone('doorHotspot', doorX, 400, 150, 280);
                const tip = make.text('doorLabel', doorX, 225, label, 24, '#ffffff', { stroke: '#000000', strokeThickness: 5, visible: false });
                const objects = [
                    make.rect('wall', 640, 290, 1280, 580, wall),
                    make.rect('floor', 640, 650, 1280, 140, floorColor),
                    make.rect('skirting', 640, 584, 1280, 12, '#000000', { fillAlpha: 0.35 }),
                    doorFrame, door, knob,
                    make.rect('window', doorX > 640 ? 330 : 950, 300, 220, 160, '#7fb4d9', { stroke: '#e8e2d0', strokeWidth: 10 }),
                    make.text('roomName', 640, 60, name.replace(/(\d)/, ' $1'), 30, '#f3eee3', { font: 'Georgia, serif', stroke: '#2b2118', strokeThickness: 4 }),
                    hotspot, tip,
                    make.point('enter', doorX, 620),
                ];

                return make.doc(objects, [
                    make.on(hotspot, 'pointerover', 'show', tip),
                    make.on(hotspot, 'pointerout', 'hide', tip),
                    make.on(hotspot, 'pointerup', 'scene', null, other),
                ]);
            };
            return {
                start: 'Room1',
                scenes: [
                    { name: 'Room1', width: 1280, height: 720, background: '#000000', doc: room('Room1', '#8f6f55', '#5a4232', 1000, 'To the hallway', 'Hallway') },
                    { name: 'Hallway', width: 1280, height: 720, background: '#000000', doc: room('Hallway', '#4f6a72', '#3a3f45', 280, 'Back to room 1', 'Room1') },
                ],
            };
        },
    },

    portrait: {
        name: 'Mobile menu',
        description: 'A portrait 720×1280 main menu with three buttons, scaled to fit phones.',
        build: () => {
            const make = builder();
            const play = button(make, 'playButton', 360, 720, 'PLAY', '#5aa95a', 420, 96);
            const options = button(make, 'optionsButton', 360, 850, 'OPTIONS', '#4f86c6', 420, 96);
            const credits = button(make, 'creditsButton', 360, 980, 'CREDITS', '#6a7280', 420, 96);
            const objects = [
                make.ellipse('sun', 360, 330, 300, 300, '#e8a13a', { fillAlpha: 0.9 }),
                make.rect('hill', 360, 1180, 720, 260, '#1f2733'),
                make.text('title', 360, 330, 'POCKET\nQUEST', 88, '#ffffff', { fontStyle: 'bold', stroke: '#1f1300', strokeThickness: 12 }),
                ...play.objects, ...options.objects, ...credits.objects,
                make.text('version', 360, 1240, 'v1.0', 22, '#6a7280'),
            ];

            return {
                settings: { scaleMode: 'FIT' },
                scenes: [{ name: 'Menu', width: 720, height: 1280, background: '#121722', doc: make.doc(objects, [...play.rules, ...options.rules, ...credits.rules]) }],
            };
        },
    },

    pixel: {
        name: 'Pixel art',
        description: 'A 320×180 scene with crisp scaling (pixelArt on) and an 8 px grid.',
        build: () => {
            const make = builder();
            const objects = [];
            for (let x = 8; x < 320; x += 16) {
                objects.push(make.rect('tile' + objects.length, x, 172, 16, 16, objects.length % 2 ? '#5a3a29' : '#6b4630'));
            }
            objects.push(make.rect('grass', 160, 163, 320, 2, '#7cc46a'));
            objects.push(make.rect('hero', 64, 152, 10, 16, '#f0c24a', { scope: 'class' }));
            objects.push(make.rect('slime', 220, 158, 12, 8, '#4bc3d1'));
            objects.push(make.text('title', 160, 40, 'PIXEL', 24, '#ffffff', { font: 'monospace', stroke: '#1b1b2f', strokeThickness: 4 }));
            objects.push(make.point('heroStart', 64, 152));

            return {
                settings: { pixelArt: true },
                scenes: [{ name: 'Level', width: 320, height: 180, background: '#29366f', doc: make.doc(objects, [], { gridSize: 8 }) }],
            };
        },
    },
};

function listTemplates() {
    return Object.entries(TEMPLATES).map(([id, template]) => {
        const built = template.build({ width: 1280, height: 720, background: DEFAULT_BACKGROUND });
        const base = built.assets && '/' + built.assets.replace(/assets$/, '');
        return { id, name: template.name, description: template.description, custom: Boolean(template.custom), settings: built.settings || {},
            scenes: built.scenes.map((scene) => ({ name: scene.name, width: scene.width, height: scene.height, background: scene.background, doc: scene.doc, base })) };
    });
}

function buildTemplate(id, options) {
    const template = TEMPLATES[id] || TEMPLATES.empty;
    return template.build(options);
}

module.exports = { listTemplates, buildTemplate };
