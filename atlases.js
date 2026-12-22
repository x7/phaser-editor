const fs = require('fs');
const path = require('path');

function frameEntry(name, entry) {
    const trim = entry.trimmed && entry.spriteSourceSize && entry.sourceSize;
    if(!trim) {
        return { name, ...entry.frame };
    }

    return { name, ...entry.frame, ox: entry.spriteSourceSize.x, oy: entry.spriteSourceSize.y, sw: entry.sourceSize.w, sh: entry.sourceSize.h };
}

function frameList(frames) {
    if (Array.isArray(frames)) {
        return frames.map((entry) => frameEntry(String(entry.filename), entry));
    }

    return Object.entries(frames || {}).map(([name, entry]) => frameEntry(name, entry));
}

function pagesOf(data) {
    if (Array.isArray(data.textures)) {
        return { kind: 'multiatlas', pages: data.textures.map((page) => ({ image: page.image, frames: frameList(page.frames) })) };
    }
    if (data.frames && data.meta && data.meta.image) {
        return { kind: 'atlas', pages: [{ image: data.meta.image, frames: frameList(data.frames) }] };
    }

    return null;
}

// assets are kept in one flat folder, so a page written as sprites/heroes-0.png is assets/heroes-0.png
function pageFile(image) {
    return String(image).split(/[\\/]/).pop();
}

// Phaser loads a multiatlas's pages from the path plus each page's own name, so a page named with a folder
// has to lose it or the game asks for a file that isn't there. Returns null when nothing needs changing.
function flatMultiatlas(text) {
    let data = null;
    try {
        data = JSON.parse(text);
    } catch (error) {
        return null;
    }
    if (!data || !Array.isArray(data.textures)) {
        return null;
    }
    let changed = false;
    for (const page of data.textures) {
        for (const key of ['image', 'normalMap'].filter((item) => page && typeof page[item] === 'string')) {
            const file = pageFile(page[key]);
            changed = changed || file !== page[key];
            page[key] = file;
        }
    }

    return changed ? JSON.stringify(data) : null;
}

function readAtlas(directory, file) {
    let data = null;
    try {
        data = JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
    } catch (error) {
        return null;
    }
    const found = data && pagesOf(data);
    if (!found) {
        return null;
    }
    const pages = found.pages.map((page) => ({ ...page, url: 'assets/' + pageFile(page.image) }));
    const frames = pages.flatMap((page) => page.frames.map((frame) => ({ ...frame, image: page.url })));

    return {
        name: file,
        url: 'assets/' + file,
        kind: found.kind,
        images: pages.map((page) => page.url),
        missing: pages.map((page) => page.url).filter((url) => !fs.existsSync(path.join(directory, pageFile(url)))),
        frames,
    };
}

function listAtlases(directory) {
    if (!fs.existsSync(directory)) {
        return [];
    }

    return fs.readdirSync(directory).filter((file) => /\.json$/i.test(file)).sort().map((file) => readAtlas(directory, file)).filter(Boolean);
}

module.exports = { listAtlases, flatMultiatlas };
