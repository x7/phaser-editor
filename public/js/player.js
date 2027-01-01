import { $, h, icon, keyText, closeMenu } from './ui.js';
import { isTyping } from './viewport.js';

const MAX_MESSAGES = 200;

const state = { url: null, frame: null, title: '', muted: false, isTouch: false, actions: null };

export function isPlaying() {
    return Boolean(state.url);
}

function muteGame() {
    const game = state.frame && state.frame.contentWindow && state.frame.contentWindow.game;
    if (game && game.sound) {
        game.sound.mute = state.muted;
    }
}

function drawTouch() {
    const button = $('#player-touch');
    button.classList.toggle('active', state.isTouch);
    button.setAttribute('aria-pressed', String(state.isTouch));
}

function drawMute() {
    const button = $('#player-mute');
    button.replaceChildren(icon(state.muted ? 'muted' : 'sound'));
    button.title = state.muted ? 'Turn the sound on' : 'Turn the sound off';
    button.setAttribute('aria-label', button.title);
}

function clearMessages() {
    $('#player-messages').replaceChildren();
    $('#player-log').hidden = true;
}

function addMessage(kind, text) {
    const list = $('#player-messages');
    const last = list.lastElementChild;
    // something logged on every frame shows up once, with a count
    if (last && last.dataset.text === kind + text) {
        last.dataset.count = Number(last.dataset.count || 1) + 1;
        last.querySelector('.count').textContent = last.dataset.count;
        return;
    }
    list.append(h('div', { class: 'player-message ' + kind, 'data-text': kind + text }, h('span', {}, text), h('span', { class: 'count' })));
    while (list.children.length > MAX_MESSAGES) {
        list.firstElementChild.remove();
    }
    $('#player-log').hidden = false;
    list.scrollTop = list.scrollHeight;
}

function drawButton() {
    const button = $('#play');
    button.replaceChildren(icon(isPlaying() ? 'stop' : 'play'), h('span', {}, isPlaying() ? 'Stop' : 'Play'));
    button.title = isPlaying() ? 'Stop the game (Esc)' : keyText('Play this scene (Ctrl+Enter)');
}

export function startGame(url, title) {
    clearMessages();
    state.url = url;
    state.title = title;
    // a new frame each time, so nothing of the last run is left
    const frame = h('iframe', { title: 'The game', allow: 'autoplay; fullscreen; gamepad' });
    frame.addEventListener('load', () => {
        muteGame();
        frame.contentWindow?.focus();
    });
    frame.src = url + '&editor' + (state.isTouch ? '&touch' : '');
    state.frame?.remove();
    state.frame = frame;
    $('#player-stage').append(frame);
    $('#player-title').textContent = title;
    $('#player').hidden = false;
    state.actions.started();
    drawButton();
}

export function stopGame() {
    if (!isPlaying()) {
        return;
    }
    state.frame.remove();
    state.frame = null;
    state.url = null;
    $('#player').hidden = true;
    state.actions.stopped();
    drawButton();
    $('#play').focus({ preventScroll: true });
    $('#play').blur();
}

// the scene is hidden behind the game: keys must not change it unseen
function playingKey(event) {
    if (!isPlaying() || isTyping(event) || document.querySelector('.overlay')) {
        return;
    }
    const withCommand = event.ctrlKey || event.metaKey;
    if (withCommand && !['z', 'y', 'd', 'x', 'v', 'a', 'enter'].includes(event.key.toLowerCase())) {
        return;
    }
    if (!withCommand && ['Tab', 'Shift', 'Control', 'Alt', 'Meta', ' ', 'Enter'].includes(event.key)) {
        return;
    }
    event.stopImmediatePropagation();
    if (event.key === 'Escape') {
        closeMenu();
        stopGame();
    }
    if (withCommand && event.key === 'Enter') {
        event.preventDefault();
        state.actions.restart();
    }
}

export function bindPlayer(actions) {
    state.actions = actions;
    $('#player-restart').addEventListener('click', actions.restart);
    $('#player-tab').addEventListener('click', () => {
        window.open(state.url, '_blank');
        stopGame();
    });
    $('#player-stop').addEventListener('click', stopGame);
    $('#player-clear').addEventListener('click', clearMessages);
    $('#player-mute').addEventListener('click', () => {
        state.muted = !state.muted;
        muteGame();
        drawMute();
        // Phaser holds the sound while the game isn't in focus
        state.frame?.contentWindow?.focus();
    });
    drawMute();
    $('#player-touch').append(icon('phone'));
    $('#player-touch').addEventListener('click', () => {
        state.isTouch = !state.isTouch;
        drawTouch();
        startGame(state.url, state.title);
    });
    // on the way down: Phaser swaps the event's stop function for its own, so after it nothing can be held back
    window.addEventListener('keydown', playingKey, true);
    window.addEventListener('message', (event) => {
        const { from, kind, text } = event.data || {};
        if (from !== 'scene-editor-game' || !state.frame || event.source !== state.frame.contentWindow) {
            return;
        }
        if (kind === 'stop') {
            stopGame();
            return;
        }
        if (kind === 'restart') {
            actions.restart();
            return;
        }
        addMessage(kind, text);
    });
}
