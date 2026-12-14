import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { DEFAULT_SITE_CMS_CONTENT, type SiteCmsContent } from '../types/siteCms';

const SITE_CMS_COLLECTION = 'site_cms';
const SITE_CMS_DOC_ID = 'public_content';

const cloneDefaults = (): SiteCmsContent =>
  JSON.parse(JSON.stringify(DEFAULT_SITE_CMS_CONTENT)) as SiteCmsContent;

// O sistema foi unificado no mesmo domínio do site (rumoaoesporte.com.br). Links
// antigos para app.rumoaoesporte.com.br viram caminhos relativos ao carregar.
const LEGACY_APP_ORIGIN = /^https?:\/\/app\.rumoaoesporte\.com\.br(?=\/|$)/i;

function normalizeLegacyHref(url: string | undefined): string {
  if (!url) return url ?? '';
  const trimmed = url.trim();
  if (!LEGACY_APP_ORIGIN.test(trimmed)) return url;
  return trimmed.replace(LEGACY_APP_ORIGIN, '') || '/';
}

function normalizeLinks(content: SiteCmsContent): SiteCmsContent {
  const portalLinks = { ...content.portalLinks };
  (['registrationUrl', 'studentLoginUrl', 'eventsUrl', 'teacherUrl', 'adminLoginUrl'] as const).forEach(
    (key) => {
      portalLinks[key] = normalizeLegacyHref(portalLinks[key]);
    },
  );
  if (LEGACY_APP_ORIGIN.test(portalLinks.appBaseUrl || '')) {
    portalLinks.appBaseUrl = 'https://rumoaoesporte.com.br';
  }
  return {
    ...content,
    announcement: { ...content.announcement, linkHref: normalizeLegacyHref(content.announcement.linkHref) },
    hero: {
      ...content.hero,
      primaryCtaHref: normalizeLegacyHref(content.hero.primaryCtaHref),
      secondaryCtaHref: normalizeLegacyHref(content.hero.secondaryCtaHref),
    },
    portalLinks,
  };
}

export async function fetchSiteCmsContent(): Promise<SiteCmsContent> {
  const defaults = cloneDefaults();
  try {
    const snap = await getDoc(doc(db, SITE_CMS_COLLECTION, SITE_CMS_DOC_ID));
    if (!snap.exists()) return defaults;
    const raw = snap.data() as Partial<SiteCmsContent>;

    return normalizeLinks({
      announcement: { ...defaults.announcement, ...(raw.announcement || {}) },
      hero: {
        ...defaults.hero,
        ...(raw.hero || {}),
        slides:
          Array.isArray(raw.hero?.slides) && raw.hero.slides.length > 0
            ? raw.hero.slides
            : defaults.hero.slides,
      },
      stats: Array.isArray(raw.stats) && raw.stats.length > 0 ? raw.stats : defaults.stats,
      sectionPhotos: { ...defaults.sectionPhotos, ...(raw.sectionPhotos || {}) },
      gallery: Array.isArray(raw.gallery) ? raw.gallery : defaults.gallery,
      news: Array.isArray(raw.news) ? raw.news : defaults.news,
      testimonials: Array.isArray(raw.testimonials) ? raw.testimonials : defaults.testimonials,
      contact: { ...defaults.contact, ...(raw.contact || {}) },
      portalLinks: { ...defaults.portalLinks, ...(raw.portalLinks || {}) },
      updatedAt: raw.updatedAt,
    });
  } catch (err) {
    console.error('[SiteCMS] Erro ao buscar conteúdo do site:', err);
    return defaults;
  }
}

export async function saveSiteCmsContent(content: SiteCmsContent): Promise<void> {
  const payload: SiteCmsContent = {
    ...normalizeLinks(content),
    updatedAt: Date.now(),
  };
  await setDoc(doc(db, SITE_CMS_COLLECTION, SITE_CMS_DOC_ID), payload);
}

/**
 * Redimensiona a imagem até maxWidth=1600 mantendo nitidez e garantindo tamanho < 5MB
 * antes de enviar ao Worker R2 (mesmo endpoint já usado pelo sistema).
 */
async function prepareSiteImageBlob(file: File): Promise<{ blob: Blob; filename: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const MAX_DIM = 1600;
        let width = img.width;
        let height = img.height;

        if (width > height && width > MAX_DIM) {
          height = Math.round((height * MAX_DIM) / width);
          width = MAX_DIM;
        } else if (height >= width && height > MAX_DIM) {
          width = Math.round((width * MAX_DIM) / height);
          height = MAX_DIM;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Falha ao inicializar canvas de imagem'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        const isPng = file.type === 'image/png';
        const outputMime = isPng ? 'image/png' : 'image/jpeg';
        const quality = isPng ? 0.88 : 0.84;

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Falha ao comprimir imagem'));
              return;
            }
            const cleanBase = file.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
            const ext = isPng ? 'png' : 'jpg';
            resolve({ blob, filename: `${cleanBase || 'foto'}.${ext}` });
          },
          outputMime,
          quality
        );
      };
      img.onerror = () => reject(new Error('Arquivo de imagem inválido ou corrompido.'));
      img.src = ev.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Erro ao ler arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadSiteImage(file: File, slot: string): Promise<string> {
  const { blob, filename } = await prepareSiteImageBlob(file);
  const formData = new FormData();
  formData.append('file', blob, filename);
  formData.append('folder', `site_real_cms_${slot}`);

  const workerUrl =
    import.meta.env.VITE_WORKER_URL ||
    'https://rumo-ao-esporte-whatsapp-proxy.rumoaoesporte.workers.dev';
  const res = await fetch(`${workerUrl}/images/upload`, {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    throw new Error(`Falha no envio da imagem (HTTP ${res.status})`);
  }

  const data = (await res.json()) as { data?: { url?: string }; url?: string };
  const url = data.data?.url || data.url;
  if (!url) {
    throw new Error('URL da imagem não retornada pelo servidor.');
  }
  return url;
}

export function resolvePreviewImageUrl(url: string): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  if (url.startsWith('/')) return `https://rumoaoesporte.com.br${url}`;
  return url;
}
