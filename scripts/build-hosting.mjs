#!/usr/bin/env node
/**
 * Build unificado do Firebase Hosting (rumoaoesporte.com.br).
 *
 * Junta, na pasta dist/, as duas partes que vivem no mesmo domínio:
 *   - Sistema React (Vite)  -> dist/app.html + dist/assets/* + public/*
 *     Servido pelos rewrites do firebase.json em /aluno/*, /admin/*,
 *     /professor/*, /eventos/*, /chamada/*, /inscricao etc.
 *   - Site institucional (Astro, pasta site/) -> dist/index.html, sobre.html,
 *     faca-parte.html, ..., 404.html, _astro/*, images/*, sitemap etc.
 *
 * Regras de segurança (o PWA de ~60 pais depende disso):
 *   - O site NUNCA pode sobrescrever arquivos do app (sw.js, manifest.webmanifest,
 *     pwa/*, assets/*, app.html). Se houver colisão com conteúdo diferente, o
 *     build falha em vez de publicar algo quebrado.
 *   - Arquivos idênticos nas duas partes (ex.: logos de patrocinadores) são ok.
 *
 * Uso: npm run build   (o firebase.json também roda isto antes de todo deploy de hosting)
 */
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, statSync, readFileSync, copyFileSync, mkdirSync, renameSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const appDist = join(root, 'dist');
const siteDir = join(root, 'site');
const siteDist = join(siteDir, 'dist');

// Arquivos que pertencem ao app/PWA e jamais podem vir do site.
const APP_OWNED = [/^app\.html$/, /^sw\.js$/, /^manifest\.webmanifest$/, /^offline\.html$/, /^pwa\//, /^assets\//];

const run = (cmd, cwd = root) => {
  console.log(`\n> ${cmd}${cwd !== root ? `   (em ${relative(root, cwd)}/)` : ''}`);
  execSync(cmd, { cwd, stdio: 'inherit' });
};

const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const full = join(dir, name);
  return statSync(full).isDirectory() ? walk(full) : [full];
});

// 0. Variáveis de ambiente obrigatórias do app (vêm do .env, que não vai para o Git).
//    VITE_WORKER_URL não tem valor padrão no código: sem ele Pix, carteirinha,
//    portaria e eventos quebram em produção. Melhor falhar o build aqui.
const { loadEnv } = await import('vite');
const env = { ...loadEnv('production', root, 'VITE_'), ...process.env };
const missingEnv = ['VITE_WORKER_URL'].filter((key) => !env[key]);
if (missingEnv.length > 0) {
  console.error(`\n✖ Faltando no .env: ${missingEnv.join(', ')}. Copie .env.example para .env e confira os valores.`);
  process.exit(1);
}

// 1. Sistema React -> dist/
run('npm run build:app');

const appIndex = join(appDist, 'index.html');
if (!existsSync(appIndex)) throw new Error('dist/index.html do app não foi gerado.');
renameSync(appIndex, join(appDist, 'app.html'));
console.log('\n✔ dist/index.html do app renomeado para dist/app.html');

// 2. Site institucional -> site/dist/
if (!existsSync(join(siteDir, 'node_modules'))) {
  run(existsSync(join(siteDir, 'package-lock.json')) ? 'npm ci' : 'npm install', siteDir);
}
run('npm run build', siteDir);

// 3. Copia o site para dentro de dist/ com checagem de colisão
const conflicts = [];
let copied = 0;
let identical = 0;

for (const file of walk(siteDist)) {
  const rel = relative(siteDist, file).split('\\').join('/');
  const target = join(appDist, rel);

  if (APP_OWNED.some((re) => re.test(rel))) {
    conflicts.push(`${rel} (arquivo reservado do app/PWA)`);
    continue;
  }

  if (existsSync(target)) {
    if (readFileSync(target).equals(readFileSync(file))) {
      identical += 1;
      continue;
    }
    conflicts.push(`${rel} (existe no app com conteúdo diferente)`);
    continue;
  }

  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(file, target);
  copied += 1;
}

if (conflicts.length > 0) {
  console.error('\n✖ Colisão entre o site (site/dist) e o app (dist):');
  conflicts.forEach((c) => console.error(`   - ${c}`));
  console.error('Renomeie o arquivo no site/ para não sobrescrever o sistema.');
  process.exit(1);
}

// 4. Verificações finais do que o Firebase Hosting vai servir
const required = ['index.html', 'app.html', '404.html', 'sw.js', 'manifest.webmanifest', 'offline.html', 'robots.txt'];
const missing = required.filter((f) => !existsSync(join(appDist, f)));
if (missing.length > 0) {
  console.error(`\n✖ Faltando em dist/: ${missing.join(', ')}`);
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(join(appDist, 'manifest.webmanifest'), 'utf8'));
if (manifest.start_url !== '/aluno/dashboard?source=pwa' || manifest.scope !== '/') {
  console.error('\n✖ manifest.webmanifest mudou start_url/scope: isso quebraria o app instalado dos pais.');
  process.exit(1);
}

console.log(`\n✔ Site copiado para dist/: ${copied} arquivos novos, ${identical} idênticos já existentes.`);
console.log('✔ Build unificado pronto em dist/ (site na raiz + app em app.html).');
