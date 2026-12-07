#!/usr/bin/env node
// Version Ma Maison (mm81) : paquet de langues léger pour le panneau (démarrage rapide).
//
// Le panneau chargeait 26 fichiers de langues (4,3 Mo) + i18n.js (1,3 Mo) à chaque démarrage. Ce script lit ces mêmes
// fichiers (ils restent la source, l'éditeur de bureau settings.html les charge toujours en entier) et écrit :
//   www/i18n-pack/core.js        : le code d'i18n.js + les langues de base (en, fr, ar), rien d'autre
//   www/i18n-pack/lang-<code>.json : chaque autre langue, chargée seulement si on la choisit (changement de langue
//                                    toujours possible, même API window.PhoneBoxI18n).
// Langues de base : variable PB_CORE_LANGS (défaut "en,fr,ar"). À relancer après toute fusion qui touche les langues :
//   node tools/i18n-pack.mjs
// tools/i18n-pack.mjs --check échoue si les fichiers générés ne correspondent plus aux sources.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WWW = path.join(ROOT, 'android/app/src/main/assets/www');
const OUT = path.join(WWW, 'i18n-pack');
const CORE = (process.env.PB_CORE_LANGS || 'en,fr,ar').split(',').map((s) => s.trim()).filter(Boolean);
if (!CORE.includes('en')) CORE.unshift('en'); // en est la langue de secours de t()

// l'ordre exact du panneau (index.html) : les fichiers zz-* fusionnent dans ceux d'avant
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
let scripts = [...html.matchAll(/<script src="((?:locale-[^"]+|i18n)\.js)"><\/script>/g)].map((m) => m[1]);
if (!scripts.length) {
  // index.html déjà passé au paquet : l'ordre est gardé dans le paquet lui-même
  scripts = JSON.parse(fs.readFileSync(path.join(OUT, 'sources.json'), 'utf8'));
}
if (scripts[scripts.length - 1] !== 'i18n.js') throw new Error('i18n.js doit venir après les fichiers de langues');

const store = {};
const ctx = { window: {}, localStorage: { getItem: () => null, setItem() {} }, navigator: { languages: ['en'], language: 'en' }, console };
ctx.window = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
for (const f of scripts) vm.runInContext(fs.readFileSync(path.join(WWW, f), 'utf8'), ctx, { filename: f });
const I = ctx.PhoneBoxI18n;
if (!I || !I.STRINGS || !I.CATALOG || !I.PANEL) throw new Error('PhoneBoxI18n incomplet');

// le code d'exécution d'i18n.js (tout ce qui suit la fusion des données), recopié tel quel
const src = fs.readFileSync(path.join(WWW, 'i18n.js'), 'utf8');
const cut = src.indexOf('  delete window.PhoneBoxLocaleData;');
if (cut < 0) throw new Error('repère « delete window.PhoneBoxLocaleData » introuvable dans i18n.js');
let runtime = src.slice(cut + '  delete window.PhoneBoxLocaleData;'.length);
runtime = runtime.replace(/\}\)\(\);\s*$/, ''); // fin de l'IIFE
// chaque fois qu'une langue devient active, ses textes sont chargés d'abord (synchrone : même API qu'avant)
let n = 0;
runtime = runtime.replace(/active = resolveLang\(([^;]*)\);/g, (m, a) => { n++; return `active = resolveLang(${a}); ensure(active);`; });
if (n < 2) throw new Error('resolveLang : remplacement inattendu (' + n + ')');

const langs = I.LANGUAGES.map((l) => l.code);
const pick = (obj, codes) => Object.fromEntries(codes.filter((c) => obj[c]).map((c) => [c, obj[c]]));
const J = (x) => JSON.stringify(x);
const core = `// GÉNÉRÉ par tools/i18n-pack.mjs à partir de i18n.js et locale-*.js : ne pas modifier à la main.
// Langues incluses : ${CORE.join(', ')}. Les autres : i18n-pack/lang-<code>.json, chargées au moment de les choisir.
(() => {
  'use strict';
  const LANGUAGES = Object.freeze(${J(I.LANGUAGES)});
  const BY_CODE = new Map(LANGUAGES.map((l) => [l.code, l]));
  const BY_CODE_LOWER = new Map(LANGUAGES.map((l) => [l.code.toLowerCase(), l.code]));
  const STRINGS = ${J(pick(I.STRINGS, CORE))};
  const CATALOG = ${J(pick(I.CATALOG, CORE))};
  const PANEL = ${J(pick(I.PANEL, CORE))};
  const LOADED = new Set(${J(CORE)});
  function ensure(code) {
    if (!code || LOADED.has(code) || !BY_CODE.has(code)) return;
    LOADED.add(code);
    try {
      const base = (document.currentScript && document.currentScript.src) || location.href;
      const x = new XMLHttpRequest();
      x.open('GET', new URL('i18n-pack/lang-' + code + '.json', base.replace(/i18n-pack\\/core\\.js.*$/, '')).href, false);
      x.send();
      if (x.status === 200 || (x.status === 0 && x.responseText)) {
        const d = JSON.parse(x.responseText);
        if (d.s) STRINGS[code] = d.s;
        if (d.c) CATALOG[code] = d.c;
        if (d.p) PANEL[code] = d.p;
      }
    } catch (e) { console.warn('i18n-pack', code, e); }
  }
${runtime}})();
`;

const files = { 'core.js': core, 'sources.json': J(scripts) + '\n' };
for (const c of langs) {
  if (CORE.includes(c)) continue;
  files[`lang-${c}.json`] = J({ s: I.STRINGS[c] || null, c: I.CATALOG[c] || null, p: I.PANEL[c] || null });
}
// une clé de STRINGS/CATALOG/PANEL pour une langue hors de LANGUAGES serait perdue : on le signale
for (const t of ['STRINGS', 'CATALOG', 'PANEL']) for (const k of Object.keys(I[t])) if (!langs.includes(k)) throw new Error(`${t}.${k} : langue inconnue`);

if (process.argv.includes('--check')) {
  let bad = 0;
  for (const [f, s] of Object.entries(files)) {
    const p = path.join(OUT, f);
    if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== s) { console.error('à régénérer :', f); bad++; }
  }
  process.exit(bad ? 1 : 0);
}
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (!(f in files)) fs.unlinkSync(path.join(OUT, f));
for (const [f, s] of Object.entries(files)) fs.writeFileSync(path.join(OUT, f), s);
const kb = (s) => Math.round(Buffer.byteLength(s) / 1024);
console.log(`core.js ${kb(core)} Ko (${CORE.join(',')}), ${Object.keys(files).length - 2} langues à la demande, sources ${scripts.length} fichiers`);
