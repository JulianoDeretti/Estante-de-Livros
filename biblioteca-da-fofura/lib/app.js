// ══════════════════════════════════════════════════════════════
// API DA BIBLIOTECA DA FOFURA
// Funciona igual na Vercel (api/index.js) e no seu PC (dev-server.js).
// ══════════════════════════════════════════════════════════════

const express = require('express');
const crypto = require('crypto');
const { motor, erroConfiguracao, CONFIG_PADRAO, TIPOS_FOTO } = require('./storage');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

const STATUS_VALIDOS = ['lido', 'lendo', 'quero-ler'];
const FUSO = process.env.FOFURA_FUSO || 'America/Sao_Paulo';
const CHAVE_ACESSO = (process.env.CHAVE_ACESSO || '').trim();
const TAMANHO_MAX_CAPA = 900 * 1024; // ~900 KB em base64 (as fotos chegam já comprimidas)

// ──────────────────────────────────────
// Utilitários
// ──────────────────────────────────────

const assincrono = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function hoje() {
    // Data de hoje no fuso de Brasília, no formato AAAA-MM-DD
    return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function texto(valor, max) {
    if (valor === undefined || valor === null) return '';
    return String(valor).replace(/\u0000/g, '').trim().slice(0, max);
}

function data(valor) {
    if (!valor) return null;
    const s = String(valor).trim();
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return undefined;
    const d = new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00Z`);
    if (isNaN(d.getTime())) return undefined;
    return `${m[1]}-${m[2]}-${m[3]}`;
}

function inteiroOuNulo(valor, max = 100000) {
    if (valor === undefined || valor === null || valor === '') return null;
    const n = Number(valor);
    if (!Number.isInteger(n) || n < 0 || n > max) return undefined;
    return n;
}

function nota(valor) {
    if (valor === undefined || valor === null || valor === '' || valor === 0 || valor === '0') return null;
    const n = Number(valor);
    if (Number.isNaN(n) || n < 0 || n > 5) return undefined;
    return Math.round(n * 2) / 2;
}

function isbn(valor) {
    if (!valor || String(valor).trim() === '') return null;
    const limpo = String(valor).replace(/[\s-]/g, '').toUpperCase();
    if (!/^(\d{9}[\dX]|\d{13})$/.test(limpo)) return undefined;
    return limpo;
}

function urlCapa(valor) {
    if (!valor || String(valor).trim() === '') return null;
    const s = String(valor).trim();
    if (s.startsWith('/api/capas/')) return s;
    try {
        const u = new URL(s);
        if (u.protocol === 'http:') u.protocol = 'https:'; // evita bloqueio de "conteúdo misto"
        return u.protocol === 'https:' ? u.toString().slice(0, 1000) : null;
    } catch {
        return null;
    }
}

function capaArquivoValida(valor) {
    return typeof valor === 'string'
        && valor.length <= TAMANHO_MAX_CAPA
        && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(valor);
}

// Sessões de leitura cronometradas: { data, minutos, paginaDe, paginaAte }
function sessoes(valor) {
    if (!Array.isArray(valor)) return undefined;
    const lista = [];
    for (const s of valor.slice(-500)) {
        if (!s || typeof s !== 'object') continue;
        const d = data(s.data);
        const minutos = inteiroOuNulo(s.minutos, 24 * 60);
        if (!d || minutos === undefined || minutos === null) continue;
        const de = inteiroOuNulo(s.paginaDe);
        const ate = inteiroOuNulo(s.paginaAte);
        lista.push({ data: d, minutos, paginaDe: de === undefined ? null : de, paginaAte: ate === undefined ? null : ate });
    }
    return lista;
}

function citacoes(valor) {
    if (!Array.isArray(valor)) return undefined;
    return valor
        .map(c => texto(c, 1500))
        .filter(Boolean)
        .slice(0, 200);
}

// Monta o livro final a partir do corpo da requisição (criação ou edição parcial).
function montarLivro(corpo, existente = null) {
    const r = existente ? { ...existente } : {};
    const tem = (campo) => Object.prototype.hasOwnProperty.call(corpo, campo);

    if (tem('titulo') || !existente) {
        const t = texto(corpo.titulo, 250);
        if (!t) return { erro: 'O título é obrigatório 💭' };
        r.titulo = t;
    }
    if (tem('autor') || !existente) {
        const a = texto(corpo.autor, 150).replace(/\s+/g, ' ');
        if (!a) return { erro: 'O autor é obrigatório ✍️' };
        r.autor = a;
    }
    if (tem('genero') || !existente) r.genero = texto(corpo.genero, 60) || null;

    const statusAnterior = existente ? existente.status : null;
    if (tem('status') || !existente) {
        const s = corpo.status || 'quero-ler';
        if (!STATUS_VALIDOS.includes(s)) return { erro: 'Status inválido' };
        r.status = s;
    }

    const campos = [
        ['paginas', () => inteiroOuNulo(corpo.paginas), 'Número de páginas inválido'],
        ['paginaAtual', () => inteiroOuNulo(corpo.paginaAtual), 'Página atual inválida'],
        ['ano', () => inteiroOuNulo(corpo.ano, 3000), 'Ano inválido'],
        ['nota', () => nota(corpo.nota), 'A nota deve ser de 0 a 5'],
        ['isbn', () => isbn(corpo.isbn), 'ISBN inválido (use 10 ou 13 dígitos)'],
        ['dataInicio', () => data(corpo.dataInicio), 'Data de início inválida'],
        ['dataLeitura', () => data(corpo.dataLeitura), 'Data de término inválida']
    ];
    for (const [campo, fn, msg] of campos) {
        if (tem(campo)) {
            const v = fn();
            if (v === undefined) return { erro: msg };
            r[campo] = v;
        } else if (r[campo] === undefined) {
            r[campo] = null;
        }
    }

    if (tem('editora') || !existente) r.editora = texto(corpo.editora, 150) || null;
    if (tem('sinopse') || !existente) r.sinopse = texto(corpo.sinopse, 4000) || null;
    if (tem('observacoes') || !existente) r.observacoes = texto(corpo.observacoes, 4000) || null;
    if (tem('favorito') || !existente) r.favorito = Boolean(corpo.favorito);
    if (tem('capa') || !existente) r.capa = urlCapa(corpo.capa);
    if (tem('citacoes')) {
        const c = citacoes(corpo.citacoes);
        if (c === undefined) return { erro: 'Trechos inválidos' };
        r.citacoes = c;
    } else if (!Array.isArray(r.citacoes)) {
        r.citacoes = [];
    }
    if (tem('sessoes')) {
        const s = sessoes(corpo.sessoes);
        if (s === undefined) return { erro: 'Sessões de leitura inválidas' };
        r.sessoes = s;
    } else if (!Array.isArray(r.sessoes)) {
        r.sessoes = [];
    }
    if (!r.fotos || typeof r.fotos !== 'object') r.fotos = {};

    // Regras automáticas e carinhosas de status
    if (r.status === 'lendo' && statusAnterior !== 'lendo' && !r.dataInicio) r.dataInicio = hoje();
    if (r.status === 'lido') {
        if (!r.dataLeitura) r.dataLeitura = hoje();
        if (r.paginas) r.paginaAtual = r.paginas;
    }
    if (r.paginas && r.paginaAtual && r.paginaAtual > r.paginas) r.paginaAtual = r.paginas;

    return { livro: r };
}

// ──────────────────────────────────────
// Middlewares
// ──────────────────────────────────────

app.use('/api', (req, res, next) => {
    if (!motor) return res.status(503).json({ erro: erroConfiguracao, configuracao: true });
    res.set('Cache-Control', 'no-store');
    next();
});

// Proteção opcional por "link secreto" (sem login): só ativa se a variável
// CHAVE_ACESSO existir na Vercel. Capas e status ficam livres.
function chaveCorreta(recebida) {
    if (!CHAVE_ACESSO) return true;
    const a = Buffer.from(String(recebida || ''));
    const b = Buffer.from(CHAVE_ACESSO);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

app.use('/api', (req, res, next) => {
    const livre = req.path === '/status' || (req.method === 'GET' && (req.path.startsWith('/capas/') || req.path.startsWith('/fotos/')));
    if (livre || chaveCorreta(req.get('x-chave-acesso'))) return next();
    res.status(401).json({ erro: 'Este cantinho é secreto 💗 Abra pelo link especial.', chave: true });
});

// ──────────────────────────────────────
// Status
// ──────────────────────────────────────

app.get('/api/status', (req, res) => {
    res.json({
        ok: true,
        armazenamento: motor.tipo,
        protegido: Boolean(CHAVE_ACESSO),
        chaveValida: chaveCorreta(req.get('x-chave-acesso'))
    });
});

// ──────────────────────────────────────
// Livros
// ──────────────────────────────────────

app.get('/api/livros', assincrono(async (req, res) => {
    const livros = await motor.listarLivros();
    livros.sort((a, b) => String(b.dataAdicao || '').localeCompare(String(a.dataAdicao || '')));
    res.json(livros);
}));

app.get('/api/livros/:id', assincrono(async (req, res) => {
    const livro = await motor.obterLivro(Number(req.params.id));
    if (!livro) return res.status(404).json({ erro: 'Livro não encontrado' });
    res.json(livro);
}));

async function aplicarCapaArquivo(livro, corpo) {
    if (corpo.capaArquivo) {
        if (!capaArquivoValida(corpo.capaArquivo)) throw Object.assign(new Error('Imagem da capa inválida ou muito grande'), { status: 400 });
        await motor.salvarCapa(livro.id, corpo.capaArquivo);
        livro.capa = `/api/capas/${livro.id}?v=${Date.now().toString(36)}`;
    }
}

// Fotos extras enviadas junto com o livro novo: { fotosArquivo: { lombada: 'data:image/…' } }
async function aplicarFotosArquivo(livro, corpo) {
    const fotos = corpo.fotosArquivo;
    if (!fotos || typeof fotos !== 'object') return;
    for (const tipo of TIPOS_FOTO) {
        if (!fotos[tipo]) continue;
        if (!capaArquivoValida(fotos[tipo])) throw Object.assign(new Error('Foto inválida ou muito grande'), { status: 400 });
        await motor.salvarFoto(livro.id, tipo, fotos[tipo]);
        livro.fotos = { ...(livro.fotos || {}), [tipo]: `/api/fotos/${livro.id}/${tipo}?v=${Date.now().toString(36)}` };
    }
}

app.post('/api/livros', assincrono(async (req, res) => {
    const { erro, livro } = montarLivro(req.body || {});
    if (erro) return res.status(400).json({ erro });

    livro.id = await motor.novoId();
    livro.dataAdicao = new Date().toISOString();
    livro.dataAtualizacao = livro.dataAdicao;
    await aplicarCapaArquivo(livro, req.body);
    await aplicarFotosArquivo(livro, req.body);
    await motor.salvarLivro(livro);

    res.status(201).json({ mensagem: '💕 Livro adicionado à sua biblioteca!', livro });
}));

async function atualizar(req, res) {
    const id = Number(req.params.id);
    const existente = await motor.obterLivro(id);
    if (!existente) return res.status(404).json({ erro: 'Livro não encontrado' });

    const { erro, livro } = montarLivro(req.body || {}, existente);
    if (erro) return res.status(400).json({ erro });

    livro.id = id;
    livro.dataAtualizacao = new Date().toISOString();
    await aplicarCapaArquivo(livro, req.body);
    await aplicarFotosArquivo(livro, req.body);

    // Se a capa própria foi trocada por um link ou removida, apaga a foto antiga
    const tinhaFoto = String(existente.capa || '').startsWith('/api/capas/');
    const temFoto = String(livro.capa || '').startsWith('/api/capas/');
    if (tinhaFoto && !temFoto) await motor.removerCapa(id);

    await motor.salvarLivro(livro);

    let mensagem = 'Livro atualizado 💗';
    if (livro.status !== existente.status) {
        mensagem = { 'lido': '🎉 Mais um livro lido!', 'lendo': '📖 Boa leitura!', 'quero-ler': '📚 Guardado na lista de desejos' }[livro.status];
    } else if (livro.favorito !== existente.favorito) {
        mensagem = livro.favorito ? '❤️ Adicionado aos favoritos!' : 'Removido dos favoritos';
    }
    res.json({ mensagem, livro });
}

app.put('/api/livros/:id', assincrono(atualizar));
app.patch('/api/livros/:id', assincrono(atualizar));

app.delete('/api/livros/:id', assincrono(async (req, res) => {
    const id = Number(req.params.id);
    const existente = await motor.obterLivro(id);
    if (!existente) return res.status(404).json({ erro: 'Livro não encontrado' });
    await motor.removerLivro(id);
    res.json({ mensagem: 'Livro removido da coleção', livro: existente });
}));

// ──────────────────────────────────────
// Capas (fotos tiradas pelo celular)
// ──────────────────────────────────────

app.get('/api/capas/:id', assincrono(async (req, res) => {
    const dataUrl = await motor.obterCapa(Number(req.params.id));
    const m = dataUrl && dataUrl.match(/^data:(image\/[a-z]+);base64,(.+)$/);
    if (!m) return res.status(404).json({ erro: 'Capa não encontrada' });
    res.set('Content-Type', m[1]);
    // A URL muda (?v=) sempre que a foto muda, então pode ficar em cache "para sempre"
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(Buffer.from(m[2], 'base64'));
}));

app.put('/api/capas/:id', assincrono(async (req, res) => {
    const id = Number(req.params.id);
    const livro = await motor.obterLivro(id);
    if (!livro) return res.status(404).json({ erro: 'Livro não encontrado' });
    await aplicarCapaArquivo(livro, req.body || {});
    await motor.salvarLivro(livro);
    res.json({ mensagem: 'Capa salva 📸', livro });
}));

// ──────────────────────────────────────
// Fotos extras: lombada, contracapa, borda (das páginas), topo e base
// ──────────────────────────────────────

function tipoFoto(req, res) {
    const tipo = String(req.params.tipo);
    if (!TIPOS_FOTO.includes(tipo)) { res.status(404).json({ erro: 'Tipo de foto desconhecido' }); return null; }
    return tipo;
}

app.get('/api/fotos/:id/:tipo', assincrono(async (req, res) => {
    const tipo = tipoFoto(req, res);
    if (!tipo) return;
    const dataUrl = await motor.obterFoto(Number(req.params.id), tipo);
    const m = dataUrl && dataUrl.match(/^data:(image\/[a-z]+);base64,(.+)$/);
    if (!m) return res.status(404).json({ erro: 'Foto não encontrada' });
    res.set('Content-Type', m[1]);
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(Buffer.from(m[2], 'base64'));
}));

app.put('/api/fotos/:id/:tipo', assincrono(async (req, res) => {
    const tipo = tipoFoto(req, res);
    if (!tipo) return;
    const id = Number(req.params.id);
    const livro = await motor.obterLivro(id);
    if (!livro) return res.status(404).json({ erro: 'Livro não encontrado' });
    const imagem = (req.body || {}).imagem;
    if (!capaArquivoValida(imagem)) return res.status(400).json({ erro: 'Foto inválida ou muito grande' });
    await motor.salvarFoto(id, tipo, imagem);
    livro.fotos = { ...(livro.fotos || {}), [tipo]: `/api/fotos/${id}/${tipo}?v=${Date.now().toString(36)}` };
    livro.dataAtualizacao = new Date().toISOString();
    await motor.salvarLivro(livro);
    res.json({ mensagem: 'Foto salva 📸', livro });
}));

app.delete('/api/fotos/:id/:tipo', assincrono(async (req, res) => {
    const tipo = tipoFoto(req, res);
    if (!tipo) return;
    const id = Number(req.params.id);
    const livro = await motor.obterLivro(id);
    if (!livro) return res.status(404).json({ erro: 'Livro não encontrado' });
    await motor.removerFoto(id, tipo);
    const fotos = { ...(livro.fotos || {}) };
    delete fotos[tipo];
    livro.fotos = fotos;
    livro.dataAtualizacao = new Date().toISOString();
    await motor.salvarLivro(livro);
    res.json({ mensagem: 'Foto removida', livro });
}));

// ──────────────────────────────────────
// Configurações (nome, meta do ano, recadinho)
// ──────────────────────────────────────

app.get('/api/config', assincrono(async (req, res) => {
    res.json(await motor.obterConfig());
}));

app.put('/api/config', assincrono(async (req, res) => {
    const atual = await motor.obterConfig();
    const corpo = req.body || {};
    const meta = corpo.metaAnual !== undefined ? inteiroOuNulo(corpo.metaAnual, 1000) : atual.metaAnual;
    if (meta === undefined) return res.status(400).json({ erro: 'Meta inválida' });
    const nova = {
        ...CONFIG_PADRAO,
        ...atual,
        nome: corpo.nome !== undefined ? texto(corpo.nome, 40) : atual.nome,
        metaAnual: meta || 0,
        recadinho: corpo.recadinho !== undefined ? texto(corpo.recadinho, 2000) : atual.recadinho
    };
    await motor.salvarConfig(nova);
    res.json({ mensagem: 'Preferências salvas 💗', config: nova });
}));

// ──────────────────────────────────────
// Importação (backup) — adiciona sem duplicar título+autor
// ──────────────────────────────────────

app.post('/api/importar', assincrono(async (req, res) => {
    const entrada = Array.isArray(req.body?.livros) ? req.body.livros : null;
    if (!entrada) return res.status(400).json({ erro: 'Arquivo de backup inválido' });
    if (entrada.length > 5000) return res.status(400).json({ erro: 'Backup grande demais' });

    const existentes = await motor.listarLivros();
    const chave = (l) => `${String(l.titulo || '').toLowerCase().trim()}|${String(l.autor || '').toLowerCase().trim()}`;
    const jaTem = new Set(existentes.map(chave));

    const novos = [];
    const mapa = {};
    let ignorados = 0;

    for (const bruto of entrada) {
        if (!bruto || typeof bruto !== 'object') { ignorados++; continue; }
        if (jaTem.has(chave(bruto))) { ignorados++; continue; }

        // Formato antigo: genero "Não informado" e datas ISO completas
        const corpo = { ...bruto };
        if (corpo.genero === 'Não informado') corpo.genero = '';
        const capaAntiga = String(corpo.capa || '');
        if (capaAntiga.startsWith('/api/capas/')) corpo.capa = null; // a foto vem depois, separada

        const { erro, livro } = montarLivro(corpo);
        if (erro) { ignorados++; continue; }

        livro.id = await motor.novoId();
        livro.dataAdicao = data(bruto.dataAdicao) ? new Date(bruto.dataAdicao).toISOString() : new Date().toISOString();
        livro.dataAtualizacao = new Date().toISOString();
        if (bruto.id !== undefined) mapa[bruto.id] = livro.id;

        novos.push(livro);
        jaTem.add(chave(livro));
    }

    await motor.salvarVarios(novos);
    res.json({
        mensagem: `📦 ${novos.length} livro${novos.length === 1 ? '' : 's'} importado${novos.length === 1 ? '' : 's'}`,
        importados: novos.length,
        ignorados,
        mapa
    });
}));

// ──────────────────────────────────────
// Erros
// ──────────────────────────────────────

app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada' }));

// eslint-disable-next-line no-unused-vars
app.use((erro, req, res, next) => {
    if (erro.type === 'entity.too.large') return res.status(413).json({ erro: 'Arquivo grande demais' });
    if (erro.type === 'entity.parse.failed') return res.status(400).json({ erro: 'Dados inválidos' });
    if (erro.status && erro.status < 500) return res.status(erro.status).json({ erro: erro.message });
    console.error('Erro na API:', erro);
    res.status(500).json({ erro: 'Ops, algo deu errado no servidor. Tente de novo 💭' });
});

module.exports = app;
