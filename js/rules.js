// Validação das regras do MewDoku.
// Estado da célula: 0 = vazio, 1 = X (marcado), 2 = gato.
const Rules = (() => {
    const CAT = 2;

    function isAdjacent(r1, c1, r2, c2) {
        return Math.abs(r1 - r2) <= 1 && Math.abs(c1 - c2) <= 1;
    }

    // Retorna Set de índices "r*size+c" das células com gato em conflito.
    function findConflicts(state, regions, size) {
        const cats = [];
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                if (state[r][c] === CAT) cats.push([r, c]);
            }
        }
        const bad = new Set();
        const rows = {}, cols = {}, regs = {};
        for (const [r, c] of cats) {
            (rows[r] = rows[r] || []).push([r, c]);
            (cols[c] = cols[c] || []).push([r, c]);
            const reg = regions[r][c];
            (regs[reg] = regs[reg] || []).push([r, c]);
        }
        for (const group of [rows, cols, regs]) {
            for (const k in group) {
                if (group[k].length > 1) {
                    group[k].forEach(([r, c]) => bad.add(r * size + c));
                }
            }
        }
        for (let i = 0; i < cats.length; i++) {
            for (let j = i + 1; j < cats.length; j++) {
                if (isAdjacent(cats[i][0], cats[i][1], cats[j][0], cats[j][1])) {
                    bad.add(cats[i][0] * size + cats[i][1]);
                    bad.add(cats[j][0] * size + cats[j][1]);
                }
            }
        }
        return bad;
    }

    // Vitória: size gatos e nenhum conflito.
    function isSolved(state, regions, size) {
        let count = 0;
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                if (state[r][c] === CAT) count++;
            }
        }
        return count === size && findConflicts(state, regions, size).size === 0;
    }

    // Explica por que o gato em (r,c) está em conflito (mensagem em pt-BR).
    function conflictReason(state, regions, size, r, c) {
        const reasons = [];
        for (let i = 0; i < size; i++) {
            for (let j = 0; j < size; j++) {
                if (i === r && j === c) continue;
                if (state[i][j] !== CAT) continue;
                if (i === r) reasons.push('Já tem um gato nesta linha');
                if (j === c) reasons.push('Já tem um gato nesta coluna');
                if (regions[i][j] === regions[r][c]) reasons.push('Já tem um gato nesta cor');
                if (isAdjacent(r, c, i, j)) reasons.push('Gatos não podem se tocar');
            }
        }
        return [...new Set(reasons)];
    }

    return { CAT, findConflicts, isSolved, conflictReason };
})();

if (typeof module !== 'undefined') module.exports = Rules;
