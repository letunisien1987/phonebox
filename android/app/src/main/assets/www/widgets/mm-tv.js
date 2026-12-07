// Ma Maison : page TV (TvPage.java 5.18.3 : LG webOS + Nvidia Shield), lue sur /mm/etat (snapshot `tv`).
// Mêmes `action` que l'appli : tv {cmd: tele|shield|allumer|eteindre|touche|vplus|vmoins|volume|muet|appli|source|chaine|sonner}, minuterie {id:'tv',min}, tout_eteindre.
// Valeurs optimistes (tv.on, sh.on, tv.muet, tv.vol, tv.src, sh.app) réconciliées par l'écho du pont.
// Hors périmètre (reste Ma Maison) : surface souris Magic Remote (canal TCP 192.168.1.3:8101, pas dans le relais /mm/).
import { h, haptic, PANEL_HEADERS } from '../main.js';
import { W } from '../registry.js';
import { every, whileShown } from './helpers.js';
import { mmEtat, mmCmd } from './mm-audio.js';
import { appuiLong, mmMenu, svgi } from './mm-ui.js';

const IC = {
  up: 'M12 6l7 9H5z', down: 'M12 18L5 9h14z', left: 'M6 12l9-7v14z', right: 'M18 12l-9-7v14z',
  play: 'M8 5v14l11-7z', pause: 'M7 5h4v14H7zm6 0h4v14h-4z', prev: 'M6 5h2v14H6zm3 7l10-7v14z', next: 'M16 5h2v14h-2zM15 12L5 5v14z',
  rew: 'M11 12l9-7v14zm-1 0L1 5v14z', ffw: 'M13 12L4 5v14zm1 0l9-7v14z',
  power: 'M11 3h2v9h-2zM7 6.3A7 7 0 1 0 17 6.3l-1.2 1.6A5 5 0 1 1 8.2 7.9z',
  home: 'M12 3l9 8h-3v9h-4v-6h-4v6H6v-9H3z', back: 'M20 11H8.8l4.6-4.6L12 5l-7 7 7 7 1.4-1.4L8.8 13H20z', menu: 'M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z',
  mute: 'M4 9v6h4l5 4V5L8 9z', son: 'M4 9v6h4l5 4V5L8 9zm11 3a4 4 0 0 0-2-3.5v7a4 4 0 0 0 2-3.5z',
  tv: 'M3 5h18v12H3zm5 14h8v2H8z', cloche: 'M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6v-5c0-3.1-1.6-5.6-4.5-6.3V4a1.5 1.5 0 0 0-3 0v.7C7.6 5.4 6 7.9 6 11v5l-2 2v1h16v-1z',
  debranche: 'M7 3v5h2V3zm8 0v5h2V3zM6 9v3a6 6 0 0 0 5 5.9V21h2v-3.1A6 6 0 0 0 18 12V9z', minut: 'M9 2h6v2H9zm3 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm1 3v5h-4v-2h2V9z',
};
const ico = (k, barre) => { const s = svgi(IC[k]); if (barre) s.innerHTML += '<path d="M4 4 20 20" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/>'; return s; };

// Applis : [id, libellé, détail, paquet Shield | source LG]
export const APPLIS = [
  ['youtube', 'YouTube', 'SmartTube', 'org.smarttube.stable'], ['netflix', 'Netflix', 'Shield', 'com.netflix.ninja'],
  ['films', 'Films', 'Jellyfin', 'com.github.damontecres.wholphin'], ['tvplayer', 'TiviMate', 'Chaînes', 'ar.tvplayer.tv'],
  ['kids', 'Enfants', 'YouTube Kids', 'com.google.android.youtube.tvkids'], ['crunchyroll', 'Crunchyroll', 'Shield', 'com.crunchyroll.crunchyroid'],
  ['disney', 'Disney+', 'Télé LG', 'Disney+'], ['prime', 'Prime Video', 'Télé LG', 'Prime Video'],
];
// Sources : id, libellé, source LG
export const SOURCES = [['shield', 'Shield', 'Boîtier décodeur /Box Internet', 2], ['hdmi1', 'HDMI 1', 'HDMI1', 1], ['hdmi3', 'HDMI 3', 'HDMI3', 3], ['hdmi4', 'HDMI 4', 'HDMI4', 4]];
const nomSource = (src) => { if (!src) return null; const s = SOURCES.find((x) => x[2] === src); return s ? (s[0] === 'shield' ? 'Shield (HDMI 2)' : s[1]) : src; };
const sec = (v) => (v && v < 1e12 ? v * 1000 : v);

// Données dérivées du snapshot (pures, testables)
export function derive(tv, minut, opt = {}, now = Date.now()) {
  tv = tv || {};
  const te = tv.tele || {}, sh = tv.shield || {};
  const o = (k, v) => (opt[k] && now - opt[k].t < opt[k].d ? opt[k].v : v);
  const teleOn = !!o('tv.on', te.on), shOn = !!o('sh.on', sh.on);
  const src = o('tv.src', te.source), app = o('sh.app', sh.app);
  const vol = o('tv.vol', te.vol), muet = !!o('tv.muet', te.muet);
  const surShield = !!te.sur_shield || src === SOURCES[0][2];
  const cibleTele = teleOn && !surShield && !!src;
  const m = (minut || {}).tv; const fin = m && sec(m.fin);
  const minRest = fin && fin > now ? Math.ceil((fin - now) / 60000) : 0;
  return { te, sh, teleOn, shOn, src, app, vol, muet, surShield, cibleTele, minRest, dureeMin: m && m.duree ? Math.round(m.duree / (m.duree > 1000 ? 60000 : 1)) : 0, volMax: tv.vol_max || 100 };
}
export function bandeau(d) {
  const { sh, teleOn, shOn, surShield, src, vol, muet, minRest } = d;
  let l1, titre, l3;
  if (shOn && (!teleOn || surShield)) { l1 = 'En cours sur la Shield' + (sh.app_nom ? ' · ' + sh.app_nom : ''); titre = sh.titre ? sh.titre + (sh.sous ? ' — ' + sh.sous : '') : (sh.app_nom || 'Shield allumée'); }
  else if (teleOn) { l1 = 'Sur la télé'; titre = nomSource(src) || 'Télé allumée'; }
  else { l1 = 'TV du salon'; titre = 'Télé et Shield éteintes'; }
  if (teleOn) l3 = 'Télé allumée' + (src ? ' · ' + nomSource(src) : '') + (vol != null ? ' · volume ' + vol : '') + (muet ? ' · muet' : '');
  else l3 = shOn ? 'Télé éteinte · Shield allumée' : 'Touchez « Allumer tout » pour démarrer';
  if (minRest) l3 = 'arrêt dans ' + minRest + ' min · ' + l3;
  return { l1, titre, l3 };
}
export function entreeVisible(tv, id, d) {
  const L = SOURCES.find((s) => s[0] === id); if (!L) return false;
  if (id === 'shield') return true;
  const ent = (tv || {}).entrees || [];
  if (!ent.length || !(tv || {}).entrees_maj) return true; // liste jamais lue : tout visible
  if (d && d.src === L[2]) return true; // l'entrée en cours reste visible
  const e = ent.find((x) => x.port === L[3]);
  return !!(e && e.connecte);
}
const entreeNom = (tv, id) => { const L = SOURCES.find((s) => s[0] === id); const e = ((tv || {}).entrees || []).find((x) => x.port === L[3]); return e && e.nom && id !== 'shield' ? e.nom : null; };
const appActive = (a, i, d) => (i < 6 ? d.shOn && (!d.teleOn || d.surShield) && d.app === a[3] : d.teleOn && d.src === a[3]);

W.mmtv = {
  bare: true, needs: ['tick'],
  create(box) {
    let e = null, vu = 0, opt = {}, msgT = null, sonneT = 0, jaq = { hash: null, url: null, busy: false }, confirm = null;
    const page = h('div', 'ml-page mt-page'); box.append(page);
    const now = () => Date.now();
    const D = () => derive((e || {}).tv, (e || {}).minuteries, opt, now());
    const TV = () => (e || {}).tv || {};
    const msg = (t) => { let m = page.querySelector('.ml-msg'); if (!m) { m = h('div', 'ml-msg'); page.append(m); } m.textContent = t; clearTimeout(msgT); msgT = setTimeout(() => m.remove(), 2200); };
    const O = (k, v, d) => { opt[k] = { v, t: now(), d }; };
    const hors = () => !e || !e.tv;
    const envoie = (c) => { mmCmd(Object.assign({ action: 'tv' }, c)); };

    // ------------------------------------------------------------ actions (mêmes cmd que TvPage.java:245-276)
    const touche = (k) => envoie({ cmd: 'touche', touche: k });
    const vol = (delta) => {
      const d = D(); if (d.vol == null) { envoie({ cmd: delta > 0 ? 'vplus' : 'vmoins' }); return; }
      const n = Math.min(d.volMax, Math.max(0, d.vol + delta)); if (n === d.vol) return;
      O('tv.vol', n, 4000); envoie({ cmd: 'volume', pct: n }); majVol();
    };
    const muet = () => { const d = D(); const n = !d.muet; O('tv.muet', n, 4000); envoie({ cmd: 'muet', on: n }); draw(); };
    const tele = () => { const d = D(); const n = !d.teleOn; O('tv.on', n, n ? 25000 : 8000); envoie({ cmd: 'tele', on: n }); draw(); };
    const shield = () => { const d = D(); const n = !d.shOn; O('sh.on', n, 10000); envoie({ cmd: 'shield', on: n }); draw(); };
    const tout = () => { const d = D(); const n = !(d.teleOn || d.shOn); O('tv.on', n, 25000); O('sh.on', n, 15000); envoie({ cmd: n ? 'allumer' : 'eteindre' }); draw(); };
    const appli = (i) => {
      const a = APPLIS[i]; if (i < 6) { O('sh.app', a[3], 12000); O('sh.on', true, 12000); } else O('tv.src', a[3], 12000);
      envoie({ cmd: 'appli', id: a[0] }); draw();
    };
    const source = (id) => { const s = SOURCES.find((x) => x[0] === id); O('tv.src', s[2], 8000); envoie({ cmd: 'source', id }); draw(); };
    const minuterie = (min) => { opt['minut'] = { t: now(), d: 4000 }; mmCmd({ action: 'minuterie', id: 'tv', min }); msg(min ? 'Éteinte dans ' + min + ' min' : 'Minuterie annulée'); };
    const sonDispo = () => { const t = (TV().telecommande) || {}; return t.dispo !== false && !t.demo_hors_ligne; };
    const sonner = (src) => { if (!sonDispo() || now() - sonneT < 10000) return; sonneT = now(); envoie({ cmd: 'sonner', source: src }); draw(); setTimeout(draw, 10100); setTimeout(draw, 15100); };
    const sonTexte = () => { const t = TV().telecommande || {}; if (!sonDispo()) return 'Shield hors ligne'; if (t.sonne || now() - sonneT < 10000) return 'La télécommande sonne…'; if (t.msg && now() - sonneT < 15000) return t.msg; return 'Faire sonner la télécommande'; };
    const chaine = (c) => { confirm = c; draw(); };

    // ------------------------------------------------------------ menu rapide « TV du salon » (Menu.java:456-483)
    const menuTv = (anchor) => {
      const d = D(), tv = TV();
      const sous = (d.teleOn ? 'Télé allumée' + (d.shOn ? ' · Shield allumée' : '') : d.shOn ? 'Télé éteinte · Shield allumée' : 'Télé et Shield éteintes');
      const marche = d.teleOn || d.shOn;
      const ent = SOURCES.filter((s) => entreeVisible(tv, s[0], d));
      mmMenu(anchor, {
        largeur: 460, titre: 'TV du salon', sous: d.minRest ? 'Éteinte dans ' + d.minRest + ' min' : sous, lien: { texte: 'TV', vers: 'mm-tv' },
        rows: [
          { t: 'section', texte: 'Applis' },
          { t: 'chips', cols: 4, items: APPLIS.map((a, i) => ({ texte: a[1], on: appActive(a, i, d), fn: () => appli(i), fin: true })) },
          { t: 'section', texte: 'Entrées' },
          { t: 'chips', cols: Math.min(4, ent.length), items: ent.map((s) => { const nm = entreeNom(tv, s[0]); return { texte: s[1] + (nm ? ' · ' + nm : ''), on: d.teleOn && d.src === s[2], fn: () => source(s[0]), fin: true }; }) },
          { t: 'section', texte: 'Éteindre dans' },
          { t: 'chips', cols: d.minRest ? 3 : 2, items: [30, 60].map((n) => ({ texte: n + ' min', on: d.dureeMin === n && !!d.minRest, off: !marche, fn: () => minuterie(n), fin: true })).concat(d.minRest ? [{ texte: 'Annuler', fn: () => minuterie(0), fin: true }] : []) },
          { t: 'section', texte: 'Télécommande' },
          { t: 'chips', cols: 1, items: [{ texte: sonTexte(), off: !sonDispo(), fn: () => sonner('menu appui long'), fin: true }] },
        ],
      });
    };

    // ------------------------------------------------------------ touches (répétition 450 ms puis 170 ms)
    const tch = (cls, contenu, fn, opts = {}) => {
      const b = h('button', 'mt-k ' + cls); if (contenu.nodeType) b.append(contenu); else b.append(h('span', null, contenu));
      b.dataset.k = opts.k || '';
      if (opts.rep) {
        let t0 = null, t1 = null;
        const stop = () => { clearTimeout(t0); clearInterval(t1); b.classList.remove('press'); };
        b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); haptic(); b.classList.add('press'); fn(); t0 = setTimeout(() => { t1 = setInterval(fn, 170); }, 450); });
        for (const t of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(t, stop);
      } else if (opts.long) {
        appuiLong(b, opts.long, () => { haptic(); fn(); });
      } else b.addEventListener('click', () => { haptic(); b.classList.add('press'); setTimeout(() => b.classList.remove('press'), 160); fn(); });
      return b;
    };

    // ------------------------------------------------------------ jaquette Shield
    const majJaquette = () => {
      const img = (TV().shield || {}).img;
      if (!img) { if (jaq.url) { URL.revokeObjectURL(jaq.url); jaq.url = null; jaq.hash = null; } return; }
      if (jaq.busy || jaq.hash === img) return; jaq.busy = true;
      fetch('/mm/jaquette?h=' + encodeURIComponent(img), { headers: PANEL_HEADERS, cache: 'no-store' })
        .then((r) => (r.ok ? r.blob() : Promise.reject(0)))
        .then((b) => { if (jaq.url) URL.revokeObjectURL(jaq.url); jaq.url = URL.createObjectURL(b); jaq.hash = img; })
        .catch(() => { jaq.hash = img; jaq.url = null; })
        .finally(() => { jaq.busy = false; draw(); });
    };

    // ------------------------------------------------------------ rendu
    let volTxt = null, volBar = null;
    function majVol() { const d = D(); if (volTxt) volTxt.textContent = d.vol != null ? String(d.vol) : '—'; if (volBar) volBar.style.width = Math.max(0.5, d.vol != null ? (d.vol / 100) * 100 : 0) + '%'; }
    function draw() {
      if (!e) { if (!page.firstChild) page.append(h('div', 'ml-sous', 'Pont injoignable…')); return; }
      if (!e.tv) { page.replaceChildren(h('div', 'ml-sous', 'État de la TV indisponible…')); return; }
      const d = D(), tv = TV(), b = bandeau(d);
      const dispoSh = sonDispo();
      // bandeau
      const art = h('div', 'mt-art'); if (jaq.url) { const im = h('img'); im.src = jaq.url; art.append(im); } else art.append(ico('tv'));
      const pastille = (nom, on, txt, fn, long) => { const bt = h('button', 'mt-pas' + (on ? ' on' : '')); bt.append(h('div', 'mt-pn', nom), h('div', 'mt-ps', txt)); appuiLong(bt, long, fn); return bt; };
      const tousOff = !(d.teleOn || d.shOn);
      const tete = h('div', 'mt-tete',
        art, h('div', 'mt-txt', h('div', 'mt-l1', b.l1), h('div', 'mt-titre', b.titre), h('div', 'mt-l3', b.l3)),
        h('div', 'mt-pastilles',
          pastille('Télé', d.teleOn, d.teleOn ? 'Allumée' : 'Éteinte', tele, menuTv),
          pastille('Shield', d.shOn, d.shOn ? 'Allumée' : 'Éteinte', shield, menuTv),
          pastille('Tout', tousOff, tousOff ? 'Allumer tout' : 'Éteindre tout', tout, menuTv)));
      // télécommande
      const cible = d.cibleTele ? 'vers la télé' : 'vers la Shield';
      const croix = h('div', 'mt-croix',
        tch('mt-up', ico('up'), () => touche('up'), { rep: 1, k: 'up' }), tch('mt-left', ico('left'), () => touche('left'), { rep: 1, k: 'left' }),
        tch('mt-ok', 'OK', () => touche('ok'), { k: 'ok' }), tch('mt-right', ico('right'), () => touche('right'), { rep: 1, k: 'right' }),
        tch('mt-down', ico('down'), () => touche('down'), { rep: 1, k: 'down' }));
      const trois = h('div', 'mt-trois', tch('', h('div', 'mt-k2', ico('back'), h('span', null, 'Retour')), () => touche('back'), { k: 'back' }),
        tch('', h('div', 'mt-k2', ico('home'), h('span', null, 'Accueil')), () => touche('home'), { k: 'home' }),
        tch('', h('div', 'mt-k2', ico('menu'), h('span', null, 'Menu')), () => touche('menu'), { k: 'menu' }));
      const son = h('button', 'mt-son' + (!dispoSh ? ' off' : '') + (sonTexte() === 'La télécommande sonne…' ? ' on' : ''));
      son.append(ico(dispoSh ? 'cloche' : 'debranche'), h('span', null, sonTexte())); son.onclick = () => { haptic(); sonner('page TV'); };
      const cR = h('div', 'ml-carte mt-c', h('div', 'mt-ct', 'Télécommande ', h('span', 'mt-cible', cible)), croix, trois, son);
      // lecture + volume + minuterie
      const lect = h('div', 'ml-carte mt-c', h('div', 'mt-ct', 'Lecture'),
        h('div', 'mt-lect', tch('', ico('prev'), () => touche('prev'), { k: 'prev' }), tch('mt-pl', ico(d.sh.etat === 'playing' ? 'pause' : 'play'), () => touche('play'), { k: 'play' }), tch('', ico('next'), () => touche('next'), { k: 'next' })),
        h('div', 'mt-lect2', tch('', h('div', 'mt-k2', ico('rew'), h('span', null, 'Arrière')), () => touche('rew'), { k: 'rew' }), tch('', h('div', 'mt-k2', ico('ffw'), h('span', null, 'Avant')), () => touche('ffw'), { k: 'ffw' })));
      volTxt = h('div', 'mt-vv', ''); volBar = h('div', 'mp-barf'); const barre = h('div', 'mp-bar', volBar);
      const mu = tch('mt-mu' + (d.muet ? ' on' : ''), ico('mute', d.muet), muet, { k: 'mute' });
      const volC = h('div', 'ml-carte mt-c', h('div', 'mt-ct', 'Volume ', volTxt), barre,
        h('div', 'mt-lect2', mu, tch('', '−', () => vol(-1), { rep: 1, k: 'vmoins' }), tch('', '+', () => vol(1), { rep: 1, k: 'vplus' })));
      majVol();
      const marche = d.teleOn || d.shOn;
      const mn = h('div', 'ml-carte mt-c', h('div', 'mt-ct', 'Éteindre dans ', h('span', 'mt-cible', d.minRest ? d.minRest + ' min' : '')),
        h('div', 'mt-lect2', ...[30, 60].map((n) => { const x = h('button', 'ml-sc' + (d.minRest && d.dureeMin === n ? ' on' : ''), n + ' min'); if (!marche) x.classList.add('off'); x.onclick = () => { if (!marche) return; haptic(); minuterie(n); }; return x; }),
          ...(d.minRest ? [(() => { const x = h('button', 'ml-sc', 'Annuler'); x.onclick = () => { haptic(); minuterie(0); }; return x; })()] : [])));
      // applis + sources
      const aps = h('div', 'mt-apps', ...APPLIS.map((a, i) => { const x = h('button', 'mt-app' + (appActive(a, i, d) ? ' on' : '')); x.append(h('div', 'mt-an', a[1]), h('div', 'mt-ad', a[2])); x.onclick = () => { haptic(); appli(i); }; return x; }));
      const srcs = h('div', 'mt-srcs', ...SOURCES.filter((s) => entreeVisible(tv, s[0], d)).map((s) => { const nm = entreeNom(tv, s[0]); const x = h('button', 'mt-src' + (d.teleOn && d.src === s[2] ? ' on' : ''), nm || s[1]); x.onclick = () => { haptic(); source(s[0]); }; return x; }));
      const cA = h('div', 'ml-carte mt-c', h('div', 'mt-ct', 'Applis — Shield et télé'), aps, h('div', 'mt-ct mt-ct2', 'Sources de la télé'), srcs);
      // chaînes favorites (Chaines.java : 5 tuiles, chaîne en cours en surbrillance)
      const ch = tv.chaines || {}; const liste = (ch.favoris && ch.favoris.length ? ch.favoris : ch.maison || []).slice(0, 5);
      const encours = ch.en_cours;
      const chs = h('div', 'mt-chs', ...(liste.length ? liste.map((c) => { const x = h('button', 'mt-ch' + (encours && (encours === c.id || encours.id === c.id) ? ' on' : ''), (c.nom || '').replace(/^\|[^|]*\|\s*/, '')); x.onclick = () => { haptic(); chaine(c); }; return x; }) : [h('div', 'ml-sous', ch.erreur ? 'Chaînes indisponibles' : 'Aucune chaîne favorite')]));
      const cC = h('div', 'ml-carte mt-c mt-chc', h('div', 'mt-ct', 'Chaînes favorites ', h('span', 'mt-cible', ch.n ? ch.n + ' chaînes' : '')), chs);
      // code d'appairage télécommande iPhone (Vue.java:209) tant que non expiré
      const tc = tv.telecommande || (e.telecommande || {}); const cod = e.telecommande && e.telecommande.code, finc = e.telecommande && sec(e.telecommande.fin);
      const codeC = cod && finc > now() ? h('div', 'mt-code', h('div', 'mt-codet', 'Code pour la télécommande'), h('div', 'mt-codev', String(cod)), h('div', 'mt-codes', 'à taper sur le téléphone · ' + Math.max(0, Math.ceil((finc - now()) / 1000)) + ' s')) : null;
      void tc;
      const conf = confirm ? h('div', 'mt-voile', h('div', 'mt-dlg', h('div', 'mt-dt', 'Allumer la TV sur ' + (confirm.nom || '').replace(/^\|[^|]*\|\s*/, '') + ' ?'),
        h('div', 'mt-db', (() => { const a = h('button', 'ml-sc', 'Annuler'); a.onclick = () => { confirm = null; draw(); }; return a; })(), (() => { const o = h('button', 'ml-sc on', 'Oui'); o.onclick = () => { const c = confirm; confirm = null; envoie({ cmd: 'chaine', id: c.id }); msg('Chaîne envoyée'); draw(); }; return o; })()))) : null;
      const pr = hors() ? 'hors ligne' : '';
      page.replaceChildren(tete, h('div', 'mt-corps', cR, h('div', 'mt-mid', lect, volC, mn), cA), cC, ...(codeC ? [codeC] : []), ...(conf ? [conf] : []), ...(pr ? [h('div', 'ml-sous', pr)] : []));
    }
    const tick = every(2000, async () => {
      try { const n = await mmEtat(); if (!n) throw 0; e = n; } catch { if (!e) draw(); return false; }
      majJaquette();
      if (e.v !== vu || !page.firstChild) { vu = e.v; if (!page.querySelector('.mt-k.press')) draw(); }
    }, 5000);
    tick();
    const t1 = whileShown(page, () => { if (e && !document.querySelector('.mmu-voile') && !document.querySelector('.mt-k.press') && !confirm) draw(); }, 5000); // minuterie, code, compte à rebours
    return { update: () => tick(), destroy() { t1(); if (jaq.url) URL.revokeObjectURL(jaq.url); } };
  },
};
