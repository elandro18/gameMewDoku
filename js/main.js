// Bootstrap e fluxo do jogo.
(async () => {
    await Levels.init();

    const MAX_LIVES = 3;
    const MAX_HINTS = 5;
    const MAX_DETECTS = 2;

    let levelNum = parseInt(localStorage.getItem('mewdoku_level')) || 1;
    let score = parseInt(localStorage.getItem('mewdoku_score')) || 0;
    let completed = JSON.parse(localStorage.getItem('mewdoku_completed') || '[]');
    let autoX = localStorage.getItem('mewdoku_autox') !== '0';

    let level = null;
    let lives, hints, detects, usedHint, gameOver;

    const $ = (id) => document.getElementById(id);
    const msg = $('message');

    function renderLives() {
        $('lives').innerHTML = Array.from({ length: MAX_LIVES }, (_, i) =>
            `<span class="life${i < lives ? '' : ' lost'}">🐾</span>`
        ).join('');
    }

    function renderTools() {
        $('hint-badge').textContent = hints;
        $('detect-badge').textContent = detects;
        $('btn-hint').disabled = hints <= 0;
        $('btn-detect').disabled = detects <= 0;
        $('btn-undo').disabled = !Board.canUndo();
    }

    function loadLevel(n) {
        levelNum = n;
        level = Levels.get(n);
        lives = MAX_LIVES;
        hints = MAX_HINTS;
        detects = MAX_DETECTS;
        usedHint = false;
        gameOver = false;
        renderLives();
        $('level-num').textContent = n;
        $('score-num').textContent = score;
        $('win-overlay').classList.add('hidden');
        $('gameover-overlay').classList.add('hidden');
        msg.classList.add('hidden');
        Board.setAutoX(autoX);
        Board.mount($('board-container'), level, onBoardChange);
        renderTools();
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
        renderTools();
        if (Rules.isSolved(Board.getState(), Board.getRegions(), size)) {
            onWin();
        }
    }

    function onWin() {
        if (!completed.includes(levelNum)) {
            // Pontos: base por tamanho + bônus por vidas + bônus sem dica.
            score += Board.getSize() * 10 + lives * 25 + (usedHint ? 0 : 50);
            completed.push(levelNum);
            localStorage.setItem('mewdoku_score', score);
            localStorage.setItem('mewdoku_completed', JSON.stringify(completed));
        }
        localStorage.setItem('mewdoku_level', Math.max(levelNum + 1, parseInt(localStorage.getItem('mewdoku_level')) || 1));
        $('score-num').textContent = score;
        setTimeout(() => $('win-overlay').classList.remove('hidden'), 300);
    }

    // --- Ferramentas ---

    $('btn-hint').addEventListener('click', () => {
        if (hints <= 0 || gameOver) return;
        const solution = Generator.solve(Board.getRegions(), Board.getSize());
        if (!solution) return;
        const size = Board.getSize();
        const state = Board.getState();
        for (let r = 0; r < size; r++) {
            if (state[r][solution[r]] !== Rules.CAT) {
                hints--;
                usedHint = true;
                renderTools();
                Board.showHint(r, solution[r]);
                return;
            }
        }
    });

    $('btn-detect').addEventListener('click', () => {
        if (detects <= 0 || gameOver) return;
        detects--;
        renderTools();
        Board.detectConflicts();
    });

    $('btn-undo').addEventListener('click', () => {
        if (!gameOver) Board.undo();
    });

    $('btn-restart').addEventListener('click', () => {
        if (!gameOver) Board.reset();
    });

    // --- Navegação ---

    $('btn-next').addEventListener('click', () => loadLevel(levelNum + 1));
    $('btn-retry').addEventListener('click', () => loadLevel(levelNum));
    $('btn-back').addEventListener('click', () => {
        if (levelNum > 1) loadLevel(levelNum - 1);
    });

    // --- Configurações ---

    $('btn-settings').addEventListener('click', () => {
        $('opt-autox').checked = autoX;
        $('settings-overlay').classList.remove('hidden');
    });
    $('btn-close-settings').addEventListener('click', () => {
        $('settings-overlay').classList.add('hidden');
    });
    $('opt-autox').addEventListener('change', (e) => {
        autoX = e.target.checked;
        Board.setAutoX(autoX);
        localStorage.setItem('mewdoku_autox', autoX ? '1' : '0');
    });
    $('btn-reset-progress').addEventListener('click', () => {
        localStorage.removeItem('mewdoku_level');
        localStorage.removeItem('mewdoku_score');
        localStorage.removeItem('mewdoku_completed');
        score = 0;
        completed = [];
        $('settings-overlay').classList.add('hidden');
        loadLevel(1);
    });

    // --- Seleção de níveis ---

    $('btn-levels').addEventListener('click', () => {
        $('settings-overlay').classList.add('hidden');
        const maxUnlocked = parseInt(localStorage.getItem('mewdoku_level')) || 1;
        const grid = $('levels-grid');
        grid.innerHTML = '';
        const total = Math.max(maxUnlocked + 3, 12);
        for (let i = 1; i <= total; i++) {
            const btn = document.createElement('button');
            btn.className = 'level-btn';
            btn.textContent = i;
            if (completed.includes(i)) btn.classList.add('done');
            if (i > maxUnlocked) {
                btn.classList.add('locked');
                btn.disabled = true;
            } else {
                btn.addEventListener('click', () => {
                    $('levels-overlay').classList.add('hidden');
                    loadLevel(i);
                });
            }
            grid.appendChild(btn);
        }
        $('levels-overlay').classList.remove('hidden');
    });
    $('btn-close-levels').addEventListener('click', () => {
        $('levels-overlay').classList.add('hidden');
    });

    loadLevel(levelNum);
})();
