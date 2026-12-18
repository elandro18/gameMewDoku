// Bootstrap e fluxo do jogo.
(async () => {
    await Levels.init();

    const MAX_LIVES = 3;
    let levelNum = parseInt(localStorage.getItem('mewdoku_level')) || 1;
    let score = parseInt(localStorage.getItem('mewdoku_score')) || 0;
    let level = null;
    let lives = MAX_LIVES;
    let gameOver = false;

    const $ = (id) => document.getElementById(id);
    const msg = $('message');

    function renderLives() {
        $('lives').innerHTML = Array.from({ length: MAX_LIVES }, (_, i) =>
            `<span class="life${i < lives ? '' : ' lost'}">🐾</span>`
        ).join('');
    }

    function loadLevel(n) {
        levelNum = n;
        level = Levels.get(n);
        lives = MAX_LIVES;
        gameOver = false;
        renderLives();
        $('level-num').textContent = n;
        $('score-num').textContent = score;
        $('win-overlay').classList.add('hidden');
        $('gameover-overlay').classList.add('hidden');
        msg.classList.add('hidden');
        Board.mount($('board-container'), level, onBoardChange);
    }

    function loseLife() {
        lives--;
        renderLives();
        if (lives <= 0) {
            gameOver = true;
            setTimeout(() => $('gameover-overlay').classList.remove('hidden'), 400);
        }
    }

    function onBoardChange(r, c, newState) {
        if (gameOver) return;
        const size = Board.getSize();
        const conflicts = Rules.findConflicts(Board.getState(), Board.getRegions(), size);
        // Erro: colocou um gato e ele ficou em conflito.
        if (newState === Rules.CAT && conflicts.has(r * size + c)) {
            loseLife();
        }
        if (conflicts.size) {
            msg.textContent = 'Há gatos em conflito!';
            msg.classList.remove('hidden');
        } else {
            msg.classList.add('hidden');
        }
        if (Rules.isSolved(Board.getState(), Board.getRegions(), size)) {
            score += Board.getSize() * 10;
            localStorage.setItem('mewdoku_score', score);
            localStorage.setItem('mewdoku_level', levelNum + 1);
            $('score-num').textContent = score;
            setTimeout(() => $('win-overlay').classList.remove('hidden'), 300);
        }
    }

    $('btn-next').addEventListener('click', () => loadLevel(levelNum + 1));
    $('btn-retry').addEventListener('click', () => loadLevel(levelNum));
    $('btn-restart').addEventListener('click', () => Board.reset());
    $('btn-back').addEventListener('click', () => {
        if (levelNum > 1) loadLevel(levelNum - 1);
    });
    $('btn-hint').addEventListener('click', () => {
        if (!level.solution) return;
        // Revela uma célula da solução que ainda não tem gato.
        const size = Board.getSize();
        const state = Board.getState();
        for (let r = 0; r < size; r++) {
            const c = level.solution[r];
            if (state[r][c] !== Rules.CAT) {
                Board.showHint(r, c);
                return;
            }
        }
    });
    $('btn-settings').addEventListener('click', () => {
        msg.textContent = 'Configurações em breve!';
        msg.classList.remove('hidden');
        setTimeout(() => msg.classList.add('hidden'), 1500);
    });

    loadLevel(levelNum);
})();
