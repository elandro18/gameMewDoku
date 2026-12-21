const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

class Element {
    constructor() {
        this.children = [];
        this.dataset = {};
        this.style = {};
        this.listeners = {};
        this.classes = new Set();
        this.classList = {
            add: (...names) => names.forEach(n => this.classes.add(n)),
            remove: (...names) => names.forEach(n => this.classes.delete(n)),
            contains: n => this.classes.has(n),
            toggle: (n, on) => on ? this.classes.add(n) : this.classes.delete(n),
        };
    }
    set innerHTML(value) { this.html = value; this.children = []; }
    get innerHTML() { return this.html || ''; }
    set className(value) { this.classes = new Set(value.split(' ')); }
    appendChild(child) { this.children.push(child); }
    replaceChildren() { this.children = []; }
    setAttribute(name, value) { this[name] = value; }
    addEventListener(name, fn) { this.listeners[name] = fn; }
    closest() { return this; }
    after(child) { this.afterElement = child; }
    click() { if (!this.disabled) this.listeners.click?.({ target: this }); }
}

async function setup() {
    const elements = new Map();
    const $ = id => {
        if (!elements.has(id)) elements.set(id, new Element());
        return elements.get(id);
    };
    const timers = new Map();
    let now = 0, id = 0, sounds = 0;
    const storage = new Map();
    const context = vm.createContext({
        document: { getElementById: $, createElement: () => new Element(), querySelector: $ },
        localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: k => storage.delete(k) },
        window: { AudioContext: class {
            constructor() { this.currentTime = 0; sounds++; }
            resume() { return Promise.resolve(); }
            createOscillator() { return { frequency: {}, connect() {}, start() {}, stop() {} }; }
            createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
        } },
        setTimeout: (fn, delay) => { timers.set(++id, { fn, at: now + delay }); return id; },
        clearTimeout: id => timers.delete(id),
    });
    const run = code => vm.runInContext(code, context);
    run(readFileSync(path.join(__dirname, 'js/rules.js'), 'utf8'));
    run(`const Generator = { solve: () => [1, 3, 0, 2] };
        const Levels = { init: async () => {}, get: () => ({ size: 4, regions: Array.from({length:4}, (_,r) => Array(4).fill(r)) }) };`);
    run(readFileSync(path.join(__dirname, 'js/board.js'), 'utf8'));
    await run(readFileSync(path.join(__dirname, 'js/main.js'), 'utf8'));
    const advance = ms => {
        const end = now + ms;
        while (true) {
            const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
            if (!next) break;
            timers.delete(next[0]); now = next[1].at; next[1].fn();
        }
        now = end;
    };
    const cell = (r, c) => $('board-container').children[0].children[r * 4 + c];
    const cat = (r, c) => { if (run(`Board.getState()[${r}][${c}]`) === 0) cell(r, c).click(); cell(r, c).click(); };
    return { $, run, advance, cell, cat, storage, sounds: () => sounds };
}

test('detector sem efeito não consome recurso nem cria undo', async () => {
    const g = await setup();
    g.$('btn-detect').click();
    assert.equal(g.$('detect-badge').textContent, 2);
    assert.equal(g.run('Board.canUndo()'), false);
});

test('erro bloqueia ferramentas e desconta exatamente uma vida', async () => {
    const g = await setup();
    g.cat(0, 0);
    assert.equal((g.$('lives').innerHTML.match(/ lost/g) || []).length, 1);
    assert.equal(g.$('btn-hint').disabled, true);
    assert.equal(g.$('btn-detect').disabled, true);
    g.$('btn-hint').click(); g.$('btn-detect').click(); g.cat(1, 1);
    g.advance(1120);
    assert.equal(g.$('hint-badge').textContent, 5);
    assert.equal(g.$('detect-badge').textContent, 2);
    assert.equal(g.$('btn-hint').disabled, false);
    assert.equal((g.$('lives').innerHTML.match(/ lost/g) || []).length, 1);
    g.$('btn-undo').click();
    assert.equal((g.$('lives').innerHTML.match(/ lost/g) || []).length, 1);
});

test('timers de dica são cancelados ao reiniciar e trocar fase', async () => {
    const g = await setup();
    g.$('btn-hint').click(); g.advance(500); g.$('btn-restart').click();
    g.$('btn-hint').click(); g.advance(1300);
    assert.equal(g.cell(0, 1).classList.contains('hint'), true);
    g.$('btn-retry').click(); g.advance(100); g.$('btn-hint').click(); g.advance(500);
    assert.equal(g.cell(0, 1).classList.contains('hint'), true);
});

test('vitória bloqueia o tabuleiro imediatamente e cancela overlay antigo', async () => {
    const g = await setup();
    [1, 3, 0, 2].forEach((c, r) => g.cat(r, c));
    const before = g.run('JSON.stringify(Board.getState())');
    g.cell(0, 1).click();
    assert.equal(g.run('JSON.stringify(Board.getState())'), before);
    assert.equal(g.$('btn-undo').disabled, true);
    assert.equal(g.$('btn-restart').disabled, true);
    g.$('btn-next').click(); g.advance(2000);
    assert.equal(g.$('win-overlay').classList.contains('hidden'), true);
    assert.equal(g.$('score-num').textContent, 165);
});

test('última vida mantém bloqueio após animação e cancela game over ao trocar fase', async () => {
    const g = await setup();
    for (let i = 0; i < 3; i++) { g.cat(i, i); g.advance(1120); }
    const before = g.run('JSON.stringify(Board.getState())');
    g.cell(3, 3).click();
    assert.equal(g.run('JSON.stringify(Board.getState())'), before);
    g.$('btn-retry').click(); g.advance(2000);
    assert.equal(g.$('gameover-overlay').classList.contains('hidden'), true);
    assert.equal((g.$('lives').innerHTML.match(/ lost/g) || []).length, 0);
});

test('reinício cancela as duas etapas do erro', async () => {
    for (const delay of [100, 950]) {
        const g = await setup();
        g.cat(0, 0); g.advance(delay); g.$('btn-restart').click(); g.advance(2000);
        assert.equal(g.run('Board.getState().flat().every(v => v === 0)'), true);
    }
});

test('coleção acompanha remoção, undo e reinício; gastos não são devolvidos', async () => {
    const g = await setup();
    const found = () => g.$('.rules-hint').afterElement.children.filter(c => c.textContent === '✓').length;
    g.cat(0, 1); assert.equal(found(), 1);
    g.cell(0, 1).click(); assert.equal(found(), 0);
    g.$('btn-undo').click(); assert.equal(found(), 1);
    g.$('btn-hint').click(); g.advance(1800); g.$('btn-undo').click();
    assert.equal(g.$('hint-badge').textContent, 4);
    g.$('btn-restart').click(); assert.equal(found(), 0);
});

test('detector só gasta quando marca células e undo mantém gasto', async () => {
    const g = await setup();
    g.$('opt-autox').listeners.change({ target: { checked: false } });
    g.cat(0, 1); g.$('btn-detect').click();
    assert.equal(g.$('detect-badge').textContent, 1);
    g.$('btn-detect').click(); assert.equal(g.$('detect-badge').textContent, 1);
    g.$('btn-undo').click(); assert.equal(g.$('detect-badge').textContent, 1);
});

test('conflito direto custa uma vida e preserva gato correto', async () => {
    const g = await setup();
    g.cat(0, 1); g.cat(0, 3); g.advance(1120);
    assert.equal(g.run('Board.getState()[0][1]'), 2);
    assert.equal(g.run('Board.getState()[0][3]'), 3);
    assert.equal((g.$('lives').innerHTML.match(/ lost/g) || []).length, 1);
});

test('preferência de áudio é persistida e respeitada', async () => {
    const g = await setup();
    g.$('opt-sound').listeners.change({ target: { checked: false } });
    g.cat(0, 1); assert.equal(g.sounds(), 0);
    assert.equal(g.storage.get('mewdoku_sound'), '0');
    g.$('opt-sound').listeners.change({ target: { checked: true } });
    g.cat(1, 3); assert.equal(g.sounds(), 1);
});
