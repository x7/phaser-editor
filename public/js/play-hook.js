// runs inside the game while it's played in the editor, and passes on what it logs and what goes wrong
(function () {
    // makes Phaser believe this is a touch screen, so the game shows its buttons
    if (new URLSearchParams(window.location.search).has('touch')) {
        document.documentElement.ontouchstart = null;
    }

    const send = (kind, text) => window.parent.postMessage({ from: 'scene-editor-game', kind, text }, window.location.origin);

    function describe(value) {
        if (value instanceof Error) {
            return value.message;
        }
        if (typeof value !== 'object' || value === null) {
            return String(value);
        }
        try {
            return JSON.stringify(value).slice(0, 400);
        } catch (error) {
            return Object.prototype.toString.call(value);
        }
    }

    for (const kind of ['log', 'info', 'warn', 'error']) {
        const original = console[kind];
        console[kind] = function (...args) {
            original.apply(console, args);
            // the coloured line Phaser prints when it starts
            if (!String(args[0]).startsWith('%c')) {
                send(kind === 'info' ? 'log' : kind, args.map(describe).join(' '));
            }
        };
    }

    window.addEventListener('error', (event) => {
        const file = String(event.filename || '').split('/').pop().split('?')[0];
        send('error', event.message + (file ? ` (${file}, line ${event.lineno})` : ''));
    });
    window.addEventListener('unhandledrejection', (event) => send('error', describe(event.reason)));
    window.addEventListener('keydown', (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
            event.preventDefault();
            send('restart', '');
            return;
        }
        // a game that uses Escape itself keeps it
        if (event.key === 'Escape') {
            setTimeout(() => event.defaultPrevented || send('stop', ''));
        }
    });
}());
