import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://rumoaoesporte.com.br',
  trailingSlash: 'never',
  compressHTML: true,
  integrations: [
    sitemap({
      changefreq: 'weekly',
      priority: 0.8,
      lastmod: new Date(),
      filter: (page) => !page.endsWith('/404') && !page.endsWith('/404/'),
    }),
  ],
  build: {
    inlineStylesheets: 'auto',
    // Gera "sobre.html" (e não "sobre/index.html"): o Firebase Hosting serve
    // /sobre com cleanUrls, sem redirecionar para barra final. O build unificado
    // (scripts/build-hosting.mjs) junta estes arquivos com o app React em dist/.
    format: 'file',
  },
});
