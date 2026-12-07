'use strict';
/* ══════════════════════════════════════════════════════════════
   BIBLIOTECA DA FOFURA — fotos do livro, câmera, livro 3D,
   sessões de leitura e estante com prateleiras.
   Usa as funções e o "estado" do app.js (carregado antes).
   ══════════════════════════════════════════════════════════════ */

// ══════════════════════════════════════
// TIPOS DE FOTO
// ══════════════════════════════════════

const TIPOS_FOTO = {
    capa: { nome: 'Capa', icone: '📕', guia: 'capa', dica: 'Encaixe a capa na moldura e toque' },
    lombada: { nome: 'Lombada', icone: '▯', guia: 'lombada', dica: 'Encaixe a lombada na moldura e toque' },
    borda: { nome: 'Borda', icone: '📄', guia: 'lombada', dica: 'Encaixe a borda das páginas na moldura e toque' },
    contracapa: { nome: 'Contracapa', icone: '📘', guia: 'capa', dica: 'Encaixe a contracapa na moldura e toque' },
    topo: { nome: 'Topo', icone: '⬆️', guia: 'topo', dica: 'Encaixe o topo do livro na moldura e toque' },
    base: { nome: 'Base', icone: '⬇️', guia: 'topo', dica: 'Encaixe a base do livro na moldura e toque' }
};
const ORDEM_FOTOS = ['capa', 'lombada', 'borda', 'contracapa', 'topo', 'base'];

// Ângulos [x, y] que mostram cada face do livro 3D
const ANGULOS = {
    capa: [-6, 24], lombada: [-6, 68], contracapa: [-6, 204],
    borda: [-6, -68], topo: [-62, 18], base: [58, 18]
};

function fotoDe(l, tipo) {
    if (!l) return null;
    return tipo === 'capa' ? (l.capa || null) : (l.fotos && l.fotos[tipo]) || null;
}

function coresDe(l) {
    const semente = hashTexto(normalizar(l.titulo) + '|' + normalizar(l.autor));
    return PALETAS_CAPA[semente % PALETAS_CAPA.length];
}

// Espessura do livro em proporção à altura (432 páginas ≈ 13%)
function espessuraDe(l) {
    const p = Number(l.paginas) || 280;
    return Math.max(0.05, Math.min(0.24, p / 3300)).toFixed(3);
}

// Se uma foto de face falhar, some e deixa o desenho aparecer
document.addEventListener('error', (e) => {
    const img = e.target;
    if (img && img.classList && img.classList.contains('foto-face')) img.remove();
}, true);

// ══════════════════════════════════════
// LIVRO 3D (gira arrastando com o dedo)
// ══════════════════════════════════════

function lombadaGeradaHtml(l) {
    const [c1, c2] = coresDe(l);
    return `
        <div class="lombada-gerada" style="background:linear-gradient(90deg, ${c2}, ${c1} 45%, ${c2})">
            <span class="lg-faixa"></span>
            <span class="lg-t">${esc(l.titulo || 'Sem título')}</span>
            <span class="lg-a">${esc(l.autor || '')}</span>
            <span class="lg-faixa"></span>
        </div>`;
}

function livro3dHtml(l, { fotos = {}, altura = 220, face = 'capa', classe = '' } = {}) {
    const f = (t) => (Object.prototype.hasOwnProperty.call(fotos, t) ? fotos[t] : fotoDe(l, t));
    const [c1, c2] = coresDe(l);
    const img = (t) => (f(t) ? `<img class="foto-face" src="${esc(f(t))}" alt="" draggable="false" referrerpolicy="no-referrer">` : '');
    const sinopse = l.sinopse ? esc(String(l.sinopse).slice(0, 260)) + (l.sinopse.length > 260 ? '…' : '') : '';
    return `
        <div class="livro3d ${classe}" style="--h:${altura}px;--esp:${espessuraDe(l)}" data-face="${face}" role="img" aria-label="Livro ${esc(l.titulo || '')} em 3D. Arraste para girar.">
            <div class="livro3d-corpo">
                <div class="face face-frente">${capaHtml({ ...l, capa: f('capa') })}</div>
                <div class="face face-tras">
                    <div class="tras-gerada" style="background:linear-gradient(150deg, ${c2}, ${c1})"><p>${sinopse || esc(l.titulo || '')}</p></div>
                    ${img('contracapa')}
                </div>
                <div class="face face-lombada">${lombadaGeradaHtml(l)}${img('lombada')}</div>
                <div class="face face-borda"><div class="paginas-geradas vertical"></div>${img('borda')}</div>
                <div class="face face-topo"><div class="paginas-geradas"></div>${img('topo')}</div>
                <div class="face face-base"><div class="paginas-geradas"></div>${img('base')}</div>
            </div>
        </div>`;
}

function ligarLivro3d(el) {
    if (!el) return null;
    const corpo = el.querySelector('.livro3d-corpo');
    let [rx, ry] = ANGULOS[el.dataset.face] || ANGULOS.capa;
    const aplicar = () => { corpo.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`; };
    aplicar();

    let arrastando = null;
    el.addEventListener('pointerdown', (e) => {
        arrastando = { x: e.clientX, y: e.clientY, rx, ry, moveu: false };
        el.setPointerCapture(e.pointerId);
        corpo.style.transition = 'none';
    });
    el.addEventListener('pointermove', (e) => {
        if (!arrastando) return;
        const dx = e.clientX - arrastando.x, dy = e.clientY - arrastando.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) arrastando.moveu = true;
        ry = arrastando.ry + dx * 0.6;
        rx = Math.max(-80, Math.min(80, arrastando.rx - dy * 0.45));
        aplicar();
    });
    const soltar = () => { if (!arrastando) return; arrastando = null; corpo.style.transition = ''; };
    el.addEventListener('pointerup', soltar);
    el.addEventListener('pointercancel', soltar);
    el.addEventListener('dblclick', () => girar('capa'));

    function girar(face) {
        const alvo = ANGULOS[face] || ANGULOS.capa;
        // Gira pelo caminho mais curto
        const volta = Math.round((ry - alvo[1]) / 360) * 360;
        rx = alvo[0];
        ry = alvo[1] + volta;
        aplicar();
    }
    el.girar = girar;
    return el;
}

// ══════════════════════════════════════
// MENU DE OPÇÕES (folha que sobe de baixo)
// ══════════════════════════════════════

function escolherOpcao(titulo, opcoes, { subtitulo = '' } = {}) {
    return new Promise(resolve => {
        const modal = $('#modal-opcoes');
        $('#opcoes-titulo').textContent = titulo;
        $('#opcoes-sub').textContent = subtitulo;
        $('#opcoes-sub').classList.toggle('oculto', !subtitulo);
        const lista = $('#opcoes-lista');
        lista.innerHTML = opcoes.map(o => `
            <button type="button" class="opcao-item ${o.perigo ? 'perigo' : ''}" data-opcao="${esc(o.valor)}">
                <span>${esc(o.texto)}</span>
                ${o.extra ? `<small>${esc(o.extra)}</small>` : ''}
                <span class="opcao-icone" aria-hidden="true">${o.icone || ''}</span>
            </button>`).join('');
        let escolhido = null;
        $$('[data-opcao]', lista).forEach(b => b.addEventListener('click', () => {
            escolhido = b.dataset.opcao;
            fecharModal('modal-opcoes');
        }));
        modalAoFechar.set('modal-opcoes', () => setTimeout(() => resolve(escolhido), 30));
        abrirModal('modal-opcoes');
        setTimeout(() => modal.querySelector('[data-opcao]')?.focus(), 60);
    });
}

// ══════════════════════════════════════
// CÂMERA: moldura, Manual/Auto, lanterna → cantos → prévia 3D
// ══════════════════════════════════════

let cam = null;

function capturarFoto({ tipo = 'capa', livro = {}, origem = 'camera' } = {}) {
    return new Promise(resolve => {
        cam = {
            tipo, livro, resolve, origem,
            modo: lerLocal('fofura-camera-modo', 'manual'),
            stream: null, lanterna: false, laco: null,
            estavelDesde: 0, iniciouEm: 0, anterior: null,
            fonte: null, cantos: null, valor: null
        };
        const t = TIPOS_FOTO[tipo] || TIPOS_FOTO.capa;
        $('#camera-titulo').innerHTML = `<span aria-hidden="true">${t.icone}</span> Foto da ${t.nome.toLowerCase()}`;
        $('#camera-dica').textContent = t.dica;
        $$('[data-modo-camera]').forEach(b => {
            const ativo = b.dataset.modoCamera === cam.modo;
            b.classList.toggle('ativo', ativo);
            b.setAttribute('aria-checked', ativo);
        });
        mostrarEtapaCamera('palco');
        abrirModal('modal-camera');
        modalAoFechar.set('modal-camera', () => encerrarCamera());
        posicionarGuia();
        if (origem === 'galeria') {
            $('#camera-aviso').textContent = 'Escolha uma foto da galeria…';
            $('#camera-aviso').classList.remove('oculto');
            abrirGaleria();
        } else {
            ligarCamera();
        }
    });
}

function mostrarEtapaCamera(etapa) {
    $('#camera-palco').classList.toggle('oculto', etapa !== 'palco');
    $('#camera-recorte').classList.toggle('oculto', etapa !== 'recorte');
    $('#camera-previa').classList.toggle('oculto', etapa !== 'previa');
}

function pararStream() {
    if (!cam) return;
    clearTimeout(cam.laco);
    if (cam.stream) cam.stream.getTracks().forEach(t => t.stop());
    cam.stream = null;
    const v = $('#camera-video');
    if (v) v.srcObject = null;
}

function encerrarCamera() {
    if (!cam) return;
    pararStream();
    const c = cam;
    cam = null;
    c.resolve(c.valor || null);
}

async function ligarCamera() {
    if (!cam) return;
    $('#camera-aviso').classList.add('oculto');
    if (!navigator.mediaDevices?.getUserMedia) {
        $('#camera-aviso').textContent = 'Este navegador não abre a câmera aqui. Toque em 🖼️ para tirar ou escolher uma foto.';
        $('#camera-aviso').classList.remove('oculto');
        return;
    }
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }
        });
        if (!cam) { stream.getTracks().forEach(t => t.stop()); return; }
        cam.stream = stream;
        const video = $('#camera-video');
        video.srcObject = stream;
        await video.play().catch(() => {});
        cam.iniciouEm = Date.now();
        const trilha = stream.getVideoTracks()[0];
        const caps = trilha.getCapabilities ? trilha.getCapabilities() : {};
        $('#camera-lanterna').classList.toggle('indisponivel', !caps.torch);
        if (cam.modo === 'auto') lacoAuto();
    } catch {
        $('#camera-aviso').textContent = 'Não consegui abrir a câmera 📷 Verifique a permissão, ou toque em 🖼️ para escolher uma foto.';
        $('#camera-aviso').classList.remove('oculto');
    }
}

// Moldura tracejada no formato de cada parte do livro
function posicionarGuia() {
    if (!cam) return;
    const palco = $('#camera-palco');
    const W = palco.clientWidth || innerWidth, H = palco.clientHeight || innerHeight;
    const guia = TIPOS_FOTO[cam.tipo]?.guia || 'capa';
    let w, h;
    if (guia === 'lombada') { h = H * 0.62; w = Math.max(54, h * 0.17); }
    else if (guia === 'topo') { w = Math.min(W * 0.8, 520); h = w * 0.18; }
    else { w = Math.min(W * 0.72, (H * 0.6) / 1.5); h = w * 1.5; }
    const el = $('#camera-guia');
    el.style.width = w + 'px';
    el.style.height = h + 'px';
    el.style.left = (W - w) / 2 + 'px';
    el.style.top = Math.max(70, (H - h) / 2 - H * 0.06) + 'px';
}
window.addEventListener('resize', () => { if (cam) posicionarGuia(); });

// Modo Auto: tira a foto sozinho quando a imagem fica parada
function lacoAuto() {
    if (!cam || cam.modo !== 'auto' || !cam.stream) return;
    const video = $('#camera-video');
    const guia = $('#camera-guia');
    if (video.videoWidth) {
        const c = lacoAuto.canvas || (lacoAuto.canvas = document.createElement('canvas'));
        c.width = 40; c.height = 40;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(video, 0, 0, 40, 40);
        const d = ctx.getImageData(0, 0, 40, 40).data;
        const cinza = new Uint8Array(1600);
        for (let i = 0; i < 1600; i++) cinza[i] = (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10;
        let dif = 255;
        if (cam.anterior) { let s = 0; for (let i = 0; i < 1600; i++) s += Math.abs(cinza[i] - cam.anterior[i]); dif = s / 1600; }
        cam.anterior = cinza;
        const agora = Date.now();
        if (dif < 5.5) { if (!cam.estavelDesde) cam.estavelDesde = agora; }
        else cam.estavelDesde = 0;
        const prog = cam.estavelDesde ? Math.min(1, (agora - cam.estavelDesde) / 1300) : 0;
        guia.style.setProperty('--p', prog);
        guia.classList.toggle('firme', prog > 0);
        if (prog >= 1 && agora - cam.iniciouEm > 1200) { guia.classList.remove('firme'); dispararCamera(); return; }
    }
    cam.laco = setTimeout(lacoAuto, 150);
}

function dispararCamera() {
    if (!cam || !cam.stream) return;
    const video = $('#camera-video');
    if (!video.videoWidth) return;
    clearTimeout(cam.laco);
    if (navigator.vibrate) navigator.vibrate(40);
    $('#camera-palco').classList.add('flash');
    setTimeout(() => $('#camera-palco')?.classList.remove('flash'), 250);

    const maxLado = 2000;
    const esc0 = Math.min(1, maxLado / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * esc0);
    canvas.height = Math.round(video.videoHeight * esc0);
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);

    // Converte a moldura da tela para as coordenadas da foto (vídeo em "cover")
    const pr = $('#camera-palco').getBoundingClientRect();
    const gr = $('#camera-guia').getBoundingClientRect();
    const escala = Math.max(pr.width / video.videoWidth, pr.height / video.videoHeight);
    const ox = (pr.width - video.videoWidth * escala) / 2;
    const oy = (pr.height - video.videoHeight * escala) / 2;
    const conv = (x, y) => [
        Math.max(0, Math.min(canvas.width, ((x - pr.left - ox) / escala) * esc0)),
        Math.max(0, Math.min(canvas.height, ((y - pr.top - oy) / escala) * esc0))
    ];
    const cantos = [conv(gr.left, gr.top), conv(gr.right, gr.top), conv(gr.right, gr.bottom), conv(gr.left, gr.bottom)];
    pararStream();
    mostrarRecorte(canvas, cantos);
}

function abrirGaleria() {
    const input = $('#camera-arquivo');
    input.value = '';
    input.click();
}

async function aoEscolherArquivo(e) {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f || !cam) return;
    try {
        const url = URL.createObjectURL(f);
        const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
        URL.revokeObjectURL(url);
        const esc0 = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.naturalWidth * esc0);
        canvas.height = Math.round(img.naturalHeight * esc0);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        const mx = canvas.width * 0.04, my = canvas.height * 0.04;
        pararStream();
        mostrarRecorte(canvas, [[mx, my], [canvas.width - mx, my], [canvas.width - mx, canvas.height - my], [mx, canvas.height - my]]);
    } catch {
        mostrarToast('Não consegui abrir essa imagem 🥲', { tipo: 'erro' });
    }
}

// ─── Etapa 2: conferir os cantos ───

function mostrarRecorte(canvas, cantos) {
    if (!cam) return;
    cam.fonte = canvas;
    cam.cantos = cantos.map(p => [...p]);
    mostrarEtapaCamera('recorte');
    const area = $('#recorte-area');
    area.innerHTML = '';
    const disponivel = $('#camera-recorte').getBoundingClientRect();
    const maxW = Math.max(200, disponivel.width - 32);
    const topoDica = $('.recorte-dica').getBoundingClientRect().bottom - disponivel.top;
    const maxH = Math.max(180, disponivel.height - topoDica - 32 - 100);
    const escala = Math.min(maxW / canvas.width, maxH / canvas.height);
    const w = canvas.width * escala, h = canvas.height * escala;
    area.style.width = w + 'px';
    area.style.height = h + 'px';
    canvas.className = 'recorte-foto';
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    area.appendChild(canvas);

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'recorte-svg');
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const mascara = document.createElementNS(svgNS, 'path');
    mascara.setAttribute('class', 'recorte-mascara');
    mascara.setAttribute('fill-rule', 'evenodd');
    const linha = document.createElementNS(svgNS, 'polygon');
    linha.setAttribute('class', 'recorte-linha');
    svg.append(mascara, linha);
    area.appendChild(svg);

    const alcas = cam.cantos.map((_, i) => {
        const a = document.createElement('button');
        a.type = 'button';
        a.className = 'recorte-alca';
        a.setAttribute('aria-label', ['Canto superior esquerdo', 'Canto superior direito', 'Canto inferior direito', 'Canto inferior esquerdo'][i]);
        area.appendChild(a);
        return a;
    });

    const desenhar = () => {
        const pts = cam.cantos.map(([x, y]) => [x * escala, y * escala]);
        const poli = pts.map(p => p.join(',')).join(' ');
        linha.setAttribute('points', poli);
        mascara.setAttribute('d', `M0 0H${w}V${h}H0Z M${pts.map(p => p.join(' ')).join(' L')}Z`);
        alcas.forEach((a, i) => { a.style.left = pts[i][0] + 'px'; a.style.top = pts[i][1] + 'px'; });
    };

    alcas.forEach((a, i) => {
        a.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            a.setPointerCapture(e.pointerId);
            a.classList.add('ativa');
            const r = area.getBoundingClientRect();
            const mover = (ev) => {
                cam.cantos[i] = [
                    Math.max(0, Math.min(canvas.width, (ev.clientX - r.left) / escala)),
                    Math.max(0, Math.min(canvas.height, (ev.clientY - r.top) / escala))
                ];
                desenhar();
            };
            const soltar = () => { a.classList.remove('ativa'); a.removeEventListener('pointermove', mover); a.removeEventListener('pointerup', soltar); a.removeEventListener('pointercancel', soltar); };
            a.addEventListener('pointermove', mover);
            a.addEventListener('pointerup', soltar);
            a.addEventListener('pointercancel', soltar);
        });
        a.addEventListener('keydown', (e) => {
            const passo = 4 / escala;
            const d = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] }[e.key];
            if (!d) return;
            e.preventDefault();
            cam.cantos[i] = [Math.max(0, Math.min(canvas.width, cam.cantos[i][0] + d[0])), Math.max(0, Math.min(canvas.height, cam.cantos[i][1] + d[1]))];
            desenhar();
        });
    });
    desenhar();
}

// Resolve o sistema linear (eliminação de Gauss) para a homografia
function resolverSistema(A, b) {
    const n = b.length;
    for (let i = 0; i < n; i++) {
        let max = i;
        for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[max][i])) max = k;
        [A[i], A[max]] = [A[max], A[i]];
        [b[i], b[max]] = [b[max], b[i]];
        for (let k = i + 1; k < n; k++) {
            const f = A[k][i] / A[i][i];
            for (let j = i; j < n; j++) A[k][j] -= f * A[i][j];
            b[k] -= f * b[i];
        }
    }
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
        let s = b[i];
        for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j];
        x[i] = s / A[i][i];
    }
    return x;
}

// "Desentorta" a foto: transforma os 4 cantos num retângulo reto
function retificar(fonte, cantos, tipo) {
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const [tl, tr, br, bl] = cantos;
    let W = Math.max(dist(tl, tr), dist(bl, br));
    let H = Math.max(dist(tl, bl), dist(tr, br));
    const guia = TIPOS_FOTO[tipo]?.guia || 'capa';
    const [maxW, maxH] = guia === 'lombada' ? [260, 900] : guia === 'topo' ? [900, 260] : [480, 720];
    const escala = Math.min(1.6, maxW / W, maxH / H);
    W = Math.max(8, Math.round(W * escala));
    H = Math.max(8, Math.round(H * escala));

    const destino = [[0, 0], [W, 0], [W, H], [0, H]];
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
        const [u, v] = destino[i], [x, y] = cantos[i];
        A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); b.push(x);
        A.push([0, 0, 0, u, v, 1, -u * y, -v * y]); b.push(y);
    }
    const [a, bb, c, d, e, f, g, h] = resolverSistema(A, b);

    const sw = fonte.width, sh = fonte.height;
    const src = fonte.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, sw, sh).data;
    const saida = document.createElement('canvas');
    saida.width = W; saida.height = H;
    const ctx = saida.getContext('2d');
    const img = ctx.createImageData(W, H);
    const dst = img.data;
    for (let v = 0; v < H; v++) {
        for (let u = 0; u < W; u++) {
            const uu = u + 0.5, vv = v + 0.5;
            const den = g * uu + h * vv + 1;
            let x = (a * uu + bb * vv + c) / den - 0.5;
            let y = (d * uu + e * vv + f) / den - 0.5;
            x = Math.max(0, Math.min(sw - 1.001, x));
            y = Math.max(0, Math.min(sh - 1.001, y));
            const x0 = Math.floor(x), y0 = Math.floor(y);
            const fx = x - x0, fy = y - y0;
            const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
            const o = (v * W + u) * 4;
            for (let k = 0; k < 3; k++) {
                dst[o + k] = (src[i00 + k] * (1 - fx) + src[i10 + k] * fx) * (1 - fy) + (src[i01 + k] * (1 - fx) + src[i11 + k] * fx) * fy;
            }
            dst[o + 3] = 255;
        }
    }
    ctx.putImageData(img, 0, 0);
    let q = 0.86, dado = saida.toDataURL('image/jpeg', q);
    while (dado.length > 600 * 1024 && q > 0.4) { q -= 0.1; dado = saida.toDataURL('image/jpeg', q); }
    return dado;
}

// ─── Etapa 3: prévia do livro 3D ───

function mostrarPrevia(dataUrl) {
    if (!cam) return;
    cam.resultado = dataUrl;
    const l = cam.livro || {};
    const livroPrevia = { titulo: l.titulo || '', autor: l.autor || '', paginas: l.paginas, sinopse: l.sinopse, capa: l.capa || null, fotos: { ...(l.fotos || {}) } };
    const fotos = { [cam.tipo]: dataUrl };
    $('#previa-livro').innerHTML = livro3dHtml(livroPrevia, { fotos, altura: Math.min(300, innerHeight * 0.42), face: cam.tipo === 'capa' ? 'lombada' : cam.tipo, classe: 'grande' });
    const el = ligarLivro3d($('#previa-livro .livro3d'));
    // Um "giro de apresentação"
    setTimeout(() => el?.girar(cam?.tipo === 'lombada' ? 'capa' : (cam?.tipo || 'capa')), 650);
    setTimeout(() => el?.girar(cam?.tipo === 'capa' ? 'capa' : (cam?.tipo || 'capa')), 1500);
    $('#previa-titulo').textContent = l.titulo || 'Seu livro';
    $('#previa-sub').textContent = [l.autor, l.paginas ? plural(Number(l.paginas), 'página', 'páginas') : ''].filter(Boolean).join(' · ') || 'Arraste para girar ✨';
    mostrarEtapaCamera('previa');
}

function refazerFoto() {
    if (!cam) return;
    mostrarEtapaCamera('palco');
    posicionarGuia();
    if (cam.origem === 'galeria' && !cam.stream) abrirGaleria();
    else ligarCamera();
}

function iniciarCamera() {
    $$('[data-modo-camera]').forEach(b => b.addEventListener('click', () => {
        if (!cam) return;
        cam.modo = b.dataset.modoCamera;
        gravarLocal('fofura-camera-modo', cam.modo);
        $$('[data-modo-camera]').forEach(x => { x.classList.toggle('ativo', x === b); x.setAttribute('aria-checked', x === b); });
        cam.estavelDesde = 0;
        $('#camera-guia').style.setProperty('--p', 0);
        clearTimeout(cam.laco);
        if (cam.modo === 'auto') { cam.iniciouEm = Date.now(); lacoAuto(); }
    }));
    $('#camera-disparo').addEventListener('click', () => {
        if (cam?.stream) dispararCamera(); else abrirGaleria();
    });
    $('#camera-galeria').addEventListener('click', abrirGaleria);
    $('#camera-arquivo').addEventListener('change', aoEscolherArquivo);
    $('#camera-arquivo').addEventListener('cancel', () => {
        if (cam && !cam.stream && cam.origem === 'galeria' && !cam.fonte) fecharModal('modal-camera');
    });
    $('#camera-lanterna').addEventListener('click', async () => {
        const trilha = cam?.stream?.getVideoTracks()[0];
        if (!trilha) return;
        try {
            cam.lanterna = !cam.lanterna;
            await trilha.applyConstraints({ advanced: [{ torch: cam.lanterna }] });
            $('#camera-lanterna').classList.toggle('ativo', cam.lanterna);
        } catch { mostrarToast('Lanterna indisponível neste aparelho 🔦'); }
    });
    $('#recorte-refazer').addEventListener('click', refazerFoto);
    $('#recorte-pronto').addEventListener('click', () => {
        if (!cam?.fonte) return;
        const btn = $('#recorte-pronto');
        btn.disabled = true;
        setTimeout(() => {
            try { mostrarPrevia(retificar(cam.fonte, cam.cantos, cam.tipo)); }
            catch { mostrarToast('Não consegui recortar a foto 🥲', { tipo: 'erro' }); }
            btn.disabled = false;
        }, 20);
    });
    $('#previa-refazer').addEventListener('click', refazerFoto);
    $('#previa-ok').addEventListener('click', () => {
        if (!cam) return;
        cam.valor = cam.resultado;
        fecharModal('modal-camera');
    });
}

// ══════════════════════════════════════
// FOTOS DO LIVRO (capa, lombada, borda, contracapa, topo, base)
// ══════════════════════════════════════

function slotsFotosHtml(l) {
    return `<div class="slots-fotos" role="list">${ORDEM_FOTOS.map(t => {
        const url = fotoDe(l, t);
        const info = TIPOS_FOTO[t];
        return `
            <button type="button" class="slot-foto ${url ? 'tem' : ''} slot-${t}" data-slot="${t}" role="listitem" aria-label="${info.nome}${url ? ' (tem foto)' : ' (sem foto)'}">
                <span class="slot-img">${url ? `<img class="foto-face" src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span aria-hidden="true">${info.icone}</span>`}</span>
                ${url ? '<span class="slot-ok" aria-hidden="true">✓</span>' : ''}
                <span class="slot-nome">${info.nome}</span>
            </button>`;
    }).join('')}</div>`;
}

async function abrirOpcoesFoto(l, tipo) {
    const info = TIPOS_FOTO[tipo];
    const tem = Boolean(fotoDe(l, tipo));
    const opcoes = [
        { valor: 'camera', texto: 'Escanear com a câmera', icone: '📷' },
        { valor: 'galeria', texto: 'Escolher da galeria', icone: '🖼️' }
    ];
    if (tipo === 'capa') opcoes.push({ valor: 'internet', texto: 'Capas da internet', extra: 'Google Livros e Open Library', icone: '🌐' });
    if (tem) opcoes.push({ valor: 'remover', texto: 'Remover foto', icone: '🗑️', perigo: true });
    const escolha = await escolherOpcao(info.nome, opcoes, { subtitulo: l.titulo });
    if (!escolha) return;
    if (escolha === 'internet') { abrirCapasOnline(l); return; }
    if (escolha === 'remover') { removerFotoLivro(l, tipo); return; }
    const dataUrl = await capturarFoto({ tipo, livro: l, origem: escolha });
    if (dataUrl) salvarFotoLivro(l, tipo, dataUrl);
}

async function salvarFotoLivro(l, tipo, dataUrl) {
    try {
        const r = tipo === 'capa'
            ? await api('PUT', `/capas/${l.id}`, { capaArquivo: dataUrl })
            : await api('PUT', `/fotos/${l.id}/${tipo}`, { imagem: dataUrl });
        substituirLivro(r.livro);
        mostrarToast(`📸 ${TIPOS_FOTO[tipo].nome} salva!`);
        renderizar();
        if (pilhaModais.includes('modal-detalhe') && detalheId === l.id) { renderDetalhe(r.livro); $('#conteudo-detalhe .livro3d')?.girar?.(tipo); }
    } catch (e) { erroToast(e); }
}

async function removerFotoLivro(l, tipo) {
    if (!await confirmar(`Remover a foto da ${TIPOS_FOTO[tipo].nome.toLowerCase()}?`, { textoSim: 'Remover', icone: '🗑️' })) return;
    try {
        let novo;
        if (tipo === 'capa') novo = await atualizarLivro(l.id, { capa: null }, { silencioso: true });
        else { const r = await api('DELETE', `/fotos/${l.id}/${tipo}`); substituirLivro(r.livro); novo = r.livro; renderizar(); }
        mostrarToast('Foto removida');
        if (pilhaModais.includes('modal-detalhe') && detalheId === l.id) renderDetalhe(novo);
    } catch (e) { erroToast(e); }
}

// ─── Capas encontradas na internet ───

async function abrirCapasOnline(l) {
    const caixa = $('#capas-online-lista');
    $('#capas-online-sub').textContent = `${l.titulo} · ${l.autor}`;
    caixa.innerHTML = '<p class="resultados-msg carregando-pontos">Procurando capas</p>';
    abrirModal('modal-capas-online');
    const consulta = l.isbn || `${l.titulo} ${l.autor}`;
    let itens = [];
    try { itens = itens.concat(await buscarGoogle(consulta)); } catch { /* segue */ }
    if (l.isbn) { try { itens = itens.concat(await buscarGoogle(`${l.titulo} ${l.autor}`)); } catch { /* segue */ } }
    try { itens = itens.concat(await buscarOpenLibrary(`${l.titulo} ${l.autor}`)); } catch { /* segue */ }
    const urls = [...new Set(itens.flatMap(it => [...(it.capas || []), it.miniatura].filter(Boolean)))].filter(u => u !== l.capa);
    if (!pilhaModais.includes('modal-capas-online')) return;
    if (!urls.length) { caixa.innerHTML = '<p class="resultados-msg">Não encontrei capas para este livro 🥲</p>'; return; }
    $('#capas-online-titulo').textContent = `Capas da internet · ${urls.length}`;
    caixa.innerHTML = urls.slice(0, 30).map(u => `
        <button type="button" class="capa-online" data-url="${esc(u)}" aria-label="Usar esta capa">
            <img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer">
        </button>`).join('');
    $$('.capa-online img', caixa).forEach(img => {
        img.addEventListener('error', () => img.closest('.capa-online')?.remove());
        img.addEventListener('load', () => { if (img.naturalWidth < 40) img.closest('.capa-online')?.remove(); });
    });
    $$('.capa-online', caixa).forEach(b => b.addEventListener('click', async () => {
        try {
            await fecharModal('modal-capas-online');
            const novo = await atualizarLivro(l.id, { capa: b.dataset.url }, { silencioso: true });
            mostrarToast('Capa trocada ✨');
            if (pilhaModais.includes('modal-detalhe') && detalheId === l.id) renderDetalhe(novo);
        } catch (e) { erroToast(e); }
    }));
}

// ══════════════════════════════════════
// LER A LOMBADA (reconhecimento de texto)
// ══════════════════════════════════════

let carregandoOcr = null;
function carregarOcr() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (!carregandoOcr) {
        carregandoOcr = new Promise((res, rej) => {
            const s = document.createElement('script');
            s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
            s.onload = () => res(window.Tesseract);
            s.onerror = () => { carregandoOcr = null; rej(new Error('ocr')); };
            document.head.appendChild(s);
        });
    }
    return carregandoOcr;
}

function girarImagem(img, sentido) {
    const c = document.createElement('canvas');
    const ampliar = Math.min(3, Math.max(1, 220 / img.naturalWidth));
    const w = img.naturalWidth * ampliar, h = img.naturalHeight * ampliar;
    c.width = h; c.height = w;
    const ctx = c.getContext('2d');
    ctx.translate(h / 2, w / 2);
    ctx.rotate(sentido * Math.PI / 2);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    return c;
}

async function lerLombada(dataUrl) {
    const Tesseract = await carregarOcr();
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = dataUrl; });
    const worker = await Tesseract.createWorker('eng+por');
    try {
        let melhor = { texto: '', confianca: 0 };
        // Lombadas são escritas de cima para baixo ou de baixo para cima: testa os dois
        for (const sentido of [-1, 1]) {
            const { data } = await worker.recognize(girarImagem(img, sentido));
            const palavras = String(data.text || '')
                .split(/[\s|]+/)
                .map(p => p.replace(/[^\p{L}\p{N}'’-]/gu, ''))
                .filter(p => p.length >= 2 && /\p{L}/u.test(p));
            const texto = palavras.slice(0, 8).join(' ');
            const confianca = (data.confidence || 0) * Math.min(1, texto.length / 6);
            if (confianca > melhor.confianca) melhor = { texto, confianca };
        }
        return melhor.confianca > 25 ? melhor.texto : '';
    } finally {
        worker.terminate();
    }
}

// ══════════════════════════════════════
// SESSÕES DE LEITURA (cronômetro)
// ══════════════════════════════════════

const CHAVE_SESSAO = 'fofura-sessao';

function sessaoAtual() {
    try { return JSON.parse(lerLocal(CHAVE_SESSAO, 'null')); } catch { return null; }
}
function gravarSessao(s) {
    if (s) gravarLocal(CHAVE_SESSAO, JSON.stringify(s));
    else { try { localStorage.removeItem(CHAVE_SESSAO); } catch { /* ok */ } }
    atualizarPilulaSessao();
}
function tempoSessao(s) {
    if (!s) return 0;
    return (s.acumulado || 0) + (s.rodandoDesde ? Date.now() - s.rodandoDesde : 0);
}
function formatarCronometro(ms) {
    const t = Math.floor(ms / 1000);
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(s).padStart(2, '0');
}
function formatarMinutos(min) {
    if (min < 60) return `${min} min`;
    const h = Math.floor(min / 60), m = min % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
}

async function iniciarSessaoLeitura(id) {
    const l = estado.livros.find(x => x.id === id);
    if (!l) return;
    const atual = sessaoAtual();
    if (atual && atual.id !== id) {
        const outro = estado.livros.find(x => x.id === atual.id);
        if (!await confirmar(`Você já está numa sessão com “${outro?.titulo || 'outro livro'}”. Descartar e começar uma nova?`, { textoSim: 'Começar nova', icone: '⏱️' })) return;
    }
    if (!atual || atual.id !== id) {
        gravarSessao({ id, inicio: Date.now(), acumulado: 0, rodandoDesde: Date.now(), paginaDe: l.paginaAtual || 0 });
    }
    abrirModalSessao();
    if (l.status === 'quero-ler') {
        try {
            const novo = await atualizarLivro(id, { status: 'lendo' }, { silencioso: true });
            if (pilhaModais.includes('modal-detalhe') && detalheId === id) renderDetalhe(novo);
        } catch { /* segue */ }
    }
}

let lacoSessao = null;

function abrirModalSessao() {
    const s = sessaoAtual();
    if (!s) return;
    const l = estado.livros.find(x => x.id === s.id);
    if (!l) { gravarSessao(null); return; }
    $('#sessao-etapa-tempo').classList.remove('oculto');
    $('#sessao-etapa-fim').classList.add('oculto');
    $('#sessao-livro').innerHTML = `
        <div class="sessao-capa">${capaHtml(l)}</div>
        <div><strong>${esc(l.titulo)}</strong><span>${esc(l.autor)}${l.paginaAtual ? ` · começou na pág. ${s.paginaDe || l.paginaAtual}` : ''}</span></div>`;
    atualizarTelaSessao();
    if (!pilhaModais.includes('modal-sessao')) abrirModal('modal-sessao');
}

function atualizarTelaSessao() {
    const s = sessaoAtual();
    if (!s) return;
    $('#sessao-cronometro').textContent = formatarCronometro(tempoSessao(s));
    $('#sessao-cronometro').classList.toggle('pausado', !s.rodandoDesde);
    $('#btn-sessao-pausar').innerHTML = s.rodandoDesde ? '⏸ Pausar' : '▶ Continuar';
}

function atualizarPilulaSessao() {
    const s = sessaoAtual();
    const pilula = $('#pilula-sessao');
    if (!pilula) return;
    const l = s && estado.livros.find(x => x.id === s.id);
    pilula.classList.toggle('oculto', !l);
    if (l) {
        pilula.querySelector('.pilula-tempo').textContent = formatarCronometro(tempoSessao(s));
        pilula.querySelector('.pilula-livro').textContent = l.titulo;
        pilula.classList.toggle('pausado', !s.rodandoDesde);
    }
    if (pilhaModais.includes('modal-sessao')) atualizarTelaSessao();
}

function iniciarSessoes() {
    clearInterval(lacoSessao);
    lacoSessao = setInterval(atualizarPilulaSessao, 1000);
    $('#pilula-sessao').addEventListener('click', abrirModalSessao);
    $('#btn-sessao-pausar').addEventListener('click', () => {
        const s = sessaoAtual();
        if (!s) return;
        if (s.rodandoDesde) { s.acumulado = tempoSessao(s); s.rodandoDesde = null; }
        else s.rodandoDesde = Date.now();
        gravarSessao(s);
    });
    $('#btn-sessao-encerrar').addEventListener('click', () => {
        const s = sessaoAtual();
        if (!s) return;
        if (s.rodandoDesde) { s.acumulado = tempoSessao(s); s.rodandoDesde = null; gravarSessao(s); }
        const l = estado.livros.find(x => x.id === s.id);
        $('#sessao-resumo').textContent = `Você leu por ${formatarCronometro(s.acumulado)} 💗`;
        const campo = $('#sessao-pagina');
        campo.value = l?.paginaAtual || '';
        campo.max = l?.paginas || '';
        $('#sessao-etapa-tempo').classList.add('oculto');
        $('#sessao-etapa-fim').classList.remove('oculto');
        setTimeout(() => campo.focus(), 60);
    });
    $('#btn-sessao-voltar').addEventListener('click', () => {
        const s = sessaoAtual();
        if (s && !s.rodandoDesde) { s.rodandoDesde = Date.now(); gravarSessao(s); }
        $('#sessao-etapa-tempo').classList.remove('oculto');
        $('#sessao-etapa-fim').classList.add('oculto');
    });
    $('#btn-sessao-descartar').addEventListener('click', async () => {
        if (!await confirmar('Descartar esta sessão sem salvar?', { textoSim: 'Descartar', icone: '⏱️' })) return;
        gravarSessao(null);
        fecharModal('modal-sessao');
    });
    $('#sessao-etapa-fim').addEventListener('submit', async (e) => {
        e.preventDefault();
        const s = sessaoAtual();
        if (!s) return;
        const l = estado.livros.find(x => x.id === s.id);
        if (!l) { gravarSessao(null); fecharModal('modal-sessao'); return; }
        let pagina = Number($('#sessao-pagina').value) || l.paginaAtual || 0;
        if (l.paginas) pagina = Math.min(pagina, l.paginas);
        const minutos = Math.max(1, Math.round(tempoSessao(s) / 60000));
        const sessoes = [...(l.sessoes || []), { data: hojeISO(), minutos, paginaDe: s.paginaDe ?? null, paginaAte: pagina || null }];
        const mudancas = { sessoes };
        if (pagina) mudancas.paginaAtual = pagina;
        const terminou = l.paginas && pagina >= l.paginas;
        if (terminou) mudancas.status = 'lido';
        else if (l.status !== 'lendo') mudancas.status = 'lendo';
        try {
            await fecharModal('modal-sessao');
            const novo = await atualizarLivro(l.id, mudancas, { silencioso: true });
            gravarSessao(null);
            const lidas = pagina && s.paginaDe != null ? Math.max(0, pagina - s.paginaDe) : 0;
            if (!terminou) mostrarToast(`⏱️ Sessão de ${formatarMinutos(minutos)} salva${lidas ? ` · ${plural(lidas, 'página', 'páginas')}` : ''}!`);
            if (pilhaModais.includes('modal-detalhe') && detalheId === novo.id) renderDetalhe(novo);
        } catch (err) { erroToast(err); }
    });
    atualizarPilulaSessao();
}

function resumoSessoesHtml(l) {
    const lista = l.sessoes || [];
    if (!lista.length) return '';
    const total = lista.reduce((s, x) => s + (x.minutos || 0), 0);
    const paginas = lista.reduce((s, x) => s + (x.paginaDe != null && x.paginaAte != null ? Math.max(0, x.paginaAte - x.paginaDe) : 0), 0);
    const ritmo = total && paginas ? Math.round(paginas / (total / 60)) : null;
    const ultimas = [...lista].reverse().slice(0, 5);
    return `
        <div>
            <h4>Sessões de leitura ⏱️</h4>
            <div class="ficha">
                <div><small>Tempo lendo</small><span>${formatarMinutos(total)}</span></div>
                <div><small>Sessões</small><span>${lista.length}</span></div>
                <div><small>Ritmo</small><span>${ritmo ? `${ritmo} págs./h` : '—'}</span></div>
            </div>
            <ul class="lista-sessoes">${ultimas.map(x => `
                <li><span>${formatarData(x.data, { day: 'numeric', month: 'short' })}</span><span>${formatarMinutos(x.minutos)}</span><span>${x.paginaDe != null && x.paginaAte != null ? `págs. ${x.paginaDe} → ${x.paginaAte}` : ''}</span></li>`).join('')}
            </ul>
        </div>`;
}

// ══════════════════════════════════════
// ESTANTE COM PRATELEIRAS
// ══════════════════════════════════════

const ENFEITES_ESTANTE = ['🪴', '🕯️', '🐈', '🔮', '🧸', '🌸', '🍄', '🦋', '🌙', '🫖', '🐇', '🌵', '💐', '🕰️'];

function lombadaEstanteHtml(l) {
    const semente = hashTexto(normalizar(l.titulo) + '|' + normalizar(l.autor));
    const altura = 128 + (semente % 40);
    const largura = Math.max(20, Math.min(60, Math.round((Number(l.paginas) || 300) / 10)));
    const lombada = fotoDe(l, 'lombada');
    const deFrente = !lombada && l.favorito && l.capa;
    const rotulo = `${l.titulo}, de ${l.autor}`;
    const selos = (l.status === 'lendo' ? '<span class="fita" aria-hidden="true"></span>' : '') + (l.favorito ? '<span class="coracao-lombada" aria-hidden="true">♥</span>' : '');
    if (deFrente) {
        return `<button type="button" class="lombada-estante de-frente" data-id="${l.id}" style="--a:${altura}px;--l:${Math.round(altura * 0.66)}px" title="${esc(rotulo)}" aria-label="${esc(rotulo)}">${capaHtml(l)}${selos}</button>`;
    }
    const miolo = lombada
        ? `<img class="foto-face" src="${esc(lombada)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
        : '';
    return `<button type="button" class="lombada-estante" data-id="${l.id}" style="--a:${altura}px;--l:${largura}px" title="${esc(rotulo)}" aria-label="${esc(rotulo)}">${lombadaGeradaHtml(l)}${miolo}${selos}</button>`;
}

function prateleiraHtml(lista, { titulo }) {
    const todos = estado.livros;
    const lidos = todos.filter(l => l.status === 'lido').length;
    const pct = todos.length ? Math.round(lidos / todos.length * 100) : 0;
    const enfeites = lerLocal('fofura-enfeites', 'sim') === 'sim';
    let itens = '';
    let proximo = 5;
    lista.forEach((l, i) => {
        itens += lombadaEstanteHtml(l);
        if (enfeites && i + 1 === proximo && i < lista.length - 1) {
            const h = hashTexto(l.titulo + i);
            itens += `<span class="enfeite-estante" aria-hidden="true" style="--a:${44 + (h % 22)}px">${ENFEITES_ESTANTE[h % ENFEITES_ESTANTE.length]}</span>`;
            proximo += 6 + (h % 6);
        }
    });
    return `
        <div class="estante-real">
            <div class="estante-cabeca">
                <div>
                    <h2>${esc(titulo)} <span class="coracao-titulo">♥</span></h2>
                    <p>${plural(lista.length, 'livro', 'livros')} · ${pct}% lidos</p>
                </div>
                <button type="button" class="botao-icone" id="btn-enfeites" aria-pressed="${enfeites}" aria-label="${enfeites ? 'Esconder enfeites' : 'Mostrar enfeites'}" title="Enfeites">${enfeites ? '🪴' : '▫️'}</button>
            </div>
            <div class="prateleiras">${itens}</div>
        </div>`;
}

function ligarPrateleira(el) {
    $('#btn-enfeites', el)?.addEventListener('click', () => {
        gravarLocal('fofura-enfeites', lerLocal('fofura-enfeites', 'sim') === 'sim' ? 'nao' : 'sim');
        renderEstante();
    });
}

// ══════════════════════════════════════
// HTML DOS MODAIS NOVOS
// ══════════════════════════════════════

function criarModaisExtras() {
    const html = `
<div id="modal-opcoes" class="modal oculto" role="dialog" aria-modal="true" aria-labelledby="opcoes-titulo">
    <div class="modal-caixa modal-pequena opcoes-caixa">
        <header class="modal-cabeca">
            <div><h2 id="opcoes-titulo">Opções</h2><p id="opcoes-sub" class="opcoes-sub"></p></div>
            <button class="botao-icone" type="button" data-fechar aria-label="Fechar">${icones.fechar}</button>
        </header>
        <div class="opcoes-lista" id="opcoes-lista"></div>
    </div>
</div>

<div id="modal-capas-online" class="modal oculto" role="dialog" aria-modal="true" aria-labelledby="capas-online-titulo">
    <div class="modal-caixa modal-grande">
        <header class="modal-cabeca">
            <div><h2 id="capas-online-titulo">Capas da internet</h2><p id="capas-online-sub" class="opcoes-sub"></p></div>
            <button class="botao-icone" type="button" data-fechar aria-label="Fechar">${icones.fechar}</button>
        </header>
        <div class="modal-corpo"><div class="capas-online" id="capas-online-lista"></div></div>
    </div>
</div>

<div id="modal-camera" class="modal camera oculto" role="dialog" aria-modal="true" aria-label="Câmera">
    <div class="camera-palco" id="camera-palco">
        <video id="camera-video" playsinline muted autoplay></video>
        <div class="camera-guia" id="camera-guia"><span class="camera-anel"></span></div>
        <p class="camera-aviso oculto" id="camera-aviso"></p>
        <div class="camera-topo">
            <button class="camera-btn" type="button" data-fechar aria-label="Fechar">${icones.fechar}</button>
            <div class="camera-modos" role="radiogroup" aria-label="Modo de captura">
                <button type="button" role="radio" data-modo-camera="manual">Manual</button>
                <button type="button" role="radio" data-modo-camera="auto">Auto</button>
            </div>
            <button class="camera-btn indisponivel" type="button" id="camera-lanterna" aria-label="Lanterna">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3h8v4l-2 3v11h-4V10L8 7z"/><path d="M12 13v2"/></svg>
            </button>
        </div>
        <div class="camera-baixo">
            <p class="camera-titulo" id="camera-titulo">Foto</p>
            <p class="camera-dica" id="camera-dica"></p>
            <div class="camera-acoes">
                <button class="camera-btn" type="button" id="camera-galeria" aria-label="Escolher da galeria">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-5 4 4 2.5-2.5L20 18"/></svg>
                </button>
                <button class="camera-disparo" type="button" id="camera-disparo" aria-label="Tirar foto"></button>
                <span class="camera-btn fantasma" aria-hidden="true"></span>
            </div>
        </div>
        <input type="file" id="camera-arquivo" accept="image/*" capture="environment" class="visualmente-oculto" tabindex="-1">
    </div>

    <div class="camera-recorte oculto" id="camera-recorte">
        <div class="camera-topo"><button class="camera-btn" type="button" data-fechar aria-label="Fechar">${icones.fechar}</button></div>
        <p class="recorte-dica">Confira os cantos e toque em <strong>Pronto</strong></p>
        <div class="recorte-area" id="recorte-area"></div>
        <div class="camera-rodape">
            <button class="botao camera-secundario" type="button" id="recorte-refazer">Refazer</button>
            <button class="botao camera-amarelo" type="button" id="recorte-pronto">Pronto</button>
        </div>
    </div>

    <div class="camera-previa oculto" id="camera-previa">
        <div class="camera-topo"><button class="camera-btn" type="button" data-fechar aria-label="Fechar">${icones.fechar}</button></div>
        <div class="previa-livro" id="previa-livro"></div>
        <div class="previa-info"><strong id="previa-titulo"></strong><span id="previa-sub"></span></div>
        <div class="camera-rodape">
            <button class="botao camera-secundario" type="button" id="previa-refazer" aria-label="Tirar de novo">↺</button>
            <button class="botao camera-amarelo" type="button" id="previa-ok" aria-label="Usar esta foto">✓</button>
        </div>
    </div>
</div>

<div id="modal-sessao" class="modal oculto" role="dialog" aria-modal="true" aria-labelledby="titulo-sessao">
    <div class="modal-caixa modal-pequena">
        <header class="modal-cabeca">
            <h2 id="titulo-sessao">Sessão de leitura</h2>
            <button class="botao-icone" type="button" data-fechar aria-label="Minimizar">${icones.fechar}</button>
        </header>
        <div class="modal-corpo sessao-corpo">
            <div class="sessao-livro" id="sessao-livro"></div>
            <div id="sessao-etapa-tempo">
                <div class="sessao-cronometro" id="sessao-cronometro" role="timer" aria-live="off">00:00</div>
                <p class="sessao-dica">Pode fechar esta janela: o tempo continua contando 💗</p>
                <div class="modal-rodape sem-borda">
                    <button type="button" class="botao secundario" id="btn-sessao-pausar">⏸ Pausar</button>
                    <button type="button" class="botao primario" id="btn-sessao-encerrar">⏹ Encerrar</button>
                </div>
            </div>
            <form id="sessao-etapa-fim" class="oculto">
                <p class="sessao-resumo" id="sessao-resumo"></p>
                <div class="campo">
                    <label for="sessao-pagina">Em que página você parou?</label>
                    <input type="number" id="sessao-pagina" min="0" inputmode="numeric">
                </div>
                <div class="modal-rodape sem-borda sessao-botoes">
                    <button type="button" class="botao fantasma" id="btn-sessao-descartar">Descartar</button>
                    <button type="button" class="botao secundario" id="btn-sessao-voltar">Continuar lendo</button>
                    <button type="submit" class="botao primario">💗 Salvar sessão</button>
                </div>
            </form>
        </div>
    </div>
</div>

<button type="button" id="pilula-sessao" class="pilula-sessao oculto" aria-label="Abrir sessão de leitura">
    <span class="pilula-ponto" aria-hidden="true"></span>
    <span class="pilula-tempo">00:00</span>
    <span class="pilula-livro"></span>
</button>`;
    document.body.insertAdjacentHTML('beforeend', html);
}

function iniciarExtras() {
    criarModaisExtras();
    iniciarCamera();
    iniciarSessoes();
}
