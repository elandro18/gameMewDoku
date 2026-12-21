// Save versionado em localStorage. Formato:
// { version, progress: {level, score, completed[]}, match: {...}|null }
// match só é gravado em estados estáveis (nunca o gato inválido da animação).
const Save = (() => {
    const KEY = 'mewdoku_save';
    const VERSION = 1;
    const LEGACY = ['mewdoku_level', 'mewdoku_score', 'mewdoku_completed'];
    const MIGRATIONS = {}; // v -> função v => v+1 (manter para sempre)

    function defaults() {
        return { version: VERSION, progress: { level: 1, score: 0, completed: [] }, match: null };
    }

    function validCell(v) { return Number.isInteger(v) && v >= 0 && v <= 3; }

    function validMatch(m) {
        if (!m || typeof m !== 'object') return false;
        const { levelNum, level, state, lives, hints, detects, usedHint } = m;
        const size = level && level.size;
        if (!Number.isInteger(levelNum) || levelNum < 1) return false;
        if (!Number.isInteger(size) || size < 1 || size > 12) return false;
        const grid = v => Array.isArray(v) && v.length === size
            && v.every(row => Array.isArray(row) && row.length === size);
        if (!grid(level.regions) || !level.regions.flat().every(Number.isInteger)) return false;
        if (!grid(state) || !state.flat().every(validCell)) return false;
        for (const n of [lives, hints, detects]) {
            if (!Number.isInteger(n) || n < 0 || n > 99) return false;
        }
        return typeof usedHint === 'boolean';
    }

    function validProgress(p) {
        if (!p || typeof p !== 'object') return false;
        return Number.isInteger(p.level) && p.level >= 1
            && Number.isInteger(p.score) && p.score >= 0
            && Array.isArray(p.completed) && p.completed.every(Number.isInteger);
    }

    // Migra o progresso das chaves antigas quando não existe save novo.
    function migrateLegacy(storage) {
        const level = parseInt(storage.getItem('mewdoku_level')) || 1;
        const score = parseInt(storage.getItem('mewdoku_score')) || 0;
        let completed = [];
        try { completed = JSON.parse(storage.getItem('mewdoku_completed') || '[]'); } catch (e) {}
        const data = defaults();
        if (level > 1 || score > 0 || completed.length) {
            data.progress = {
                level: Math.max(1, level),
                score: Math.max(0, score),
                completed: completed.filter(Number.isInteger),
            };
            write(storage, data);
        }
        return data;
    }

    function load(storage) {
        const raw = storage.getItem(KEY);
        if (raw == null) return migrateLegacy(storage);
        let data;
        try { data = JSON.parse(raw); } catch (e) { return defaults(); }
        if (!data || typeof data !== 'object') return defaults();
        let v = Number.isInteger(data.version) ? data.version : 1;
        if (v > VERSION) return defaults(); // save de versão mais nova: não carrega
        while (v < VERSION) { data = MIGRATIONS[v](data); v++; data.version = v; }
        const out = defaults();
        if (validProgress(data.progress)) out.progress = data.progress;
        if (validMatch(data.match)) out.match = data.match;
        return out;
    }

    function write(storage, data) {
        data.version = VERSION;
        try { storage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
        return data;
    }

    return { KEY, VERSION, defaults, load, write, validMatch, validProgress };
})();

if (typeof module !== 'undefined') module.exports = Save;
