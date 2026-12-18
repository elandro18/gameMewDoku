// Carrega níveis fixos e gera novos sob demanda.
const Levels = (() => {
    let fixed = [];
    const generated = {}; // cache por número do nível

    async function init() {
        try {
            const res = await fetch('data/levels.json');
            const data = await res.json();
            fixed = data.levels || [];
        } catch (e) {
            fixed = [];
        }
    }

    // Retorna { size, regions } para o nível n (1-based).
    function get(n) {
        if (n <= fixed.length) return fixed[n - 1];
        if (generated[n]) return generated[n];
        // Gera sob demanda: tamanho sobe até 10, tenta unicidade com fallback.
        const size = Math.min(9 + Math.floor((n - fixed.length - 1) / 3), 10);
        let lvl = Generator.generate(size, 400) || Generator.generate(9, 400);
        generated[n] = lvl;
        return lvl;
    }

    return { init, get };
})();
