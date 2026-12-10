# Guia de Publicação, Domínio (Registro.br) e SEO no Google

Este guia explica como publicar o **Site Institucional** (`https://rumoaoesporte.com.br`) mantendo o **Sistema / Portal do Aluno / Admin** funcionando sem interrupções em `https://app.rumoaoesporte.com.br`.

---

## 1. Estrutura dos 2 Sites no Firebase Hosting

O projeto `rumo-ao-esporte` passa a ter dois sites dentro do mesmo projeto Firebase:

1. **Sistema Web (já existente na raiz do repositório):**
   - Domínio: `app.rumoaoesporte.com.br`
   - Pasta publicada: `dist/` (Vite React SPA)
2. **Site Institucional (pasta `site/`):**
   - Domínio: `rumoaoesporte.com.br` e `www.rumoaoesporte.com.br`
   - Pasta publicada: `site/dist/` (Astro SSG)
   - Redirecionamentos automáticos (`301`) já configurados em `site/firebase.json`: se alguém acessar `rumoaoesporte.com.br/aluno/login`, `/admin`, `/professor`, `/eventos` ou `/chamada/...`, é enviado automaticamente para `app.rumoaoesporte.com.br/...` sem quebrar links antigos de pais e alunos!

### Criando o segundo site no Firebase (uma única vez)

```bash
# Na pasta site/
npx firebase-tools hosting:sites:create rumo-ao-esporte-site --project rumo-ao-esporte
```

Depois, vincule no Console do Firebase (**Hosting → Adicionar domínio personalizado**):
- No site **antigo** (`rumo-ao-esporte`): adicione `app.rumoaoesporte.com.br`.
- No site **novo** (`rumo-ao-esporte-site`): mantenha `rumoaoesporte.com.br` e `www.rumoaoesporte.com.br`.

*(Dica: você pode migrar `rumoaoesporte.com.br` no painel do Firebase Hosting clicando em "Desconectar" no site antigo somente **depois** que `app.rumoaoesporte.com.br` já estiver ativo com SSL emitido, para evitar qualquer queda para os pais.)*

---

## 2. Configuração de DNS no Registro.br

No painel do **Registro.br** (menu **DNS → Editar Zona** para `rumoaoesporte.com.br`):

| Tipo | Nome | Valor | Finalidade |
| :--- | :--- | :--- | :--- |
| `A` | *(vazio / `@`)* | IPs exibidos pelo Firebase Hosting | Site Institucional em `rumoaoesporte.com.br` |
| `TXT` | *(vazio / `@`)* | Token de verificação do Firebase + Google Search Console | Verificação de propriedade |
| `CNAME` ou `A` | `www` | Apontado conforme instrução do Firebase Hosting | Redirecionar `www` para o site |
| `A` ou `CNAME` | `app` | IPs ou `rumo-ao-esporte.web.app` conforme instruído pelo Firebase para `app.rumoaoesporte.com.br` | Sistema Web, Portal do Aluno, Inscrição e Admin |

> ⚠️ Lembre-se de atualizar nos links internos do sistema antigo qualquer menção antiga a `rumo-ao-esporte.web.app` se desejar padronizar tudo em `https://app.rumoaoesporte.com.br` — o redirecionamento na raiz garante compatibilidade mesmo com links antigos.

---

## 3. Como fazer deploy do Site Institucional

```bash
cd site
npm install
npm run build
npx firebase-tools deploy --only hosting:rumo-ao-esporte-site --project rumo-ao-esporte
```

*(Caso use `.firebaserc` multi-target, configure `firebase target:apply hosting site rumo-ao-esporte-site`.)*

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
