// ══════════════════════════════════════════════════════════════
// ARMAZENAMENTO
// ══════════════════════════════════════════════════════════════
// Dois "motores" com a mesma interface:
//
//  • Redis (Upstash) — usado na Vercel. Os dados ficam na nuvem e
//    aparecem iguais no celular e no computador.
//  • Arquivo local (db.json) — usado só para testar no seu PC com
//    `npm run dev`, quando não há variáveis do Redis configuradas.
//
// Estrutura no Redis (prefixo "fofura:"):
//   fofura:livros      → hash  { id: JSON do livro }
//   fofura:seq         → contador de ids
//   fofura:capa:<id>   → imagem da capa (data URL em base64)
//   fofura:foto:<id>:<tipo> → lombada, contracapa, borda, topo e base
//   fofura:config      → JSON com nome, meta anual e recadinho
// ══════════════════════════════════════════════════════════════

const fs = require('fs');
const path = require('path');

const REDIS_URL = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '');
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const PREFIXO = process.env.FOFURA_PREFIXO || 'fofura:';

const CONFIG_PADRAO = { nome: '', metaAnual: 12, recadinho: '' };

// Fotos extras de cada livro (a capa continua no lugar de sempre)
const TIPOS_FOTO = ['lombada', 'contracapa', 'borda', 'topo', 'base'];

// ──────────────────────────────────────
// Motor Redis (REST da Upstash, sem dependências)
// ──────────────────────────────────────
function criarMotorRedis() {
    const K = {
        livros: PREFIXO + 'livros',
        seq: PREFIXO + 'seq',
        config: PREFIXO + 'config',
        capa: (id) => PREFIXO + 'capa:' + id,
        foto: (id, tipo) => PREFIXO + 'foto:' + id + ':' + tipo
    };

    async function comando(...args) {
        const resp = await fetch(REDIS_URL, {
            method: 'POST',
            headers: { Authorization: `Bearer ${REDIS_TOKEN}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(args)
        });
        const json = await resp.json().catch(() => ({}));
        if (!resp.ok || json.error) throw new Error('Redis: ' + (json.error || resp.status));
        return json.result;
    }

    async function lote(comandos) {
        if (comandos.length === 0) return [];
        const resp = await fetch(REDIS_URL + '/pipeline', {
            method: 'POST',
            headers: { Authorization: `Bearer ${REDIS_TOKEN}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(comandos)
        });
        const json = await resp.json().catch(() => null);
        if (!resp.ok || !Array.isArray(json)) throw new Error('Redis pipeline: ' + resp.status);
        const erro = json.find(r => r && r.error);
        if (erro) throw new Error('Redis: ' + erro.error);
        return json.map(r => r.result);
    }

    return {
        tipo: 'nuvem',

        async listarLivros() {
            const plano = await comando('HGETALL', K.livros);
            const livros = [];
            if (Array.isArray(plano)) {
                for (let i = 1; i < plano.length; i += 2) {
                    try { livros.push(JSON.parse(plano[i])); } catch { /* ignora registro corrompido */ }
                }
            } else if (plano && typeof plano === 'object') {
                for (const v of Object.values(plano)) {
                    try { livros.push(JSON.parse(v)); } catch { /* ignora */ }
                }
            }
            return livros;
        },

        async obterLivro(id) {
            const bruto = await comando('HGET', K.livros, String(id));
            return bruto ? JSON.parse(bruto) : null;
        },

        async novoId() {
            return Number(await comando('INCR', K.seq));
        },

        async salvarLivro(livro) {
            await comando('HSET', K.livros, String(livro.id), JSON.stringify(livro));
            return livro;
        },

        async salvarVarios(livros) {
            if (livros.length === 0) return;
            const args = ['HSET', K.livros];
            livros.forEach(l => args.push(String(l.id), JSON.stringify(l)));
            await comando(...args);
        },

        async removerLivro(id) {
            await lote([
                ['HDEL', K.livros, String(id)],
                ['DEL', K.capa(id), ...TIPOS_FOTO.map(t => K.foto(id, t))]
            ]);
        },

        async obterFoto(id, tipo) {
            return await comando('GET', K.foto(id, tipo));
        },

        async salvarFoto(id, tipo, dataUrl) {
            await comando('SET', K.foto(id, tipo), dataUrl);
        },

        async removerFoto(id, tipo) {
            await comando('DEL', K.foto(id, tipo));
        },

        async obterCapa(id) {
            return await comando('GET', K.capa(id));
        },

        async salvarCapa(id, dataUrl) {
            await comando('SET', K.capa(id), dataUrl);
        },

        async removerCapa(id) {
            await comando('DEL', K.capa(id));
        },

        async obterConfig() {
            const bruto = await comando('GET', K.config);
            let cfg = {};
            try { cfg = bruto ? JSON.parse(bruto) : {}; } catch { cfg = {}; }
            return { ...CONFIG_PADRAO, ...cfg };
        },

        async salvarConfig(cfg) {
            await comando('SET', K.config, JSON.stringify(cfg));
            return cfg;
        }
    };
}

// ──────────────────────────────────────
// Motor de arquivo local (para desenvolvimento)
// ──────────────────────────────────────
function criarMotorArquivo() {
    const DB_PATH = process.env.FOFURA_DB || path.join(__dirname, '..', 'db.json');

    // Só cria um banco novo se o arquivo realmente não existir. Se existir,
    // é sempre reaproveitado (inclusive o db.json do formato antigo).
    function ler() {
        if (!fs.existsSync(DB_PATH)) {
            const inicial = { livros: [], capas: {}, fotos: {}, config: {}, seq: 0 };
            gravar(inicial);
            return inicial;
        }
        const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
        db.livros = Array.isArray(db.livros) ? db.livros : [];
        db.capas = db.capas && typeof db.capas === 'object' ? db.capas : {};
        db.fotos = db.fotos && typeof db.fotos === 'object' ? db.fotos : {};
        db.config = db.config && typeof db.config === 'object' ? db.config : {};
        const maior = db.livros.reduce((m, l) => Math.max(m, Number(l.id) || 0), 0);
        db.seq = Math.max(Number(db.seq) || 0, maior);
        return db;
    }

    // Escrita atômica: grava num temporário e troca o nome no final.
    function gravar(db) {
        const tmp = DB_PATH + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
        fs.renameSync(tmp, DB_PATH);
    }

    return {
        tipo: 'arquivo',
        async listarLivros() { return ler().livros; },
        async obterLivro(id) { return ler().livros.find(l => l.id === Number(id)) || null; },
        async novoId() { const db = ler(); db.seq += 1; gravar(db); return db.seq; },
        async salvarLivro(livro) {
            const db = ler();
            const i = db.livros.findIndex(l => l.id === livro.id);
            if (i === -1) db.livros.push(livro); else db.livros[i] = livro;
            gravar(db);
            return livro;
        },
        async salvarVarios(livros) {
            const db = ler();
            for (const livro of livros) {
                const i = db.livros.findIndex(l => l.id === livro.id);
                if (i === -1) db.livros.push(livro); else db.livros[i] = livro;
            }
            gravar(db);
        },
        async removerLivro(id) {
            const db = ler();
            db.livros = db.livros.filter(l => l.id !== Number(id));
            delete db.capas[id];
            TIPOS_FOTO.forEach(t => delete db.fotos[id + ':' + t]);
            gravar(db);
        },
        async obterFoto(id, tipo) { return ler().fotos[id + ':' + tipo] || null; },
        async salvarFoto(id, tipo, dataUrl) { const db = ler(); db.fotos[id + ':' + tipo] = dataUrl; gravar(db); },
        async removerFoto(id, tipo) { const db = ler(); delete db.fotos[id + ':' + tipo]; gravar(db); },
        async obterCapa(id) { return ler().capas[id] || null; },
        async salvarCapa(id, dataUrl) { const db = ler(); db.capas[id] = dataUrl; gravar(db); },
        async removerCapa(id) { const db = ler(); delete db.capas[id]; gravar(db); },
        async obterConfig() { return { ...CONFIG_PADRAO, ...ler().config }; },
        async salvarConfig(cfg) { const db = ler(); db.config = cfg; gravar(db); return cfg; }
    };
}

// ──────────────────────────────────────
// Escolha do motor
// ──────────────────────────────────────
let motor = null;
let erroConfiguracao = null;

if (REDIS_URL && REDIS_TOKEN) {
    motor = criarMotorRedis();
} else if (process.env.VERCEL) {
    // Na Vercel o disco é temporário: salvar em arquivo faria os livros
    // sumirem. Melhor avisar claramente do que perder dados.
    erroConfiguracao = 'O banco de dados ainda não foi conectado. No painel da Vercel, vá em Storage → Upstash for Redis → Connect, e depois faça um novo deploy.';
} else {
    motor = criarMotorArquivo();
}

module.exports = { motor, erroConfiguracao, CONFIG_PADRAO, TIPOS_FOTO };
