# Guia de Publicação, Domínio e SEO no Google

O **Site Institucional** e o **Sistema** (Portal do Aluno/PWA, Admin, Professor, Eventos, Chamada e Inscrição) são publicados **juntos, no mesmo domínio `https://rumoaoesporte.com.br`**, num único site do Firebase Hosting (`rumo-ao-esporte`).

> **Por que não `app.rumoaoesporte.com.br`?** Cerca de 60 pais têm o app (PWA) instalado apontando para `rumoaoesporte.com.br` (`start_url: /aluno/dashboard?source=pwa`). Mudar o sistema de domínio deslogaria todos e quebraria o app instalado. Por isso o plano antigo de subdomínio foi **descartado** e **não há nenhuma mudança de DNS** a fazer.

---

## 1. Como o domínio fica dividido

| Endereço | Quem responde | Arquivo servido |
| :--- | :--- | :--- |
| `/`, `/faca-parte`, `/sobre`, `/modalidades`, `/galeria`, `/patrocinadores`, `/transparencia`, `/contato` | Site institucional (Astro) | `index.html`, `faca-parte.html`, ... (`cleanUrls`) |
| `/inscricao` | Formulário público de inscrição (React) | `app.html` |
| `/aluno`, `/aluno/**` | Portal do Aluno / PWA dos pais | `app.html` |
| `/admin`, `/admin/**` (inclui `/admin/site`) | Painel administrativo | `app.html` |
| `/professor`, `/professor/**` | Área do professor | `app.html` |
| `/eventos`, `/eventos/**` | Eventos (campeonatos e corridas) | `app.html` |
| `/chamada/**`, `/chamada-v2/**` | Chamada pública das turmas | `app.html` |
| `/solicitar-sistema-escola`, `/solicitacoes-sistema-escola` | Formulários do sistema | `app.html` |
| `/sw.js`, `/manifest.webmanifest`, `/pwa/*`, `/offline.html` | PWA (inalterados) | arquivos do app |
| Qualquer outro endereço | Página 404 do site | `404.html` |

Tudo isso está em `firebase.json` (raiz). O antigo `site/firebase.json` (que redirecionava para `app.`) foi removido.

### PWA dos pais
- `public/manifest.webmanifest` **não mudou** (`start_url` e `scope` iguais). O build falha se alguém mudar.
- `public/sw.js` subiu para **`rae-pwa-v15`**: não guarda mais `/` como "casca" do app (agora `/` é o site). Quando o pai abrir o app depois do deploy, aparece o aviso **"Nova versão disponível"**; ao tocar em recarregar, o cache antigo é apagado e ele **continua logado**.
- Sem internet: telas do sistema abrem pela casca do app; páginas do site já visitadas abrem do cache; as demais mostram "Sem conexão".

---

## 2. Build unificado

```bash
# na raiz do repositório
npm install
npm run build
```

> **Antes do primeiro build numa máquina nova:** copie `.env.example` para `.env` (o `.env` não vai para o Git). O build **para com erro** se `VITE_WORKER_URL` estiver faltando, porque sem ele Pix, carteirinha, portaria e eventos quebram em produção. Se você usa `VITE_WHATSAPP_URL`/`VITE_WHATSAPP_API_KEY` no seu `.env` local, mantenha os mesmos valores (sem eles o painel de mensagens usa a configuração salva no Firestore).

`npm run build` executa `scripts/build-hosting.mjs`, que:
1. Gera o app React (`npm run build:app`) em `dist/` e renomeia `dist/index.html` → `dist/app.html`.
2. Instala (se preciso) e gera o site Astro (`site/dist/`).
3. Copia o site para dentro de `dist/`, **falhando** se algum arquivo do site tentar sobrescrever arquivos do app/PWA (`sw.js`, `manifest.webmanifest`, `pwa/`, `assets/`, `app.html`).
4. Confere que `index.html`, `app.html`, `404.html`, `sw.js`, `manifest.webmanifest`, `offline.html` e `robots.txt` existem e que o manifest do PWA não mudou.

O `firebase.json` tem `predeploy: npm run build`, então **todo deploy de hosting roda o build unificado antes**. Isso evita publicar só o app (sem o site) ou só o site (sem o app).

Para desenvolver separadamente:
- Sistema: `npm run dev` (Vite, `http://localhost:5173`; `/` abre a inscrição).
- Site: `cd site && npm run dev` (Astro, `http://127.0.0.1:4321`; links do portal como `/aluno/login` só funcionam no build unificado).

---

## 3. Publicação (somente com autorização)

Ordem recomendada:

```bash
# 1) Regras do Firestore (protege site_cms: só admin/operadores alteram o site)
npx firebase-tools deploy --only firestore:rules --project rumo-ao-esporte

# 2) Prévia para aprovação (não afeta o domínio oficial)
npx firebase-tools hosting:channel:deploy preview --expires 7d --project rumo-ao-esporte

# 3) Produção (rumoaoesporte.com.br)
npx firebase-tools deploy --only hosting --project rumo-ao-esporte
```

- O canal de prévia gera um endereço `https://rumo-ao-esporte--preview-XXXX.web.app`. Para testar **login** nele, adicione esse domínio em *Firebase Console → Authentication → Configurações → Domínios autorizados* (o domínio oficial não muda, então nada precisa ser alterado para produção).
- **Voltar atrás:** *Firebase Console → Hosting → Histórico de versões → Reverter* na versão anterior. O SW v15 continua funcionando com a versão antiga.
- Depois do site no ar: desativar o GitHub Pages e apagar a branch temporária `gh-pages`.

### Teste pós-deploy (5 minutos)
1. `https://rumoaoesporte.com.br/` mostra o site; `/sobre`, `/faca-parte` etc. abrem.
2. `/faca-parte` → **Ir para o Formulário** abre `/inscricao`.
3. `/aluno/login`, `/admin/login`, `/professor`, `/eventos` abrem o sistema.
4. No celular com o app instalado: abrir o app → aviso de nova versão → recarregar → continua logado na carteirinha/pagamentos.
5. Em `/admin/site`, salvar uma alteração e conferir no site (cache de até 2 min no navegador).

---

## 4. Checklist para ranquear em 1º no Google (Martins Soares e Região)

O site já sai pronto com SEO técnico completo (`sitemap-index.xml`, `robots.txt`, Open Graph, JSON-LD `SportsOrganization`, `LocalBusiness` e `FAQPage`, URLs limpas, títulos e meta descrições focadas em Martins Soares-MG e Zona da Mata). Para multiplicar os resultados:

1. **Google Perfil da Empresa (Google Meu Negócio) — O MAIS IMPORTANTE:**
   - Acesse [business.google.com](https://business.google.com) com o e-mail `rumoaoesporte@gmail.com`.
   - Cadastre **"Associação Rumo ao Esporte e ao Lazer - REAL"**.
   - Endereço: `Av. Cota Emerick, nº 87, Centro, Martins Soares - MG, 36972-000`.
   - Categoria principal: **Associação esportiva** / **Escolinha de futebol** / **Organização sem fins lucrativos**.
   - Site: `https://rumoaoesporte.com.br`.
   - Adicione as mesmas fotos reais dos treinos e campeonatos e peça para pais e patrocinadores deixarem avaliações 5 estrelas com comentários sobre Martins Soares.
2. **Google Search Console:**
   - Acesse [search.google.com/search-console](https://search.google.com/search-console).
   - Adicione a propriedade `https://rumoaoesporte.com.br`.
   - Envie o sitemap: `https://rumoaoesporte.com.br/sitemap-index.xml`.
3. **Instagram (`@rumoaoesporte2025`):**
   - Coloque `https://rumoaoesporte.com.br` como link principal na bio do Instagram.
4. **Atualizações frequentes pelo Painel Admin (`/admin/site`):**
   - Sempre que houver torneio, amistoso ou ação social, publique uma notícia e fotos novas pelo painel **Site Institucional** no admin — isso mantém o site vivo e melhora o posicionamento orgânico.
