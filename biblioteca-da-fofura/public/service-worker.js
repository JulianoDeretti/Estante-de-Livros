// Biblioteca da Fofura — service worker
// Aumente a versão quando quiser forçar todos os aparelhos a limpar o cache antigo.
const VERSAO = 'fofura-v3.0.0';
const SHELL = [
    '/',
    '/index.html',
    '/style.css',
    '/app.js',
    '/estante.js',
    '/manifest.json',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/icons/favicon.svg'
];

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(SHELL)).catch(() => {}));
    self.skipWaiting();
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys()
            .then((chaves) => Promise.all(chaves.filter((k) => k !== VERSAO).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

function comTempoLimite(promessa, ms) {
    return new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error('tempo')), ms);
        promessa.then((r) => { clearTimeout(t); resolve(r); }, (e) => { clearTimeout(t); reject(e); });
    });
}

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return; // capas externas, fontes etc.

    // Fotos de capa e do livro: nunca mudam na mesma URL → cache primeiro.
    if (url.pathname.startsWith('/api/capas/') || url.pathname.startsWith('/api/fotos/')) {
        e.respondWith(
            caches.open(VERSAO + '-capas').then(async (cache) => {
                const salvo = await cache.match(req);
                if (salvo) return salvo;
                const resp = await fetch(req);
                if (resp.ok) cache.put(req, resp.clone());
                return resp;
            })
        );
        return;
    }

    // Dados dos livros: SEMPRE do servidor (nunca mostrar lista desatualizada).
    if (url.pathname.startsWith('/api/')) return;

    // Visual do app: rede primeiro (pega atualizações na hora),
    // cache como reserva quando a internet falhar.
    e.respondWith(
        comTempoLimite(fetch(req), 4000)
            .then((resp) => {
                if (resp && resp.ok) {
                    const copia = resp.clone();
                    caches.open(VERSAO).then((c) => c.put(req, copia));
                }
                return resp;
            })
            .catch(async () => {
                const salvo = await caches.match(req, { ignoreSearch: true });
                if (salvo) return salvo;
                if (req.mode === 'navigate') return caches.match('/index.html');
                return Response.error();
            })
    );
});
