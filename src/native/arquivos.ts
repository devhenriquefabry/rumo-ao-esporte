import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const EXTENSOES: Record<string, string> = {
    'application/pdf': 'pdf',
    'application/zip': 'zip',
    'application/x-zip-compressed': 'zip',
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'text/csv': 'csv',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    'application/vnd.ms-excel': 'xls',
};

const nomeSeguro = (nome: string, tipo: string) => {
    const limpo = (nome || 'arquivo')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^\w.-]+/g, '_')
        .replace(/_+/g, '_')
        .slice(0, 120) || 'arquivo';
    if (/\.[a-z0-9]{2,5}$/i.test(limpo)) return limpo;
    const ext = EXTENSOES[tipo.split(';')[0].trim()] ?? 'bin';
    return `${limpo}.${ext}`;
};

const blobParaBase64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => {
        const resultado = String(leitor.result);
        resolve(resultado.slice(resultado.indexOf(',') + 1));
    };
    leitor.onerror = () => reject(leitor.error);
    leitor.readAsDataURL(blob);
});

const foiCancelado = (erro: unknown) => /cancel/i.test(String((erro as Error)?.message ?? erro));

/**
 * Substitui o "download" do navegador dentro do app: grava o arquivo no cache
 * do aparelho e abre a folha de compartilhamento nativa, de onde o usuário
 * salva em Arquivos/Drive, manda pelo WhatsApp, imprime etc.
 */
export async function compartilharBlob(blob: Blob, nome: string) {
    const arquivo = nomeSeguro(nome, blob.type || '');
    const caminho = `compartilhar/${Date.now()}-${arquivo}`;

    await Filesystem.writeFile({
        path: caminho,
        data: await blobParaBase64(blob),
        directory: Directory.Cache,
        recursive: true,
    });
    const { uri } = await Filesystem.getUri({ path: caminho, directory: Directory.Cache });

    try {
        await Share.share({ title: arquivo, files: [uri] });
    } catch (erro) {
        if (!foiCancelado(erro)) throw erro;
    }
}

/** Mesma coisa a partir de uma URL (blob:, data: ou http). */
export async function compartilharUrl(url: string, nome: string) {
    const resposta = await fetch(url);
    if (!resposta.ok) throw new Error(`Falha ao baixar o arquivo (${resposta.status}).`);
    await compartilharBlob(await resposta.blob(), nome);
}
