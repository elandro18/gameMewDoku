// Gerador de puzzles MewDoku com solução única.
// 1) Gera uma solução válida (1 gato por linha/coluna, sem adjacência).
// 2) Cresce regiões contíguas a partir de cada gato da solução.
// 3) Verifica unicidade com solver de contagem (limite 2 soluções).
const Generator = (() => {
    function shuffled(arr) {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    }

    function neighbors(r, c, size) {
        const out = [];
        for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < size && nc >= 0 && nc < size) out.push([nr, nc]);
        }
        return out;
    }

    // Gera solução: array solution[r] = coluna do gato na linha r. null se falhar.
    function generateSolution(size) {
        const colsUsed = new Set();
        const solution = new Array(size).fill(-1);

        function ok(r, c) {
            if (colsUsed.has(c)) return false;
            for (let pr = 0; pr < r; pr++) {
                const pc = solution[pr];
                if (pc >= 0 && Math.abs(pr - r) <= 1 && Math.abs(pc - c) <= 1) return false;
            }
            return true;
        }

        function solve(r) {
            if (r === size) return true;
            for (const c of shuffled([...Array(size).keys()])) {
                if (ok(r, c)) {
                    solution[r] = c;
                    colsUsed.add(c);
                    if (solve(r + 1)) return true;
                    colsUsed.delete(c);
                    solution[r] = -1;
                }
            }
            return false;
        }
        return solve(0) ? solution : null;
    }

    // Conta soluções do puzzle (até `limit`), respeitando também regiões.
    function countSolutions(regions, size, limit = 2) {
        let count = 0;
        const colsUsed = new Set();
        const regsUsed = new Set();
        const chosen = new Array(size).fill(-1);

        function solve(r) {
            if (count >= limit) return;
            if (r === size) { count++; return; }
            for (let c = 0; c < size; c++) {
                if (colsUsed.has(c) || regsUsed.has(regions[r][c])) continue;
                let adjacent = false;
                for (let pr = 0; pr < r && !adjacent; pr++) {
                    if (chosen[pr] >= 0 && Math.abs(pr - r) <= 1 && Math.abs(chosen[pr] - c) <= 1) adjacent = true;
                }
                if (adjacent) continue;
                chosen[r] = c;
                colsUsed.add(c);
                regsUsed.add(regions[r][c]);
                solve(r + 1);
                chosen[r] = -1;
                colsUsed.delete(c);
                regsUsed.delete(regions[r][c]);
            }
        }
        solve(0);
        return count;
    }

    // Retorna a primeira solução válida do puzzle (array solution[r] = coluna) ou null.
    function solve(regions, size) {
        const colsUsed = new Set();
        const regsUsed = new Set();
        const chosen = new Array(size).fill(-1);
        let found = null;

        function rec(r) {
            if (found) return;
            if (r === size) { found = chosen.slice(); return; }
            for (let c = 0; c < size; c++) {
                if (colsUsed.has(c) || regsUsed.has(regions[r][c])) continue;
                let adjacent = false;
                for (let pr = 0; pr < r && !adjacent; pr++) {
                    if (chosen[pr] >= 0 && Math.abs(pr - r) <= 1 && Math.abs(chosen[pr] - c) <= 1) adjacent = true;
                }
                if (adjacent) continue;
                chosen[r] = c;
                colsUsed.add(c);
                regsUsed.add(regions[r][c]);
                rec(r + 1);
                chosen[r] = -1;
                colsUsed.delete(c);
                regsUsed.delete(regions[r][c]);
            }
        }
        rec(0);
        return found;
    }

    // Cresce regiões contíguas a partir dos gatos da solução (seed = célula do gato).
    function buildRegions(solution, size) {
        const regions = Array.from({ length: size }, () => new Array(size).fill(-1));
        const frontier = [];
        for (let r = 0; r < size; r++) {
            regions[r][solution[r]] = r;
            frontier.push([r, solution[r]]);
        }
        // BFS aleatório: cada região absorve vizinhos livres.
        while (frontier.length) {
            const i = Math.floor(Math.random() * frontier.length);
            const [r, c] = frontier[i];
            const reg = regions[r][c];
            const free = neighbors(r, c, size).filter(([nr, nc]) => regions[nr][nc] === -1);
            if (!free.length) {
                frontier.splice(i, 1);
                continue;
            }
            const [nr, nc] = free[Math.floor(Math.random() * free.length)];
            regions[nr][nc] = reg;
            frontier.push([nr, nc]);
        }
        return regions;
    }

    // Gera nível completo com solução única. Tenta algumas vezes.
    function generate(size = 10, maxAttempts = 60) {
        for (let a = 0; a < maxAttempts; a++) {
            const solution = generateSolution(size);
            if (!solution) continue;
            const regions = buildRegions(solution, size);
            if (countSolutions(regions, size, 2) === 1) {
                return { size, regions, solution };
            }
        }
        return null;
    }

    return { generate, generateSolution, buildRegions, countSolutions, solve };
})();

if (typeof module !== 'undefined') module.exports = Generator;
