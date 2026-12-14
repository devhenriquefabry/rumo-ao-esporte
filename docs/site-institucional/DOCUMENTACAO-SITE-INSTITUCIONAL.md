# Documentação Técnica — Site Institucional e Painel CMS (Associação REAL)

> **Status atual:** **Integração no mesmo domínio pronta na branch `preview-site-institucional`** (14/12/2026), aguardando prévia no Firebase e autorização para produção.
> A branch `main`, o domínio oficial `https://rumoaoesporte.com.br` e o aplicativo PWA instalado nos celulares dos pais **ainda não foram alterados** (nada foi publicado).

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
| `site/DEPLOY_DOMINIO.md` | Guia de publicação no mesmo domínio, build unificado, teste pós-deploy, Search Console e Google Perfil da Empresa. |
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
| `firestore.rules` e `firestore.fase1.rules` | Regra `match /site_cms/{docId}`: leitura pública e escrita só da equipe (`isStaff()`). Na **fase 1** (arquivo que de fato é publicado), `site_cms` também foi retirada da regra "aberta", então só o administrador principal e os operadores ativos de `rae_evento_staff` alteram o site. Coberto por testes em `tests/eventos/regras-firestore.test.cjs`. |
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

## 5. Publicação Unificada no Mesmo Domínio — Preservando 100% o PWA dos 60 Pais

Os 60 pais que instalaram o PWA abrem `https://rumoaoesporte.com.br/aluno/dashboard?source=pwa`, e o login salvo pertence a essa origem. Por isso o sistema **não** vai para `app.rumoaoesporte.com.br`: **site e sistema ficam no mesmo domínio**, num único site do Firebase Hosting, **sem mudança de DNS**.

### 5.1. O que foi implementado (integração concluída)

| Arquivo | O que mudou |
| :--- | :--- |
| `firebase.json` | `cleanUrls` + `trailingSlash: false`; rewrites para `/app.html` **apenas** nas rotas do sistema (`/inscricao`, `/aluno/**`, `/admin/**`, `/professor/**`, `/eventos/**`, `/chamada/**`, `/chamada-v2/**`, `/solicitar-sistema-escola`, `/solicitacoes-sistema-escola`); cache longo em `/_astro/**`; `predeploy: npm run build`. Endereços desconhecidos caem no `404.html` do site. |
| `scripts/build-hosting.mjs` + `package.json` | `npm run build` agora é o **build unificado** (app em `dist/app.html` + site Astro na raiz de `dist/`), com checagem de colisão e de integridade do manifest do PWA. `npm run build:app` = build só do React; `npm run build:site` = só do Astro. |
| `site/astro.config.mjs` | `build.format: 'file'` (gera `sobre.html` em vez de `sobre/index.html`). |
| `src/App.tsx` | Nova rota `/inscricao` → `<PublicForm />`. A rota `/` do React redireciona para `/inscricao` (só acontece em dev ou se o app for aberto na raiz por cache antigo). |
| `public/sw.js` | `rae-pwa-v15`: `/` saiu da casca do app; fallback offline separa rotas do sistema (casca do app) de páginas do site (`offline.html`); respostas redirecionadas pelo `cleanUrls` não entram no cache. Atualização continua pelo aviso "Nova versão disponível" (sem deslogar). |
| `site/src/data/defaultSiteContent.ts` e `src/types/siteCms.ts` | Links do portal viraram caminhos relativos (`/inscricao`, `/aluno/login`, `/eventos`, `/professor`, `/admin/login`). |
| `site/src/scripts/cmsHydrator.ts` e `src/utils/siteCmsService.ts` | Se um link antigo `https://app.rumoaoesporte.com.br/...` for salvo no CMS, ele é convertido automaticamente para caminho relativo. |
| `src/components/PWAInstallPrompt.tsx` | Instrução do iPhone agora manda abrir `rumoaoesporte.com.br/aluno/login` (na raiz está o site, que não instala o app). |
| `site/firebase.json` | **Removido** (redirecionava o sistema para `app.`). |

### 5.2. Pendências para colocar no ar (exigem autorização)
1. `firebase deploy --only firestore:rules` (proteção do `site_cms`).
2. `firebase hosting:channel:deploy preview` para aprovação final.
3. `firebase deploy --only hosting` em produção.
4. Desativar o GitHub Pages e remover a branch `gh-pages`.

Passo a passo, rollback e teste pós-deploy: `site/DEPLOY_DOMINIO.md`.

> **Quem pode editar o site pelo `/admin/site`:** o administrador principal (`rumoaoesporte@admin.com`) e os operadores ativos cadastrados em `rae_evento_staff`. Funcionários que entram só pela lista `employees` (sem conta no Firebase Auth) conseguem abrir a tela, mas o salvamento será recusado pelas regras.

---

## 6. Validações Técnicas Já Executadas

- **Build Astro (`site/`):** `npm run build` concluído com sucesso (9 páginas estáticas + `sitemap-index.xml` + `sitemap-0.xml`, bundle JS cliente de apenas ~4,25 kB gzip).
- **Build React/TypeScript (raiz):** `npm run build` (`tsc -b && vite build`) concluído sem erros.
- **ESLint:** 0 erros em todos os arquivos novos e modificados (`AdminSite.tsx`, `siteCms.ts`, `siteCmsService.ts`, `App.tsx`, `routes.ts`).
- **Auditoria visual em navegador real (Desktop 1440×900 e Mobile 390×844):**
  - Todas as 8 páginas principais verificadas com 0 imagens quebradas e 0 overflow horizontal.
  - Testados: carrossel da capa, abas de categorias (*Futebol Feminino*), dropdown *Entrar*, menu mobile, acordeão de FAQ, filtros da galeria, Lightbox com teclado e download do Estatuto PDF.
  - Ajustes finos já aplicados: camada z-index do botão WhatsApp abaixo do menu mobile/Lightbox, espaçamento inferior do rodapé, barra de aviso compacta no celular, contraste dourado em cartões escuros e bordas arredondadas nas logos dos patrocinadores.
- **Integração no mesmo domínio (14/12/2026):**
  - `npm run build` unificado: 9 páginas do site + app em `app.html`, 0 colisões (12 logos de patrocinadores idênticos nas duas partes).
  - Emulador do Firebase Hosting com o `firebase.json` real: `/`, `/sobre`, `/faca-parte` → site; `/inscricao`, `/aluno/*`, `/admin/*`, `/professor/*`, `/eventos/*`, `/chamada-v2/*` → app; `/nao-existe` → 404 do site; `/sobre/` → 301 para `/sobre`.
  - Simulação do celular de um pai (Playwright): SW v14 instalado → deploy do v15 → aviso "Nova versão disponível" → recarregar → caches v14 apagados, casca do app pré-carregada sem `/`, pai continua na área do aluno; offline: app do aluno abre, site visitado abre do cache, página não visitada mostra "Sem conexão".
  - Regras do Firestore (emulador): 75 verificações OK, incluindo 7 novas do `site_cms`.

## Identidade visual (redesign de dezembro de 2026)

- **Logo principal:** a logo REAL (sol, folhas, pessoas e ondas) substitui o escudo no cabeçalho e no rodapé. Arquivos em `site/public/brand/`: `real-logo.webp` (fundo escuro), `real-logo-escuro.webp` (fundo claro, texto em azul) e `real-logo-header.webp` (sem o lema, para o cabeçalho). O escudo (`escudo-real.webp`) fica restrito ao futebol.
- **Cores** (`site/src/styles/tokens.css`): azul REAL `#133D8F`, azul serra `#0B2559`, verde `#1E8B3E`, sol `#F2B81B`, névoa `#EEF3F8` e café `#6B3F1D`. Verde, branco e azul vêm da bandeira de Martins Soares; o dourado vem do sol da logo.
- **Tipografia:** Barlow Condensed nos títulos e Barlow no texto, sempre em caixa normal (sem rótulos em caixa alta).
- **Ondas:** `site/src/components/Waves.astro` repete as três ondas da logo (as serras da cidade) como transição entre seções. A camada da frente recebe a cor da seção seguinte.
- **História da marca:** textos de `site/src/data/identidade.ts`, usados por `Anatomy.astro` (logo e escudo anotados, com linhas que se desenham ao rolar), `FlagColors.astro` e `Umbrella.astro` (modalidades atuais e futuras).
- **Depoimentos:** os depoimentos de exemplo ficam ocultos (`visible: false`). A seção só aparece na home quando existir pelo menos um depoimento real publicado em `/admin/site`.
- **Animações:** entrada da capa, desenho das linhas da logo e revelação suave das seções. Todas são desligadas com `prefers-reduced-motion`.
