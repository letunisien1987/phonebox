// Ma Maison : barre de gauche 5.18.3 recodée (remplace la barre de pages PhoneBox).
// Active seulement si la config a la page « mm-accueil » ET display.pageBar = "hidden" : remettre "bar" dans les
// réglages fait revenir la barre PhoneBox d'origine (retour arrière sans nouvel APK).
// Affichage seulement : la page active vient de PhoneBox, la pastille Colis de etat.colis.n_route (pont).
import { h, haptic, pages, curPage, cfg, openOverview, gotoPageRef, PREVIEW, idle } from '../main.js';
import { mmEtat } from './mm-audio.js';
import { icone } from './mm-icones.js';

// [icône, libellé, page PhoneBox] — mêmes entrées et même ordre que Ma Maison 5.18.3 (MESURES-ACCUEIL-NAV.md §2)
const ENTREES = [['accueil', 'Accueil', 'mm-accueil'], ['lumieres', 'Lumières', 'mm-lumieres'], ['media', 'Média', 'mm-media'],
  ['prieres', 'Prières', 'mm-prieres'], ['co_colis', 'Colis', 'mm-colis'], ['dech_ordures', 'Déchets', 'mm-dechets'],
  ['maison', 'Maison', 'mm-maison'], ['tv', 'TV', 'mm-tv'], ['pb_tablette', 'PhoneBox', null]];
const AUSSI = { 'mm-quran': 'mm-media' }; // le Coran fait partie de Média dans Ma Maison

let nav = null, badge = null, btns = [];

function echelle() {
  const s = Math.min(window.innerWidth / 1024, window.innerHeight / 640);
  const r = document.documentElement.style;
  r.setProperty('--mm-s', String(s)); r.setProperty('--mm-nav', 96 * s + 'px');
}

function monter() {
  nav = h('nav', 'mmn');
  const col = h('div', 'mmn-col');
  ENTREES.forEach(([ic, nom, page], i) => {
    const b = h('button', 'mmn-b', icone(ic, 'mmn-ic'), h('span', 'mmn-t', nom));
    b.style.top = 22 + 68 * i + 'px';
    b.setAttribute('aria-label', nom);
    b.onclick = () => { haptic(); if (page) gotoPageRef(page); else openOverview(); };
    if (ic === 'co_colis') { badge = h('span', 'mmn-pt'); badge.hidden = true; b.append(badge); }
    btns.push([b, page]);
    col.append(b);
  });
  nav.append(col);
  document.body.append(nav);
}

function actif(id) {
  // v80 : la page Passage (écran de passage) est une Accueil allégée : l'onglet Accueil reste allumé
  const cible = AUSSI[id] || (id === 'mm-passage' ? 'mm-accueil' : id);
  const connu = ENTREES.some((x) => x[2] === cible);
  for (const [b, page] of btns) b.classList.toggle('on', connu ? page === cible : page === null);
}

function verifier() {
  const on = (!PREVIEW || new URLSearchParams(location.search).has('mm-rendu')) && cfg.display?.pageBar === 'hidden' && pages.some((p) => p.id === 'mm-accueil');
  document.body.classList.toggle('mm-libre', on);
  if (!on) { if (nav) nav.hidden = true; return; }
  if (!nav) monter();
  nav.hidden = false;
  echelle();
  actif(pages[curPage]?.id);
}

async function colis() {
  if (!nav || nav.hidden || idle()) return;
  try {
    const n = +((await mmEtat()).colis || {}).n_route || 0;
    badge.hidden = n <= 0; badge.textContent = String(Math.min(n, 99));
  } catch { /* pont injoignable : la pastille garde sa dernière valeur */ }
}

window.addEventListener('mm-page', (e) => { if (nav && !nav.hidden) actif(e.detail); });
window.addEventListener('resize', () => { if (nav && !nav.hidden) echelle(); });
setInterval(() => { if (!idle()) verifier(); }, 1000); // mm81 : rien quand l'écran est éteint
setTimeout(() => { verifier(); colis(); }, 300);
setInterval(colis, 30000);
window.addEventListener('pb-reveil', () => { verifier(); colis(); });
