// Renderiza o grid e trata a interação. Ciclo por célula: vazio → X → gato → vazio.
const Board = (() => {
    let size, regions, state, el, onChange;

    function mount(container, level, changeCb) {
        size = level.size;
        regions = level.regions;
        onChange = changeCb;
        state = Array.from({ length: size }, () => new Array(size).fill(0));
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

    function cycle(r, c) {
        state[r][c] = (state[r][c] + 1) % 3;
        refresh();
        onChange(r, c, state[r][c]);
    }

    function refresh(hintCells) {
        const conflicts = Rules.findConflicts(state, regions, size);
        for (const cell of el.children) {
            const r = +cell.dataset.r, c = +cell.dataset.c;
            cell.classList.toggle('marked', state[r][c] === 1);
            cell.classList.toggle('cat', state[r][c] === Rules.CAT);
            cell.classList.toggle('conflict', conflicts.has(r * size + c));
            cell.classList.toggle('hint', !!hintCells && hintCells.has(r * size + c));
        }
    }

    function getState() { return state; }
    function getRegions() { return regions; }
    function getSize() { return size; }

    // Coloca um gato na célula (usado pela dica).
    function placeCat(r, c) {
        state[r][c] = Rules.CAT;
        refresh();
        onChange();
    }

    function showHint(r, c) {
        refresh(new Set([r * size + c]));
        setTimeout(refresh, 1500);
    }

    function reset() {
        state = Array.from({ length: size }, () => new Array(size).fill(0));
        refresh();
        onChange();
    }

    return { mount, getState, getRegions, getSize, placeCat, showHint, reset };
})();
