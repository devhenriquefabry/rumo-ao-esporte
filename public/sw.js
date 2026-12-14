const CACHE_VERSION = 'rae-pwa-v15';
const APP_SHELL_CACHE = `${CACHE_VERSION}-shell`;
const STATIC_CACHE = `${CACHE_VERSION}-static`;

// "/" NÃO entra aqui: desde a v15 a raiz do domínio é o site institucional
// (HTML estático), não o app. O app React é servido em todas as rotas do
// sistema (/aluno/*, /admin/*, /professor/*, /eventos/*, /chamada/*, /inscricao),
// então /aluno/login e /aluno/dashboard já guardam a "casca" do app.
const APP_SHELL = [
    '/aluno/login',
    '/aluno/dashboard',
    '/offline.html',
    '/manifest.webmanifest',
    '/rumo-ao-esporte-logo.png',
    '/pwa/icon-192.png',
    '/pwa/icon-512.png',
    '/pwa/icon-maskable-512.png',
    '/pwa/apple-touch-icon.png'
];

// Rotas atendidas pelo app React (as demais são páginas do site institucional).
const SYSTEM_PATH_PREFIXES = [
    '/aluno',
    '/admin',
    '/professor',
    '/eventos',
    '/chamada',
    '/chamada-v2',
    '/inscricao',
    '/solicitar-sistema-escola',
    '/solicitacoes-sistema-escola'
];

const isSystemPath = (pathname) => SYSTEM_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
);

// O Firebase Hosting usa cleanUrls (ex.: /offline.html -> /offline). Uma resposta
// que veio de redirecionamento não pode ser entregue a uma navegação, então
// guardamos uma cópia "limpa" dela.
const toCacheableResponse = async (response) => {
    if (!response.redirected) return response;

    const body = await response.blob();
    return new Response(body, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers
    });
};

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(APP_SHELL_CACHE);

        await Promise.all(APP_SHELL.map(async (url) => {
            try {
                const response = await fetch(new Request(url, { cache: 'reload' }));
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                await cache.put(url, await toCacheableResponse(response));
            } catch (error) {
                console.warn(`[PWA] Não foi possível pré-carregar ${url}.`, error);
            }
        }));

        // Não chama skipWaiting aqui: a versão nova fica aguardando até o usuário
        // aceitar no aviso "Nova versão disponível" (evita trocar o código embaixo
        // de uma tela em uso, ex: no meio de um cadastro).
    })());
});

// Enviado pelo aviso de nova versão quando o usuário clica em "Recarregar".
self.addEventListener('message', (event) => {
    if (event.data?.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const cacheNames = await caches.keys();

        await Promise.all(
            cacheNames
                .filter((cacheName) => ![APP_SHELL_CACHE, STATIC_CACHE].includes(cacheName))
                .map((cacheName) => caches.delete(cacheName))
        );

        await self.clients.claim();
    })());
});

const networkFirstNavigation = async (request) => {
    const cache = await caches.open(APP_SHELL_CACHE);

    try {
        // 'reload' ignora o cache HTTP do navegador: garante que um deploy novo
        // chegue no app instalado sem esperar o Cache-Control expirar.
        const response = await fetch(request, { cache: 'reload' });

        if (response.ok && !response.redirected) {
            await cache.put(request, response.clone());
        }

        return response;
    } catch {
        const cached = await cache.match(request);
        if (cached) return cached;

        const { pathname } = new URL(request.url);

        // Sem internet numa tela do sistema: abre a casca do app (o React mostra
        // os dados que já tiver). Numa página do site: tela de "sem conexão".
        if (isSystemPath(pathname)) {
            return (await cache.match('/aluno/dashboard'))
                || (await cache.match('/aluno/login'))
                || (await cache.match('/offline.html'));
        }

        return (await cache.match('/offline.html'))
            || (await cache.match('/aluno/dashboard'));
    }
};

const cacheFirstStaticAsset = async (request) => {
    const cache = await caches.open(STATIC_CACHE);
    const cachedResponse = await cache.match(request);

    if (cachedResponse) return cachedResponse;

    const response = await fetch(request);

    if (response.ok && response.type === 'basic') {
        await cache.put(request, response.clone());
    }

    return response;
};

self.addEventListener('fetch', (event) => {
    const { request } = event;

    if (request.method !== 'GET') return;

    const url = new URL(request.url);

    // Dados de autenticação e pagamentos são externos e nunca entram no cache do app.
    if (url.origin !== self.location.origin) return;

    if (request.mode === 'navigate') {
        event.respondWith(networkFirstNavigation(request));
        return;
    }

    if (['script', 'style', 'image', 'font'].includes(request.destination)) {
        event.respondWith(cacheFirstStaticAsset(request));
    }
});
