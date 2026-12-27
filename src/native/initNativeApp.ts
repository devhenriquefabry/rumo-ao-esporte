import { registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { AppLauncher } from '@capacitor/app-launcher';
import { IS_NATIVE_APP, NATIVE_PLATFORM } from './plataforma';
import { compartilharUrl } from './arquivos';

/**
 * Ajustes que só valem dentro do app das lojas (Capacitor). No navegador esta
 * função não faz nada.
 *
 * O sistema foi escrito para o navegador: baixa PDFs com <a download>, abre
 * WhatsApp/Instagram com window.open e imprime em janelas novas. Num WebView
 * nada disso funciona sozinho, então interceptamos esses pontos aqui, uma vez,
 * em vez de mexer em cada tela.
 */

const TELAS_RAIZ = new Set(['/', '/aluno/login', '/aluno/dashboard', '/professor/turmas', '/admin/dashboard', '/admin/login']);

// Plugin nosso, dentro de ios/ (CapacitorView.swift) e android/ (ImpressaoPlugin.java).
const Impressao = registerPlugin<{ imprimir(opcoes: { titulo: string }): Promise<void> }>('Impressao');

let iniciado = false;

const abrirFora = (url: string) => {
    AppLauncher.openUrl({ url }).catch((erro) => console.error('[App] Não foi possível abrir o link.', url, erro));
};

const baixar = (url: string, nome: string) => {
    compartilharUrl(url, nome).catch((erro) => {
        console.error('[App] Falha ao salvar arquivo.', erro);
        // Arquivo remoto que não deu para baixar (ex.: CORS): abre no navegador.
        if (/^https?:/i.test(url)) abrirFora(url);
    });
};

const resolver = (href: string) => {
    try {
        return new URL(href, window.location.href);
    } catch {
        return null;
    }
};

/** Decide o destino de um link. true = já tratado (o WebView não deve seguir). */
const tratarLink = (href: string, opcoes: { download?: string | null; novaJanela?: boolean }) => {
    const url = resolver(href);
    if (!url) return false;

    if (url.protocol === 'blob:' || url.protocol === 'data:') {
        if (opcoes.download === undefined || opcoes.download === null) {
            if (!opcoes.novaJanela) return false;
        }
        baixar(url.href, opcoes.download || 'arquivo');
        return true;
    }

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        // whatsapp:, tel:, mailto:, intent: etc. vão para o sistema.
        abrirFora(url.href);
        return true;
    }

    if (url.origin !== window.location.origin) {
        if (opcoes.download !== undefined && opcoes.download !== null) {
            baixar(url.href, opcoes.download || url.pathname.split('/').pop() || 'arquivo');
        } else {
            abrirFora(url.href);
        }
        return true;
    }

    if (opcoes.download !== undefined && opcoes.download !== null) {
        baixar(url.href, opcoes.download || url.pathname.split('/').pop() || 'arquivo');
        return true;
    }

    if (opcoes.novaJanela) {
        // Link interno com target=_blank: no app não existem abas, abre na mesma tela.
        window.location.assign(url.href);
        return true;
    }

    return false;
};

const tratarAncora = (a: HTMLAnchorElement) => {
    const href = a.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return false;
    return tratarLink(a.href, {
        download: a.hasAttribute('download') ? a.getAttribute('download') : null,
        novaJanela: a.target === '_blank',
    });
};

const interceptarLinksEDownloads = () => {
    // Cliques reais do usuário em <a>.
    document.addEventListener('click', (evento) => {
        if (evento.defaultPrevented) return;
        const alvo = evento.target as Element | null;
        const a = alvo?.closest?.('a');
        if (a instanceof HTMLAnchorElement && tratarAncora(a)) evento.preventDefault();
    }, true);

    // jsPDF (doc.save) e file-saver (saveAs) criam um <a download> solto e
    // disparam o clique por código, sem passar pelo document.
    const clickOriginal = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
        if (tratarAncora(this)) return;
        clickOriginal.call(this);
    };

    const dispatchOriginal = EventTarget.prototype.dispatchEvent;
    EventTarget.prototype.dispatchEvent = function (this: EventTarget, evento: Event) {
        if (evento.type === 'click' && this instanceof HTMLAnchorElement && !this.isConnected && tratarAncora(this)) {
            return false;
        }
        return dispatchOriginal.call(this, evento);
    };

    window.open = ((url?: string | URL, target?: string) => {
        const href = url ? String(url) : '';
        // Janelas em branco para impressão não existem no app; as telas já
        // tratam o retorno null.
        if (!href || href === 'about:blank') return null;

        const destino = resolver(href);
        if (!destino) return null;

        if (destino.protocol === 'blob:' || destino.protocol === 'data:') {
            baixar(destino.href, 'arquivo');
            // Quem abre um PDF em "nova aba" só confere se a aba abriu.
            return { closed: false, close() { /* nada */ }, focus() { /* nada */ } } as unknown as Window;
        }

        if (destino.origin === window.location.origin && destino.protocol.startsWith('http')) {
            window.location.assign(destino.href);
            return window;
        }

        void target;
        abrirFora(destino.href);
        return null;
    }) as typeof window.open;
};

/** O WebView ignora window.print(); usa a impressão do celular. */
const configurarImpressao = () => {
    window.print = () => {
        Impressao.imprimir({ titulo: document.title || 'Rumo ao Esporte' })
            .catch((erro) => console.error('[App] Falha ao imprimir.', erro));
    };
};

const configurarBotaoVoltar = () => {
    if (NATIVE_PLATFORM !== 'android') return;
    App.addListener('backButton', ({ canGoBack }) => {
        if (TELAS_RAIZ.has(window.location.pathname) || !canGoBack) {
            App.minimizeApp();
            return;
        }
        window.history.back();
    });
};

export function initNativeApp() {
    if (!IS_NATIVE_APP || iniciado) return;
    iniciado = true;

    document.documentElement.classList.add('rae-native-app', `rae-native-${NATIVE_PLATFORM}`);

    // Service worker do PWA não tem função dentro do app (os arquivos já vêm no pacote).
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistrations()
            .then((regs) => regs.forEach((reg) => reg.unregister()))
            .catch(() => { /* sem service worker */ });
    }

    interceptarLinksEDownloads();
    configurarImpressao();
    configurarBotaoVoltar();
}
