// Ma Maison v76 (t_afa2329c) : l'Accueil en WIDGETS PhoneBox réutilisables, réglables dans l'éditeur visuel.
// UN widget = UN composant : chaque type ci-dessous sert sur toutes les pages, une amélioration ici profite à toutes.
// Chaque widget a 3 TAILLES (comme sur iPhone) : petit, moyen, grand ; « auto » choisit d'après la place du widget.
// Réglages communs (éditeur, widgets.json) : titre, icône, couleur, taille, affichage (toujours / si actif / plage
// horaire), action au toucher et à l'appui long. Données : /mm/etat du pont pve (bloc accueil, mêmes clés que v75).
// La tablette affiche seulement : textes, minutes, « visible », conseils viennent du pont (accueil.py, fenetre.py).
// Rendu : mêmes classes mx-* que l'Accueil v75 (mamaison.css), dessinées en px « v75 » puis mises à l'échelle de
// l'écran (largeur de la page / 928, comme la toile v75), donc un widget a le même aspect que dans la v75.
import { h, haptic, PREVIEW, idle } from '../main.js';
import { W } from '../registry.js';
import { mmEtat, mmCmd, mmGet } from './mm-audio.js';
import { mmMenu, mmVolet, appuiLong, curseurVertical } from './mm-ui.js';
import { icone, aIcone } from './mm-icones.js';
import { ouvrirFenetre } from './mm-fenetre.js';

const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const PIECES = { salon: 'Salon', sam: 'Salle à manger', couloir: 'Couloir', chambre: 'Chambre', baylassan: 'Baylassan' };
const SCENES = [['soiree', 'Soirée', 'mn_sparkles'], ['nuit', 'Nuit', 'mn_moon'], ['sortir', 'Je sors', 'mn_power'], ['coran', 'Coran', 'livre']];
const p2 = (n) => String(n).padStart(2, '0');
const goto = (id) => window.dispatchEvent(new CustomEvent('mm-goto', { detail: id }));
const svg = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.innerHTML = `<path d="${d}"/>`; return s; };
const IC = { moins: 'M5 11h14v2H5z', plus: 'M5 11h6V5h2v6h6v2h-6v6h-2v-6H5z', play: 'M8 5v14l11-7z', pause: 'M6 5h4v14H6zm8 0h4v14h-4z' };
const now = () => Date.now();
const role = (el) => { el.setAttribute('role', 'button'); return el; };
// « envoyer » : jamais depuis l'aperçu de l'éditeur
const cmd = (c) => { if (!PREVIEW) mmCmd(c); };
// banc de test : « ?preview=1&mm-rendu=1 » montre le vrai rendu (cartes cachées, barre de gauche) tout en restant un
// aperçu (aucune commande envoyée). Dans l'éditeur, l'aperçu montre toujours toutes les cartes pour pouvoir les régler.
const MM_RENDU = new URLSearchParams(location.search).has('mm-rendu'); // lu au chargement, sans PREVIEW (import circulaire)

// ---------------------------------------------------------------- données partagées (un seul appel au pont)
let E = null, vu = 0, minuteur = null;
const abonnes = new Set();
async function lire() {
  if (idle() && E) return; // mm81 : écran éteint -> pas de lecture ni de dessin (réveil : l'état suit dans la seconde)
  let n; try { n = await mmEtat(); vu = 1; } catch { vu = 1; n = null; }
  // mm81 : même état et aucun affichage optimiste en cours -> les cartes n'ont rien à redessiner
  if (n && n === E && !Object.values(optim).some((o) => now() - o.t < 6000)) return;
  E = n;
  for (const f of abonnes) { try { f(); } catch (err) { console.error(err); } }
}
window.addEventListener('pb-reveil', () => { if (minuteur) lire(); });
function abonner(f) {
  abonnes.add(f);
  if (!minuteur) { minuteur = setInterval(lire, 5000); lire(); } else f();
  return () => { abonnes.delete(f); if (!abonnes.size) { clearInterval(minuteur); minuteur = null; } };
}
export const etat = () => E;
const acc = () => (E || {}).accueil || {};
// valeur « optimiste » 4 s après un toucher (le pont confirme ensuite)
const optim = {};
const optV = (k, v) => (optim[k] && now() - optim[k].t < 4000 ? optim[k].v : v);
const poserOpt = (k, v) => { optim[k] = { v, t: now() }; };

// ---------------------------------------------------------------- actions au toucher / appui long (réglables)
// valeur d'option : 'defaut' | 'rien' | 'fenetre' (fenêtre lampe) | 'basculer' | 'menu' | 'page:<id>' (une page Ma Maison)
function agir(v, defaut, ctxA) {
  const a = !v || v === 'defaut' ? defaut : v;
  if (!a || a === 'rien') return false;
  if (typeof a === 'function') { a(); return true; }
  if (a.startsWith('page:')) { haptic(); goto(a.slice(5)); return true; }
  const f = ctxA && ctxA[a];
  if (f) { f(); return true; }
  return false;
}

// ---------------------------------------------------------------- squelette commun d'un widget Ma Maison
// def = { classe, taille(lw, lh) -> 'petit'|'moyen'|'grand', monter(c), dessiner(c), actif(c), toucher, appui }
// c = { o, taille, el (contenu), z, lw, lh, actions }
// échelle v75 : largeur de la PAGE / 928 (comme la toile de l'Accueil v75)
const z0 = (box) => { const pg = box.closest('.page'); return Math.max(0.3, ((pg && pg.clientWidth) || 928) / 928); };
function dansPlage(o) {
  const m = (s) => { const x = /^(\d{1,2})[:h.]?(\d{2})?$/.exec(String(s || '').trim()); return x ? +x[1] * 60 + (+x[2] || 0) : null; };
  const de = m(o.de), a = m(o.a); if (de == null || a == null) return true;
  const t = new Date(), f = m(globalThis.mmHeureSimulee), n = f != null ? f : t.getHours() * 60 + t.getMinutes(); // mm83 : heure forcée par mmSimuler({_heure}) (tests)
  return de <= a ? n >= de && n < a : n >= de || n < a;
}
// mm84 : RÈGLE DE LA BRIQUE — un texte ne finit jamais en « … » ni coupé. Si un élément ne peut pas afficher tout son texte
// (scrollWidth > clientWidth, ou plus haut que sa boîte en lignes limitées), on essaie dans l'ordre :
// 1) 2 lignes (puis 3) à la place d'une, 2) le contenu raccourci proprement (def.court : c.court = true, le widget se redessine
// plus court), 3) police réduite. Chaque étape est re-mesurée ; on s'arrête dès que tout rentre.
const coupe = (n) => n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1;
// éléments dont le texte est limité (overflow caché, ellipse ou lignes limitées) : seuls candidats à la coupure
function candidats(el) {
  const r = [];
  for (const n of el.querySelectorAll('*')) {
    if (!n.firstChild || !(n.textContent || '').trim() || n.children.length > 3 || n.classList.contains('mxw-cadre')) continue;
    const cs = getComputedStyle(n);
    if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible' || cs.textOverflow === 'ellipsis') r.push(n);
  }
  return r;
}
export const mmCoupes = (racine) => candidats(racine).filter((n) => n.offsetParent !== null && coupe(n)).map((n) => ({ cls: n.className, txt: (n.textContent || '').slice(0, 60), sw: n.scrollWidth, cw: n.clientWidth, sh: n.scrollHeight, ch: n.clientHeight }));
// mesure automatique (tests CDP) : window.mmCoupes() = tous les textes coupés (ellipse ou lignes limitées) de la page affichée
window.mmCoupes = (racine) => mmCoupes(racine || [...document.querySelectorAll('.page')].find((p) => p.offsetParent !== null && !p.hidden) || document.body);
function ajuster(el, c, def, redessiner) {
  if (!el.offsetWidth) return; // pas encore posé ou caché : la mesure se refera au prochain redimensionnement
  const signe = el.textContent + '|' + el.offsetWidth + 'x' + el.offsetHeight;
  if (el._ok === signe) return; // rien ne coupait pour ce texte et cette taille : pas de re-mesure
  const trouve = () => candidats(el).filter(coupe);
  const nettoyer = () => { for (const n of el.querySelectorAll('.aj')) n.classList.remove('aj', 'aj3', 'aj4'); el.classList.remove('aj-pt'); };
  nettoyer();
  let tr = trouve();
  if (tr.length) {
    // 1) 2 lignes, 2) 3 lignes
    for (const niv of ['aj', 'aj3']) { for (const n of tr) n.classList.add('aj', niv === 'aj3' ? 'aj3' : 'aj'); tr = trouve(); if (!tr.length) break; }
    // 3) contenu raccourci
    if (tr.length && def.court && !c.court) {
      c.court = true; nettoyer(); redessiner(); tr = trouve();
      if (tr.length) for (const niv of ['aj', 'aj3']) { for (const n of tr) n.classList.add('aj', niv === 'aj3' ? 'aj3' : 'aj'); tr = trouve(); if (!tr.length) break; }
    }
    // 4) police réduite
    if (tr.length) { el.classList.add('aj-pt'); tr = trouve(); }
  } else el._ok = signe;
  el.dataset.coupe = String(tr.length);
}
export function widget(def) {
  return {
    bare: true, needs: [],
    create(box, ctx) {
      const o = ctx.o || {};
      // cadre = toute la case (reçoit toucher / appui long) ; el = scène v75 mise à l'échelle à l'intérieur
      const el = h('div', 'mxw ' + def.classe), cadre = h('div', 'mxw-cadre', el);
      box.append(cadre);
      const c = { o, el, box, taille: '', z: 1, lw: 0, lh: 0, actions: {}, redessiner: () => dessiner() };
      if (o.couleur && o.couleur.toUpperCase() !== '#F5B544') { el.style.setProperty('--mm-on', o.couleur); el.classList.add('mxw-coul'); }
      let cache = null;
      const mesurer = () => {
        c.z = z0(box);
        c.lw = box.clientWidth / c.z; c.lh = box.clientHeight / c.z;
        Object.assign(el.style, { width: c.lw + 'px', height: c.lh + 'px', transform: `scale(${c.z})` });
        const t = ['petit', 'moyen', 'grand'].includes(o.taille) ? o.taille : def.taille(c.lw, c.lh, o);
        if (t !== c.taille) { c.taille = t; el.dataset.taille = t; el.replaceChildren(); def.monter(c); }
        dessiner();
      };
            function dessiner() {
        if (!c.taille) return;
        c.court = false;
        def.dessiner(c);
        ajuster(el, c, def, () => def.dessiner(c));
        // affichage conditionnel : « si actif » (décision du pont) ou plage horaire ; la page se recompose sans trou
        const vis = o.affichage === 'actif' ? (E ? !!def.actif(c) : true) : o.affichage === 'plage' ? dansPlage(o) : true;
        const cacher = !vis && (!PREVIEW || MM_RENDU);
        if (cacher !== cache) { cache = cacher; box.hidden = cacher; if (ctx.reflow) ctx.reflow(); }
      }
      // toucher court / appui long (réglables) ; un bouton intérieur (play, volume, scène) garde son propre rôle
      const tap = () => agir(o.toucher, def.toucher && def.toucher(c), c.actions);
      const long = () => agir(o.appui, def.appui && def.appui(c), c.actions);
      let int = false; // le doigt est posé sur un bouton intérieur (play, volume, scène, curseur) : il garde son rôle
      cadre.addEventListener('pointerdown', (ev) => { int = !!(ev.target.closest && ev.target.closest('.mxw-int')); }, true);
      if (!def.sansToucher) appuiLong(cadre, () => { if (!int && !long()) tap(); }, () => { if (!int) tap(); });
      const ro = new ResizeObserver(mesurer); ro.observe(box);
      const fin = abonner(dessiner);
      const horloge = def.horloge ? setInterval(dessiner, 15000) : null;
      mesurer();
      return { update() {}, destroy() { if (c.detruire) c.detruire(); ro.disconnect(); fin(); if (horloge) clearInterval(horloge); if (c.abonne) salutAbonnes.delete(c.abonne); } };
    },
  };
}
// taille automatique d'après la place (px v75) : seuils propres à chaque widget
const parAire = (pw, ph, gw, gh) => (lw, lh) => (lw >= gw && lh >= gh ? 'grand' : lw >= pw && lh >= ph ? 'moyen' : 'petit');

// ================================================================ HEURE (+ date, + météo)
// petit = l'heure ; moyen = + la date ; grand = + la ligne météo (même rendu que v75)
const f1 = (v) => (v == null ? null : (Math.round(v * 10) / 10).toFixed(1).replace('.', ','));
function monterMeteo(c, cible) {
  c.mIc = h('span', 'mx-mic'); c.mEx = h('span', 'mx-mt'); c.mIn = h('span', 'mx-mt mx-mu'); c.mCo = h('span', 'mx-mt mx-mu');
  cible.append(h('div', 'mx-meteo', c.mIc, c.mEx, c.taille === 'petit' ? null : c.mIn, c.taille === 'grand' || c.type === 'heure' ? h('span', 'mx-mco', icone('vent', 'mx-i16'), c.mCo, h('span', 'mx-chev', '›')) : null));
  c.hors = h('div', 'mx-hors', h('span', 'mx-pt'), 'Pont injoignable'); cible.append(c.hors);
}
function dessinerMeteo(c) {
  c.hors.style.display = E === null && vu ? '' : 'none';
  const ext = (E || {}).ext || {}, it = (E || {}).int || {};
  c.mIc.replaceChildren(icone(c.o.icone && aIcone(c.o.icone) ? c.o.icone : aIcone(ext.ic) ? ext.ic : 'nuage', 'mx-i20'));
  c.mEx.textContent = ext.t != null ? f1(ext.t) + '° ' + ((c.type !== 'heure' && c.o.titre) || ext.lieu || 'Brügg') : '— ' + ((c.type !== 'heure' && c.o.titre) || 'Brügg');
  c.mIn.textContent = it.t != null ? f1(it.t) + '° int.' : '— int.';
  c.mCo.textContent = it.co2 != null ? 'CO₂ ' + Math.round(it.co2) : 'CO₂ —';
}
W.mmheure = widget({
  classe: 'mxw-heure', horloge: true,
  taille: (lw, lh) => (lh >= 120 ? 'grand' : lh >= 90 ? 'moyen' : 'petit'),
  toucher: () => 'page:mm-maison',
  monter(c) {
    c.type = 'heure';
    c.clock = h('div', 'mx-heure'); c.date = h('div', 'mx-date');
    c.el.append(c.clock);
    if (c.taille !== 'petit') c.el.append(c.date);
    if (c.taille === 'grand') monterMeteo(c, c.el);
  },
  dessiner(c) {
    const t = new Date();
    c.clock.textContent = p2(t.getHours()) + ':' + p2(t.getMinutes());
    // v80 : case haute (écran de passage) = heure en très grand, proportionnelle à la place
    if (c.taille === 'grand' && c.lh >= 190) { const fs = Math.round(Math.min(c.lh * 0.5, c.lw / 3.1)); Object.assign(c.clock.style, { fontSize: fs + 'px', lineHeight: fs + 'px', letterSpacing: -Math.round(fs / 22) + 'px' }); c.date.style.fontSize = Math.round(fs / 4.2) + 'px'; }
    else { c.clock.style.cssText = ''; c.date.style.fontSize = ''; }
    c.date.textContent = (c.o.titre ? c.o.titre + ' · ' : '') + JOURS[t.getDay()] + ' ' + t.getDate() + ' ' + MOIS[t.getMonth()];
    if (c.taille === 'grand') dessinerMeteo(c);
  },
  actif: () => true,
});

// ================================================================ SALUT (v80) : « Bonjour / Bonsoir <prénoms> »
// Les prénoms viennent de la brique caméra → serveur de l'appli (MainActivity → window.mmPrenoms([...])) ; la liste
// s'efface quand l'écran s'éteint ([]). Personne de reconnu = rien. Bonsoir à partir de l'heure réglable (18 h).
// petit = une ligne ; moyen = plus grand ; grand = très grand. Aucune image ne passe par la page : seulement des prénoms.
let PRENOMS = [];
const salutAbonnes = new Set();
window.mmPrenoms = (l) => {
  const n = Array.isArray(l) ? l.map((x) => String(typeof x === 'string' ? x : (x && x.prenom) || '').trim()).filter(Boolean) : [];
  PRENOMS = n.length ? [...new Set([...PRENOMS, ...n])] : [];
  for (const f of salutAbonnes) { try { f(); } catch (err) { console.error(err); } }
};
const listeFr = (a) => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' et ' + a[a.length - 1]);
W.mmsalut = widget({
  classe: 'mxw-salut', horloge: true,
  taille: (lw, lh) => (lh >= 90 ? 'grand' : lh >= 56 ? 'moyen' : 'petit'),
  monter(c) {
    c.t = h('div', 'mx-salut'); c.el.append(c.t);
    if (!c.abonne) { c.abonne = () => c.redessiner(); salutAbonnes.add(c.abonne); }
  },
  dessiner(c) {
    const noms = PRENOMS.length ? PRENOMS : PREVIEW && !MM_RENDU ? ['Ahmed'] : [];
    const soir = +(String(c.o.soir || '18').split(/[:h]/)[0]) || 18, hr = new Date().getHours();
    const mot = hr >= soir || hr < 4 ? (c.o.bonsoir || 'Bonsoir') : (c.o.bonjour || 'Bonjour');
    c.t.textContent = noms.length ? mot + ' ' + listeFr(noms) : '';
    c.t.classList.toggle('long', noms.length > 2);
  },
  actif: () => PRENOMS.length > 0,
});

// ================================================================ MÉTÉO (seule)
// petit = température dehors ; moyen = + dedans ; grand = + CO₂ (ligne météo v75)
W.mmmeteo = widget({
  classe: 'mxw-meteo',
  taille: (lw) => (lw >= 330 ? 'grand' : lw >= 200 ? 'moyen' : 'petit'),
  toucher: () => 'page:mm-maison',
  monter(c) { monterMeteo(c, c.el); },
  dessiner(c) { dessinerMeteo(c); },
  actif: () => !!(E || {}).ext,
});

// ================================================================ PRÉVISION (mm83) : météo des prochaines heures
// une colonne par heure (heure, icône, température) ; autant d'heures que la largeur en laisse (pont : meteo.heures)
W.mmprevision = widget({
  classe: 'mxw-prev',
  taille: (lw, lh) => (lh >= 96 ? 'grand' : lh >= 58 ? 'moyen' : 'petit'),
  toucher: () => 'page:mm-maison',
  monter(c) {
    // comme un bandeau : titre à gauche, une colonne par heure à droite (petit : heure, icône et degrés sur une ligne)
    c.l = h('div', 'mxw-prevl'); c.k = null;
    c.el.append(h('div', 'mx-band mxw-prevb', c.taille === 'petit' ? null : h('div', 'mx-blab', h('div', 'mx-bt', c.o.titre || 'Météo'), h('div', 'mx-bq', 'à venir')), c.l));
  },
  dessiner(c) {
    const place = c.lw - (c.taille === 'petit' ? 32 : 210), col = c.taille === 'petit' ? 96 : 62;
    const H = (((E || {}).meteo || {}).heures || []).slice(0, Math.max(2, Math.min(12, Math.floor(place / col))));
    const k = JSON.stringify(H) + c.taille + H.length;
    if (k === c.k) return; c.k = k;
    c.l.replaceChildren(...(H.length ? H.map((x) => h('div', 'mxw-prevh', h('span', 'mxw-prevhh', x.h || ''), icone(aIcone(x.ic) ? x.ic : 'nuage', 'mx-i20'), h('b', null, x.t != null ? Math.round(x.t) + '°' : '—'))) : [h('div', 'mx-mu', 'Prévision indisponible')]));
  },
  actif: () => ((((E || {}).meteo || {}).heures) || []).length > 0,
});

// ================================================================ VOYAGE
W.mmvoyage = widget({
  classe: 'mxw-voyage',
  taille: (lw, lh) => (lh >= 70 && lw >= 200 ? 'grand' : lw >= 150 ? 'moyen' : 'petit'),
  monter(c) {
    c.n = h('div', 'mx-vn'); c.j = h('div', 'mx-vj');
    c.el.append(h('div', 'mx-voyage', icone(c.o.icone && aIcone(c.o.icone) ? c.o.icone : 'pl_voyage', 'mx-vic'), h('div', null, c.n, c.taille === 'petit' ? null : c.j)));
  },
  dessiner(c) { const v = acc().voyage || {}; c.n.textContent = c.o.titre || v.nom || ''; c.j.textContent = v.quand || ''; },
  actif: () => !!(acc().voyage || {}).visible,
});

// ================================================================ PRIÈRE
// petit = prochaine prière + compte à rebours ; moyen = + iqama ; grand = les 5 prières + iqamas (carte v75)
W.mmpriere = widget({
  classe: 'mxw-priere',
  taille: (lw, lh) => (lh >= 140 ? 'grand' : lh >= 96 ? 'moyen' : 'petit'),
  toucher: () => 'page:mm-prieres',
  monter(c) {
    c.mos = h('div', 'mx-prmos'); c.nom = h('span', 'mx-prnom'); c.heure = h('span', 'mx-prheure'); c.info = h('div', 'mx-prinfo');
    c.iq = h('div', 'mxw-priq'); c.rang = h('div', 'mx-prrang'); c.iqg = h('div', 'mxw-iqg');
    const titre = h('div', 'mx-titre', c.o.titre || 'Prochaine prière');
    c.el.append(h('div', 'mx-carte mx-prie mxw-carte', titre, c.taille === 'petit' ? null : c.mos, h('div', 'mx-prl', c.nom, c.heure), c.info,
      c.taille === 'moyen' ? c.iq : null, c.taille === 'grand' ? c.iqg : null, c.taille === 'grand' ? h('div', 'mx-trait') : null, c.taille === 'grand' ? c.rang : null));
  },
  dessiner(c) {
    const P = (E || {}).prieres || {}, pn = P.prochaine || {}, A = acc().priere || {};
    c.mos.textContent = P.mosquee || 'Mosquée Madretsch';
    c.nom.textContent = pn.nom || '—'; c.heure.textContent = pn.heure || '';
    c.info.textContent = A.dans || '';
    const L = A.liste || [], pro = L.find((x) => x.prochaine) || {};
    c.iq.textContent = pro.iq_txt ? 'Iqama ' + pro.iq_txt : '';
    c.iqg.replaceChildren(h('span', null, 'Iqama'), h('b', null, pro.iq_txt || '—'));
    c.iqg.style.display = pro.iq_txt ? '' : 'none';
    if (c.taille === 'grand' && L.length) c.rang.replaceChildren(...L.map((x) => h('div', 'mx-pr' + (x.prochaine ? ' on' : ''), h('span', null, x.nom), h('b', null, x.adhan), h('i', null, x.iq_txt))));
  },
  actif: () => true,
});

// ================================================================ LAMPE (tuile générique, entité réglable)
// petit = icône + nom ; moyen = tuile v75 (icône, nom, état du pont) ; grand = tuile + curseur vertical de luminosité.
// Couloir = groupe de 2 lampes (plafonnier + anneau LED) : le pont le traite comme une seule tuile, la fenêtre détaille.
W.mmlampe = widget({
  classe: 'mxw-lampe',
  taille: (lw, lh) => (lh >= 150 ? 'grand' : lw >= 110 && lh >= 70 ? 'moyen' : 'petit'),
  toucher: (c) => ((c.o.entite || 'salon') === 'couloir' ? 'fenetre' : 'basculer'),
  appui: () => 'fenetre',
  monter(c) {
    const id = c.o.entite || 'salon';
    c.actions = {
      fenetre: () => { haptic(); if (!PREVIEW) ouvrirFenetre(id); },
      basculer: () => {
        const a = tuile(id);
        if (a.hl) { c.t.classList.add('mx-sec'); setTimeout(() => c.t.classList.remove('mx-sec'), 300); return; }
        haptic(); const on = !optV(id, !!a.on); poserOpt(id, on); cmd({ action: 'lumiere', id, on }); c.redessiner();
      },
    };
    c.rond = h('span', 'mx-trond', icone(c.o.icone && aIcone(c.o.icone) ? c.o.icone : 'mn_lampe', 'mx-tic'));
    c.n = h('div', 'mx-tn', c.o.titre || PIECES[id] || id); c.s = h('div', 'mx-ts');
    c.t = h('div', 'mx-tuile mxw-tuile', c.rond, c.n, c.taille === 'petit' ? null : c.s);
    c.el.append(c.t);
    if (c.taille === 'grand') {
      const l = lampe(id);
      c.cv = curseurVertical({ val: l.on ? l.bri || 0 : 0, pas: id === 'baylassan' ? 320 : 260, dis: PREVIEW, fn: (v) => { poserOpt(id, true); cmd({ action: 'lumi', id, pct: Math.max(1, v) }); } });
      c.cv.classList.add('mxw-int');
      c.t.append(c.cv);
    }
  },
  dessiner(c) {
    const id = c.o.entite || 'salon', a = tuile(id), opt = optim[id] && now() - optim[id].t < 4000;
    const eff = opt ? optim[id].v : !!a.on;
    c.t.classList.toggle('on', !a.hl && eff); c.t.classList.toggle('hl', !!a.hl);
    c.s.textContent = opt && eff !== !!a.on ? (eff ? 'Allumé' : 'Éteint') : (a.sous || '—');
    if (c.cv) { const l = lampe(id); c.cv.poser(l.on ? l.bri || 0 : 0); }
  },
  actif: (c) => !!tuile(c.o.entite || 'salon').on,
});
const tuile = (id) => (((acc().lampes || {}).tuiles) || []).find((x) => x.id === id) || {};
const lampe = (id) => ((E || {}).lumieres || {})[id] || {};

// ================================================================ SCÈNES (+ en-tête « Lumières · n allumées »)
// petit = 4 ronds ; moyen = pastilles avec nom + « Scène » ; grand = en-tête Lumières à gauche + pastilles (v75)
let scOpt = null;
W.mmscenes = widget({
  classe: 'mxw-scenes', sansToucher: true,
  taille: (lw) => (lw >= 700 ? 'grand' : lw >= 380 ? 'moyen' : 'petit'),
  monter(c) {
    const page = (v, d) => () => agir(v, d, {});
    c.btn = SCENES.map(([id, nom, ic]) => {
      const b = h('div', 'mx-sc mxw-int', h('span', 'mx-scr', icone(ic, 'mx-i18')), c.taille === 'petit' ? null : h('span', null, nom));
      role(b);
      appuiLong(b, () => { if (!agir(c.o.appui, () => menuScene(id, nom, b), {})) menuScene(id, nom, b); }, () => { haptic(); scOpt = { id, t: now() }; cmd({ action: 'scene', nom: id }); c.redessiner(); });
      return { id, b };
    });
    const plus = role(h('div', 'mx-sc mx-scplus mxw-int', h('span', 'mx-scr', svg(IC.plus)), h('span', null, 'Scène')));
    plus.onclick = () => { haptic(); goto('mm-lumieres'); };
    const rang = h('div', 'mx-scenes mxw-scr', ...c.btn.map((x) => x.b), c.taille === 'petit' ? null : plus);
    if (c.taille === 'grand') {
      c.nlum = h('span', 'mx-lmu');
      const t = role(h('div', 'mx-lumt mxw-int', h('span', null, c.o.titre || 'Lumières'), c.nlum));
      t.onclick = page(c.o.toucher, 'page:mm-lumieres');
      c.el.append(t);
    }
    c.el.append(rang);
  },
  dessiner(c) {
    if (c.nlum) c.nlum.textContent = ' · ' + ((acc().lampes || {}).texte || '');
    const act = scOpt && now() - scOpt.t < 4000 ? scOpt.id : (E || {}).scene_active;
    for (const x of c.btn) x.b.classList.toggle('on', x.id === act);
  },
  actif: () => !!(E || {}).scene_active,
});
async function menuScene(id, nom, anchor) {
  const active = E && E.scene_active === id;
  const lignes = h('div', 'mmu-lignes', h('div', 'mmu-lg', 'Chargement de l’aperçu…'));
  mmMenu(anchor, { titre: nom, sous: active ? 'Scène active' : 'Scène · ce qu’elle va faire', lien: { texte: 'Plus de réglages', vers: 'mm-lumieres' }, rows: [{ t: 'node', node: lignes }, { t: 'bouton', texte: 'Lancer la scène', fn: () => { scOpt = { id, t: now() }; cmd({ action: 'scene', nom: id }); } }] });
  try { const l = ((await mmGet('/apercu')) || {})[id] || []; lignes.replaceChildren(...(l.length ? l.map((x) => h('div', 'mmu-lg', typeof x === 'string' ? x : x.texte || x.t || '')) : [h('div', 'mmu-lg', 'Aperçu indisponible')])); }
  catch { lignes.replaceChildren(h('div', 'mmu-lg', 'Aperçu indisponible')); }
}

// ================================================================ ENCEINTES
// petit = lecture/pause + station ; moyen = bandeau v75 (station, état, volume −/+) ; grand = + stations favorites
const joue = () => optV('joue', !!(acc().enceintes || {}).joue);
const volC = () => optV('vol', (acc().enceintes || {}).vol);
W.mmenceintes = widget({
  classe: 'mxw-enc',
  taille: (lw, lh) => (lh >= 130 ? 'grand' : lw >= 420 ? 'moyen' : 'petit'),
  toucher: () => 'page:mm-media',
  appui: () => 'menu',
  monter(c) {
    c.actions = { menu: () => menuMusique(c.el) };
    c.st = h('div', 'mx-st'); c.pe = h('div', 'mx-sub'); c.spk = h('div', 'mx-sub'); c.vol = h('div', 'mx-vol');
    const bouton = (cls, d, f) => { const b = role(h('div', 'mx-ico mxw-int ' + cls)); if (d) b.append(svg(d)); b.onclick = f; return b; };
    const volume = (d) => { haptic(); const v = Math.max(0, Math.min(100, (volC() ?? 0) + d)); poserOpt('vol', v); cmd({ action: 'volume', cible: 'groupe', pct: v }); c.redessiner(); };
    c.play = bouton('mx-grand', null, () => { haptic(); const j = !joue(); poserOpt('joue', j); cmd({ action: j ? 'lecture' : 'pause' }); c.redessiner(); });
    const lab = h('div', 'mx-blab', h('div', 'mx-bt', c.o.titre || 'Enceintes'), c.spk);
    if (c.taille === 'petit') { c.el.append(h('div', 'mx-band mx-lect', c.play, h('div', 'mx-bc', c.st, c.pe))); return; }
    const band = h('div', 'mx-band mx-lect', lab, h('div', 'mx-bc', c.st, c.pe), h('div', 'mx-ctl', bouton('', IC.moins, () => volume(-3)), c.play, bouton('', IC.plus, () => volume(3)), c.vol));
    c.el.append(band);
    if (c.taille === 'grand') {
      c.fav = ['Zitouna FM', 'Quran Live', 'Mosaïque FM', 'Jawhara FM'].map((n) => { const b = role(h('div', 'mxw-chip mxw-int', n)); b.onclick = () => { haptic(); cmd({ action: 'station', nom: n, enceintes: (E || {}).selection || [] }); }; return b; });
      c.el.append(h('div', 'mxw-chips', ...c.fav));
    }
  },
  dessiner(c) {
    const EN = acc().enceintes || {}, j = joue();
    c.st.textContent = EN.titre || 'Média';
    c.pe.textContent = j ? (EN.etat_txt === 'En pause' ? 'En direct' : EN.etat_txt || 'En direct') : 'En pause';
    c.spk.textContent = EN.noms || ''; c.vol.textContent = volC() != null ? volC() + ' %' : '— %';
    c.play.replaceChildren(svg(j ? IC.pause : IC.play));
    if (c.fav) for (const b of c.fav) b.classList.toggle('on', j && (E || {}).station === b.textContent);
  },
  actif: () => !!(acc().enceintes || {}).visible,
});
function menuMusique(anchor) {
  const e = E || {}, s = e.sonos || {};
  if ((s.ahmed || {}).dispo === false && (s.papa || {}).dispo === false) return;
  const j = joue(), vol = volC(), sel = e.selection || [], vis = e.enceintes_vis || {};
  const ENC = { ahmed: 'Ahmed', parentale: 'Parents', baylassan: 'Baylassan', papa: 'Abderrazak' };
  let coches = sel.slice();
  const ids = [...(vis.principales || []), ...(vis.autres || [])];
  mmMenu(anchor, { largeur: 440, titre: e.station || 'Média', sous: (j ? 'En direct' : 'En pause') + ' · volume ' + (vol ?? '—') + ' % · ' + sel.map((x) => ENC[x] || x).join(' + '), lien: { texte: 'Plus de réglages', vers: 'mm-media' }, rows: [
    { t: 'section', texte: 'Stations favorites' },
    { t: 'chips', cols: 2, items: ['Zitouna FM', 'Quran Live', 'Mosaïque FM', 'Jawhara FM'].map((n) => ({ texte: n, on: j && e.station === n, fin: true, fn: () => cmd({ action: 'station', nom: n, enceintes: sel }) })) },
    { t: 'section', texte: 'Volume' },
    { t: 'chips', cols: 3, items: [10, 20, 30].map((n) => ({ texte: n + ' %', on: vol != null && Math.abs(vol - n) <= 1, fn: () => { poserOpt('vol', n); cmd({ action: 'volume', cible: 'groupe', pct: n }); } })) },
    { t: 'chips', cols: 1, items: [{ texte: j ? 'Pause' : 'Lecture', fn: () => { poserOpt('joue', !j); cmd({ action: j ? 'pause' : 'lecture' }); }, fin: true }] },
    { t: 'section', texte: 'Enceintes' },
    { t: 'chips', cols: 2, multi: true, items: ids.map((id) => ({ texte: ENC[id] || id, on: coches.includes(id), fn: () => { coches = coches.includes(id) ? coches.filter((x) => x !== id) : [...coches, id]; if (!coches.length) coches = [id]; cmd({ action: 'destination', enceintes: coches }); } })) }] });
}

// ================================================================ BANDEAU (UN composant, source réglable)
// Sources : dechets, agenda, baylassan (école), departs, colis. Chaque source a ses 3 tailles :
// petit = une ligne ; moyen = bandeau v75 [étiquette | contenu] ; grand = bandeau détaillé (plus de lignes).
const SOURCES = {
  dechets: {
    titre: 'Déchets', page: 'page:mm-dechets', actif: () => !!(acc().dechets || {}).proche, toujours: true,
    monter(c) {
      c.ic = h('span', 'mx-deic'); c.n = h('span', 'mx-den'); c.k = h('span', 'mx-dec');
      if (c.taille === 'grand') c.el.append(h('div', 'mx-band mx-de mxw-de-g', c.ic, h('div', 'mx-bc', c.n, c.k)));
      else c.el.append(h('div', 'mx-band mx-de', c.ic, c.n, c.taille === 'moyen' ? c.k : null));
    },
    dessiner(c) {
      const D = acc().dechets || {};
      c.el.firstChild.classList.toggle('loin', !D.proche);
      c.ic.replaceChildren(icone(aIcone(D.icone) ? D.icone : 'dech_ordures', 'mx-i24'));
      c.n.textContent = D.ligne || [D.nom, D.quand].filter(Boolean).join(' · ');
      c.k.textContent = D.court || '';
    },
  },
  agenda: {
    titre: 'Agenda', page: 'page:mm-maison', actif: () => !!(acc().agenda || {}).visible,
    monter(c) {
      c.q = h('div', 'mx-bq'); c.v = h('div', 'mx-agv'); c.s = h('div', 'mx-ags');
      if (c.taille === 'petit') c.el.append(h('div', 'mx-band mx-ag mxw-ligne', h('div', 'mx-bq', c.q), h('div', 'mx-bc', c.v)));
      else c.el.append(h('div', 'mx-band mx-ag', h('div', 'mx-blab', h('div', 'mx-bt', c.o.titre || 'Agenda'), c.q, c.s), h('div', 'mx-bc', c.v)));
    },
    dessiner(c) {
      const A = acc().agenda || {}, p = A.premier || {};
      c.v.textContent = p.titre || '—'; c.q.textContent = p.quand || '';
      c.s.textContent = A.autres ? '+' + A.autres + ' autre' + (A.autres > 1 ? 's' : '') : '';
    },
  },
  baylassan: {
    titre: 'École', page: 'planning', actif: () => !!(acc().baylassan || {}).visible,
    monter(c) {
      c.n = h('div', 'mx-bt mx-btw'); c.d = h('div', 'mx-bq'); c.q = h('span', 'mx-byq'); c.p = h('div', 'mx-byp'); c.l = h('span', 'mx-byl');
      if (c.taille === 'petit') c.el.append(h('div', 'mx-band mx-by mxw-ligne', h('div', 'mx-blab', c.n, c.d), h('div', 'mx-bc', c.p)));
      else c.el.append(h('div', 'mx-band mx-by', h('div', 'mx-blab', c.n, c.d), h('div', 'mx-bc', c.p, h('div', 'mx-byr', c.q, c.l))));
    },
    dessiner(c) {
      const B = acc().baylassan || {};
      c.n.textContent = c.o.titre || B.prenom || 'Baylassan'; c.d.textContent = B.quand || '';
      c.q.textContent = (B.prendre || []).length ? 'À prendre' + (B.meteo ? ' · ' + B.meteo : '') : (B.meteo || '');
      c.p.textContent = B.programme || '';
      c.l.replaceChildren(...(B.prendre || []).map((x) => h('span', 'mx-byi', x)));
    },
  },
  departs: {
    titre: 'Départs', page: 'transports', actif: () => true, toujours: true,
    monter(c) {
      const dep = (ic, coul) => { const l = h('span', 'mx-dl'), n = h('span', 'mx-dns'), i = icone(ic, 'mx-di'); i.style.color = coul; return { row: h('div', 'mx-dep', i, l, n), l, n }; };
      c.bus = dep('bus', '#4FA3FF'); c.train = dep('train', '#9AD07B');
      const tr = h('div', 'mx-band mx-tr' + (c.taille === 'grand' ? ' liste grand' : c.taille === 'moyen' ? ' liste' : ''),
        h('div', 'mx-blab', h('div', 'mx-bt', c.o.titre || 'Départs'), h('div', 'mx-bq mx-mu2', '→ Bienne')), h('div', 'mx-bc mx-deps', c.bus.row, c.train.row));
      c.el.append(tr);
    },
    dessiner(c) {
      const D = acc().departs || {}, n = c.taille === 'petit' ? 1 : 3;
      for (const [x, k] of [[c.bus, 'bus'], [c.train, 'train']]) {
        const L = D[k] || {}, s = (L.suivants || []).slice(0, n);
        x.l.textContent = L.ligne || '';
        x.n.replaceChildren(...(s.length ? s : [{ txt: L.txt || '—' }]).map((d, i) => h('span', 'mx-dn' + (i ? ' mx-dn2' : ''), d.txt, n > 1 && d.heure && d.txt !== d.heure ? h('small', null, d.heure) : null, d.retard_txt ? h('em', null, d.retard_txt) : null)));
      }
    },
  },
  colis: {
    titre: 'Colis', page: 'page:mm-colis', actif: () => !!(acc().colis || {}).visible,
    monter(c) {
      c.t = h('span', null);
      if (c.taille === 'petit') c.el.append(h('div', 'mx-colis mxw-colis', icone('co_livre', 'mx-i18'), c.t));
      else { c.n = h('div', 'mx-bq'); c.el.append(h('div', 'mx-band mxw-ligne', h('div', 'mx-blab', h('div', 'mx-bt', c.o.titre || 'Colis'), c.n), h('div', 'mx-bc mx-agv', c.t))); }
    },
    dessiner(c) {
      const C = acc().colis || {};
      // petit = seulement le nombre (« 1 colis ») ; moyen/grand = la phrase complète du pont
      const tx = C.texte || 'Aucun colis';
      c.t.textContent = c.taille === 'petit' ? (tx.match(/^\d+\s+colis/i) || [tx])[0] : tx;
      if (c.n) c.n.textContent = C.visible ? 'Livré' : '';
    },
  },
  // mm83 : contenus de remplissage (zone « remplie par priorité ») — affichage seul, rien n'est commandé
  lampes: {
    court: true, titre: 'Lumières', page: 'page:mm-lumieres', actif: () => { const L = acc().lampes || {}; return (L.n_on || 0) > 0 || !!L.tv; },
    monter(c) {
      c.v = h('div', 'mx-agv'); c.q = h('div', 'mx-bq');
      if (c.taille === 'petit') c.el.append(h('div', 'mx-band mxw-ligne', h('div', 'mx-bq', icone('mn_lampe', 'mx-i18')), h('div', 'mx-bc', c.v)));
      else c.el.append(h('div', 'mx-band mxw-ligne', h('div', 'mx-blab', h('div', 'mx-bt', c.o.titre || 'Allumé'), c.q), h('div', 'mx-bc mx-agv', c.v)));
    },
    dessiner(c) {
      // le compte vient des mêmes tuiles que les noms : « Couloir (2) » = groupe de 2 lampes allumées
      const L = acc().lampes || {}, T = (L.tuiles || []).filter((x) => x.on && !x.hl);
      const on = T.map((x) => x.nom + ((x.ids || []).length > 1 ? ' (' + x.ids.length + ')' : ''));
      const n = T.reduce((s, x) => s + Math.max(1, (x.ids || []).length), 0);
      if (L.tv) on.push('TV');
      c.v.textContent = on.length ? on.join(' · ') : 'Tout est éteint';
      c.q.textContent = n ? n + (n > 1 ? ' allumées' : ' allumée') + (L.tv ? ' + TV' : '') : (L.tv ? 'TV allumée' : '');
    },
  },
  enroute: {
    court: true, titre: 'Colis en route', page: 'page:mm-colis', actif: () => enRoute().length > 0,
    monter(c) {
      c.v = h('div', 'mx-agv'); c.q = h('div', 'mx-bq');
      if (c.taille === 'petit') c.el.append(h('div', 'mx-band mxw-ligne', h('div', 'mx-bq', icone('co_colis', 'mx-i18')), h('div', 'mx-bc', c.v)));
      else c.el.append(h('div', 'mx-band mxw-ligne', h('div', 'mx-blab', h('div', 'mx-bt', c.o.titre || 'En route'), c.q), h('div', 'mx-bc mx-agv', c.v)));
    },
    dessiner(c) {
      const L = enRoute(), p = L[0] || {};
      c.v.textContent = p.court ? p.court + (p.statut && !c.court ? ' · ' + p.statut : '') : 'Aucun colis en route';
      c.q.textContent = L.length > 1 ? L.length + ' colis' : (p.transporteur || '');
    },
  },
};
const enRoute = () => (((E || {}).colis || {}).colis || []).filter((x) => !x.livre);
const src = (c) => SOURCES[c.o.source] || SOURCES.dechets;
W.mmbandeau = widget({
  classe: 'mxw-bandeau',
  taille: (lw, lh) => (lh >= 110 ? 'grand' : lh >= 64 ? 'moyen' : 'petit'),
  toucher: (c) => { const p = src(c).page; return p === 'planning' ? voletPlanning : p === 'transports' ? voletTransports : p; },
  monter(c) { c.el.dataset.source = c.o.source || 'dechets'; src(c).monter(c); },
  dessiner(c) { src(c).dessiner(c); },
  actif: (c) => src(c).actif(),
});

// volets de détail (repris tels quels de la v75)
function minTxt(d) { const m = d.min != null ? d.min : Math.round(((d.reel_ts || 0) - now()) / 60000); return m <= 0 ? 'maint.' : m < 60 ? m + ' min' : (d.reel || d.prevu); }
function voletTransports() {
  haptic();
  const T = (E || {}).transports || {};
  const bloc = (cle, titre) => { const b = T[cle] || {}; return h('div', 'mmu-bloc', h('div', 'mmu-bt', h('span', 'mmu-pt', null), titre + (b.ligne ? ' · ligne ' + b.ligne : '')), h('div', 'mmu-sous', (b.arret || '') + (b.vers ? ' → ' + b.vers : '')),
    ...((b.departs || []).slice(0, 6).map((d) => h('div', 'mmu-dep', h('b', null, minTxt(d)), minTxt(d) === (d.reel || d.prevu) ? null : h('span', null, d.reel || d.prevu), d.retard ? h('i', null, '+' + d.retard + ' min') : null, d.quai ? h('span', 'mmu-sous', 'quai ' + d.quai) : null))), (b.departs || []).length ? null : h('div', 'mmu-sous', '—')); };
  mmVolet('Départs vers Bienne', h('div', 'mmu-cols', bloc('bus', 'Bus'), bloc('train', 'Train')));
}
function voletPlanning() {
  haptic();
  const P = (E || {}).planning || {};
  const seg = (x) => (x ? x.mot + (x.de ? ' ' + x.de + '–' + x.a : '') + (x.lieu ? ' · ' + x.lieu : '') + (x.plus ? ' · ' + x.plus : '') : '—');
  const jour = (j) => h('div', 'mmu-jour' + (j.ferie || j.vacances ? ' conge' : ''), h('b', null, (j.court || '') + ' ' + (j.num || '')), h('div', null, j.ferie ? 'Férié' : j.vacances ? 'Vacances' : seg(j.matin)), h('div', null, j.ferie || j.vacances ? '' : seg(j.apresmidi)), j.sac_sport ? h('i', null, 'Sac de sport') : null);
  const vac = (P.prochaines_vacances || []).slice(0, 3).map((v) => h('div', 'mmu-lg', v.nom + ' · ' + (v.du || '') + ' → ' + (v.au || '') + ' · ' + (v.dans || '')));
  mmVolet('Planning de ' + (P.prenom || 'Baylassan'), h('div', null, h('div', 'mmu-sous', P.semaine_titre || ''), h('div', 'mmu-semaine', ...(P.semaine || []).map(jour)), vac.length ? h('div', 'mmu-sec', 'Prochaines vacances') : null, ...vac));
}
