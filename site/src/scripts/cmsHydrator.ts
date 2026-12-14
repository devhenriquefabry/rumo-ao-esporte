import type {
  SiteCmsContent,
  SiteGalleryPhoto,
  SiteNewsItem,
  SiteStatItem,
  SiteTestimonial,
} from '../data/defaultSiteContent';

const FIRESTORE_DOC_URL =
  'https://firestore.googleapis.com/v1/projects/rumo-ao-esporte/databases/(default)/documents/site_cms/public_content';
const CACHE_KEY = 'real_site_cms_v1';
const CACHE_TTL_MS = 2 * 60 * 1000;

type FirestoreValue = {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  nullValue?: null;
  timestampValue?: string;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
};

function unwrapFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return null;
  if ('stringValue' in val) return val.stringValue ?? '';
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue ?? '';
  if ('arrayValue' in val) {
    return (val.arrayValue?.values ?? []).map((item) => unwrapFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue?.fields ?? {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = unwrapFirestoreValue(v);
    }
    return out;
  }
  return null;
}

function isSafeUrl(url: string | undefined): url is string {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:')
  );
}

// O sistema chegou a ser planejado em app.rumoaoesporte.com.br, mas foi unificado
// no mesmo domínio do site (para não quebrar o app instalado dos pais). Se algum
// link antigo com "app." for salvo no CMS, ele vira caminho relativo aqui.
const LEGACY_APP_ORIGIN = /^https?:\/\/app\.rumoaoesporte\.com\.br(?=\/|$)/i;

function normalizeHref(url: string): string {
  const trimmed = url.trim();
  if (!LEGACY_APP_ORIGIN.test(trimmed)) return trimmed;
  return trimmed.replace(LEGACY_APP_ORIGIN, '') || '/';
}

function getNestedValue(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object' && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

function renderDynamicStats(stats: SiteStatItem[] | undefined) {
  if (!Array.isArray(stats) || stats.length === 0) return;
  const container = document.querySelector<HTMLElement>('[data-cms-stats]');
  if (!container) return;

  container.replaceChildren();
  stats.forEach((item) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'impact-item';

    const valEl = document.createElement('div');
    valEl.className = 'impact-item__value';
    valEl.textContent = item.value;

    const labelEl = document.createElement('div');
    labelEl.className = 'impact-item__label';
    labelEl.textContent = item.label;

    wrapper.append(valEl, labelEl);
    container.appendChild(wrapper);
  });
}

function renderDynamicNews(news: SiteNewsItem[] | undefined) {
  if (!Array.isArray(news) || news.length === 0) return;
  const visible = news.filter((item) => item.visible !== false);
  if (visible.length === 0) return;

  const container = document.querySelector<HTMLElement>('[data-cms-news]');
  if (!container) return;

  container.replaceChildren();
  visible.forEach((item) => {
    const card = document.createElement('article');
    card.className = 'news-card';

    const media = document.createElement('div');
    media.className = 'news-card__media';
    const img = document.createElement('img');
    img.src = isSafeUrl(item.imageUrl) ? item.imageUrl : '/images/hero-copa-kids.webp';
    img.alt = item.title;
    img.loading = 'lazy';
    media.appendChild(img);

    const body = document.createElement('div');
    body.className = 'news-card__body';

    const meta = document.createElement('div');
    meta.className = 'news-card__meta';
    const cat = document.createElement('span');
    cat.textContent = item.category;
    const date = document.createElement('span');
    date.className = 'news-card__date';
    date.textContent = item.date;
    meta.append(cat, date);

    const title = document.createElement('h3');
    title.className = 'news-card__title';
    title.textContent = item.title;

    const summary = document.createElement('p');
    summary.className = 'news-card__summary';
    summary.textContent = item.summary;

    body.append(meta, title, summary);
    card.append(media, body);
    container.appendChild(card);
  });
}

function renderDynamicTestimonials(items: SiteTestimonial[] | undefined) {
  if (!Array.isArray(items)) return;
  const visible = items.filter((t) => t.visible !== false);

  // A seção só aparece quando existem depoimentos reais publicados no admin.
  const section = document.querySelector<HTMLElement>('[data-cms-testimonials-section]');
  if (section) section.hidden = visible.length === 0;
  if (visible.length === 0) return;

  const container = document.querySelector<HTMLElement>('[data-cms-testimonials]');
  if (!container) return;

  container.replaceChildren();
  visible.forEach((item) => {
    const card = document.createElement('blockquote');
    card.className = 'quote-card';

    const top = document.createElement('div');
    const mark = document.createElement('div');
    mark.className = 'quote-card__mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = '“';
    const text = document.createElement('p');
    text.className = 'quote-card__text';
    text.textContent = item.quote;
    top.append(mark, text);

    const author = document.createElement('footer');
    author.className = 'quote-card__author';
    const strong = document.createElement('strong');
    strong.textContent = item.author;
    const role = document.createElement('span');
    role.textContent = item.role;
    author.append(strong, role);

    card.append(top, author);
    container.appendChild(card);
  });
}

function createGalleryCard(photo: SiteGalleryPhoto, index: number): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'gallery-card';
  btn.dataset.lightboxSrc = isSafeUrl(photo.url) ? photo.url : '/images/hero-equipe-campo.webp';
  btn.dataset.lightboxCaption = photo.caption;
  btn.dataset.lightboxAlbum = photo.album;
  btn.dataset.album = photo.album;
  btn.dataset.index = String(index);
  btn.setAttribute('aria-label', `Ampliar foto: ${photo.caption}`);

  const img = document.createElement('img');
  img.src = btn.dataset.lightboxSrc;
  img.alt = photo.caption;
  img.loading = 'lazy';

  const overlay = document.createElement('div');
  overlay.className = 'gallery-card__overlay';

  const album = document.createElement('span');
  album.className = 'gallery-card__album';
  album.textContent = photo.event ? `${photo.event}, ${photo.album}` : photo.album;

  const caption = document.createElement('span');
  caption.className = 'gallery-card__caption';
  caption.textContent = photo.caption;

  overlay.append(album, caption);
  btn.append(img, overlay);
  return btn;
}

function renderDynamicGallery(photos: SiteGalleryPhoto[] | undefined) {
  if (!Array.isArray(photos) || photos.length === 0) return;
  const visible = photos.filter((p) => p.visible !== false && isSafeUrl(p.url));
  if (visible.length === 0) return;

  const fullGrid = document.querySelector<HTMLElement>('[data-cms-gallery-full]');
  if (fullGrid) {
    fullGrid.replaceChildren();
    visible.forEach((photo, idx) => {
      fullGrid.appendChild(createGalleryCard(photo, idx));
    });

    // Rebuild album filter buttons dynamically if custom albums exist
    const filtersWrap = document.querySelector<HTMLElement>('[data-gallery-filters]');
    if (filtersWrap) {
      const albums = ['Todas', ...Array.from(new Set(visible.map((p) => p.album).filter(Boolean)))];
      filtersWrap.replaceChildren();
      albums.forEach((album, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `category-tab${i === 0 ? ' is-active' : ''}`;
        b.dataset.albumFilter = album;
        b.textContent = album;
        filtersWrap.appendChild(b);
      });
    }
  }

  const mosaic = document.querySelector<HTMLElement>('[data-cms-gallery-mosaic]');
  if (mosaic) {
    const subset = visible.slice(0, 7);
    mosaic.replaceChildren();
    subset.forEach((photo, idx) => {
      const card = createGalleryCard(photo, idx);
      if (idx === 0) card.classList.add('mosaic-item--wide', 'mosaic-item--tall');
      if (idx === 5) card.classList.add('mosaic-item--wide');
      mosaic.appendChild(card);
    });
  }
}

function applyCmsContent(data: Partial<SiteCmsContent>) {
  // 1. Announcement bar
  if (data.announcement) {
    const bar = document.querySelector<HTMLElement>('[data-cms-announcement]');
    if (bar) {
      bar.hidden = data.announcement.enabled === false;
      const textEl = bar.querySelector<HTMLElement>('[data-cms-announcement-text]');
      if (textEl && data.announcement.text) textEl.textContent = data.announcement.text;
      const linkEl = bar.querySelector<HTMLAnchorElement>('[data-cms-announcement-link]');
      if (linkEl) {
        if (data.announcement.linkLabel) linkEl.textContent = data.announcement.linkLabel;
        if (isSafeUrl(data.announcement.linkHref)) linkEl.href = normalizeHref(data.announcement.linkHref);
      }
    }
  }

  // 2. Simple text bindings
  document.querySelectorAll<HTMLElement>('[data-cms-text]').forEach((el) => {
    const path = el.dataset.cmsText;
    if (!path) return;
    const val = getNestedValue(data, path);
    if (typeof val === 'string' && val.trim().length > 0) {
      el.textContent = val;
    }
  });

  // 3. Simple image bindings
  document.querySelectorAll<HTMLImageElement>('[data-cms-img]').forEach((img) => {
    const path = img.dataset.cmsImg;
    if (!path) return;
    const val = getNestedValue(data, path);
    if (typeof val === 'string' && isSafeUrl(val)) {
      img.src = val;
    }
  });

  // 4. Simple href bindings
  document.querySelectorAll<HTMLAnchorElement>('[data-cms-href]').forEach((a) => {
    const path = a.dataset.cmsHref;
    if (!path) return;
    const val = getNestedValue(data, path);
    if (typeof val === 'string' && isSafeUrl(val)) {
      a.href = normalizeHref(val);
    }
  });

  // 5. Hero slides override
  if (data.hero?.slides && Array.isArray(data.hero.slides) && data.hero.slides.length > 0) {
    const validSlides = data.hero.slides.filter((s) => isSafeUrl(s.imageUrl));
    const slidesWrap = document.querySelector<HTMLElement>('[data-cms-hero-slides]');
    const dotsWrap = document.querySelector<HTMLElement>('[data-cms-hero-dots]');
    if (slidesWrap && validSlides.length > 0) {
      slidesWrap.replaceChildren();
      validSlides.forEach((slide, idx) => {
        const fig = document.createElement('figure');
        fig.className = `hero-slide${idx === 0 ? ' is-active' : ''}`;
        fig.dataset.caption = slide.caption || '';
        fig.dataset.location = slide.location || 'Martins Soares — MG';
        const img = document.createElement('img');
        img.className = 'hero-slide__img';
        img.src = slide.imageUrl;
        img.alt = slide.alt || slide.caption || 'Associação Rumo ao Esporte e ao Lazer';
        img.loading = idx === 0 ? 'eager' : 'lazy';
        fig.appendChild(img);
        slidesWrap.appendChild(fig);
      });

      if (dotsWrap) {
        dotsWrap.replaceChildren();
        validSlides.forEach((_, idx) => {
          const dot = document.createElement('button');
          dot.type = 'button';
          dot.className = `hero-dot${idx === 0 ? ' is-active' : ''}`;
          dot.dataset.heroDot = String(idx);
          dot.setAttribute('aria-label', `Ver foto ${idx + 1}`);
          dotsWrap.appendChild(dot);
        });
      }
    }
  }

  // 6. Collections
  renderDynamicStats(data.stats);
  renderDynamicNews(data.news);
  renderDynamicTestimonials(data.testimonials);
  renderDynamicGallery(data.gallery);

  window.dispatchEvent(new CustomEvent('real:cms-updated'));
}

export async function initCmsHydration() {
  try {
    const cachedRaw = sessionStorage.getItem(CACHE_KEY);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as { ts: number; data: Partial<SiteCmsContent> };
      if (parsed?.data) {
        applyCmsContent(parsed.data);
        if (Date.now() - parsed.ts < CACHE_TTL_MS) {
          return;
        }
      }
    }
  } catch {
    // Ignore storage errors
  }

  try {
    const res = await fetch(FIRESTORE_DOC_URL, { cache: 'no-store' });
    if (!res.ok) return;
    const json = (await res.json()) as { fields?: Record<string, FirestoreValue> };
    if (!json.fields) return;

    const unwrapped = unwrapFirestoreValue({ mapValue: { fields: json.fields } }) as Partial<SiteCmsContent>;
    if (!unwrapped || typeof unwrapped !== 'object') return;

    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: unwrapped }));
    } catch {
      // Ignore quota errors
    }

    applyCmsContent(unwrapped);
  } catch {
    // Offline or Firestore doc not created yet — static SSR defaults remain cleanly intact
  }
}
