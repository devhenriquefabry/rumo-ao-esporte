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
  },
});
