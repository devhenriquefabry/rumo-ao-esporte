# Documentação Técnica — Site Institucional e Painel CMS (Associação REAL)

> **Status atual:** **Somente em prévia / desenvolvimento** (branch `preview-site-institucional`).
> A branch `main`, o domínio oficial `https://rumoaoesporte.com.br` e o aplicativo PWA instalado nos celulares dos pais **não foram alterados**.

---

## 1. Resumo do que foi desenvolvido

Para posicionar a **Associação Rumo ao Esporte e ao Lazer (REAL)** no Google (especialmente em buscas locais em Martins Soares-MG e região) sem interferir no sistema de gestão existente, foram construídos dois módulos integrados dentro deste mesmo repositório:

1. **Site Institucional de alta performance (`site/`)** — construído com **Astro (SSG)** e **CSS puro (Vanilla CSS)**, gerando HTML estático pré-renderizado, otimizado para SEO, animações suaves e fotos reais da associação.
2. **Painel CMS sem programador (`/admin/site`)** — nova tela dentro do painel administrativo React já existente, permitindo que a equipe troque fotos da capa, galeria, seções, notícias, depoimentos, avisos e links em tempo real usando o Firestore e o mesmo upload de imagens (Cloudflare R2) do sistema.

### Links e Branches de Prévia (Isolados da Produção)

- **Branch com o código-fonte completo:** `preview-site-institucional`
- **Prévia navegável temporária (GitHub Pages):** `https://devhenriquefabry.github.io/rumo-ao-esporte/` *(branch `gh-pages`, totalmente isolada do domínio `rumoaoesporte.com.br` e do Firebase Hosting)*

---

## 2. Identidade Visual e Materiais Reais Utilizados

Todo o conteúdo institucional, jurídico e visual foi extraído de fontes oficiais do repositório e da pasta **`02 - MARKETING`** do Google Drive da associação:

- **Dados oficiais** (`public/estatuto-social-real.pdf` e contratos do sistema):
  - Razão Social: **Associação Rumo ao Esporte e ao Lazer (REAL)**
  - Fundação: **10 de abril de 2025** • Presidente: **Marcello Emerick Pechara**
  - CNPJ: **60.642.277/0001-40** • Registro: Comarca de Manhumirim/MG
  - Sede: **Av. Cota Emerick, nº 87, Centro — Martins Soares/MG — CEP 36972-000**
  - Contatos: WhatsApp `(33) 99978-6088` • E-mail `rumoaoesporte@gmail.com` • Instagram `@rumoaoesporte2025`
- **Paleta oficial** (`NOSSA LOGO/PADRÃO DE CORES E FONTES.jpg`):
  - Azul Escuro `#003366` (Confiança, seriedade)
  - Verde `#28A745` (Esperança, ação)
  - Dourado `#D4A017` (Superação, virtude)
  - Preto `#000000` (Força, determinação) e Branco `#FFFFFF` (Paz, pureza)
- **Tipografia:** `Unbounded` (títulos), `Plus Jakarta Sans` (subtítulos/UI) e `Merriweather Sans` (corpo).
- **Mídia otimizada (`site/public/`):**
  - Escudo 3D com fundo removido (`site/public/brand/escudo-real.webp`), favicon e `apple-touch-icon.png`.
  - **24 fotografias reais** convertidas para WebP com correção de orientação EXIF e remoção de marca d'água (`1ª Copa Kids de Pinheiro de Minas`, `3º Torneio do Marcão - Alto Caparaó`, `Amistosos de Manhumirim, Reduto e Ubá`, `Páscoa` e ensaio oficial dos atletas).
  - Todos os **12 patrocinadores** (`site/public/patrocinadores/`) + proposta comercial oficial (`PROPOSTA COMERCIAL (1).pdf`).
  - Estatuto Social completo em `site/public/docs/estatuto-social-real.pdf`.
  - Imagem Open Graph dedicada `site/public/og-real.jpg` (1200×630) para compartilhamentos no WhatsApp, Google e Instagram.

---

## 3. Mapa Completo de Arquivos Criados e Alterados

### 3.1. Site Institucional (`site/`)

| Arquivo / Pasta | Função |
| :--- | :--- |
| `site/package.json` e `site/astro.config.mjs` | Configuração do Astro SSG com domínio canônico `https://rumoaoesporte.com.br` e `@astrojs/sitemap`. |
| `site/tsconfig.json` | Configuração TypeScript estrita do projeto Astro. |
| `site/firebase.json` | Configuração de hospedagem estática, cache de assets e redirecionamentos de referência. |
| `site/DEPLOY_DOMINIO.md` | Guia de publicação, Registro.br, Search Console e Google Perfil da Empresa. |
| `site/public/robots.txt` | Libera indexação e aponta para `sitemap-index.xml`. |
| `site/public/images/*.webp` | 24 fotografias reais otimizadas em WebP. |
| `site/public/brand/*`, `patrocinadores/*`, `docs/*` | Escudo transparente, logos dos 12 patrocinadores e Estatuto PDF. |
| `site/src/styles/tokens.css` | Variáveis de cor, tipografia, espaçamento, sombras e z-index. |
| `site/src/styles/base.css` | Reset, hierarquia tipográfica, containers e enquadramento de retratos. |
| `site/src/styles/components.css` | Todos os componentes responsivos (header, drawer, hero, tabs, mosaico, lightbox, marquee, FAQ, footer, WhatsApp FAB). |
| `site/src/styles/animations.css` | Scroll reveal (`[data-reveal]`), Ken Burns no carrossel da capa, marquee contínuo e suporte a `prefers-reduced-motion`. |
| `site/src/data/defaultSiteContent.ts` | Conteúdo padrão tipado (`SiteCmsContent`) usado na geração estática (SSR/SSG) e como fallback do CMS. |
| `site/src/scripts/cmsHydrator.ts` | Leitor leve (sem SDK do Firebase) que consulta `site_cms/public_content` via Firestore REST API com cache em `sessionStorage` (2 min) e aplica atualizações feitas no `/admin/site`. |
| `site/src/scripts/interactions.ts` | Carrossel da capa, contadores animados, abas de categorias, menu dropdown **Entrar**, drawer mobile, filtros de álbum da galeria, Lightbox com teclado (`←`/`→`/`Esc`), acordeão de FAQ e formulário WhatsApp. |
| `site/src/layouts/BaseLayout.astro` | Estrutura base, meta tags SEO/Open Graph, Schema.org (`SportsOrganization` + `LocalBusiness` + `NGO`), faixa de aviso CMS e modal Lightbox. |
| `site/src/components/SiteHeader.astro` | Cabeçalho fixo com menu **Entrar** (Portal do Responsável, Eventos, Professor e Admin) e botão **Faça Parte**. |
| `site/src/components/SiteFooter.astro` | Rodapé completo com CNPJ, endereço em Martins Soares-MG, contatos e links institucionais/sistema. |

### 3.2. Páginas Criadas (`site/src/pages/`)

1. **`/` (`index.astro`)** — Capa cinematográfica com carrossel de 4 fotos, faixa de números animados, *Quem Somos*, explorador interativo de categorias (incluindo destaque ao Futebol Feminino), *Conquistas & Novidades*, mosaico de fotos com Lightbox, banner *Faça Parte + Bolsa Social CadÚnico*, depoimentos, carrossel infinito dos 12 patrocinadores e faixa Instagram (`@rumoaoesporte2025`).
2. **`/faca-parte` (`faca-parte.astro`)** — Página intermediária solicitada: explica a inscrição em 3 passos, destaca a **Bolsa Social 100% gratuita via CadÚnico (Art. 4º §1º)**, lista os documentos necessários, traz FAQ interativo com `FAQPage` JSON-LD e botões claros para **Ir para o Formulário de Inscrição** ou **Entrar no Portal do Responsável**.
3. **`/sobre` (`sobre.astro`)** — História desde 10/04/2025, os pilares do Art. 1º do Estatuto e o significado oficial das 5 cores da REAL.
4. **`/modalidades` (`modalidades.astro`)** — Tabela completa de faixas etárias (`Sub-05 Chupetinha` a `Sub-17 Juvenil` + `Adulto`), futebol masculino/feminino, histórico regional e projetos futuros previstos em Estatuto.
5. **`/galeria` (`galeria.astro`)** — Galeria completa com filtros por álbum (`Todas`, `Campeonatos`, `Amistosos`, `Nossos Atletas`, `Ações Sociais`) e Lightbox em tela cheia.
6. **`/patrocinadores` (`patrocinadores.astro`)** — Grade dos 12 patrocinadores com contato direto via WhatsApp + apresentação das cotas de patrocínio (Uniformes, Coletes, Banners, Mochilas/Garrafinhas e Mídia Digital).
7. **`/transparencia` (`transparencia.astro`)** — Identificação oficial, órgãos de governança, política de prestação de contas, compromisso com o ECA (Cap. V) e visualização/download direto do `estatuto-social-real.pdf`.
8. **`/contato` (`contato.astro`)** — Cartões de atendimento, formulário que monta a mensagem pronta para o WhatsApp da associação e mapa embutido de Martins Soares-MG.
9. **`/404` (`404.astro`)** — Página de erro amigável com retorno para Início, Faça Parte e Portal.

### 3.3. Painel CMS Sem Programador no Admin Existente

| Arquivo | Alteração |
| :--- | :--- |
| `src/types/siteCms.ts` | Interfaces TypeScript (`SiteCmsContent` e coleções) + valores padrão sincronizados com o site. |
| `src/utils/siteCmsService.ts` | Leitura/gravação no documento Firestore `site_cms/public_content` e upload de fotos otimizadas (redimensionamento Canvas até 1600px) para o Worker Cloudflare R2 (`POST /images/upload`). |
| `src/pages/AdminSite.tsx` | Tela completa com 6 abas: **Capa & Números**, **Galeria de Fotos**, **Fotos das Seções**, **Notícias & Conquistas**, **Depoimentos** e **Contatos & Links**. Permite subir/trocar fotos, reordenar slides e galeria, ocultar/exibir itens, editar a faixa de aviso e restaurar padrão. |
| `src/App.tsx` | Registro da rota `/admin/site` dentro de `AdminLayout`. |
| `src/config/menu.ts` | Novo item **Site Institucional** no menu lateral do admin. |
| `src/config/routes.ts` | Inclusão de `/admin/site` na lista de rotas/permissões do sistema. |
| `firestore.rules` | Regra `match /site_cms/{docId}` permitindo leitura pública (`allow read: if true`) e escrita apenas para equipe autorizada (`allow write: if isStaff()`). |
| `.gitignore` e `eslint.config.js` | Ignoram `site/.astro/`, `site/dist/` e `site/` nas verificações da raiz. |

---

## 4. Como Rodar Tudo Localmente no Computador

No terminal (VS Code), dentro da pasta local do repositório:

```bash
# 1. Trazer a branch com o site e a documentação para o seu computador
git fetch origin
git checkout preview-site-institucional
```

### Rodar o Site Institucional (`site/`)

```bash
cd site
npm install
npm run dev
```

O servidor local do Astro abrirá em `http://127.0.0.1:4321` (ou `http://localhost:4321`).

### Rodar o Sistema Web e o Painel `/admin/site` (raiz)

Em outro terminal na raiz do projeto:

```bash
npm install
npm run dev
```

---

## 5. Plano Seguro de Publicação — Preservando 100% o PWA dos 60 Pais

Durante a revisão, identificou-se um ponto crítico no `public/manifest.webmanifest` e `public/sw.js` atuais:
- Os 60 pais que instalaram o PWA abrem `https://rumoaoesporte.com.br/aluno/dashboard?source=pwa`.
- O login salvo (`localStorage` / Firebase Auth) pertence à origem `https://rumoaoesporte.com.br`.

Por isso, **em vez de migrar o sistema para `app.rumoaoesporte.com.br`** (o que deslogaria os pais e abriria barra do navegador no PWA), o caminho recomendado para ir ao ar sem impacto é o **Build Unificado no Mesmo Domínio (`rumoaoesporte.com.br`)**:

1. **Rotas do PWA e Sistema permanecem intocadas no mesmo domínio:**
   - `/aluno/*`, `/admin/*`, `/professor/*`, `/eventos/*`, `/chamada/*`, `/manifest.webmanifest`, `/sw.js`.
   - Os 60 pais continuam logados, com os atalhos de *Carteirinha* e *Pagamentos* intactos, sem precisar reinstalar o app e **sem mexer no DNS do Registro.br**.
2. **Site Institucional assume a raiz e páginas de SEO:**
   - `/`, `/faca-parte`, `/sobre`, `/modalidades`, `/galeria`, `/patrocinadores`, `/transparencia`, `/contato` entregues como HTML estático do Astro.
   - O formulário de inscrição pública passa para `/inscricao` (referenciado por `/faca-parte`).
3. **Ajustes pendentes para quando você aprovar a entrada em produção:**
   - Alterar os links padrão de `https://app.rumoaoesporte.com.br/...` para rotas relativas (`/inscricao`, `/aluno/login`, `/eventos`, `/professor`, `/admin/login`) em `site/src/data/defaultSiteContent.ts` e `src/types/siteCms.ts`.
   - Adicionar a rota `/inscricao` apontando para `<PublicForm />` em `src/App.tsx`.
   - Ajustar `public/sw.js` para não pré-armazenar `/` como shell do app.
   - Configurar script de build unificado (mesclando `dist/` do React + `site/dist/` do Astro sem colisão de `index.html`, usando `app.html` como fallback SPA no `firebase.json`).
   - Testar primeiro em um canal de prévia do Firebase (`firebase hosting:channel:deploy preview`) antes do deploy oficial.
   - Desativar o GitHub Pages / remover a branch temporária `gh-pages`.

---

## 6. Validações Técnicas Já Executadas

- **Build Astro (`site/`):** `npm run build` concluído com sucesso (9 páginas estáticas + `sitemap-index.xml` + `sitemap-0.xml`, bundle JS cliente de apenas ~4,25 kB gzip).
- **Build React/TypeScript (raiz):** `npm run build` (`tsc -b && vite build`) concluído sem erros.
- **ESLint:** 0 erros em todos os arquivos novos e modificados (`AdminSite.tsx`, `siteCms.ts`, `siteCmsService.ts`, `App.tsx`, `routes.ts`).
- **Auditoria visual em navegador real (Desktop 1440×900 e Mobile 390×844):**
  - Todas as 8 páginas principais verificadas com 0 imagens quebradas e 0 overflow horizontal.
  - Testados: carrossel da capa, abas de categorias (*Futebol Feminino*), dropdown *Entrar*, menu mobile, acordeão de FAQ, filtros da galeria, Lightbox com teclado e download do Estatuto PDF.
  - Ajustes finos já aplicados: camada z-index do botão WhatsApp abaixo do menu mobile/Lightbox, espaçamento inferior do rodapé, barra de aviso compacta no celular, contraste dourado em cartões escuros e bordas arredondadas nas logos dos patrocinadores.
