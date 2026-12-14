import { initCmsHydration } from './cmsHydrator';

function setupHeaderAndMenus() {
  const header = document.querySelector<HTMLElement>('[data-site-header]');
  if (header) {
    const syncScroll = () => {
      header.classList.toggle('is-scrolled', window.scrollY > 36);
    };
    syncScroll();
    window.addEventListener('scroll', syncScroll, { passive: true });
  }

  // Na home, o botão do WhatsApp só aparece depois da capa, para não cobrir as fotos.
  const hero = document.querySelector<HTMLElement>('[data-hero]');
  if (hero) {
    const root = document.documentElement;
    root.classList.add('has-hero');
    const syncFab = () => {
      root.classList.toggle('fab-visible', window.scrollY > hero.offsetHeight * 0.6);
    };
    syncFab();
    window.addEventListener('scroll', syncFab, { passive: true });
  }

  // Portal "Entrar" dropdown
  const portalMenu = document.querySelector<HTMLElement>('[data-portal-menu]');
  const portalTrigger = document.querySelector<HTMLButtonElement>('[data-portal-trigger]');
  if (portalMenu && portalTrigger) {
    const setOpen = (open: boolean) => {
      portalMenu.classList.toggle('is-open', open);
      portalTrigger.setAttribute('aria-expanded', String(open));
    };

    portalTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = !portalMenu.classList.contains('is-open');
      setOpen(next);
    });

    document.addEventListener('click', (e) => {
      if (!portalMenu.contains(e.target as Node)) {
        setOpen(false);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') setOpen(false);
    });
  }

  // Mobile drawer
  const drawer = document.querySelector<HTMLElement>('[data-mobile-drawer]');
  const openBtn = document.querySelector<HTMLButtonElement>('[data-drawer-open]');
  const closeBtns = document.querySelectorAll<HTMLElement>('[data-drawer-close]');
  if (drawer && openBtn) {
    const setDrawer = (open: boolean) => {
      drawer.classList.toggle('is-open', open);
      drawer.setAttribute('aria-hidden', String(!open));
      openBtn.setAttribute('aria-expanded', String(open));
      document.body.style.overflow = open ? 'hidden' : '';
    };

    openBtn.addEventListener('click', () => setDrawer(true));
    closeBtns.forEach((btn) => btn.addEventListener('click', () => setDrawer(false)));
    drawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setDrawer(false));
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && drawer.classList.contains('is-open')) {
        setDrawer(false);
      }
    });
  }
}

function setupScrollReveals() {
  // [data-anatomy]: logo/escudo com anotações — as linhas se desenham ao aparecer
  const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal], [data-anatomy]'));
  if (nodes.length === 0) return;

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced || !('IntersectionObserver' in window)) {
    nodes.forEach((n) => n.classList.add('is-revealed'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const el = entry.target as HTMLElement;
          const delay = el.dataset.revealDelay;
          if (delay) el.style.setProperty('--reveal-delay', `${delay}ms`);
          el.classList.add('is-revealed');
          observer.unobserve(el);
        }
      });
    },
    { threshold: 0.2, rootMargin: '0px 0px -60px 0px' }
  );

  nodes.forEach((node) => observer.observe(node));
}

function setupCounters() {
  const counters = Array.from(document.querySelectorAll<HTMLElement>('[data-count-to]'));
  if (counters.length === 0) return;

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const animate = (el: HTMLElement) => {
    const target = Number(el.dataset.countTo || '0');
    const suffix = el.dataset.countSuffix || '';
    if (prefersReduced || isNaN(target)) {
      el.textContent = `${target}${suffix}`;
      return;
    }

    const duration = 1100;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const current = Math.round(target * eased);
      el.textContent = `${current}${suffix}`;
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  if (!('IntersectionObserver' in window)) {
    counters.forEach(animate);
    return;
  }

  const obs = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          animate(e.target as HTMLElement);
          obs.unobserve(e.target);
        }
      });
    },
    { threshold: 0.35 }
  );

  counters.forEach((el) => obs.observe(el));
}

let heroTimer: number | undefined;
function setupHeroSlideshow() {
  if (heroTimer) {
    window.clearInterval(heroTimer);
    heroTimer = undefined;
  }

  const hero = document.querySelector<HTMLElement>('[data-hero]');
  if (!hero) return;

  const slides = Array.from(hero.querySelectorAll<HTMLElement>('.hero-slide'));
  const dots = Array.from(hero.querySelectorAll<HTMLButtonElement>('[data-hero-dot]'));
  const captionEl = hero.querySelector<HTMLElement>('[data-hero-caption]');
  const locationEl = hero.querySelector<HTMLElement>('[data-hero-location]');
  const prevBtn = hero.querySelector<HTMLButtonElement>('[data-hero-prev]');
  const nextBtn = hero.querySelector<HTMLButtonElement>('[data-hero-next]');

  if (slides.length <= 1) return;

  let index = 0;
  let paused = false;

  const show = (nextIndex: number) => {
    index = (nextIndex + slides.length) % slides.length;
    slides.forEach((s, i) => s.classList.toggle('is-active', i === index));
    dots.forEach((d, i) => d.classList.toggle('is-active', i === index));

    const active = slides[index];
    if (captionEl && active.dataset.caption) captionEl.textContent = active.dataset.caption;
    if (locationEl && active.dataset.location) locationEl.textContent = active.dataset.location;
  };

  show(0);

  dots.forEach((dot, i) => {
    dot.addEventListener('click', () => show(i));
  });
  prevBtn?.addEventListener('click', () => show(index - 1));
  nextBtn?.addEventListener('click', () => show(index + 1));

  hero.addEventListener('mouseenter', () => {
    paused = true;
  });
  hero.addEventListener('mouseleave', () => {
    paused = false;
  });

  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    heroTimer = window.setInterval(() => {
      if (!paused) show(index + 1);
    }, 6500);
  }
}

function setupCategoryTabs() {
  const wraps = document.querySelectorAll<HTMLElement>('[data-category-tabs-root]');
  wraps.forEach((root) => {
    const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-cat-tab]'));
    const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-cat-panel]'));
    if (tabs.length === 0) return;

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.catTab;
        tabs.forEach((t) => {
          const active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', String(active));
        });
        panels.forEach((p) => {
          const active = p.dataset.catPanel === target;
          p.classList.toggle('is-active', active);
        });
      });
    });
  });
}

function setupFaqAccordions() {
  const items = document.querySelectorAll<HTMLElement>('[data-faq-item]');
  items.forEach((item) => {
    const btn = item.querySelector<HTMLButtonElement>('[data-faq-trigger]');
    if (!btn) return;
    btn.addEventListener('click', () => {
      const next = !item.classList.contains('is-open');
      item.classList.toggle('is-open', next);
      btn.setAttribute('aria-expanded', String(next));
    });
  });
}

function setupGalleryFiltersAndLightbox() {
  // Album filters on /galeria
  const filtersContainer = document.querySelector<HTMLElement>('[data-gallery-filters]');
  if (filtersContainer) {
    filtersContainer.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-album-filter]');
      if (!btn) return;
      const selected = btn.dataset.albumFilter || 'Todas';

      filtersContainer
        .querySelectorAll<HTMLButtonElement>('[data-album-filter]')
        .forEach((b) => b.classList.toggle('is-active', b === btn));

      document.querySelectorAll<HTMLElement>('[data-cms-gallery-full] [data-album]').forEach((card) => {
        const show = selected === 'Todas' || card.dataset.album === selected;
        card.style.display = show ? '' : 'none';
      });
    });
  }

  // Lightbox modal (delegated so dynamically added CMS photos also work!)
  const lightbox = document.querySelector<HTMLElement>('[data-lightbox]');
  if (!lightbox) return;

  const imgEl = lightbox.querySelector<HTMLImageElement>('[data-lightbox-img]');
  const captionEl = lightbox.querySelector<HTMLElement>('[data-lightbox-caption]');
  const counterEl = lightbox.querySelector<HTMLElement>('[data-lightbox-counter]');
  const closeBtn = lightbox.querySelector<HTMLButtonElement>('[data-lightbox-close]');
  const prevBtn = lightbox.querySelector<HTMLButtonElement>('[data-lightbox-prev]');
  const nextBtn = lightbox.querySelector<HTMLButtonElement>('[data-lightbox-next]');

  let currentItems: HTMLElement[] = [];
  let currentIdx = 0;

  const renderAt = (idx: number) => {
    if (currentItems.length === 0) return;
    currentIdx = (idx + currentItems.length) % currentItems.length;
    const item = currentItems[currentIdx];
    const src = item.dataset.lightboxSrc || '';
    const cap = item.dataset.lightboxCaption || '';
    const album = item.dataset.lightboxAlbum || '';

    if (imgEl) {
      imgEl.src = src;
      imgEl.alt = cap;
    }
    if (captionEl) {
      captionEl.textContent = album ? `${album} — ${cap}` : cap;
    }
    if (counterEl) {
      counterEl.textContent = `${currentIdx + 1} / ${currentItems.length}`;
    }
  };

  const close = () => {
    lightbox.classList.remove('is-open');
    lightbox.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  };

  if (!lightbox.dataset.bound) {
    lightbox.dataset.bound = 'true';

    document.addEventListener('click', (e) => {
      const trigger = (e.target as HTMLElement).closest<HTMLElement>('[data-lightbox-src]');
      if (!trigger) return;

      const scope = trigger.closest('[data-cms-gallery-full], [data-cms-gallery-mosaic], main') || document;
      currentItems = Array.from(scope.querySelectorAll<HTMLElement>('[data-lightbox-src]')).filter(
        (el) => el.style.display !== 'none'
      );
      const foundIdx = currentItems.indexOf(trigger);
      currentIdx = foundIdx >= 0 ? foundIdx : 0;

      renderAt(currentIdx);
      lightbox.classList.add('is-open');
      lightbox.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      closeBtn?.focus();
    });

    closeBtn?.addEventListener('click', close);
    prevBtn?.addEventListener('click', () => renderAt(currentIdx - 1));
    nextBtn?.addEventListener('click', () => renderAt(currentIdx + 1));

    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox) close();
    });

    document.addEventListener('keydown', (e) => {
      if (!lightbox.classList.contains('is-open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') renderAt(currentIdx - 1);
      if (e.key === 'ArrowRight') renderAt(currentIdx + 1);
    });
  }
}

function setupContactForm() {
  const form = document.querySelector<HTMLFormElement>('[data-contact-whatsapp-form]');
  if (!form) return;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const nome = String(data.get('nome') || '').trim();
    const telefone = String(data.get('telefone') || '').trim();
    const assunto = String(data.get('assunto') || '').trim();
    const mensagem = String(data.get('mensagem') || '').trim();

    if (!nome || !mensagem) return;

    const numeroDestino = form.dataset.whatsappNumber || '5533999786088';
    const texto = [
      `Olá, equipe da Associação Rumo ao Esporte e ao Lazer (REAL)!`,
      ``,
      `*Nome:* ${nome}`,
      telefone ? `*Telefone:* ${telefone}` : '',
      assunto ? `*Assunto:* ${assunto}` : '',
      `*Mensagem:* ${mensagem}`,
    ]
      .filter(Boolean)
      .join('\n');

    const url = `https://wa.me/${numeroDestino}?text=${encodeURIComponent(texto)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  });
}

document.addEventListener('DOMContentLoaded', () => {
  setupHeaderAndMenus();
  setupScrollReveals();
  setupCounters();
  setupHeroSlideshow();
  setupCategoryTabs();
  setupFaqAccordions();
  setupGalleryFiltersAndLightbox();
  setupContactForm();

  window.addEventListener('real:cms-updated', () => {
    setupHeroSlideshow();
  });

  void initCmsHydration();
});
