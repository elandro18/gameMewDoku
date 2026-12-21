// Bootstrap e fluxo do jogo.
(async () => {
    await Levels.init();

    const MAX_LIVES = 3;
    const MAX_HINTS = 5;
    const MAX_DETECTS = 2;

    const save = Save.load(localStorage);
    let levelNum = save.progress.level;
    let score = save.progress.score;
    let completed = save.progress.completed;
    let autoX = localStorage.getItem('mewdoku_autox') !== '0';

    let level = null;
    let lives, hints, detects, usedHint, gameOver, won;
    let winTimer = null, gameOverTimer = null;

    const $ = (id) => document.getElementById(id);
    const msg = $('message');

    let audio;
    let soundEnabled = localStorage.getItem('mewdoku_sound') !== '0';
    const soundToggle = document.createElement('label');
    soundToggle.className = 'setting-row';
    soundToggle.innerHTML = '<input type="checkbox" id="opt-sound"> Sons do jogo';
    $('opt-autox').closest('label').after(soundToggle);
    $('opt-sound').checked = soundEnabled;
    $('opt-sound').addEventListener('change', (event) => {
        soundEnabled = event.target.checked;
        localStorage.setItem('mewdoku_sound', soundEnabled ? '1' : '0');
    });

    function playSound(notes) {
        if (!soundEnabled) return;
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        audio ||= new Audio();
        audio.resume().catch(() => {});
        notes.forEach((frequency, index) => {
            const oscillator = audio.createOscillator();
            const gain = audio.createGain();
            const start = audio.currentTime + index * .14;
            oscillator.type = 'sine';
            oscillator.frequency.value = frequency;
            gain.gain.setValueAtTime(0, start);
            gain.gain.linearRampToValueAtTime(.12, start + .015);
            gain.gain.exponentialRampToValueAtTime(.001, start + .25);
            oscillator.connect(gain);
            gain.connect(audio.destination);
            oscillator.start(start);
            oscillator.stop(start + .26);
        });
    }

    const collection = document.createElement('div');
    collection.setAttribute('aria-label', 'Gatos encontrados por cor');
    collection.setAttribute('aria-live', 'polite');
    collection.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:0 0 14px';
    document.querySelector('.rules-hint').after(collection);

    function renderCollection() {
        const found = new Set();
        Board.getState().forEach((row, r) => row.forEach((value, c) => {
            if (value === Rules.CAT && level.solution[r] === c) found.add(level.regions[r][c]);
        }));
        collection.replaceChildren();
        [...new Set(level.regions.flat())].sort((a, b) => a - b).forEach(region => {
            const token = document.createElement('span');
            const done = found.has(region);
            token.className = `region-${region % 12}`;
            token.style.cssText = 'padding:6px;border-radius:10px;font-size:16px;border:2px solid ' + (done ? '#356a45' : 'transparent');
            token.textContent = done ? '✓' : '?';
            token.title = `Cor ${region + 1}: ${done ? 'encontrado' : 'falta encontrar'}`;
            token.setAttribute('aria-label', token.title);
            collection.appendChild(token);
        });
    }

    function renderLives() {
        $('lives').innerHTML = Array.from({ length: MAX_LIVES }, (_, i) =>
            `<span class="life${i < lives ? '' : ' lost'}">🐾</span>`
        ).join('');
    }

    function renderTools() {
        const blocked = gameOver || won || Board.isLocked();
        $('hint-badge').textContent = hints;
        $('detect-badge').textContent = detects;
        $('btn-hint').disabled = blocked || hints <= 0;
        $('btn-detect').disabled = blocked || detects <= 0;
        $('btn-undo').disabled = blocked || !Board.canUndo();
        $('btn-restart').disabled = gameOver || won;
    }

    // Persiste só estados estáveis: nunca o gato inválido temporário da animação
    // (na jogada errada o save já grava a célula como erro permanente, estado 3).
    function persist(errR, errC) {
        const state = Board.getState().map(row => row.slice());
        if (errR >= 0) state[errR][errC] = 3;
        save.match = { levelNum, level: { size: level.size, regions: level.regions }, state, lives, hints, detects, usedHint };
        save.progress = { level: levelNum, score, completed };
        Save.write(localStorage, save);
    }

    function loadLevel(n, saved) {
        levelNum = n;
        level = saved ? saved.level : Levels.get(n);
        level.solution = Generator.solve(level.regions, level.size);
        lives = saved ? saved.lives : MAX_LIVES;
        hints = saved ? saved.hints : MAX_HINTS;
        detects = saved ? saved.detects : MAX_DETECTS;
        usedHint = saved ? saved.usedHint : false;
        gameOver = saved ? saved.lives <= 0 : false;
        won = false;
        clearTimeout(winTimer);
        clearTimeout(gameOverTimer);
        winTimer = gameOverTimer = null;
        renderLives();
        $('level-num').textContent = n;
        $('score-num').textContent = score;
        $('win-overlay').classList.add('hidden');
        $('gameover-overlay').classList.toggle('hidden', !gameOver);
        msg.classList.add('hidden');
        Board.setAutoX(autoX);
        Board.mount($('board-container'), level, onBoardChange, saved && saved.state);
        if (gameOver) Board.setEnabled(false);
        renderCollection();
        renderTools();
        persist();
    }

    function loseLife() {
        lives--;
        renderLives();
        if (lives <= 0) {
            gameOver = true;
            Board.setEnabled(false);
            renderTools();
            playSound([392, 330, 262, 196]);
            gameOverTimer = setTimeout(() => $('gameover-overlay').classList.remove('hidden'), 1200);
        }
    }

    function onBoardChange(r, c, newState, reason) {
        if (gameOver || won) return;
        const size = Board.getSize();
        const conflicts = Rules.findConflicts(Board.getState(), Board.getRegions(), size);
        // Erro: jogada rejeitada — mostra o motivo e desconta uma vida.
        if (newState === 'error') {
            loseLife();
            msg.textContent = `${reason}! −1 🐾`;
            msg.classList.remove('hidden');
            persist(r, c); // grava a vida perdida já como estado estável (3)
        } else if (conflicts.size) {
            msg.textContent = 'Há gatos em conflito!';
            msg.classList.remove('hidden');
            persist();
        } else {
            msg.classList.add('hidden');
            persist();
        }
        if (newState === Rules.CAT) playSound([660, 880]);
        renderCollection();
        renderTools();
        if (Rules.isSolved(Board.getState(), Board.getRegions(), size)) {
            onWin();
        }
    }

    function onWin() {
        won = true;
        Board.setEnabled(false);
        renderTools();
        playSound([523, 659, 784, 1047]);
        if (!completed.includes(levelNum)) {
            // Pontos: base por tamanho + bônus por vidas + bônus sem dica.
            score += Board.getSize() * 10 + lives * 25 + (usedHint ? 0 : 50);
            completed.push(levelNum);
            localStorage.setItem('mewdoku_score', score);
            localStorage.setItem('mewdoku_completed', JSON.stringify(completed));
        }
        localStorage.setItem('mewdoku_level', Math.max(levelNum + 1, parseInt(localStorage.getItem('mewdoku_level')) || 1));
        $('score-num').textContent = score;
        save.match = null; // vitória encerra a partida salva; desbloqueios ficam no progresso
        save.progress = { level: Math.max(levelNum + 1, save.progress.level), score, completed };
        Save.write(localStorage, save);
        winTimer = setTimeout(() => $('win-overlay').classList.remove('hidden'), 300);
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
                if (!Board.showHint(r, solution[r])) return;
                hints--;
                usedHint = true;
                renderTools();
                persist();
                return;
            }
        }
    });

    $('btn-detect').addEventListener('click', () => {
        if (detects <= 0 || gameOver || won) return;
        if (!Board.detectConflicts()) return;
        detects--;
        renderTools();
    });

    $('btn-undo').addEventListener('click', () => {
        if (!gameOver && !won) Board.undo();
    });

    $('btn-restart').addEventListener('click', () => {
        if (!gameOver && !won) Board.reset();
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
        if (!confirm('Zerar todo o progresso? Isso apaga níveis, pontuação e a partida salva.')) return;
        localStorage.removeItem(Save.KEY);
        localStorage.removeItem('mewdoku_level');
        localStorage.removeItem('mewdoku_score');
        localStorage.removeItem('mewdoku_completed');
        Object.assign(save, Save.defaults());
        Save.write(localStorage, save);
        score = 0;
        completed = [];
        $('settings-overlay').classList.add('hidden');
        loadLevel(1);
    });

    // --- Seleção de níveis ---

    $('btn-levels').addEventListener('click', () => {
        $('settings-overlay').classList.add('hidden');
        const maxUnlocked = save.progress.level;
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

    // --- Continuar partida ---

    $('btn-continue').addEventListener('click', () => {
        $('continue-overlay').classList.add('hidden');
        loadLevel(save.match.levelNum, save.match);
    });
    $('btn-new-game').addEventListener('click', () => {
        $('continue-overlay').classList.add('hidden');
        save.match = null;
        loadLevel(levelNum);
    });

    if (save.match) {
        $('continue-level').textContent = save.match.levelNum;
        $('continue-overlay').classList.remove('hidden');
    } else {
        loadLevel(levelNum);
    }
})();
