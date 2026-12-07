#!/usr/bin/env node
// mm81 : minifie le panneau (assets/www) AU MOMENT DU BUILD, dans le clone de build seulement.
// Les sources du dépôt restent lisibles ; l'APK embarque des JS/CSS plus légers (lecture et analyse plus rapides
// par la WebView de la tablette). Chaque fichier est transformé seul (pas de regroupement) : mêmes noms de fichiers,
// mêmes import/export, donc aucun changement de chargement. Désactivable : PB_MINIFY=0 dans pb-build.sh.
// Usage : node tools/minify-www.mjs [dossier www]   (esbuild via npx, version figée)
import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const www = process.argv[2] || new URL('../android/app/src/main/assets/www', import.meta.url).pathname;
const ESBUILD = 'esbuild@0.28.0';
const files = [];
const walk = (d) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(js|css)$/.test(n) && !/\.min\.(js|css)$/.test(n)) files.push(p);
  }
};
walk(www);
const avant = files.reduce((t, f) => t + statSync(f).size, 0);
// un seul appel esbuild, sans --format : chaque fichier garde sa nature (module ou script classique, noms globaux gardés)
execFileSync('npx', [ '--yes', ESBUILD, ...files, '--minify', '--legal-comments=none', '--allow-overwrite',
  '--outdir=' + www, '--outbase=' + www, '--log-level=warning', '--charset=utf8', '--target=chrome100' ],
  { stdio: ['ignore', 'ignore', 'inherit'] });
const apres = files.reduce((t, f) => t + statSync(f).size, 0);
console.log(`minify : ${files.length} fichiers, ${(avant / 1e6).toFixed(2)} Mo -> ${(apres / 1e6).toFixed(2)} Mo`);
