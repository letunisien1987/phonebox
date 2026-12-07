// mm82 : la page TV en WIDGETS réutilisables (même mécanique que l'Accueil v76 : mm-cartes.js).
// 5 widgets, chacun en 3 TAILLES (petit / moyen / grand ; « auto » d'après la place), réglables dans l'éditeur :
//   mmtvetat    état « Télé allumée · Shield allumée » + Télé / Shield / Tout + (grand) volume
//   mmtvcroix   croix + OK (appui long sur OK = surface souris), Retour/Accueil/Menu, lecture, volume
//   mmtvapps    applis (YouTube, Netflix, Films, TiviMate, Enfants, Crunchyroll, Disney+, Prime)
//   mmtventrees entrées de la télé (Shield, HDMI 1/3/4 ; seulement celles qui sont branchées)
//   mmtvminut   minuterie « Éteindre dans 30/60 min » + « Tout éteindre »
// Aucune logique dans la tablette : mêmes `action` que Ma Maison (tv {cmd…}, minuterie, tout_eteindre) envoyées au pont,
// l'état vient du snapshot `tv` de /mm/etat. Valeurs optimistes réconciliées par l'écho du pont (comme mm-tv.js).
import { h, haptic, PREVIEW } from '../main.js';
import { W } from '../registry.js';
import { mmCmd } from './mm-audio.js';
import { mmMenu, svgi } from './mm-ui.js';
import { widget, etat } from './mm-cartes.js';
import { APPLIS, SOURCES, derive, bandeau, entreeVisible } from './mm-tv.js';
import { ouvrirSouris } from './mm-souris.js';

const IC = {
  up: 'M12 6l7 9H5z', down: 'M12 18L5 9h14z', left: 'M6 12l9-7v14z', right: 'M18 12l-9-7v14z',
  play: 'M8 5v14l11-7z', pause: 'M7 5h4v14H7zm6 0h4v14h-4z', prev: 'M6 5h2v14H6zm3 7l10-7v14z', next: 'M16 5h2v14h-2zM15 12L5 5v14z',
  power: 'M11 3h2v9h-2zM7 6.3A7 7 0 1 0 17 6.3l-1.2 1.6A5 5 0 1 1 8.2 7.9z',
  home: 'M12 3l9 8h-3v9h-4v-6h-4v6H6v-9H3z', back: 'M20 11H8.8l4.6-4.6L12 5l-7 7 7 7 1.4-1.4L8.8 13H20z', menu: 'M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z',
  mute: 'M4 9v6h4l5 4V5L8 9z', tv: 'M3 5h18v12H3zm5 14h8v2H8z', moins: 'M5 11h14v2H5z', plus: 'M5 11h6V5h2v6h6v2h-6v6h-2v-6H5z',
};
const ico = (k, barre) => { const s = svgi(IC[k]); if (barre) s.innerHTML += '<path d="M4 4 20 20" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/>'; return s; };
const role = (el) => { el.setAttribute('role', 'button'); el.classList.add('mxw-int'); return el; };
const now = () => Date.now();
const E = () => etat() || {};
const TV = () => E().tv || {};
const opt = {};
const O = (k, v, d) => { opt[k] = { v, t: now(), d }; };
const D = () => derive(TV(), E().minuteries, opt, now());
const envoie = (c) => { if (!PREVIEW) mmCmd(Object.assign({ action: 'tv' }, c)); };
const redessine = new Set(); // widgets TV à redessiner tout de suite après un toucher (valeur optimiste)
const rafraichir = () => { for (const f of redessine) { try { f(); } catch (e) { console.error(e); } } };

// ------------------------------------------------------------ actions (mêmes cmd que TvPage.java et mm-tv.js)
const touche = (k) => envoie({ cmd: 'touche', touche: k });
const vol = (delta) => {
  const d = D(); if (d.vol == null) { envoie({ cmd: delta > 0 ? 'vplus' : 'vmoins' }); return; }
  const n = Math.min(d.volMax, Math.max(0, d.vol + delta)); if (n === d.vol) return;
  O('tv.vol', n, 4000); envoie({ cmd: 'volume', pct: n }); rafraichir();
};
const muet = () => { const d = D(), n = !d.muet; O('tv.muet', n, 4000); envoie({ cmd: 'muet', on: n }); rafraichir(); };
const tele = () => { const d = D(), n = !d.teleOn; O('tv.on', n, n ? 25000 : 8000); envoie({ cmd: 'tele', on: n }); rafraichir(); };
const shield = () => { const d = D(), n = !d.shOn; O('sh.on', n, 10000); envoie({ cmd: 'shield', on: n }); rafraichir(); };
const tout = (allumer) => { const d = D(), n = allumer == null ? !(d.teleOn || d.shOn) : allumer; O('tv.on', n, 25000); O('sh.on', n, 15000); envoie({ cmd: n ? 'allumer' : 'eteindre' }); rafraichir(); };
const appli = (i) => { const a = APPLIS[i]; if (i < 6) { O('sh.app', a[3], 12000); O('sh.on', true, 12000); } else O('tv.src', a[3], 12000); envoie({ cmd: 'appli', id: a[0] }); rafraichir(); };
const source = (id) => { const s = SOURCES.find((x) => x[0] === id); O('tv.src', s[2], 8000); envoie({ cmd: 'source', id }); rafraichir(); };
const minuterie = (min) => { opt.minut = { t: now(), d: 4000 }; if (!PREVIEW) mmCmd({ action: 'minuterie', id: 'tv', min }); rafraichir(); };
const appActive = (a, i, d) => (i < 6 ? d.shOn && (!d.teleOn || d.surShield) && d.app === a[3] : d.teleOn && d.src === a[3]);
const nomEntree = (tv, id) => { const L = SOURCES.find((s) => s[0] === id); const e = (tv.entrees || []).find((x) => x.port === L[3]); return e && e.nom && id !== 'shield' ? e.nom : null; };

// ------------------------------------------------------------ menu rapide « TV du salon » (Menu.java:456-483), appui long
function menuTv(anchor) {
  const d = D(), tv = TV();
  const sous = d.teleOn ? 'Télé allumée' + (d.shOn ? ' · Shield allumée' : '') : d.shOn ? 'Télé éteinte · Shield allumée' : 'Télé et Shield éteintes';
  const marche = d.teleOn || d.shOn, ent = SOURCES.filter((s) => entreeVisible(tv, s[0], d));
  mmMenu(anchor, { largeur: 460, titre: 'TV du salon', sous: d.minRest ? 'Éteinte dans ' + d.minRest + ' min' : sous, rows: [
    { t: 'section', texte: 'Applis' },
    { t: 'chips', cols: 4, items: APPLIS.map((a, i) => ({ texte: a[1], on: appActive(a, i, d), fn: () => appli(i), fin: true })) },
    { t: 'section', texte: 'Entrées' },
    { t: 'chips', cols: Math.max(1, Math.min(4, ent.length)), items: ent.map((s) => ({ texte: s[1], on: d.teleOn && d.src === s[2], fn: () => source(s[0]), fin: true })) },
    { t: 'section', texte: 'Éteindre dans' },
    { t: 'chips', cols: d.minRest ? 3 : 2, items: [30, 60].map((n) => ({ texte: n + ' min', on: d.dureeMin === n && !!d.minRest, off: !marche, fn: () => minuterie(n), fin: true })).concat(d.minRest ? [{ texte: 'Annuler', fn: () => minuterie(0), fin: true }] : []) },
  ] });
}

// ------------------------------------------------------------ gabarit : widget TV (abonné à l'état + aux valeurs optimistes)
const tvw = (def) => widget(Object.assign({}, def, {
  monter(c) {
    c.actions = Object.assign({ menu: () => menuTv(c.el) }, c.actions);
    def.monter(c);
    if (!c.rd) { c.rd = () => c.redessiner(); redessine.add(c.rd); c.detruire = () => redessine.delete(c.rd); }
  },
  actif: () => true,
}));
// bouton rond / pastille / touche : un bouton intérieur garde son rôle (ne déclenche pas le toucher du widget)
const bouton = (cls, contenu, fn) => { const b = role(h('div', 'tw-b ' + cls)); if (contenu) (contenu.nodeType ? b.append(contenu) : b.append(h('span', null, contenu))); b.addEventListener('click', () => { haptic(); b.classList.add('press'); setTimeout(() => b.classList.remove('press'), 160); fn(); }); return b; };
// touche à répétition (flèches, volume) : 450 ms puis toutes les 170 ms
function toucheRep(cls, contenu, fn) {
  const b = role(h('div', 'tw-b ' + cls)); b.append(contenu.nodeType ? contenu : h('span', null, contenu));
  let t0 = null, t1 = null; const stop = () => { clearTimeout(t0); clearInterval(t1); b.classList.remove('press'); };
  b.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); haptic(); b.classList.add('press'); fn(); t0 = setTimeout(() => { t1 = setInterval(fn, 170); }, 450); });
  for (const t of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(t, stop);
  return b;
}

// ================================================================ ÉTAT
// petit = « Télé allumée · Shield allumée » ; moyen = jaquette + titre + Télé / Shield / Tout ; grand = + volume
W.mmtvetat = tvw({
  classe: 'mxw-tv tw-etat',
  taille: (lw, lh) => (lh >= 120 ? 'grand' : lh >= 70 && lw >= 420 ? 'moyen' : 'petit'),
  toucher: () => 'rien', appui: () => 'menu',
  monter(c) {
    c.art = h('div', 'tw-art'); c.l1 = h('div', 'tw-l1'); c.titre = h('div', 'tw-titre'); c.l3 = h('div', 'tw-l3');
    const txt = h('div', 'tw-txt', c.l1, c.titre, c.l3);
    if (c.taille === 'petit') { c.el.append(h('div', 'tw-band', c.art, txt)); return; }
    const pas = (nom, f, g) => { const p = role(h('div', 'tw-pas')); p.append(h('div', 'tw-pn', nom)); const s = h('div', 'tw-ps'); p.append(s); p.onclick = () => { haptic(); f(); }; return [p, s]; };
    const [pT, sT] = pas('Télé', tele), [pS, sS] = pas('Shield', shield), [pA, sA] = pas('Tout', () => tout());
    c.pT = pT; c.sT = sT; c.pS = pS; c.sS = sS; c.pA = pA; c.sA = sA;
    c.el.append(h('div', 'tw-band tw-haut', c.art, txt, h('div', 'tw-pastilles', pT, pS, pA)));
    if (c.taille === 'grand') {
      c.vv = h('div', 'tw-vv'); c.barre = h('div', 'tw-barf');
      c.mu = bouton('tw-rond', ico('mute'), muet);
      c.el.append(h('div', 'tw-band tw-vol', h('div', 'tw-vt', 'Volume'), c.mu, toucheRep('tw-rond', ico('moins'), () => vol(-1)), h('div', 'tw-bar', c.barre), toucheRep('tw-rond', ico('plus'), () => vol(1)), c.vv));
    }
  },
  dessiner(c) {
    const e = E(); const d = D(), b = bandeau(d);
    if (!e.tv) { c.l1.textContent = ''; c.titre.textContent = 'TV du salon'; c.l3.textContent = 'État indisponible'; c.art.replaceChildren(ico('tv')); return; }
    if (c.taille === 'petit') { c.l1.textContent = ''; c.titre.textContent = d.teleOn ? 'Télé allumée' + (d.shOn ? ' · Shield allumée' : '') : d.shOn ? 'Télé éteinte · Shield allumée' : 'Télé et Shield éteintes'; c.l3.textContent = d.minRest ? 'Arrêt dans ' + d.minRest + ' min' : ''; }
    else { c.l1.textContent = b.l1; c.titre.textContent = b.titre; c.l3.textContent = b.l3; }
    if (!c.art.firstChild) c.art.append(ico('tv'));
    if (c.pT) {
      c.pT.classList.toggle('on', d.teleOn); c.sT.textContent = d.teleOn ? 'Allumée' : 'Éteinte';
      c.pS.classList.toggle('on', d.shOn); c.sS.textContent = d.shOn ? 'Allumée' : 'Éteinte';
      const off = !(d.teleOn || d.shOn); c.pA.classList.toggle('on', off); c.sA.textContent = off ? 'Allumer tout' : 'Éteindre tout';
    }
    if (c.vv) { c.vv.textContent = d.vol != null ? String(d.vol) : 'Télé éteinte'; c.vv.classList.toggle('vide', d.vol == null); c.barre.style.width = (d.vol != null ? d.vol : 0) + '%'; c.mu.classList.toggle('on', d.muet); }
  },
});

// ================================================================ CROIX
// petit = croix + OK ; moyen = + Retour / Accueil / Menu ; grand = + lecture et volume.
// Appui long sur OK = surface souris (option « souris » : à décocher si la page n'en veut pas).
W.mmtvcroix = tvw({
  classe: 'mxw-tv tw-croix',
  taille: (lw, lh) => (lw >= 400 && lh >= 250 ? 'grand' : lw >= 300 ? 'moyen' : 'petit'),
  toucher: () => 'rien',
  monter(c) {
    const ok = bouton('tw-k tw-ok', 'OK', () => touche('ok'));
    if (c.o.souris !== false) {
      // appui long 400 ms sur OK : la surface souris prend la place de la croix
      let tm = null, long = false, x0 = 0, y0 = 0; const fin = () => clearTimeout(tm);
      ok.addEventListener('pointerdown', (ev) => { long = false; x0 = ev.clientX; y0 = ev.clientY; tm = setTimeout(() => { long = true; haptic(); ouvrirSouris(c.box); }, 400); });
      ok.addEventListener('pointermove', (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 18) fin(); });
      for (const t of ['pointerup', 'pointerleave', 'pointercancel']) ok.addEventListener(t, fin);
      ok.addEventListener('click', (ev) => { if (long) { long = false; ev.stopImmediatePropagation(); } }, true);
    }
    c.cible = h('span', 'tw-cible');
    const croix = h('div', 'tw-croix-g',
      toucheRep('tw-k tw-up', ico('up'), () => touche('up')), toucheRep('tw-k tw-left', ico('left'), () => touche('left')), ok,
      toucheRep('tw-k tw-right', ico('right'), () => touche('right')), toucheRep('tw-k tw-down', ico('down'), () => touche('down')));
    const trois = () => h('div', 'tw-trois', ...[['back', 'Retour'], ['home', 'Accueil'], ['menu', 'Menu']].map(([k, n]) => bouton('tw-k tw-k2', h('div', 'tw-k2c', ico(k), h('span', null, n)), () => touche(k))));
    const titre = h('div', 'tw-ct', 'Télécommande ', c.cible);
    if (c.taille === 'petit') { c.el.append(titre, croix); return; }
    c.pl = bouton('tw-k tw-pl', ico('play'), () => touche('play'));
    c.vv = h('span', 'tw-vv'); titre.append(c.vv);
    c.mu = bouton('tw-k tw-mu', ico('mute'), muet);
    if (c.taille === 'moyen') { c.el.append(titre, croix, h('div', 'tw-col', trois())); return; }
    const six = h('div', 'tw-lect tw-six', bouton('tw-k', ico('prev'), () => touche('prev')), c.pl, bouton('tw-k', ico('next'), () => touche('next')),
      c.mu, toucheRep('tw-k', ico('moins'), () => vol(-1)), toucheRep('tw-k', ico('plus'), () => vol(1)));
    c.el.append(titre, croix, h('div', 'tw-col', trois(), six));
  },
  dessiner(c) {
    const d = D(); c.cible.textContent = d.cibleTele ? 'vers la télé' : 'vers la Shield';
    if (c.pl) { c.pl.replaceChildren(ico(d.sh.etat === 'playing' ? 'pause' : 'play')); c.vv.textContent = d.vol != null ? ' · volume ' + d.vol : ''; c.mu.classList.toggle('on', d.muet); }
  },
});

// ================================================================ APPLIS
// petit = 4 applis en une ligne ; moyen = 8 applis (2 rangées) ; grand = 8 tuiles avec le détail (SmartTube, Jellyfin…)
W.mmtvapps = tvw({
  classe: 'mxw-tv tw-apps',
  taille: (lw, lh) => (lh >= 150 ? 'grand' : lh >= 100 ? 'moyen' : 'petit'),
  toucher: () => 'rien',
  monter(c) {
    const n = c.taille === 'petit' ? 4 : 8;
    c.btn = APPLIS.slice(0, n).map((a, i) => { const b = role(h('div', 'tw-app')); b.append(h('div', 'tw-an', a[1])); if (c.taille === 'grand') b.append(h('div', 'tw-ad', a[2])); b.onclick = () => { haptic(); appli(i); }; return b; });
    c.el.append(h('div', 'tw-ct', c.o.titre || 'Applis'), h('div', 'tw-grille', ...c.btn));
  },
  dessiner(c) { const d = D(); c.btn.forEach((b, i) => b.classList.toggle('on', appActive(APPLIS[i], i, d))); },
});

// ================================================================ ENTRÉES
// petit = une ligne ; moyen = nom de la source ; grand = tuiles avec l'appareil branché (nom lu sur la télé)
W.mmtventrees = tvw({
  classe: 'mxw-tv tw-entrees',
  taille: (lw, lh) => (lh >= 120 ? 'grand' : lh >= 80 ? 'moyen' : 'petit'),
  toucher: () => 'rien',
  monter(c) { c.rang = h('div', 'tw-grille'); c.el.append(h('div', 'tw-ct', c.o.titre || 'Entrées de la télé'), c.rang); c.cle = ''; },
  dessiner(c) {
    const d = D(), tv = TV(); const liste = SOURCES.filter((s) => entreeVisible(tv, s[0], d));
    const cle = liste.map((s) => s[0] + '|' + nomEntree(tv, s[0])).join(',') + c.taille;
    if (cle !== c.cle) {
      c.cle = cle;
      c.btn = liste.map((s) => { const b = role(h('div', 'tw-app tw-src')); const nm = nomEntree(tv, s[0]); b.append(h('div', 'tw-an', s[1]));
        if (c.taille !== 'petit') b.append(h('div', 'tw-ad', nm || (s[0] === 'shield' ? 'Boîtier décodeur' : '')));
        b.dataset.id = s[0]; b.onclick = () => { haptic(); source(s[0]); }; return b; });
      c.rang.style.gridTemplateColumns = `repeat(${Math.max(1, c.btn.length)}, 1fr)`; c.rang.replaceChildren(...c.btn);
    }
    c.btn.forEach((b) => { const s = SOURCES.find((x) => x[0] === b.dataset.id); b.classList.toggle('on', d.teleOn && d.src === s[2]); });
  },
});

// ================================================================ CHAÎNES FAVORITES + SONNERIE
// chaînes : celles de « ⭐ Maison » (TiviMate) lues dans le snapshot ; toucher = confirmation puis « chaine » au pont (allume la télé).
W.mmtvchaines = tvw({
  classe: 'mxw-tv tw-chaines',
  taille: (lw, lh) => (lw >= 700 ? 'grand' : lw >= 420 ? 'moyen' : 'petit'),
  toucher: () => 'rien',
  monter(c) { c.rang = h('div', 'tw-grille'); c.cible = h('span', 'tw-cible'); c.el.append(h('div', 'tw-ct', c.o.titre || 'Chaînes favorites ', c.cible), c.rang); c.cle = ''; c.conf = null; },
  dessiner(c) {
    const ch = TV().chaines || {}; const liste = (ch.favoris && ch.favoris.length ? ch.favoris : ch.maison || []).slice(0, c.taille === 'grand' ? 5 : c.taille === 'moyen' ? 4 : 3);
    const nom = (x) => (x.nom || '').replace(/^\|[^|]*\|\s*/, '');
    c.cible.textContent = ch.n ? ch.n + ' chaînes' : '';
    const cle = liste.map((x) => x.id).join(',') + (ch.erreur ? 'e' : '');
    if (cle !== c.cle) {
      c.cle = cle;
      c.rang.style.gridTemplateColumns = `repeat(${Math.max(1, liste.length)}, 1fr)`;
      c.rang.replaceChildren(...(liste.length ? liste.map((x) => { const b = role(h('div', 'tw-app tw-ch')); b.dataset.id = x.id; b.append(h('div', 'tw-an', nom(x))); b.onclick = () => { haptic(); confirme(c, x, nom(x)); }; return b; }) : [h('div', 'tw-ad', ch.erreur ? 'Chaînes indisponibles' : 'Aucune chaîne favorite')]));
    }
    const en = ch.en_cours; for (const b of c.rang.children) b.classList.toggle('on', !!en && (en === b.dataset.id || en.id === b.dataset.id));
  },
});
function confirme(c, chaine, nom) {
  const v = h('div', 'tw-voile', h('div', 'tw-dlg', h('div', 'tw-dt', 'Allumer la TV sur ' + nom + ' ?'),
    h('div', 'tw-db', bouton('tw-chip', 'Annuler', () => v.remove()), bouton('tw-chip on', 'Oui', () => { v.remove(); envoie({ cmd: 'chaine', id: chaine.id }); }))));
  c.box.append(v); setTimeout(() => v.remove(), 12000);
}
let sonneT = 0;
W.mmtvsonner = tvw({
  classe: 'mxw-tv tw-sonner',
  taille: () => 'moyen',
  toucher: () => 'rien',
  monter(c) {
    const dispo = () => { const t = TV().telecommande || {}; return t.dispo !== false && !t.demo_hors_ligne; };
    c.b = bouton('tw-chip tw-grand', '', () => { if (!dispo() || now() - sonneT < 10000) return; sonneT = now(); envoie({ cmd: 'sonner', source: 'page TV' }); setTimeout(rafraichir, 10100); setTimeout(rafraichir, 15100); rafraichir(); });
    c.dispo = dispo; c.el.append(c.b);
  },
  dessiner(c) {
    const t = TV().telecommande || {}; const ok = c.dispo();
    const txt = !ok ? 'Shield hors ligne' : t.sonne || now() - sonneT < 10000 ? 'La télécommande sonne…' : t.msg && now() - sonneT < 15000 ? t.msg : 'Faire sonner la télécommande';
    c.b.replaceChildren(h('span', null, txt)); c.b.classList.toggle('off', !ok);
  },
});

// ================================================================ MINUTERIE
// petit = 30 / 60 min ; moyen = + temps restant + Annuler ; grand = + « Tout éteindre »
W.mmtvminut = tvw({
  classe: 'mxw-tv tw-minut',
  taille: (lw, lh) => (lh >= 120 ? 'grand' : lh >= 80 ? 'moyen' : 'petit'),
  toucher: () => 'rien',
  monter(c) {
    c.reste = h('span', 'tw-cible');
    c.b30 = bouton('tw-chip', '30 min', () => { if (D().teleOn || D().shOn) minuterie(30); });
    c.b60 = bouton('tw-chip', '60 min', () => { if (D().teleOn || D().shOn) minuterie(60); });
    c.ann = bouton('tw-chip tw-ann', 'Annuler', () => minuterie(0));
    const rang = h('div', 'tw-grille tw-g3', c.b30, c.b60, c.ann);
    c.el.append(h('div', 'tw-ct', c.o.titre || 'Éteindre dans ', c.reste), rang);
    if (c.taille === 'grand') c.el.append(bouton('tw-chip tw-tout', 'Tout éteindre', () => tout(false)));
  },
  dessiner(c) {
    const d = D(), marche = d.teleOn || d.shOn;
    c.reste.textContent = d.minRest ? d.minRest + ' min' : '';
    c.b30.classList.toggle('on', !!d.minRest && d.dureeMin === 30); c.b60.classList.toggle('on', !!d.minRest && d.dureeMin === 60);
    c.b30.classList.toggle('off', !marche); c.b60.classList.toggle('off', !marche);
    c.ann.style.display = c.taille === 'petit' && !d.minRest ? 'none' : ''; c.ann.classList.toggle('off', !d.minRest);
    c.ann.parentNode.style.gridTemplateColumns = c.ann.style.display === 'none' ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)';
  },
});
