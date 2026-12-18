#!/usr/bin/env node
/**
 * Build do app das lojas (Google Play / App Store).
 *
 * Gera SÓ o sistema React em dist-mobile/ (o site institucional não entra no
 * app) e copia para os projetos nativos android/ e ios/ com `cap sync`.
 *
 * Não mexe na dist/ do Firebase Hosting: o site e o PWA continuam iguais.
 *
 * Uso:
 *   npm run build:mobile          -> build + sync android e ios
 *   npm run build:mobile android  -> build + sync só android
 */
import { execSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'dist-mobile');
const plataforma = process.argv[2] ?? '';

const run = (cmd) => {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { cwd: root, stdio: 'inherit' });
};

const { loadEnv } = await import('vite');
const env = { ...loadEnv('production', root, 'VITE_'), ...process.env };
const faltando = ['VITE_WORKER_URL'].filter((key) => !env[key]);
if (faltando.length > 0) {
  console.error(`\n✖ Faltando no .env: ${faltando.join(', ')}. Copie .env.example para .env e confira os valores.`);
  process.exit(1);
}

rmSync(outDir, { recursive: true, force: true });
run('npx tsc -b');
run('npx vite build --outDir dist-mobile --emptyOutDir');

// Arquivos do PWA não servem dentro do app (o service worker é desligado nele).
for (const arquivo of ['sw.js', 'offline.html']) {
  rmSync(join(outDir, arquivo), { force: true });
}

if (!existsSync(join(outDir, 'index.html'))) {
  console.error('\n✖ dist-mobile/index.html não foi gerado.');
  process.exit(1);
}

run(`npx cap sync ${plataforma}`.trim());
console.log('\n✔ App pronto para abrir no Android Studio (npx cap open android) ou no Xcode (npx cap open ios).');
