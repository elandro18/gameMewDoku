// Renderiza o grid e trata a interação. Ciclo por célula: vazio → X → gato → vazio.
// Mantém pilha de snapshots para undo. Auto-X marca células eliminadas por um gato.
const Board = (() => {
    let size, regions, state, el, onChange;
    let history = [];
    let autoX = true;
    let solution;
    let enabled = true;
    let hintTimer = null;

    function cancelTimers() {
        clearTimeout(errorTimer);
        clearTimeout(hintTimer);
        errorTimer = hintTimer = null;
    }

    function setEnabled(value) { enabled = value; }
    function isLocked() { return locked || !enabled; }

    function mount(container, level, changeCb, savedState) {
        cancelTimers();
        locked = false;
        enabled = true;
        solution = Generator.solve(level.regions, level.size);
        size = level.size;
        regions = level.regions;
        onChange = changeCb;
        state = savedState
            ? savedState.map(row => row.slice())
            : Array.from({ length: size }, () => new Array(size).fill(0));
        history = [];
        container.innerHTML = '';
        el = document.createElement('div');
        el.className = 'board';
        el.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
        el.style.width = 'min(100%, 92vw)';
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                const cell = document.createElement('div');
                cell.className = `cell region-${regions[r][c] % 12}`;
                cell.dataset.r = r;
                cell.dataset.c = c;
                cell.addEventListener('click', () => cycle(r, c));
                el.appendChild(cell);
            }
        }
        container.appendChild(el);
        refresh();
    }

    function snapshot() {
        history.push(state.map(row => row.slice()));
        if (history.length > 300) history.shift();
    }

    function undo() {
        if (isLocked() || !history.length) return false;
        state = history.pop();
        refresh();
        onChange(-1, -1, -1);
        return true;
    }

    // Marca X nas células eliminadas por um gato em (r,c): linha, coluna,
    // adjacência (inclui diagonal) e região.
    function autoMark(r, c) {
        for (let i = 0; i < size; i++) {
            if (state[r][i] === 0) state[r][i] = 1;
            if (state[i][c] === 0) state[i][c] = 1;
        }
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                const nr = r + dr, nc = c + dc;
                if (nr >= 0 && nr < size && nc >= 0 && nc < size && state[nr][nc] === 0) {
                    state[nr][nc] = 1;
                }
            }
        }
        const reg = regions[r][c];
        for (let i = 0; i < size; i++) {
            for (let j = 0; j < size; j++) {
                if (regions[i][j] === reg && state[i][j] === 0) state[i][j] = 1;
            }
        }
    }

    let locked = false;
    let errorTimer = null;

    function cellEl(r, c) {
        return el.children[r * size + c];
    }

    function cycle(r, c) {
        if (isLocked()) return false;
        snapshot();
        // Ciclo: 0 vazio → 1 X → 2 gato → 0; estado 3 (erro) volta ao vazio.
        state[r][c] = state[r][c] === 2 || state[r][c] === 3 ? 0 : state[r][c] + 1;
        if (state[r][c] === Rules.CAT) {
            const conflicts = Rules.findConflicts(state, regions, size);
            if (conflicts.has(r * size + c) || (solution && solution[r] !== c)) {
                // Mostra o gato tremendo com a mensagem de erro, depois vira X vermelho.
                const reason = Rules.conflictReason(state, regions, size, r, c)[0]
                    || 'Um gato aqui impediria completar a fase';
                locked = true;
                refresh();
                cellEl(r, c).classList.add('invalid-cat');
                onChange(r, c, 'error', reason);
                errorTimer = setTimeout(() => {
                    errorTimer = null;
                    cellEl(r, c).classList.remove('invalid-cat');
                    cellEl(r, c).classList.add('to-error');
                    errorTimer = setTimeout(() => {
                        errorTimer = null;
                        cellEl(r, c).classList.remove('to-error');
                        state[r][c] = 3;
                        locked = false;
                        refresh();
                        onChange(-1, -1, -1);
                    }, 220);
                }, 900);
                return;
            } else if (autoX) {
                autoMark(r, c);
            }
        }
        refresh();
        onChange(r, c, state[r][c]);
    }

    function refresh(hintCells) {
        const conflicts = Rules.findConflicts(state, regions, size);
        for (const cell of el.children) {
            const r = +cell.dataset.r, c = +cell.dataset.c;
            cell.classList.toggle('marked', state[r][c] === 1);
            cell.classList.toggle('error-mark', state[r][c] === 3);
            cell.classList.toggle('cat', state[r][c] === Rules.CAT);
            cell.classList.toggle('conflict', conflicts.has(r * size + c));
            cell.classList.toggle('hint', !!hintCells && hintCells.has(r * size + c));
        }
    }

    // Detector: marca X em todas as células eliminadas pelos gatos atuais.
    function detectConflicts() {
        if (isLocked()) return false;
        const before = state.map(row => row.slice());
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                if (state[r][c] === Rules.CAT) autoMark(r, c);
            }
        }
        const changed = state.some((row, r) => row.some((v, c) => v !== before[r][c]));
        if (!changed) return false;
        history.push(before);
        refresh();
        onChange(-1, -1, -1);
        return true;
    }

    // Revela a célula correta destacando-a (o gato não é colocado sozinho).
    function showHint(r, c) {
        if (isLocked()) return false;
        clearTimeout(hintTimer);
        refresh(new Set([r * size + c]));
        hintTimer = setTimeout(() => { hintTimer = null; refresh(); }, 1800);
        return true;
    }

    function setAutoX(v) { autoX = v; }

    function reset() {
        if (!enabled) return;
        cancelTimers();
        locked = false;
        state = Array.from({ length: size }, () => new Array(size).fill(0));
        history = [];
        refresh();
        onChange(-1, -1, -1);
    }

    return {
        mount, undo, reset, detectConflicts, showHint, setAutoX, setEnabled,
        getState: () => state,
        getRegions: () => regions,
        getSize: () => size,
        isLocked,
        canUndo: () => history.length > 0,
    };
})();
