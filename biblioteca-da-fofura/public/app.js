'use strict';
/* ══════════════════════════════════════════════════════════════
   BIBLIOTECA DA FOFURA — app
   Todos os livros são carregados uma vez e filtrados aqui mesmo,
   para que a busca e a estante respondam na hora.
   ══════════════════════════════════════════════════════════════ */

const STATUS = {
    'quero-ler': { nome: 'Quero ler', emoji: '📚', curto: 'Quero ler' },
    'lendo': { nome: 'Lendo', emoji: '📖', curto: 'Lendo' },
    'lido': { nome: 'Lido', emoji: '❤️', curto: 'Lido' }
};

const GENEROS_PADRAO = ['Romance', 'Fantasia', 'Ficção', 'Suspense', 'Terror', 'Mistério', 'Clássico', 'Poesia', 'Biografia', 'Autoajuda', 'Young Adult', 'Ficção científica', 'Contos', 'Não ficção', 'HQ / Mangá'];

const PALETAS_CAPA = [
    ['#ee7fa6', '#c24b7f'], ['#a982d6', '#6f4fae'], ['#f39a7b', '#d65a7c'], ['#6fb39a', '#3f7f75'],
    ['#e6ad5c', '#c7714f'], ['#7f9ce0', '#7663c4'], ['#d67692', '#8f3f66'], ['#5fa8bc', '#5671b8'],
    ['#c79ad8', '#a0558e'], ['#e98c8c', '#b6506a']
];
const ENFEITES = ['✿', '♡', '☾', '✧', '❀', '☆', '❦', '✦'];
const MENSAGENS_NOTA = ['Sem nota', 'Não gostei', 'Meh…', 'Ok', 'Gostei', 'Gostei muito', 'Amei! 💗'];

const estado = {
    livros: [],
    config: { nome: '', metaAnual: 12, recadinho: '' },
    armazenamento: null,
    carregado: false,
    secao: 'inicio',
    autor: null,
    filtro: { status: 'todos', genero: 'todos', ordem: 'recentes', busca: '' },
    visao: lerLocal('fofura-visao', 'prateleira'),
    anoStats: new Date().getFullYear(),
    sugestaoId: null,
    ultimaSincronizacao: 0
};

// ══════════════════════════════════════
// UTILITÁRIOS
// ══════════════════════════════════════

const $ = (sel, raiz = document) => raiz.querySelector(sel);
const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

function esc(v) {
    if (v === null || v === undefined) return '';
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function lerLocal(chave, padrao) {
    try { return localStorage.getItem(chave) ?? padrao; } catch { return padrao; }
}
function gravarLocal(chave, valor) {
    try { localStorage.setItem(chave, valor); } catch { /* modo privado */ }
}

function normalizar(t) {
    return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

function hashTexto(t) {
    let h = 0;
    for (const c of String(t)) h = (h * 31 + c.codePointAt(0)) >>> 0;
    return h;
}

function plural(n, um, varios) { return `${n} ${n === 1 ? um : varios}`; }

function hojeISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function paraData(v) {
    if (!v) return null;
    const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function formatarData(v, opcoes = { day: 'numeric', month: 'short', year: 'numeric' }) {
    const d = paraData(v);
    return d ? d.toLocaleDateString('pt-BR', opcoes) : '—';
}

function anoDe(v) { const d = paraData(v); return d ? d.getFullYear() : null; }

function diasEntre(a, b) {
    const da = paraData(a), db = paraData(b);
    if (!da || !db) return null;
    return Math.round((db - da) / 86400000);
}

function atrasar(fn, ms) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

function iniciais(nome) {
    const partes = String(nome).trim().split(/\s+/).filter(p => p.length > 2 || /^[A-ZÀ-Ú]/.test(p));
    const p = partes.length ? partes : [String(nome)];
    return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

function corAvatar(nome) {
    const [a, b] = PALETAS_CAPA[hashTexto(normalizar(nome)) % PALETAS_CAPA.length];
    return `linear-gradient(140deg, ${a}, ${b})`;
}

function progressoDe(l) {
    if (l.status === 'lido') return 100;
    if (!l.paginas || !l.paginaAtual) return 0;
    return Math.min(100, Math.round((l.paginaAtual / l.paginas) * 100));
}

const icones = {
    coracao: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-9.2-9C1.4 8 3 4.5 6.6 4.5c2.1 0 3.4 1.2 5.4 3.3 2-2.1 3.3-3.3 5.4-3.3 3.6 0 5.2 3.5 3.8 6.5C19 15.6 12 20 12 20z"/></svg>',
    estrela: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.2 2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.5l-5.4 2.9 1.2-5.9-4.4-4.1 6-.7z"/></svg>',
    fechar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    lixo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/></svg>',
    lapis: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/></svg>',
    grade: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>',
    lista: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/></svg>',
    prateleira: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18M3 11.5h18M5.5 11.5V4h2.5v7.5M10 11.5V5.5h2.5v6M14.6 11.6l1.7-6.8 2.4.6-1.7 6.8M5.5 20v-5.5H8V20M10.5 20v-6.5H13V20"/></svg>',
    voltar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    dado: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 9h.01M15 15h.01M15 9h.01M9 15h.01M12 12h.01"/></svg>'
};

// ══════════════════════════════════════
// API
// ══════════════════════════════════════

function chaveAcesso() { return lerLocal('fofura-chave', ''); }

async function api(metodo, caminho, corpo) {
    const opcoes = { method: metodo, headers: {} };
    const chave = chaveAcesso();
    if (chave) opcoes.headers['x-chave-acesso'] = chave;
    if (corpo !== undefined) {
        opcoes.headers['Content-Type'] = 'application/json';
        opcoes.body = JSON.stringify(corpo);
    }
    let resp;
    try {
        resp = await fetch('/api' + caminho, opcoes);
    } catch {
        throw new Error(navigator.onLine ? 'Não consegui falar com o servidor. Tente de novo 💭' : 'Sem internet no momento ☁️');
    }
    const dados = await resp.json().catch(() => ({}));
    if (resp.status === 401 && dados.chave) { mostrarTelaChave(); throw new Error(dados.erro); }
    if (resp.status === 503 && dados.configuracao) { mostrarTelaConfiguracao(dados.erro); throw new Error(dados.erro); }
    if (!resp.ok) throw new Error(dados.erro || 'Algo deu errado 💭');
    return dados;
}

function substituirLivro(livro) {
    const i = estado.livros.findIndex(l => l.id === livro.id);
    if (i === -1) estado.livros.unshift(livro); else estado.livros[i] = livro;
}

async function atualizarLivro(id, mudancas, { silencioso = false } = {}) {
    const antes = estado.livros.find(l => l.id === id);
    const r = await api('PATCH', `/livros/${id}`, mudancas);
    substituirLivro(r.livro);
    if (!silencioso) mostrarToast(r.mensagem);
    if (antes && antes.status !== 'lido' && r.livro.status === 'lido') celebrar();
    renderizar();
    return r.livro;
}

// ══════════════════════════════════════
// TOASTS, CORAÇÕES, CONFIRMAÇÃO
// ══════════════════════════════════════

function mostrarToast(mensagem, { tipo = 'ok', acao = null, duracao = 3200 } = {}) {
    const caixa = $('#toasts');
    const t = document.createElement('div');
    t.className = 'toast' + (tipo === 'erro' ? ' erro' : '');
    t.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
    const span = document.createElement('span');
    span.textContent = mensagem;
    t.appendChild(span);
    const sair = () => { t.classList.add('saindo'); setTimeout(() => t.remove(), 260); };
    if (acao) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = acao.texto;
        b.addEventListener('click', () => { sair(); acao.fn(); });
        t.appendChild(b);
    }
    caixa.appendChild(t);
    while (caixa.children.length > 3) caixa.firstChild.remove();
    setTimeout(sair, acao ? duracao + 2500 : duracao);
}

const erroToast = (e) => mostrarToast(e.message || String(e), { tipo: 'erro' });

function celebrar() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const caixa = $('#coracoes');
    const emojis = ['💗', '💕', '💖', '❤️', '🌸', '✨', '💞'];
    for (let i = 0; i < 22; i++) {
        const s = document.createElement('span');
        s.textContent = emojis[i % emojis.length];
        s.style.left = (Math.random() * 100) + 'vw';
        s.style.setProperty('--x', ((Math.random() - .5) * 160) + 'px');
        s.style.setProperty('--r', ((Math.random() - .5) * 80) + 'deg');
        s.style.setProperty('--d', (1.8 + Math.random() * 1.6) + 's');
        s.style.animationDelay = (Math.random() * .5) + 's';
        s.style.fontSize = (1.1 + Math.random() * 1.2) + 'rem';
        caixa.appendChild(s);
        setTimeout(() => s.remove(), 4200);
    }
}

function confirmar(mensagem, { textoSim = 'Confirmar', icone = '🥺' } = {}) {
    return new Promise(resolve => {
        $('#texto-confirmar').textContent = mensagem;
        $('.confirmar-icone').textContent = icone;
        const sim = $('#btn-confirmar-sim');
        const nao = $('#btn-confirmar-nao');
        sim.textContent = textoSim;
        let respondido = false;
        const fim = (v) => {
            if (respondido) return;
            respondido = true;
            sim.removeEventListener('click', onSim);
            nao.removeEventListener('click', onNao);
            modalAoFechar.delete('modal-confirmar');
            fecharModal('modal-confirmar').then(() => resolve(v));
        };
        const onSim = () => fim(true);
        const onNao = () => fim(false);
        sim.addEventListener('click', onSim);
        nao.addEventListener('click', onNao);
        modalAoFechar.set('modal-confirmar', () => { if (!respondido) { respondido = true; resolve(false); } });
        abrirModal('modal-confirmar');
        setTimeout(() => nao.focus(), 50);
    });
}

// ══════════════════════════════════════
// MODAIS (com suporte ao botão "voltar" do celular)
// ══════════════════════════════════════

const pilhaModais = [];
const modalAoFechar = new Map();
let ignorarPop = false;
let aoVoltar = null;

function abrirModal(id, { substituir = false } = {}) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('oculto');
    if (!pilhaModais.includes(id)) pilhaModais.push(id);
    document.body.classList.add('travado');
    if (substituir) history.replaceState({ modal: id }, '');
    else history.pushState({ modal: id }, '');
}

function esconderModal(id) {
    const el = document.getElementById(id);
    if (!el || el.classList.contains('oculto')) return false;
    el.classList.add('oculto');
    const i = pilhaModais.indexOf(id);
    if (i !== -1) pilhaModais.splice(i, 1);
    if (pilhaModais.length === 0) document.body.classList.remove('travado');
    const cb = modalAoFechar.get(id);
    if (cb) { modalAoFechar.delete(id); cb(); }
    return true;
}

function voltarHistorico(passos) {
    return new Promise(resolve => {
        ignorarPop = true;
        aoVoltar = resolve;
        history.go(-passos);
        setTimeout(() => { if (aoVoltar === resolve) { aoVoltar = null; ignorarPop = false; resolve(); } }, 500);
    });
}

function fecharModal(id) {
    if (!esconderModal(id)) return Promise.resolve();
    return voltarHistorico(1);
}

// Troca um modal por outro sem mexer no histórico (ex.: Detalhes → Editar)
function trocarModal(de, para) {
    esconderModal(de);
    abrirModal(para, { substituir: true });
}

async function fecharTodosModais() {
    const n = pilhaModais.length;
    [...pilhaModais].forEach(esconderModal);
    if (n) await voltarHistorico(n);
}

window.addEventListener('popstate', () => {
    if (ignorarPop) {
        ignorarPop = false;
        const r = aoVoltar; aoVoltar = null;
        if (r) r();
        return;
    }
    const topo = pilhaModais[pilhaModais.length - 1];
    if (topo) esconderModal(topo);
});

function iniciarModais() {
    document.addEventListener('click', (e) => {
        const fechar = e.target.closest('[data-fechar]');
        if (fechar) { fecharModal(fechar.closest('.modal').id); return; }
        if (e.target.classList.contains('modal')) fecharModal(e.target.id);
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && pilhaModais.length) {
            e.preventDefault();
            fecharModal(pilhaModais[pilhaModais.length - 1]);
        }
    });
}

// ══════════════════════════════════════
// CAPAS E CARTÕES DE LIVRO
// ══════════════════════════════════════

function capaHtml(l, { extra = '' } = {}) {
    const semente = hashTexto(normalizar(l.titulo) + '|' + normalizar(l.autor));
    const [c1, c2] = PALETAS_CAPA[semente % PALETAS_CAPA.length];
    const enfeite = ENFEITES[(semente >>> 3) % ENFEITES.length];
    const img = l.capa
        ? `<img src="${esc(l.capa)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" class="capa-img">`
        : '';
    return `
        <div class="capa">
            <div class="capa-gerada" style="background:linear-gradient(150deg, ${c1}, ${c2})">
                <span class="enfeite">${enfeite}</span>
                <span class="t">${esc(l.titulo || 'Sem título')}</span>
                <span class="a">${esc(l.autor || '')}</span>
            </div>
            ${img}
            ${extra}
        </div>`;
}

// Se a imagem da capa falhar, some e deixa a capa desenhada aparecer
document.addEventListener('error', (e) => {
    const img = e.target;
    if (img && img.classList && img.classList.contains('capa-img')) img.remove();
}, true);
document.addEventListener('load', (e) => {
    const img = e.target;
    // Alguns sites devolvem uma imagem 1x1 quando não têm a capa
    if (img && img.classList && img.classList.contains('capa-img') && img.naturalWidth < 10) img.remove();
}, true);
// A imagem cobre a capa desenhada
const estiloImg = document.createElement('style');
estiloImg.textContent = '.capa-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:var(--superficie-3)}';
document.head.appendChild(estiloImg);

function estrelasHtml(nota, { classe = '' } = {}) {
    let html = `<span class="estrelas ${classe}" aria-label="${nota ? `Nota ${String(nota).replace('.', ',')} de 5` : 'Sem nota'}">`;
    for (let i = 1; i <= 5; i++) {
        const c = nota >= i ? 'c100' : nota >= i - 0.5 ? 'c50' : '';
        html += `<span class="estrela ${c}"><span class="vazia">${icones.estrela}</span><span class="cheia-wrap">${icones.estrela}</span></span>`;
    }
    return html + '</span>';
}

function cardLivro(l, { mostrarStatus = true } = {}) {
    let extra = '';
    if (mostrarStatus && l.status !== 'lido') extra += `<span class="selo-status selo-${l.status}">${STATUS[l.status].emoji} ${STATUS[l.status].curto}</span>`;
    if (l.status === 'lendo' && l.paginas) extra += `<span class="mini-progresso"><div style="width:${progressoDe(l)}%"></div></span>`;
    return `
        <article class="livro" data-id="${l.id}" tabindex="0" role="button" aria-label="${esc(l.titulo)}, de ${esc(l.autor)}">
            ${capaHtml(l, { extra })}
            <button type="button" class="btn-coracao ${l.favorito ? 'ativo' : ''}" data-favoritar="${l.id}" aria-pressed="${l.favorito}" aria-label="${l.favorito ? 'Remover dos favoritos' : 'Favoritar'}">${icones.coracao}</button>
            <h3 class="livro-titulo">${esc(l.titulo)}</h3>
            <p class="livro-autor">${esc(l.autor)}</p>
            ${l.nota ? `<div class="livro-extra">${estrelasHtml(l.nota)}</div>` : ''}
        </article>`;
}

function linhaLivro(l) {
    const sub = [l.autor, l.genero].filter(Boolean).join(' · ');
    return `
        <article class="cartao linha-livro" data-id="${l.id}" tabindex="0" role="button" aria-label="${esc(l.titulo)}">
            ${capaHtml(l)}
            <div class="linha-info">
                <h3>${l.favorito ? '❤️ ' : ''}${esc(l.titulo)}</h3>
                <p>${esc(sub)}</p>
                ${l.status === 'lendo' && l.paginas ? `<div class="barra-progresso" style="margin-top:6px;max-width:220px"><div style="width:${progressoDe(l)}%"></div></div>` : ''}
            </div>
            <div class="linha-lado">
                <span class="etiqueta etiqueta-${l.status}">${STATUS[l.status].emoji} ${STATUS[l.status].curto}</span>
                ${l.nota ? estrelasHtml(l.nota) : ''}
            </div>
        </article>`;
}

function vazioHtml(icone, titulo, texto, botao = '') {
    return `<div class="vazio cartao"><div class="vazio-icone">${icone}</div><h3>${titulo}</h3><p>${texto}</p>${botao}</div>`;
}

const botaoAdicionar = '<button type="button" class="botao primario" data-acao="adicionar">➕ Adicionar livro</button>';

// Cliques em cartões (delegação para a página toda)
function iniciarCliquesLivros() {
    document.addEventListener('click', async (e) => {
        const fav = e.target.closest('[data-favoritar]');
        if (fav) {
            e.stopPropagation();
            const id = Number(fav.dataset.favoritar);
            const l = estado.livros.find(x => x.id === id);
            if (!l) return;
            fav.classList.add('pulsar');
            try { await atualizarLivro(id, { favorito: !l.favorito }); } catch (err) { erroToast(err); }
            return;
        }
        const acao = e.target.closest('[data-acao]');
        if (acao) { executarAcao(acao.dataset.acao, acao); return; }
        const card = e.target.closest('.livro[data-id], .linha-livro[data-id], .card-lendo[data-id], .lombada-estante[data-id]');
        if (card && !e.target.closest('button:not(.livro):not(.lombada-estante)')) abrirDetalhe(Number(card.dataset.id));
    });
    document.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.livro[data-id], .linha-livro[data-id], .card-lendo[data-id]')) {
            e.preventDefault();
            abrirDetalhe(Number(e.target.dataset.id));
        }
    });
}

function executarAcao(acao, el) {
    switch (acao) {
        case 'adicionar': abrirFormulario(); break;
        case 'abrir-busca': abrirBuscaCelular(); break;
        case 'progresso': abrirProgresso(Number(el.dataset.id)); break;
        case 'sortear': sortearSugestao(); break;
        case 'comecar': atualizarLivro(Number(el.dataset.id), { status: 'lendo' }).catch(erroToast); break;
        case 'filtrar':
            estado.filtro.status = el.dataset.status || 'todos';
            irPara('estante');
            break;
        case 'limpar-busca': limparBusca(); break;
        case 'importar': irPara('ajustes'); break;
    }
}

// ══════════════════════════════════════
// NAVEGAÇÃO ENTRE SEÇÕES (#hash)
// ══════════════════════════════════════

const TITULOS = { inicio: 'Início', estante: 'Estante', autores: 'Autores', estatisticas: 'Estatísticas', ajustes: 'Ajustes' };

function lerRota() {
    const h = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (h === 'adicionar') { history.replaceState(null, '', '#inicio'); setTimeout(() => abrirFormulario(), 300); return { secao: 'inicio' }; }
    if (h.startsWith('autores/')) return { secao: 'autores', autor: h.slice(8) };
    return { secao: TITULOS[h] ? h : 'inicio', autor: null };
}

function irPara(secao) {
    if (location.hash === '#' + secao) renderizar();
    else location.hash = secao;
}

function aoMudarRota() {
    const { secao, autor } = lerRota();
    const mudou = secao !== estado.secao || autor !== estado.autor;
    estado.secao = secao;
    estado.autor = autor || null;
    if (secao !== 'estante' && estado.filtro.busca) {
        estado.filtro.busca = '';
        $('#busca-global').value = '';
        $('.topo').classList.remove('buscando');
    }
    renderizar();
    if (mudou) window.scrollTo(0, 0);
}

function renderizar() {
    const secao = estado.secao;
    $$('.nav-item').forEach(a => {
        const ativo = a.dataset.secao === secao;
        a.classList.toggle('ativo', ativo);
        if (ativo) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    $$('main .secao').forEach(s => s.classList.toggle('oculta', s.id !== 'secao-' + secao));
    const titulo = secao === 'autores' && estado.autor ? estado.autor : TITULOS[secao];
    $('#titulo-pagina').textContent = titulo;
    document.title = (secao === 'inicio' ? '' : titulo + ' · ') + 'Biblioteca da Fofura';

    if (!estado.carregado) { renderizarCarregando(); return; }

    const fn = { inicio: renderInicio, estante: renderEstante, autores: renderAutores, estatisticas: renderEstatisticas, ajustes: renderAjustes }[secao];
    fn();
    renderNavMeta();
    atualizarSugestoesFormulario();
}

function renderizarCarregando() {
    const el = $('#secao-' + estado.secao);
    const capas = Array.from({ length: 8 }, () => '<div><div class="esqueleto" style="aspect-ratio:2/3"></div><div class="esqueleto" style="height:12px;margin-top:10px;border-radius:6px;width:80%"></div></div>').join('');
    el.innerHTML = `<div class="bloco"><div class="esqueleto" style="height:38px;width:60%;border-radius:12px"></div></div><div class="bloco"><div class="grade-livros">${capas}</div></div>`;
}

// ══════════════════════════════════════
// INÍCIO
// ══════════════════════════════════════

function saudacao() {
    const h = new Date().getHours();
    if (h < 5) return ['Boa madrugada', '🌙'];
    if (h < 12) return ['Bom dia', '☀️'];
    if (h < 18) return ['Boa tarde', '🌷'];
    return ['Boa noite', '🌙'];
}

function metaHtml(ano = new Date().getFullYear()) {
    const meta = Number(estado.config.metaAnual) || 0;
    const lidosAno = estado.livros.filter(l => l.status === 'lido' && anoDe(l.dataLeitura) === ano).length;
    if (!meta) {
        return `<div class="cartao meta"><div class="meta-texto"><h3>${plural(lidosAno, 'livro lido', 'livros lidos')} em ${ano}</h3><p>Que tal definir uma meta de leitura?</p><a class="link" href="#ajustes">Definir meta →</a></div></div>`;
    }
    const pct = Math.min(1, lidosAno / meta);
    const r = 40, circ = 2 * Math.PI * r;
    const falta = Math.max(0, meta - lidosAno);
    const texto = falta === 0 ? 'Meta cumprida! Você é incrível 🎉' : `Faltam ${plural(falta, 'livro', 'livros')} para a meta`;
    return `
        <div class="cartao meta">
            <div class="meta-anel" role="img" aria-label="${lidosAno} de ${meta} livros">
                <svg viewBox="0 0 100 100"><circle class="trilho" cx="50" cy="50" r="${r}"/><circle class="progresso" cx="50" cy="50" r="${r}" stroke-dasharray="${circ}" stroke-dashoffset="${circ * (1 - pct)}" stroke-linecap="round"/></svg>
                <div class="valor"><div>${lidosAno}<small>de ${meta}</small></div></div>
            </div>
            <div class="meta-texto">
                <h3>Meta de ${ano}</h3>
                <p>${texto}</p>
            </div>
        </div>`;
}

function renderNavMeta() {
    const el = $('#nav-meta');
    if (el) el.innerHTML = estado.livros.length ? metaHtml() : '';
}

function escolherSugestao() {
    const opcoes = estado.livros.filter(l => l.status === 'quero-ler');
    if (!opcoes.length) return null;
    let atual = opcoes.find(l => l.id === estado.sugestaoId);
    if (!atual) { atual = opcoes[Math.floor(Math.random() * opcoes.length)]; estado.sugestaoId = atual.id; }
    return atual;
}

function sortearSugestao() {
    const opcoes = estado.livros.filter(l => l.status === 'quero-ler' && l.id !== estado.sugestaoId);
    if (!opcoes.length) { mostrarToast('Só tem esse na lista por enquanto 📚'); return; }
    estado.sugestaoId = opcoes[Math.floor(Math.random() * opcoes.length)].id;
    renderInicio();
}

function renderInicio() {
    const el = $('#secao-inicio');
    const { nome, recadinho } = estado.config;
    const [ola, emoji] = saudacao();
    const hojeTxt = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    const hoje = hojeTxt.charAt(0).toUpperCase() + hojeTxt.slice(1);
    const livros = estado.livros;

    let html = `
        <div class="bloco saudacao">
            <p>${esc(hoje)}</p>
            <h2>${ola}${nome ? `, <em>${esc(nome)}</em>` : ''} ${emoji}</h2>
        </div>`;

    if (recadinho) html += `<div class="recadinho"><h3>Um recadinho pra você</h3><p>${esc(recadinho)}</p></div>`;

    if (!livros.length) {
        html += `<div class="bloco">${vazioHtml('📚', 'Sua biblioteca está esperando', 'Adicione o primeiro livro — pode buscar pelo nome que a capa e os detalhes vêm sozinhos ✨', botaoAdicionar)}</div>`;
        el.innerHTML = html;
        return;
    }

    const lendo = livros.filter(l => l.status === 'lendo')
        .sort((a, b) => String(b.dataAtualizacao || '').localeCompare(String(a.dataAtualizacao || '')));
    if (lendo.length) {
        html += `<div class="bloco"><div class="bloco-cabeca"><h2>Lendo <em>agora</em></h2>${lendo.length > 1 ? `<button class="link" data-acao="filtrar" data-status="lendo">Ver ${lendo.length} →</button>` : ''}</div><div class="carrossel">`;
        html += lendo.map(l => {
            const pct = progressoDe(l);
            const legenda = l.paginas
                ? `<div class="progresso-legenda"><span>${l.paginaAtual || 0} de ${l.paginas} págs.</span><span>${pct}%</span></div>`
                : `<div class="progresso-legenda"><span>${l.paginaAtual ? `Página ${l.paginaAtual}` : 'Começando 💗'}</span></div>`;
            return `
                <div class="cartao card-lendo" data-id="${l.id}" tabindex="0" role="button" aria-label="${esc(l.titulo)}">
                    ${capaHtml(l)}
                    <div class="card-lendo-info">
                        <h3>${esc(l.titulo)}</h3>
                        <p class="autor">${esc(l.autor)}</p>
                        <div class="rodape">
                            <div class="barra-progresso"><div style="width:${pct}%"></div></div>
                            ${legenda}
                            <button type="button" class="botao secundario pequeno" data-acao="progresso" data-id="${l.id}">📖 Atualizar página</button>
                        </div>
                    </div>
                </div>`;
        }).join('');
        html += '</div></div>';
    }

    const n = (s) => livros.filter(l => l.status === s).length;
    const favs = livros.filter(l => l.favorito).length;
    html += `
        <div class="bloco duo">
            ${metaHtml()}
            <div class="resumo">
                <button class="cartao numero" data-acao="filtrar" data-status="lido"><span class="numero-icone">❤️</span><strong>${n('lido')}</strong><span>Lidos</span></button>
                <button class="cartao numero" data-acao="filtrar" data-status="lendo"><span class="numero-icone">📖</span><strong>${n('lendo')}</strong><span>Lendo</span></button>
                <button class="cartao numero" data-acao="filtrar" data-status="quero-ler"><span class="numero-icone">📚</span><strong>${n('quero-ler')}</strong><span>Quero ler</span></button>
                <button class="cartao numero" data-acao="filtrar" data-status="favoritos"><span class="numero-icone">💕</span><strong>${favs}</strong><span>Favoritos</span></button>
            </div>
        </div>`;

    const sugestao = escolherSugestao();
    const todosTrechos = livros.flatMap(l => (l.citacoes || []).map(c => ({ c, l })));
    const trecho = todosTrechos.length ? todosTrechos[hashTexto(hojeISO()) % todosTrechos.length] : null;
    if (sugestao || trecho) {
        html += '<div class="bloco duo">';
        if (sugestao) {
            html += `
                <div class="cartao sugestao">
                    <div class="livro" data-id="${sugestao.id}" style="width:72px;flex-shrink:0">${capaHtml(sugestao)}</div>
                    <div class="sugestao-info">
                        <small>Que tal ler a seguir?</small>
                        <h3>${esc(sugestao.titulo)}</h3>
                        <p>${esc(sugestao.autor)}</p>
                        <div class="sugestao-acoes">
                            <button type="button" class="botao primario pequeno" data-acao="comecar" data-id="${sugestao.id}">📖 Começar</button>
                            <button type="button" class="botao fantasma pequeno" data-acao="sortear">🎲 Outro</button>
                        </div>
                    </div>
                </div>`;
        }
        if (trecho) {
            html += `<div class="cartao trecho"><blockquote>${esc(trecho.c)}</blockquote><cite>— ${esc(trecho.l.titulo)}, ${esc(trecho.l.autor)}</cite></div>`;
        }
        html += '</div>';
    }

    const recentes = [...livros].sort((a, b) => String(b.dataAdicao || '').localeCompare(String(a.dataAdicao || ''))).slice(0, 12);
    html += `<div class="bloco"><div class="bloco-cabeca"><h2>Adicionados <em>recentemente</em></h2><a class="link" href="#estante">Ver estante →</a></div><div class="fileira">${recentes.map(l => cardLivro(l)).join('')}</div></div>`;

    const favoritos = livros.filter(l => l.favorito);
    if (favoritos.length) {
        html += `<div class="bloco"><div class="bloco-cabeca"><h2>Seus <em>favoritos</em> 💕</h2>${favoritos.length > 6 ? '<button class="link" data-acao="filtrar" data-status="favoritos">Ver todos →</button>' : ''}</div><div class="fileira">${favoritos.slice(0, 12).map(l => cardLivro(l, { mostrarStatus: false })).join('')}</div></div>`;
    }

    el.innerHTML = html;
}

// ══════════════════════════════════════
// ESTANTE (com busca e filtros)
// ══════════════════════════════════════

const ORDENS = {
    recentes: { nome: 'Adicionados recentemente', fn: (a, b) => String(b.dataAdicao || '').localeCompare(String(a.dataAdicao || '')) },
    'lidos-recentes': { nome: 'Lidos recentemente', fn: (a, b) => String(b.dataLeitura || '').localeCompare(String(a.dataLeitura || '')) },
    titulo: { nome: 'Título (A–Z)', fn: (a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR', { sensitivity: 'base' }) },
    autor: { nome: 'Autor (A–Z)', fn: (a, b) => a.autor.localeCompare(b.autor, 'pt-BR', { sensitivity: 'base' }) || a.titulo.localeCompare(b.titulo, 'pt-BR') },
    nota: { nome: 'Maior nota', fn: (a, b) => (b.nota || 0) - (a.nota || 0) },
    paginas: { nome: 'Mais páginas', fn: (a, b) => (b.paginas || 0) - (a.paginas || 0) }
};

function generosEmUso() {
    const mapa = new Map();
    estado.livros.forEach(l => {
        if (!l.genero) return;
        const k = normalizar(l.genero);
        if (!mapa.has(k)) mapa.set(k, l.genero);
    });
    return [...mapa.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

function filtrarLivros() {
    const { status, genero, ordem, busca } = estado.filtro;
    let lista = estado.livros;
    if (busca) {
        const termos = normalizar(busca).split(/\s+/).filter(Boolean);
        lista = lista.filter(l => {
            const alvo = normalizar([l.titulo, l.autor, l.genero, l.editora, l.isbn].filter(Boolean).join(' '));
            return termos.every(t => alvo.includes(t));
        });
    }
    if (status === 'favoritos') lista = lista.filter(l => l.favorito);
    else if (status !== 'todos') lista = lista.filter(l => l.status === status);
    if (genero !== 'todos') lista = lista.filter(l => normalizar(l.genero) === normalizar(genero));
    return [...lista].sort(ORDENS[ordem]?.fn || ORDENS.recentes.fn);
}

function renderEstante() {
    const el = $('#secao-estante');
    const f = estado.filtro;
    const todos = estado.livros;

    if (!todos.length) {
        el.innerHTML = vazioHtml('🪴', 'Estante vazia por enquanto', 'Cada livro que você adicionar aparece aqui, com capa e tudo.', botaoAdicionar);
        return;
    }

    const contar = (s) => s === 'todos' ? todos.length : s === 'favoritos' ? todos.filter(l => l.favorito).length : todos.filter(l => l.status === s).length;
    const chips = [['todos', 'Todos'], ['lendo', '📖 Lendo'], ['quero-ler', '📚 Quero ler'], ['lido', '❤️ Lidos'], ['favoritos', '💕 Favoritos']]
        .map(([v, nome]) => `<button type="button" class="chip ${f.status === v ? 'ativo' : ''}" data-chip-status="${v}" aria-pressed="${f.status === v}">${nome} <span class="contador">${contar(v)}</span></button>`).join('');

    const generos = generosEmUso();
    if (f.genero !== 'todos' && !generos.some(g => normalizar(g) === normalizar(f.genero))) f.genero = 'todos';
    const selGenero = `<select class="seletor" id="filtro-genero" aria-label="Filtrar por gênero"><option value="todos">Todos os gêneros</option>${generos.map(g => `<option value="${esc(g)}" ${normalizar(g) === normalizar(f.genero) ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>`;
    const selOrdem = `<select class="seletor" id="filtro-ordem" aria-label="Ordenar">${Object.entries(ORDENS).map(([k, o]) => `<option value="${k}" ${f.ordem === k ? 'selected' : ''}>${o.nome}</option>`).join('')}</select>`;

    const lista = filtrarLivros();
    let conteudo;
    if (!lista.length) {
        conteudo = f.busca
            ? vazioHtml('🔍', 'Nada encontrado', `Nenhum livro com “${esc(f.busca)}”. Que tal adicionar?`, '<button type="button" class="botao secundario" data-acao="limpar-busca">Limpar busca</button>')
            : vazioHtml('💭', 'Nenhum livro aqui', 'Tente outro filtro ou adicione um livro novo.');
    } else if (estado.visao === 'prateleira') {
        const nomes = { todos: 'Minha estante', lendo: 'Lendo agora', 'quero-ler': 'Quero ler', lido: 'Já lidos', favoritos: 'Favoritos' };
        conteudo = prateleiraHtml(lista, { titulo: f.genero !== 'todos' ? f.genero : nomes[f.status] || 'Minha estante' });
    } else if (estado.visao === 'lista') {
        conteudo = `<div class="lista-livros">${lista.map(linhaLivro).join('')}</div>`;
    } else {
        conteudo = `<div class="grade-livros">${lista.map(l => cardLivro(l, { mostrarStatus: f.status === 'todos' || f.status === 'favoritos' })).join('')}</div>`;
    }

    el.innerHTML = `
        <div class="ferramentas">
            ${f.busca ? `<div class="ferramentas-linha"><span class="contagem">🔍 Resultados para “${esc(f.busca)}”</span><button class="link" data-acao="limpar-busca">Limpar</button></div>` : ''}
            <div class="chips" role="group" aria-label="Filtrar por status">${chips}</div>
            <div class="ferramentas-linha">
                ${generos.length ? selGenero : ''}
                ${selOrdem}
                <span class="espaco"></span>
                <span class="contagem">${plural(lista.length, 'livro', 'livros')}</span>
                <div class="alternar-visao" role="group" aria-label="Modo de exibição">
                    <button type="button" data-visao="prateleira" class="${estado.visao === 'prateleira' ? 'ativo' : ''}" aria-label="Prateleiras" aria-pressed="${estado.visao === 'prateleira'}">${icones.prateleira}</button>
                    <button type="button" data-visao="grade" class="${estado.visao === 'grade' ? 'ativo' : ''}" aria-label="Capas" aria-pressed="${estado.visao === 'grade'}">${icones.grade}</button>
                    <button type="button" data-visao="lista" class="${estado.visao === 'lista' ? 'ativo' : ''}" aria-label="Lista" aria-pressed="${estado.visao === 'lista'}">${icones.lista}</button>
                </div>
            </div>
        </div>
        ${conteudo}`;

    $$('[data-chip-status]', el).forEach(b => b.addEventListener('click', () => { f.status = b.dataset.chipStatus; renderEstante(); }));
    $$('[data-visao]', el).forEach(b => b.addEventListener('click', () => { estado.visao = b.dataset.visao; gravarLocal('fofura-visao', estado.visao); renderEstante(); }));
    $('#filtro-genero', el)?.addEventListener('change', (e) => { f.genero = e.target.value; renderEstante(); });
    $('#filtro-ordem', el).addEventListener('change', (e) => { f.ordem = e.target.value; renderEstante(); });
    if (estado.visao === 'prateleira') ligarPrateleira(el);
}

// Busca global
function iniciarBusca() {
    const campo = $('#busca-global');
    const aplicar = atrasar(() => {
        estado.filtro.busca = campo.value.trim();
        if (estado.filtro.busca && estado.secao !== 'estante') { estado.filtro.status = 'todos'; irPara('estante'); }
        else if (estado.secao === 'estante') renderEstante();
    }, 160);
    campo.addEventListener('input', aplicar);
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); campo.blur(); } });
    campo.addEventListener('blur', () => { if (!campo.value.trim()) $('.topo').classList.remove('buscando'); });
    document.addEventListener('keydown', (e) => {
        if (e.key === '/' && !pilhaModais.length && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
            e.preventDefault();
            abrirBuscaCelular();
        }
    });
}

function abrirBuscaCelular() {
    $('.topo').classList.add('buscando');
    $('#busca-global').focus();
}

function limparBusca() {
    $('#busca-global').value = '';
    estado.filtro.busca = '';
    $('.topo').classList.remove('buscando');
    renderEstante();
}

// ══════════════════════════════════════
// AUTORES
// ══════════════════════════════════════

function agruparAutores() {
    const mapa = new Map();
    estado.livros.forEach(l => {
        const k = normalizar(l.autor);
        if (!mapa.has(k)) mapa.set(k, { nome: l.autor, livros: [] });
        mapa.get(k).livros.push(l);
    });
    return [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }));
}

function renderAutores() {
    const el = $('#secao-autores');
    const autores = agruparAutores();

    if (estado.autor) {
        const a = autores.find(x => normalizar(x.nome) === normalizar(estado.autor));
        if (!a) { el.innerHTML = vazioHtml('✍️', 'Autor não encontrado', 'Talvez os livros dele tenham sido removidos.', '<a class="botao secundario" href="#autores">Ver autores</a>'); return; }
        const lidos = a.livros.filter(l => l.status === 'lido').length;
        const notas = a.livros.filter(l => l.nota);
        const media = notas.length ? (notas.reduce((s, l) => s + l.nota, 0) / notas.length) : 0;
        el.innerHTML = `
            <a class="link" href="#autores" style="margin-bottom:14px">${icones.voltar} Todos os autores</a>
            <div class="cabeca-autor">
                <div class="avatar" style="background:${corAvatar(a.nome)}">${esc(iniciais(a.nome))}</div>
                <div>
                    <h2>${esc(a.nome)}</h2>
                    <p>${plural(a.livros.length, 'livro', 'livros')} · ${plural(lidos, 'lido', 'lidos')}${media ? ` · média ${media.toFixed(1).replace('.', ',')} ⭐` : ''}</p>
                </div>
            </div>
            <div class="grade-livros">${a.livros.sort(ORDENS.titulo.fn).map(l => cardLivro(l)).join('')}</div>`;
        return;
    }

    if (!autores.length) {
        el.innerHTML = vazioHtml('✍️', 'Nenhum autor ainda', 'Os autores aparecem aqui conforme você adiciona livros.', botaoAdicionar);
        return;
    }

    el.innerHTML = `<div class="grade-autores">${autores.map(a => {
        const lidos = a.livros.filter(l => l.status === 'lido').length;
        return `
            <a class="cartao card-autor" href="#autores/${encodeURIComponent(a.nome)}">
                <div class="avatar" style="background:${corAvatar(a.nome)}">${esc(iniciais(a.nome))}</div>
                <div class="card-autor-info">
                    <h3>${esc(a.nome)}</h3>
                    <p>${plural(a.livros.length, 'livro', 'livros')} · ${plural(lidos, 'lido', 'lidos')}</p>
                </div>
                <div class="pilha-capas" aria-hidden="true">${a.livros.slice(0, 3).map(l => capaHtml(l)).join('')}</div>
            </a>`;
    }).join('')}</div>`;
}

// ══════════════════════════════════════
// ESTATÍSTICAS
// ══════════════════════════════════════

function barrasH(itens, total) {
    if (!itens.length) return '<p class="vazio-mini">Ainda sem dados por aqui.</p>';
    const max = Math.max(...itens.map(i => i[1]));
    return `<div class="barras-h">${itens.map(([rotulo, qtd]) => `
        <div class="barra-h" title="${esc(rotulo)}: ${qtd}${total ? ` (${Math.round(qtd / total * 100)}%)` : ''}">
            <span class="rotulo">${esc(rotulo)}</span>
            <span class="trilho"><div style="width:${qtd ? Math.max(3, qtd / max * 100) : 0}%"></div></span>
            <span class="qtd">${qtd}</span>
        </div>`).join('')}</div>`;
}

function renderEstatisticas() {
    const el = $('#secao-estatisticas');
    const livros = estado.livros;
    if (!livros.length) {
        el.innerHTML = vazioHtml('📊', 'As estatísticas nascem com os livros', 'Assim que você marcar livros como lidos, os gráficos aparecem aqui.', botaoAdicionar);
        return;
    }

    const lidos = livros.filter(l => l.status === 'lido');
    const anoAtual = new Date().getFullYear();
    const anos = [...new Set([anoAtual, ...lidos.map(l => anoDe(l.dataLeitura)).filter(Boolean)])].sort((a, b) => b - a);
    if (!anos.includes(estado.anoStats)) estado.anoStats = anoAtual;
    const ano = estado.anoStats;
    const lidosAno = lidos.filter(l => anoDe(l.dataLeitura) === ano);

    // Livros por mês
    const porMes = Array(12).fill(0);
    lidosAno.forEach(l => { porMes[paraData(l.dataLeitura).getMonth()]++; });
    const maxMes = Math.max(1, ...porMes);
    const nomesMes = Array.from({ length: 12 }, (_, i) => new Date(2024, i, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''));
    const mesAtual = ano === anoAtual ? new Date().getMonth() : -1;
    const colunas = porMes.map((q, i) => `
        <div class="coluna ${q ? '' : 'zero'} ${i === mesAtual ? 'destaque' : ''}" tabindex="0" title="${nomesMes[i]}: ${plural(q, 'livro', 'livros')}" aria-label="${nomesMes[i]}: ${plural(q, 'livro', 'livros')}">
            <span class="valor-barra">${q}</span>
            <div class="barra" style="height:${q ? Math.max(6, q / maxMes * 100) : 2}%"></div>
        </div>`).join('');

    const paginasAno = lidosAno.reduce((s, l) => s + (l.paginas || 0), 0);
    const notasAno = lidosAno.filter(l => l.nota);
    const mediaAno = notasAno.length ? notasAno.reduce((s, l) => s + l.nota, 0) / notasAno.length : null;

    // Gêneros (estante toda)
    const contGen = new Map();
    livros.forEach(l => { if (l.genero) { const k = normalizar(l.genero); const v = contGen.get(k) || [l.genero, 0]; v[1]++; contGen.set(k, v); } });
    const generos = [...contGen.values()].sort((a, b) => b[1] - a[1]);
    const topGeneros = generos.slice(0, 7);
    if (generos.length > 7) topGeneros.push(['Outros', generos.slice(7).reduce((s, g) => s + g[1], 0)]);

    // Autores mais lidos
    const contAut = new Map();
    lidos.forEach(l => { const k = normalizar(l.autor); const v = contAut.get(k) || [l.autor, 0]; v[1]++; contAut.set(k, v); });
    const topAutores = [...contAut.values()].sort((a, b) => b[1] - a[1]).slice(0, 6);

    // Notas
    const comNota = livros.filter(l => l.nota);
    const distNotas = [5, 4, 3, 2, 1].map(n => [`${'★'.repeat(n)}`, comNota.filter(l => Math.ceil(l.nota) === n).length]);

    // Destaques
    const maior = [...lidos].filter(l => l.paginas).sort((a, b) => b.paginas - a.paginas)[0];
    const rapidos = lidos.map(l => ({ l, d: diasEntre(l.dataInicio, l.dataLeitura) })).filter(x => x.d !== null && x.d >= 0).sort((a, b) => a.d - b.d);
    const melhor = [...lidos].filter(l => l.nota).sort((a, b) => b.nota - a.nota || String(b.dataLeitura).localeCompare(String(a.dataLeitura)))[0];
    const paginasVida = lidos.reduce((s, l) => s + (l.paginas || 0), 0);

    const seletorAno = anos.length > 1
        ? `<div class="chips" role="group" aria-label="Ano">${anos.map(a => `<button type="button" class="chip ${a === ano ? 'ativo' : ''}" data-ano="${a}">${a}</button>`).join('')}</div>`
        : '';

    el.innerHTML = `
        ${seletorAno}
        <div class="grade-stats" style="margin-top:${anos.length > 1 ? 14 : 0}px">
            <div class="largo">${ano === anoAtual ? metaHtml(ano) : ''}</div>

            <div class="cartao painel largo">
                <h3>Livros lidos por mês</h3>
                <p class="sub">${plural(lidosAno.length, 'livro terminado', 'livros terminados')} em ${ano}</p>
                <div class="colunas" role="list">${colunas}</div>
                <div class="rotulos-meses" aria-hidden="true">${nomesMes.map(m => `<span>${m}</span>`).join('')}</div>
            </div>

            <div class="cartao painel largo">
                <h3>${ano} em números</h3>
                <p class="sub">Só os livros terminados no ano</p>
                <div class="destaques">
                    <div class="destaque-item"><small>Livros</small><strong>${lidosAno.length}</strong></div>
                    <div class="destaque-item"><small>Páginas</small><strong>${paginasAno.toLocaleString('pt-BR')}</strong></div>
                    <div class="destaque-item"><small>Média de notas</small><strong>${mediaAno ? mediaAno.toFixed(1).replace('.', ',') + ' ⭐' : '—'}</strong></div>
                    <div class="destaque-item"><small>Págs. por livro</small><strong>${lidosAno.filter(l => l.paginas).length ? Math.round(paginasAno / lidosAno.filter(l => l.paginas).length) : '—'}</strong></div>
                </div>
            </div>

            <div class="cartao painel">
                <h3>Gêneros da estante</h3>
                <p class="sub">${plural(livros.length, 'livro', 'livros')} no total</p>
                ${barrasH(topGeneros, livros.length)}
            </div>

            <div class="cartao painel">
                <h3>Autores mais lidos</h3>
                <p class="sub">Contando livros terminados</p>
                ${barrasH(topAutores)}
            </div>

            <div class="cartao painel">
                <h3>Suas notas</h3>
                <p class="sub">${plural(comNota.length, 'livro avaliado', 'livros avaliados')}</p>
                ${comNota.length ? barrasH(distNotas) : '<p class="vazio-mini">Dê estrelinhas aos livros para ver aqui.</p>'}
            </div>

            <div class="cartao painel">
                <h3>Recordes 🏆</h3>
                <p class="sub">De todos os tempos</p>
                <div class="destaques" style="grid-template-columns:1fr 1fr">
                    <div class="destaque-item"><small>Livros lidos</small><strong>${lidos.length}</strong></div>
                    <div class="destaque-item"><small>Páginas lidas</small><strong>${paginasVida.toLocaleString('pt-BR')}</strong></div>
                    <div class="destaque-item"><small>Maior livro</small><strong>${maior ? `${esc(maior.titulo)} <span style="font-size:.8rem;color:var(--texto-2)">(${maior.paginas} p.)</span>` : '—'}</strong></div>
                    <div class="destaque-item"><small>Leitura mais rápida</small><strong>${rapidos[0] ? `${esc(rapidos[0].l.titulo)} <span style="font-size:.8rem;color:var(--texto-2)">(${rapidos[0].d === 0 ? 'num dia!' : plural(rapidos[0].d, 'dia', 'dias')})</span>` : '—'}</strong></div>
                    ${melhor ? `<div class="destaque-item" style="grid-column:1/-1"><small>Mais amado</small><strong>${esc(melhor.titulo)} ${estrelasHtml(melhor.nota)}</strong></div>` : ''}
                </div>
            </div>
            ${(() => {
                const sessoes = livros.flatMap(l => (l.sessoes || []).map(x => ({ ...x, l })));
                if (!sessoes.length) return '';
                const doAno = sessoes.filter(x => anoDe(x.data) === ano);
                const minAno = doAno.reduce((t, x) => t + x.minutos, 0);
                const minTotal = sessoes.reduce((t, x) => t + x.minutos, 0);
                const maiorSessao = [...sessoes].sort((a, b) => b.minutos - a.minutos)[0];
                return `
                    <div class="cartao painel">
                        <h3>Tempo lendo ⏱️</h3>
                        <p class="sub">Das sessões de leitura cronometradas</p>
                        <div class="destaques" style="grid-template-columns:1fr 1fr">
                            <div class="destaque-item"><small>Em ${ano}</small><strong>${formatarMinutos(minAno)}</strong></div>
                            <div class="destaque-item"><small>Sessões em ${ano}</small><strong>${doAno.length}</strong></div>
                            <div class="destaque-item"><small>Desde sempre</small><strong>${formatarMinutos(minTotal)}</strong></div>
                            <div class="destaque-item"><small>Maior sessão</small><strong>${formatarMinutos(maiorSessao.minutos)} <span style="font-size:.8rem;color:var(--texto-2)">(${esc(maiorSessao.l.titulo)})</span></strong></div>
                        </div>
                    </div>`;
            })()}
        </div>`;

    $$('[data-ano]', el).forEach(b => b.addEventListener('click', () => { estado.anoStats = Number(b.dataset.ano); renderEstatisticas(); }));
}

// ══════════════════════════════════════
// AJUSTES
// ══════════════════════════════════════

let eventoInstalar = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); eventoInstalar = e; if (estado.secao === 'ajustes') renderAjustes(); });

function renderAjustes() {
    const el = $('#secao-ajustes');
    const c = estado.config;
    const tema = lerLocal('fofura-tema', 'auto');
    const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);

    el.innerHTML = `
        <div class="ajustes">
            <form class="cartao painel" id="form-config">
                <h3>Personalizar 💗</h3>
                <p class="sub">Isso aparece no celular e no computador.</p>
                <div class="grade-campos">
                    <div class="campo">
                        <label for="cfg-nome">Como quer ser chamada?</label>
                        <input type="text" id="cfg-nome" maxlength="40" value="${esc(c.nome)}" placeholder="Ex.: Amor, Lu…">
                    </div>
                    <div class="campo">
                        <label for="cfg-meta">Meta de livros por ano</label>
                        <input type="number" id="cfg-meta" min="0" max="1000" inputmode="numeric" value="${esc(c.metaAnual || '')}" placeholder="12">
                    </div>
                    <div class="campo campo-largo">
                        <label for="cfg-recadinho">Recadinho da página inicial 💌</label>
                        <textarea id="cfg-recadinho" maxlength="2000" rows="3" placeholder="Um bilhetinho que aparece no topo do Início…">${esc(c.recadinho)}</textarea>
                    </div>
                </div>
                <div class="ajustes-acoes"><button class="botao primario" type="submit">Salvar</button></div>
            </form>

            <div class="cartao painel">
                <h3>Aparência</h3>
                <p class="sub">O modo noturno é ótimo para ler antes de dormir 🌙</p>
                <div class="opcoes-tema" role="radiogroup" aria-label="Tema">
                    ${[['auto', '✨', 'Automático'], ['claro', '☀️', 'Claro'], ['escuro', '🌙', 'Noturno']].map(([v, e, n]) =>
                        `<button type="button" class="opcao-tema ${tema === v ? 'ativo' : ''}" data-opcao-tema="${v}" role="radio" aria-checked="${tema === v}"><span>${e}</span>${n}</button>`).join('')}
                </div>
            </div>

            <div class="cartao painel">
                <h3>Instalar como aplicativo 📱</h3>
                ${instalado ? '<p class="sub" style="margin:0">Você já está usando como app. Que chique! ✨</p>' : `
                    <p class="sub">Fica com ícone na tela inicial e abre em tela cheia.</p>
                    ${eventoInstalar ? '<button class="botao primario" type="button" id="btn-instalar">Instalar agora</button>' : ios ? `
                        <ol class="instalar-passos">
                            <li>Abra este site no <strong>Safari</strong></li>
                            <li>Toque em <strong>Compartilhar</strong> (quadrado com setinha ↑)</li>
                            <li>Escolha <strong>Adicionar à Tela de Início</strong></li>
                        </ol>` : `
                        <ol class="instalar-passos">
                            <li><strong>Android (Chrome):</strong> menu ⋮ → <strong>Adicionar à tela inicial</strong> / <strong>Instalar app</strong></li>
                            <li><strong>iPhone (Safari):</strong> Compartilhar ↑ → <strong>Adicionar à Tela de Início</strong></li>
                            <li><strong>Computador (Chrome/Edge):</strong> ícone de instalar na barra de endereço</li>
                        </ol>`}`}
            </div>

            <div class="cartao painel">
                <h3>Cópia de segurança 📦</h3>
                <p class="sub">Seus livros ficam salvos na nuvem${estado.armazenamento === 'nuvem' ? ' ☁️' : ''}. Se quiser, baixe uma cópia de vez em quando — dá para importar de volta quando quiser (livros repetidos são ignorados).</p>
                <div class="ajustes-acoes">
                    <button class="botao secundario" type="button" id="btn-exportar">⬇️ Baixar backup</button>
                    <label class="botao fantasma" for="arquivo-importar">⬆️ Importar backup</label>
                    <input type="file" id="arquivo-importar" accept=".json,application/json" class="visualmente-oculto">
                </div>
            </div>

            <p class="rodape-ajustes">Biblioteca da Fofura 💗 — cada livro guarda uma história.<br>${plural(estado.livros.length, 'livro guardado', 'livros guardados')} com carinho.</p>
        </div>`;

    $('#form-config', el).addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = e.submitter || $('#form-config button[type=submit]');
        btn.disabled = true;
        try {
            const r = await api('PUT', '/config', {
                nome: $('#cfg-nome').value,
                metaAnual: $('#cfg-meta').value || 0,
                recadinho: $('#cfg-recadinho').value
            });
            estado.config = r.config;
            mostrarToast(r.mensagem);
            renderNavMeta();
        } catch (err) { erroToast(err); }
        btn.disabled = false;
    });

    $$('[data-opcao-tema]', el).forEach(b => b.addEventListener('click', () => { gravarLocal('fofura-tema', b.dataset.opcaoTema); aplicarTema(); renderAjustes(); }));
    $('#btn-instalar', el)?.addEventListener('click', async () => { eventoInstalar.prompt(); await eventoInstalar.userChoice; eventoInstalar = null; renderAjustes(); });
    $('#btn-exportar', el).addEventListener('click', exportarBackup);
    $('#arquivo-importar', el).addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importarBackup(f); });
}

function aplicarTema() {
    const t = lerLocal('fofura-tema', 'auto');
    const escuro = t === 'escuro' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.tema = escuro ? 'escuro' : 'claro';
    $$('meta[name="theme-color"]').forEach(m => m.setAttribute('content', escuro ? '#1a1115' : '#fff7f9'));
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', aplicarTema);

async function blobParaDataUrl(blob) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
}

async function exportarBackup() {
    const btn = $('#btn-exportar');
    btn.disabled = true;
    btn.textContent = 'Preparando…';
    try {
        const livros = await api('GET', '/livros');
        const saida = [];
        for (const l of livros) {
            const copia = { ...l };
            if (String(l.capa || '').startsWith('/api/capas/')) {
                try {
                    const r = await fetch(l.capa);
                    if (r.ok) copia.capaArquivo = await blobParaDataUrl(await r.blob());
                } catch { /* segue sem a foto */ }
            }
            for (const [tipo, url] of Object.entries(l.fotos || {})) {
                try {
                    const r = await fetch(url);
                    if (r.ok) (copia.fotosArquivo = copia.fotosArquivo || {})[tipo] = await blobParaDataUrl(await r.blob());
                } catch { /* segue sem a foto */ }
            }
            delete copia.fotos;
            saida.push(copia);
        }
        const dados = { app: 'biblioteca-da-fofura', versao: 2, exportadoEm: new Date().toISOString(), config: estado.config, livros: saida };
        const url = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `biblioteca-da-fofura-${hojeISO()}.json`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        mostrarToast(`📦 Backup com ${plural(livros.length, 'livro', 'livros')} baixado`);
    } catch (err) { erroToast(err); }
    btn.disabled = false;
    btn.textContent = '⬇️ Baixar backup';
}

async function importarBackup(arquivo) {
    let dados;
    try { dados = JSON.parse(await arquivo.text()); } catch { mostrarToast('Esse arquivo não parece um backup 🤔', { tipo: 'erro' }); return; }
    const livros = Array.isArray(dados) ? dados : dados?.livros;
    if (!Array.isArray(livros)) { mostrarToast('Não encontrei livros nesse arquivo 🤔', { tipo: 'erro' }); return; }
    if (!await confirmar(`Importar ${plural(livros.length, 'livro', 'livros')}? Os que você já tem serão ignorados.`, { textoSim: 'Importar', icone: '📦' })) return;

    mostrarToast('Importando… não feche a página 💭', { duracao: 2500 });
    try {
        let importados = 0;
        const mapa = {};
        for (let i = 0; i < livros.length; i += 150) {
            const lote = livros.slice(i, i + 150).map(({ capaArquivo, fotosArquivo, fotos, ...resto }) => resto);
            const r = await api('POST', '/importar', { livros: lote });
            importados += r.importados;
            Object.assign(mapa, r.mapa);
        }
        for (const l of livros) {
            if (l.capaArquivo && mapa[l.id]) {
                try { await api('PUT', `/capas/${mapa[l.id]}`, { capaArquivo: l.capaArquivo }); } catch { /* segue */ }
            }
            if (l.fotosArquivo && mapa[l.id]) {
                for (const [tipo, imagem] of Object.entries(l.fotosArquivo)) {
                    try { await api('PUT', `/fotos/${mapa[l.id]}/${tipo}`, { imagem }); } catch { /* segue */ }
                }
            }
        }
        if (dados.config && !estado.config.nome && !estado.config.recadinho) {
            try { estado.config = (await api('PUT', '/config', dados.config)).config; } catch { /* ok */ }
        }
        await carregarDados();
        mostrarToast(`📦 ${plural(importados, 'livro importado', 'livros importados')}!`);
        if (importados) celebrar();
    } catch (err) { erroToast(err); }
}

// ══════════════════════════════════════
// DETALHE DO LIVRO
// ══════════════════════════════════════

let detalheId = null;

function abrirDetalhe(id) {
    const l = estado.livros.find(x => x.id === id);
    if (!l) return;
    detalheId = id;
    renderDetalhe(l);
    if (!pilhaModais.includes('modal-detalhe')) abrirModal('modal-detalhe');
    $('#conteudo-detalhe .detalhe-rolagem').scrollTop = 0;
}

function renderDetalhe(l) {
    const caixa = $('#conteudo-detalhe');
    const rolagem = caixa.querySelector('.detalhe-rolagem')?.scrollTop || 0;
    const pct = progressoDe(l);
    const dias = l.status === 'lido' ? diasEntre(l.dataInicio, l.dataLeitura) : null;

    const ficha = [
        ['Gênero', l.genero],
        ['Páginas', l.paginas],
        ['Editora', l.editora],
        ['Ano', l.ano],
        ['ISBN', l.isbn],
        ['Comecei', l.dataInicio && formatarData(l.dataInicio)],
        ['Terminei', l.status === 'lido' && l.dataLeitura && formatarData(l.dataLeitura)],
        ['Li em', dias !== null && dias >= 0 && (dias === 0 ? '1 dia' : plural(dias, 'dia', 'dias'))],
        ['Na estante desde', l.dataAdicao && new Date(l.dataAdicao).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' })]
    ].filter(([, v]) => v);

    caixa.innerHTML = `
        <div class="detalhe-rolagem">
            <button class="botao-icone detalhe-fechar" type="button" data-fechar aria-label="Fechar">${icones.fechar}</button>
            <div class="detalhe-heroi">
                ${l.capa ? `<div class="detalhe-heroi-fundo" style="background-image:url('${esc(l.capa.replace(/'/g, '%27'))}')"></div>` : ''}
                <div class="detalhe-livro3d">${livro3dHtml(l, { altura: 216 })}<small class="dica-girar">Arraste para girar ↻</small></div>
                <div>
                    <h2>${esc(l.titulo)}</h2>
                    <a class="autor-link" href="#autores/${encodeURIComponent(l.autor)}" data-ir-autor>${esc(l.autor)}</a>
                    <div class="detalhe-nota" style="margin-top:10px">
                        <div class="estrelas editavel" id="detalhe-estrelas" role="slider" tabindex="0" aria-label="Sua nota" aria-valuemin="0" aria-valuemax="5"></div>
                        <span class="nota-legenda" id="detalhe-nota-legenda"></span>
                    </div>
                </div>
            </div>

            <div class="detalhe-corpo">
                <div>
                    <div class="segmentado" role="radiogroup" aria-label="Status">
                        ${Object.entries(STATUS).map(([v, s]) => `<label><input type="radio" name="detalhe-status" value="${v}" ${l.status === v ? 'checked' : ''}><span>${s.emoji} ${s.nome}</span></label>`).join('')}
                    </div>
                    ${l.status !== 'lido' || sessaoAtual()?.id === l.id ? `<button class="botao primario botao-sessao" type="button" id="btn-det-sessao">${sessaoAtual()?.id === l.id ? '⏱️ Ver sessão em andamento' : '▶ Iniciar sessão de leitura'}</button>` : ''}
                </div>

                <div>
                    <h4>Fotos do livro 📸</h4>
                    ${slotsFotosHtml(l)}
                </div>

                ${l.status === 'lendo' ? `
                    <div>
                        <h4>Progresso</h4>
                        <div class="barra-progresso"><div style="width:${pct}%"></div></div>
                        <div class="progresso-legenda"><span>${l.paginas ? `${l.paginaAtual || 0} de ${l.paginas} páginas` : l.paginaAtual ? `Página ${l.paginaAtual}` : 'Ainda no começo'}</span><span>${l.paginas ? pct + '%' : ''}</span></div>
                        <button class="botao secundario pequeno" type="button" data-acao="progresso" data-id="${l.id}" style="margin-top:10px">📖 Atualizar página</button>
                    </div>` : ''}

                ${ficha.length ? `<div><h4>Ficha</h4><div class="ficha">${ficha.map(([k, v]) => `<div><small>${k}</small><span>${esc(v)}</span></div>`).join('')}</div></div>` : ''}

                ${l.sinopse ? `<div><h4>Sinopse</h4><p class="texto-longo ${l.sinopse.length > 320 ? 'recolhido' : ''}" id="detalhe-sinopse">${esc(l.sinopse)}</p>${l.sinopse.length > 320 ? '<button class="link ver-mais" type="button" id="btn-ver-mais">Ler mais</button>' : ''}</div>` : ''}

                ${l.observacoes ? `<div><h4>Minhas impressões</h4><p class="texto-longo">${esc(l.observacoes)}</p></div>` : ''}

                ${resumoSessoesHtml(l)}

                <div>
                    <h4>Trechos favoritos ✍️</h4>
                    <div class="lista-trechos">
                        ${(l.citacoes || []).map((c, i) => `<div class="item-trecho">${esc(c)}<button class="botao-icone" type="button" data-remover-trecho="${i}" aria-label="Remover trecho">${icones.fechar}</button></div>`).join('') || '<p class="vazio-mini" style="padding:0">Guarde aqui as frases que marcaram você.</p>'}
                    </div>
                    <form class="novo-trecho" id="form-trecho">
                        <textarea id="campo-trecho" rows="1" maxlength="1500" placeholder="Adicionar um trecho…" aria-label="Novo trecho"></textarea>
                        <button class="botao secundario" type="submit">Guardar</button>
                    </form>
                </div>

                <div class="detalhe-acoes">
                    <button class="botao secundario" type="button" id="btn-det-favorito">${l.favorito ? '💔 Desfavoritar' : '❤️ Favoritar'}</button>
                    <button class="botao secundario" type="button" id="btn-det-editar">${icones.lapis} Editar</button>
                    <button class="botao contorno-perigo" type="button" id="btn-det-excluir">${icones.lixo} Excluir</button>
                </div>
            </div>
        </div>`;

    caixa.querySelector('.detalhe-rolagem').scrollTop = rolagem;

    const livro3d = ligarLivro3d($('.livro3d', caixa));
    $$('[data-slot]', caixa).forEach(b => b.addEventListener('click', () => {
        livro3d?.girar(b.dataset.slot);
        abrirOpcoesFoto(estado.livros.find(x => x.id === l.id) || l, b.dataset.slot);
    }));
    $('#btn-det-sessao', caixa)?.addEventListener('click', () => iniciarSessaoLeitura(l.id));

    ligarEstrelas($('#detalhe-estrelas'), l.nota || 0, async (v) => {
        $('#detalhe-nota-legenda').textContent = MENSAGENS_NOTA[Math.ceil(v)];
        try { const novo = await atualizarLivro(l.id, { nota: v || null }, { silencioso: true }); renderDetalhe(novo); } catch (e) { erroToast(e); }
    }, $('#detalhe-nota-legenda'));

    $$('input[name="detalhe-status"]', caixa).forEach(r => r.addEventListener('change', async () => {
        try { renderDetalhe(await atualizarLivro(l.id, { status: r.value })); } catch (e) { erroToast(e); }
    }));
    $('#btn-ver-mais', caixa)?.addEventListener('click', (e) => { $('#detalhe-sinopse').classList.remove('recolhido'); e.target.remove(); });
    $('[data-ir-autor]', caixa).addEventListener('click', async (e) => {
        e.preventDefault();
        await fecharTodosModais();
        location.hash = 'autores/' + encodeURIComponent(l.autor);
    });
    $('#btn-det-favorito', caixa).addEventListener('click', async () => {
        try { renderDetalhe(await atualizarLivro(l.id, { favorito: !l.favorito })); } catch (e) { erroToast(e); }
    });
    $('#btn-det-editar', caixa).addEventListener('click', () => abrirFormulario(l, { trocarDe: 'modal-detalhe' }));
    $('#btn-det-excluir', caixa).addEventListener('click', async () => {
        if (!await confirmar(`Remover “${l.titulo}” da sua biblioteca?`, { textoSim: 'Remover' })) return;
        try {
            const r = await api('DELETE', `/livros/${l.id}`);
            estado.livros = estado.livros.filter(x => x.id !== l.id);
            await fecharModal('modal-detalhe');
            mostrarToast(r.mensagem);
            renderizar();
        } catch (e) { erroToast(e); }
    });

    const formTrecho = $('#form-trecho', caixa);
    const campoTrecho = $('#campo-trecho', caixa);
    campoTrecho.addEventListener('input', () => { campoTrecho.style.height = 'auto'; campoTrecho.style.height = Math.min(campoTrecho.scrollHeight, 200) + 'px'; });
    formTrecho.addEventListener('submit', async (e) => {
        e.preventDefault();
        const t = campoTrecho.value.trim();
        if (!t) return;
        try { renderDetalhe(await atualizarLivro(l.id, { citacoes: [...(l.citacoes || []), t] }, { silencioso: true })); mostrarToast('Trecho guardado ✍️'); } catch (err) { erroToast(err); }
    });
    $$('[data-remover-trecho]', caixa).forEach(b => b.addEventListener('click', async () => {
        const i = Number(b.dataset.removerTrecho);
        const lista = (l.citacoes || []).filter((_, j) => j !== i);
        try { renderDetalhe(await atualizarLivro(l.id, { citacoes: lista }, { silencioso: true })); } catch (err) { erroToast(err); }
    }));
}

// ══════════════════════════════════════
// ESTRELAS EDITÁVEIS (meia estrela incluída)
// ══════════════════════════════════════

function ligarEstrelas(el, valor, aoMudar, legenda) {
    let atual = valor;
    el.innerHTML = estrelasHtml(0).replace(/^<span class="estrelas[^>]*>/, '').replace(/<\/span>$/, '');
    const desenhar = (v) => {
        $$('.estrela', el).forEach((e, i) => {
            e.classList.toggle('c100', v >= i + 1);
            e.classList.toggle('c50', v >= i + 0.5 && v < i + 1);
        });
        el.setAttribute('aria-valuenow', v);
        el.setAttribute('aria-valuetext', v ? `${String(v).replace('.', ',')} estrelas` : 'Sem nota');
        if (legenda) legenda.textContent = MENSAGENS_NOTA[Math.ceil(v)];
    };
    const valorDoPonto = (x) => {
        const estrelas = $$('.estrela', el);
        for (let i = 0; i < estrelas.length; i++) {
            const r = estrelas[i].getBoundingClientRect();
            if (x <= r.right + 3) return x < r.left + r.width / 2 ? i + 0.5 : i + 1;
        }
        return 5;
    };
    const definir = (v) => {
        if (v === atual) v = 0; // tocar de novo na mesma nota limpa
        atual = v;
        desenhar(v);
        aoMudar(v);
    };
    el.onclick = (e) => definir(valorDoPonto(e.clientX));
    el.onpointermove = (e) => { if (e.pointerType === 'mouse') desenhar(valorDoPonto(e.clientX)); };
    el.onpointerleave = () => desenhar(atual);
    el.onkeydown = (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); atual = Math.min(5, atual + 0.5); desenhar(atual); aoMudar(atual); }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); atual = Math.max(0, atual - 0.5); desenhar(atual); aoMudar(atual); }
    };
    desenhar(atual);
    return { valor: () => atual, definir: (v) => { atual = v; desenhar(v); } };
}

// ══════════════════════════════════════
// PROGRESSO DE LEITURA
// ══════════════════════════════════════

let progressoId = null;

function abrirProgresso(id) {
    const l = estado.livros.find(x => x.id === id);
    if (!l) return;
    progressoId = id;
    $('#progresso-livro-titulo').textContent = l.titulo;
    const campo = $('#campo-progresso');
    const slider = $('#slider-progresso');
    campo.value = l.paginaAtual || '';
    campo.max = l.paginas || '';
    slider.classList.toggle('oculto', !l.paginas);
    slider.max = l.paginas || 100;
    slider.value = l.paginaAtual || 0;
    atualizarDicaProgresso();
    abrirModal('modal-progresso');
    setTimeout(() => { if (matchMedia('(hover: hover)').matches) campo.select(); }, 80);
}

function atualizarDicaProgresso() {
    const l = estado.livros.find(x => x.id === progressoId);
    if (!l) return;
    const p = Number($('#campo-progresso').value) || 0;
    if (l.paginas) {
        const pct = Math.min(100, Math.round(p / l.paginas * 100));
        const faltam = Math.max(0, l.paginas - p);
        $('#progresso-dica').textContent = faltam === 0 ? 'Última página! 🥹' : `${pct}% · faltam ${plural(faltam, 'página', 'páginas')}`;
    } else {
        $('#progresso-dica').textContent = 'Dica: informe o total de páginas em “Editar” para ver a porcentagem.';
    }
}

function iniciarProgresso() {
    const campo = $('#campo-progresso');
    const slider = $('#slider-progresso');
    campo.addEventListener('input', () => { slider.value = campo.value || 0; atualizarDicaProgresso(); });
    slider.addEventListener('input', () => { campo.value = slider.value; atualizarDicaProgresso(); });
    $$('[data-passo]').forEach(b => b.addEventListener('click', () => {
        const l = estado.livros.find(x => x.id === progressoId);
        let v = (Number(campo.value) || 0) + Number(b.dataset.passo);
        v = Math.max(0, l?.paginas ? Math.min(l.paginas, v) : v);
        campo.value = v; slider.value = v; atualizarDicaProgresso();
    }));
    $('#form-progresso').addEventListener('submit', async (e) => {
        e.preventDefault();
        const l = estado.livros.find(x => x.id === progressoId);
        let v = Number(campo.value) || 0;
        if (l?.paginas) v = Math.min(v, l.paginas);
        try {
            const terminou = l?.paginas && v >= l.paginas;
            await fecharModal('modal-progresso');
            const novo = await atualizarLivro(progressoId, terminou ? { paginaAtual: v, status: 'lido' } : { paginaAtual: v }, { silencioso: !terminou });
            if (!terminou) mostrarToast(`📖 Página ${v} salva!`);
            if (pilhaModais.includes('modal-detalhe') && detalheId === novo.id) renderDetalhe(novo);
        } catch (err) { erroToast(err); }
    });
    $('#btn-terminei').addEventListener('click', async () => {
        try {
            await fecharModal('modal-progresso');
            const novo = await atualizarLivro(progressoId, { status: 'lido' });
            if (pilhaModais.includes('modal-detalhe') && detalheId === novo.id) renderDetalhe(novo);
        } catch (err) { erroToast(err); }
    });
}

// ══════════════════════════════════════
// FORMULÁRIO (adicionar / editar)
// ══════════════════════════════════════

let livroEditando = null;
let capaForm = { url: null, arquivo: null };
let fotosForm = {};
let estrelasForm = null;

function statusForm() { return $('input[name="status"]:checked').value; }

function atualizarCamposPorStatus() {
    const s = statusForm();
    $('#bloco-pagina-atual').classList.toggle('oculto', s !== 'lendo');
    $('#bloco-data-inicio').classList.toggle('oculto', s === 'quero-ler');
    $('#bloco-data-leitura').classList.toggle('oculto', s !== 'lido');
}

function dadosDoFormulario() {
    return {
        titulo: $('#campo-titulo').value.trim(),
        autor: $('#campo-autor').value.trim(),
        paginas: Number($('#campo-paginas').value) || null,
        sinopse: $('#campo-sinopse').value.trim(),
        capa: capaForm.arquivo || capaForm.url,
        fotos: { ...(livroEditando?.fotos || {}), ...fotosForm }
    };
}

function desenharPreviewCapa() {
    const titulo = $('#campo-titulo').value.trim() || 'Seu livro';
    const autor = $('#campo-autor').value.trim();
    const preview = $('#preview-capa');
    if (fotosForm.lombada) {
        preview.classList.add('com-3d');
        preview.innerHTML = livro3dHtml({ ...dadosDoFormulario(), titulo }, { altura: 150, classe: 'mini' });
        ligarLivro3d($('.livro3d', preview));
    } else {
        preview.classList.remove('com-3d');
        preview.innerHTML = capaHtml({ titulo, autor, capa: capaForm.arquivo || capaForm.url });
    }
    $('#btn-capa-remover').classList.toggle('oculto', !(capaForm.arquivo || capaForm.url));
}

function abrirFormulario(livro = null, { trocarDe = null } = {}) {
    livroEditando = livro;
    const form = $('#form-livro');
    form.reset();
    $$('[aria-invalid]', form).forEach(c => c.removeAttribute('aria-invalid'));
    $('#titulo-modal-form').textContent = livro ? 'Editar livro' : 'Adicionar livro';
    $('#bloco-busca-online').classList.toggle('oculto', Boolean(livro));
    $('#resultados-online').innerHTML = '';
    $('#bloco-capa-url').classList.add('oculto');
    $('.mais-detalhes').open = false;

    const l = livro || {};
    $('#campo-titulo').value = l.titulo || '';
    $('#campo-autor').value = l.autor || '';
    $('#campo-genero').value = l.genero || '';
    $(`input[name="status"][value="${l.status || 'quero-ler'}"]`).checked = true;
    $('#campo-favorito').checked = Boolean(l.favorito);
    $('#campo-paginas').value = l.paginas ?? '';
    $('#campo-pagina-atual').value = l.paginaAtual ?? '';
    $('#campo-data-inicio').value = l.dataInicio || '';
    $('#campo-data-leitura').value = (l.dataLeitura || '').slice(0, 10);
    $('#campo-editora').value = l.editora || '';
    $('#campo-ano').value = l.ano ?? '';
    $('#campo-isbn').value = l.isbn || '';
    $('#campo-sinopse').value = l.sinopse || '';
    $('#campo-observacoes').value = l.observacoes || '';
    capaForm = { url: l.capa || null, arquivo: null };
    fotosForm = {};
    $('#campo-capa').value = l.capa && !l.capa.startsWith('/api/') ? l.capa : '';
    if (l.editora || l.ano || l.isbn || l.sinopse) $('.mais-detalhes').open = true;

    estrelasForm = ligarEstrelas($('#campo-nota'), l.nota || 0, () => {}, null);
    atualizarCamposPorStatus();
    desenharPreviewCapa();

    if (trocarDe) trocarModal(trocarDe, 'modal-form');
    else abrirModal('modal-form');
    $('.modal-corpo', $('#modal-form')).scrollTop = 0;
    setTimeout(() => {
        if (!matchMedia('(hover: hover)').matches) return; // no celular, não abre o teclado sozinho
        (livro ? $('#campo-titulo') : $('#campo-busca-online')).focus();
    }, 120);
}

function atualizarSugestoesFormulario() {
    const autores = agruparAutores().map(a => a.nome);
    const generos = [...new Set([...generosEmUso(), ...GENEROS_PADRAO].map(g => g))]
        .filter((g, i, arr) => arr.findIndex(x => normalizar(x) === normalizar(g)) === i)
        .sort((a, b) => a.localeCompare(b, 'pt-BR'));
    $('#sugestoes-autores').innerHTML = autores.map(a => `<option value="${esc(a)}">`).join('');
    $('#sugestoes-generos').innerHTML = generos.map(g => `<option value="${esc(g)}">`).join('');
}

// Reduz a foto para ~500px de altura antes de enviar (fica leve e nítida)
function comprimirImagem(arquivo) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(arquivo);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            const maxL = 420, maxA = 630;
            const escala = Math.min(1, maxL / img.naturalWidth, maxA / img.naturalHeight);
            const w = Math.round(img.naturalWidth * escala), h = Math.round(img.naturalHeight * escala);
            const canvas = document.createElement('canvas');
            canvas.width = w; canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            let q = 0.85, dado = canvas.toDataURL('image/jpeg', q);
            while (dado.length > 600 * 1024 && q > 0.4) { q -= 0.1; dado = canvas.toDataURL('image/jpeg', q); }
            resolve(dado);
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Não consegui abrir essa imagem 🥲')); };
        img.src = url;
    });
}

function iniciarFormulario() {
    $$('input[name="status"]').forEach(r => r.addEventListener('change', atualizarCamposPorStatus));
    $('#campo-titulo').addEventListener('input', atrasar(desenharPreviewCapa, 200));
    $('#campo-autor').addEventListener('input', atrasar(desenharPreviewCapa, 200));

    $('#btn-capa-foto').addEventListener('click', async () => {
        const origem = await escolherOpcao('Foto da capa', [
            { valor: 'camera', texto: 'Escanear com a câmera', icone: '📷' },
            { valor: 'galeria', texto: 'Escolher da galeria', icone: '🖼️' }
        ]);
        if (!origem) return;
        const dataUrl = await capturarFoto({ tipo: 'capa', livro: dadosDoFormulario(), origem });
        if (dataUrl) { capaForm.arquivo = dataUrl; desenharPreviewCapa(); }
    });
    $('#btn-scan-lombada').addEventListener('click', escanearLombadaFormulario);
    $('#btn-capa-link').addEventListener('click', () => {
        $('#bloco-capa-url').classList.toggle('oculto');
        if (!$('#bloco-capa-url').classList.contains('oculto')) $('#campo-capa').focus();
    });
    $('#campo-capa').addEventListener('input', atrasar(() => {
        const v = $('#campo-capa').value.trim();
        capaForm.url = v || null;
        capaForm.arquivo = null;
        desenharPreviewCapa();
    }, 300));
    $('#btn-capa-remover').addEventListener('click', () => {
        capaForm = { url: null, arquivo: null };
        $('#campo-capa').value = '';
        desenharPreviewCapa();
    });

    // Busca online
    const buscar = () => buscarOnline($('#campo-busca-online').value.trim());
    $('#btn-busca-online').addEventListener('click', buscar);
    $('#campo-busca-online').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); buscar(); } });

    if ('BarcodeDetector' in window && navigator.mediaDevices?.getUserMedia) {
        $('#btn-scanner').classList.remove('oculto');
        $('#btn-scanner').addEventListener('click', abrirScanner);
    }

    $('#form-livro').addEventListener('submit', salvarFormulario);
}

async function salvarFormulario(e) {
    e.preventDefault();
    const titulo = $('#campo-titulo');
    const autor = $('#campo-autor');
    let invalido = null;
    [titulo, autor].forEach(c => {
        const vazio = !c.value.trim();
        c.toggleAttribute('aria-invalid', vazio);
        if (vazio) { c.setAttribute('aria-invalid', 'true'); invalido = invalido || c; }
    });
    if (invalido) { invalido.focus(); mostrarToast('Preencha o título e o autor 💭', { tipo: 'erro' }); return; }

    const s = statusForm();
    const corpo = {
        titulo: titulo.value.trim(),
        autor: autor.value.trim(),
        genero: $('#campo-genero').value.trim(),
        status: s,
        nota: estrelasForm.valor() || null,
        favorito: $('#campo-favorito').checked,
        paginas: $('#campo-paginas').value || null,
        paginaAtual: s === 'lendo' ? ($('#campo-pagina-atual').value || null) : (livroEditando?.paginaAtual ?? null),
        dataInicio: s === 'quero-ler' ? (livroEditando?.dataInicio || null) : ($('#campo-data-inicio').value || null),
        dataLeitura: s === 'lido' ? ($('#campo-data-leitura').value || null) : null,
        editora: $('#campo-editora').value.trim(),
        ano: $('#campo-ano').value || null,
        isbn: $('#campo-isbn').value.trim(),
        sinopse: $('#campo-sinopse').value.trim(),
        observacoes: $('#campo-observacoes').value.trim(),
        capa: capaForm.arquivo ? null : capaForm.url
    };
    if (s === 'lendo' && !corpo.dataInicio) corpo.dataInicio = hojeISO();
    if (s === 'lido' && !corpo.dataLeitura) corpo.dataLeitura = hojeISO();
    if (capaForm.arquivo) corpo.capaArquivo = capaForm.arquivo;
    if (Object.keys(fotosForm).length) corpo.fotosArquivo = { ...fotosForm };

    const btn = $('#btn-salvar');
    btn.disabled = true;
    btn.textContent = 'Salvando…';
    try {
        const r = livroEditando
            ? await api('PUT', `/livros/${livroEditando.id}`, corpo)
            : await api('POST', '/livros', corpo);
        const eraLido = livroEditando?.status === 'lido';
        substituirLivro(r.livro);
        await fecharModal('modal-form');
        mostrarToast(r.mensagem);
        if (r.livro.status === 'lido' && !eraLido) celebrar();
        renderizar();
    } catch (err) {
        erroToast(err);
    }
    btn.disabled = false;
    btn.textContent = '💗 Salvar';
}

// ─── Escanear a lombada: foto → livro 3D → tenta ler o título ───

async function escanearLombadaFormulario() {
    const dataUrl = await capturarFoto({ tipo: 'lombada', livro: dadosDoFormulario() });
    if (!dataUrl) return;
    fotosForm.lombada = dataUrl;
    desenharPreviewCapa();
    if ($('#campo-titulo').value.trim()) { mostrarToast('Lombada guardada ▯✨'); return; }
    const caixa = $('#resultados-online');
    caixa.innerHTML = '<p class="resultados-msg carregando-pontos">Lendo o que está escrito na lombada</p>';
    try {
        const texto = await lerLombada(dataUrl);
        if (!texto) {
            caixa.innerHTML = '<p class="resultados-msg">Não consegui ler a lombada 🥲 Digite o título acima que eu acho o resto.</p>';
            return;
        }
        $('#campo-busca-online').value = texto;
        await buscarOnline(texto);
        if (!resultadosOnline.length) {
            // Às vezes o título sozinho funciona melhor
            const curto = texto.split(' ').slice(0, 3).join(' ');
            if (curto !== texto) { $('#campo-busca-online').value = curto; await buscarOnline(curto); }
        }
    } catch {
        caixa.innerHTML = '<p class="resultados-msg">Não consegui ler a lombada agora 🥲 Digite o título acima.</p>';
    }
}

// ─── Busca de livros na internet (Google Livros + Open Library) ───

const TRADUCAO_GENEROS = {
    'fiction': 'Ficção', 'juvenile fiction': 'Infantojuvenil', 'young adult fiction': 'Young Adult', 'romance': 'Romance',
    'fantasy': 'Fantasia', 'science fiction': 'Ficção científica', 'horror': 'Terror', 'mystery': 'Mistério',
    'thriller': 'Suspense', 'thrillers': 'Suspense', 'poetry': 'Poesia', 'biography & autobiography': 'Biografia',
    'biography': 'Biografia', 'self-help': 'Autoajuda', 'history': 'História', 'comics & graphic novels': 'HQ / Mangá',
    'philosophy': 'Filosofia', 'psychology': 'Psicologia', 'religion': 'Religião', 'literary criticism': 'Crítica literária',
    'business & economics': 'Negócios', 'cooking': 'Culinária', 'drama': 'Drama', 'literary collections': 'Coletânea',
    'family & relationships': 'Relacionamentos', 'body, mind & spirit': 'Espiritualidade', 'education': 'Educação',
    'ficção': 'Ficção', 'literatura brasileira': 'Literatura brasileira', 'brazilian fiction': 'Literatura brasileira'
};

function traduzirGenero(categorias) {
    if (!categorias || !categorias.length) return '';
    for (const c of categorias) {
        const partes = String(c).toLowerCase().split('/').map(s => s.trim());
        for (let i = partes.length - 1; i >= 0; i--) {
            if (TRADUCAO_GENEROS[partes[i]]) return TRADUCAO_GENEROS[partes[i]];
        }
    }
    const primeiro = String(categorias[0]).split('/')[0].trim();
    return primeiro.length <= 30 ? primeiro : '';
}

function limparHtml(t) {
    if (!t) return '';
    const d = document.createElement('div');
    d.innerHTML = String(t).replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n');
    return d.textContent.replace(/\n{3,}/g, '\n\n').trim();
}

async function buscarGoogle(q) {
    const isbnPuro = q.replace(/[\s-]/g, '');
    const consulta = /^\d{10}(\d{3})?$/.test(isbnPuro) ? `isbn:${isbnPuro}` : q;
    const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(consulta)}&maxResults=12&printType=books`;
    const r = await fetch(url);
    if (!r.ok) throw new Error('google');
    const j = await r.json();
    return (j.items || []).map(it => {
        const v = it.volumeInfo || {};
        const ids = v.industryIdentifiers || [];
        const isbn13 = ids.find(i => i.type === 'ISBN_13')?.identifier;
        const isbn10 = ids.find(i => i.type === 'ISBN_10')?.identifier;
        const thumb = v.imageLinks?.thumbnail || v.imageLinks?.smallThumbnail || '';
        const capas = [];
        if (thumb) {
            const base = thumb.replace('http://', 'https://').replace('&edge=curl', '');
            capas.push(base);
        }
        // A capa grande da Open Library vem primeiro (mais nítida); se não existir, fica a do Google
        if (isbn13 || isbn10) capas.unshift(`https://covers.openlibrary.org/b/isbn/${isbn13 || isbn10}-L.jpg?default=false`);
        return {
            titulo: [v.title, v.subtitle].filter(Boolean).join(': '),
            autor: (v.authors || [])[0] || '',
            outrosAutores: (v.authors || []).slice(1),
            paginas: v.pageCount || null,
            editora: v.publisher || '',
            ano: v.publishedDate ? Number(String(v.publishedDate).slice(0, 4)) || null : null,
            isbn: isbn13 || isbn10 || '',
            sinopse: limparHtml(v.description),
            genero: traduzirGenero(v.categories),
            capas,
            miniatura: thumb ? thumb.replace('http://', 'https://').replace('&edge=curl', '') : null
        };
    }).filter(x => x.titulo);
}

async function buscarOpenLibrary(q) {
    const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=12&fields=title,author_name,cover_i,number_of_pages_median,isbn,publisher,first_publish_year,subject`;
    const r = await fetch(url);
    if (!r.ok) throw new Error('openlibrary');
    const j = await r.json();
    return (j.docs || []).map(d => {
        const isbn = (d.isbn || []).find(i => i.length === 13) || (d.isbn || [])[0] || '';
        const capas = d.cover_i ? [`https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg`] : [];
        return {
            titulo: d.title,
            autor: (d.author_name || [])[0] || '',
            paginas: d.number_of_pages_median || null,
            editora: (d.publisher || [])[0] || '',
            ano: d.first_publish_year || null,
            isbn,
            sinopse: '',
            genero: traduzirGenero(d.subject),
            capas,
            miniatura: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null
        };
    }).filter(x => x.titulo);
}

let resultadosOnline = [];

async function buscarOnline(q) {
    const caixa = $('#resultados-online');
    if (q.length < 2) { caixa.innerHTML = '<p class="resultados-msg">Digite pelo menos 2 letras 💭</p>'; return; }
    caixa.innerHTML = '<p class="resultados-msg carregando-pontos">Procurando nas estantes do mundo</p>';
    let itens = [];
    try { itens = await buscarGoogle(q); } catch { /* tenta a outra */ }
    if (!itens.length) { try { itens = await buscarOpenLibrary(q); } catch { /* nada */ } }
    resultadosOnline = itens;
    if (!itens.length) {
        caixa.innerHTML = '<p class="resultados-msg">Não encontrei 🥲 Mas pode preencher à mão logo abaixo.</p>';
        return;
    }
    caixa.innerHTML = itens.map((it, i) => `
        <button type="button" class="resultado-online" data-resultado="${i}">
            ${capaHtml({ titulo: it.titulo, autor: it.autor, capa: it.miniatura })}
            <div>
                <strong>${esc(it.titulo)}</strong>
                <span>${esc([it.autor, it.ano, it.paginas && it.paginas + ' págs.'].filter(Boolean).join(' · '))}</span>
            </div>
        </button>`).join('');
    $$('[data-resultado]', caixa).forEach(b => b.addEventListener('click', () => preencherComResultado(resultadosOnline[Number(b.dataset.resultado)])));
}

// Testa as opções de capa e fica com a primeira que carregar de verdade
function primeiraCapaQueCarrega(urls) {
    return new Promise(resolve => {
        let i = 0;
        const tentar = () => {
            if (i >= urls.length) return resolve(null);
            const url = urls[i++];
            const img = new Image();
            const t = setTimeout(() => { img.src = ''; tentar(); }, 6000);
            img.onload = () => { clearTimeout(t); if (img.naturalWidth > 40) resolve(url); else tentar(); };
            img.onerror = () => { clearTimeout(t); tentar(); };
            img.referrerPolicy = 'no-referrer';
            img.src = url;
        };
        tentar();
    });
}

async function preencherComResultado(it) {
    if (!it) return;
    $('#campo-titulo').value = it.titulo;
    $('#campo-autor').value = it.autor;
    if (it.genero) $('#campo-genero').value = it.genero;
    if (it.paginas) $('#campo-paginas').value = it.paginas;
    if (it.editora) $('#campo-editora').value = it.editora;
    if (it.ano) $('#campo-ano').value = it.ano;
    if (it.isbn) $('#campo-isbn').value = it.isbn;
    if (it.sinopse) $('#campo-sinopse').value = it.sinopse.slice(0, 4000);
    $('#resultados-online').innerHTML = '<p class="resultados-msg">✨ Preenchido! Confira e escolha o status abaixo.</p>';
    $$('[aria-invalid]', $('#form-livro')).forEach(c => c.removeAttribute('aria-invalid'));
    if (!capaForm.arquivo) {
        capaForm.url = it.miniatura;
        desenharPreviewCapa();
        const melhor = await primeiraCapaQueCarrega(it.capas);
        if (melhor && !capaForm.arquivo) { capaForm.url = melhor; $('#campo-capa').value = melhor; desenharPreviewCapa(); }
    } else {
        desenharPreviewCapa();
    }
    $('#campo-status').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// ─── Leitor de código de barras (Android/Chrome) ───

let fluxoCamera = null;
let lacoScanner = null;

async function abrirScanner() {
    try {
        const detector = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a'] });
        fluxoCamera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        const video = $('#video-scanner');
        video.srcObject = fluxoCamera;
        await video.play();
        abrirModal('modal-scanner');
        modalAoFechar.set('modal-scanner', pararScanner);
        const ler = async () => {
            if (!fluxoCamera) return;
            try {
                const codigos = await detector.detect(video);
                const isbn = codigos.map(c => c.rawValue).find(v => /^97[89]\d{10}$/.test(v)) || codigos[0]?.rawValue;
                if (isbn) {
                    if (navigator.vibrate) navigator.vibrate(60);
                    await fecharModal('modal-scanner');
                    $('#campo-busca-online').value = isbn;
                    buscarOnline(isbn);
                    return;
                }
            } catch { /* continua tentando */ }
            lacoScanner = setTimeout(ler, 250);
        };
        ler();
    } catch {
        pararScanner();
        mostrarToast('Não consegui abrir a câmera 📷 Verifique a permissão.', { tipo: 'erro' });
    }
}

function pararScanner() {
    clearTimeout(lacoScanner);
    if (fluxoCamera) fluxoCamera.getTracks().forEach(t => t.stop());
    fluxoCamera = null;
}

// ══════════════════════════════════════
// TELAS DE AVISO
// ══════════════════════════════════════

function mostrarTelaConfiguracao(msg) {
    $('#tela-aviso-titulo').textContent = 'Quase pronto! 🛠️';
    $('#tela-aviso-texto').textContent = msg;
    $('#form-chave').classList.add('oculto');
    $('#tela-aviso').classList.remove('oculto');
}

function mostrarTelaChave() {
    $('#tela-aviso-titulo').textContent = 'Um cantinho secreto 💗';
    $('#tela-aviso-texto').textContent = 'Abra pelo link especial que você recebeu, ou digite a palavra secreta:';
    $('#form-chave').classList.remove('oculto');
    $('#tela-aviso').classList.remove('oculto');
}

function iniciarTelaAviso() {
    $('#btn-tentar-novamente').addEventListener('click', () => location.reload());
    $('#form-chave').addEventListener('submit', (e) => {
        e.preventDefault();
        gravarLocal('fofura-chave', $('#campo-chave').value.trim());
        location.reload();
    });
}

// ══════════════════════════════════════
// CARREGAMENTO E SINCRONIZAÇÃO
// ══════════════════════════════════════

async function carregarDados() {
    const [livros, config] = await Promise.all([api('GET', '/livros'), api('GET', '/config')]);
    estado.livros = livros;
    estado.config = config;
    estado.carregado = true;
    estado.ultimaSincronizacao = Date.now();
    renderizar();
    atualizarPilulaSessao();
}

// Ao voltar para o app (ex.: depois de usar no computador), busca as novidades
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && estado.carregado && Date.now() - estado.ultimaSincronizacao > 20000 && !pilhaModais.length) {
        carregarDados().catch(() => {});
    }
});

function iniciarConexao() {
    const atualizar = () => $('#aviso-offline').classList.toggle('oculto', navigator.onLine);
    window.addEventListener('online', () => { atualizar(); carregarDados().catch(() => {}); });
    window.addEventListener('offline', atualizar);
    atualizar();
}

function iniciarTopo() {
    const topo = $('.topo');
    const aoRolar = () => topo.classList.toggle('rolou', window.scrollY > 4);
    window.addEventListener('scroll', aoRolar, { passive: true });
    aoRolar();
}

async function iniciar() {
    // Link secreto: ?chave=... é guardado no aparelho e some da barra de endereço
    const params = new URLSearchParams(location.search);
    if (params.has('chave')) {
        gravarLocal('fofura-chave', params.get('chave'));
        params.delete('chave');
        history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params : '') + location.hash);
    }

    history.replaceState(null, '', location.href); // estado base, sem modal
    aplicarTema();
    iniciarModais();
    iniciarCliquesLivros();
    iniciarBusca();
    iniciarFormulario();
    iniciarProgresso();
    iniciarTelaAviso();
    iniciarConexao();
    iniciarTopo();
    iniciarExtras();

    window.addEventListener('hashchange', aoMudarRota);
    aoMudarRota();

    try {
        const status = await api('GET', '/status');
        estado.armazenamento = status.armazenamento;
        if (status.protegido && !status.chaveValida) { mostrarTelaChave(); return; }
        await carregarDados();
    } catch (err) {
        if ($('#tela-aviso').classList.contains('oculto')) {
            estado.carregado = true;
            renderizar();
            const el = $('#secao-' + estado.secao);
            el.innerHTML = vazioHtml('☁️', 'Não consegui carregar seus livros', esc(err.message), '<button class="botao primario" type="button" onclick="location.reload()">Tentar de novo</button>');
        }
    }

    if ('serviceWorker' in navigator && location.protocol === 'https:') {
        navigator.serviceWorker.register('/service-worker.js').catch(() => {});
    }
}

document.addEventListener('DOMContentLoaded', iniciar);
