// Ma Maison : outils audio partagés (Coran, Média). Tout passe par le pont Ma Maison (/mm/...).
import { h, PANEL_HEADERS, lastPress } from '../main.js';

// mm81 : un seul état partagé par tous les widgets. Les appels rapprochés (< 700 ms) réutilisent la même réponse,
// et le pont répond 204 (rien à recevoir ni à relire) quand rien d'affiché n'a changé depuis `cle` : les widgets
// reçoivent alors le même objet, donc même `v` -> ils ne redessinent rien.
let etatObj = null, etatT = 0, etatP = null, etatNeuf = false;
// après une commande : la prochaine lecture redemande tout (corrige au plus vite un affichage optimiste)
const etatAJour = () => { etatT = 0; etatNeuf = true; };
// mm81 : l'élément touché juste avant une commande montre « en cours » jusqu'à la réponse de la maison
const enCours = (p) => {
  const el = lastPress.el && Date.now() - lastPress.at < 1500 ? lastPress.el : null;
  if (!el) return p;
  el.classList.add('pb-encours');
  return p.finally(() => el.classList.remove('pb-encours'));
};
// mm83 : banc de test — window.mmSimuler({accueil: {colis: {visible: true}}}) force des données (fusion profonde sur
// l'état du pont, rien n'est envoyé à la maison) ; window.mmSimuler(null) revient au vrai état. Sert aux tests
// « page jamais vide » (aucune carte, toutes, la moitié) sur la vraie tablette par CDP (mm-js.sh).
let simu = null, simuDe = null, simuVue = null;
const fusion = (a, b) => {
  if (!b || typeof b !== 'object' || Array.isArray(b) || !a || typeof a !== 'object' || Array.isArray(a)) return b;
  const r = { ...a }; for (const k of Object.keys(b)) r[k] = fusion(a[k], b[k]); return r;
};
const avecSimu = (n) => {
  if (!simu || !n) return n;
  if (simuDe !== n || !simuVue) { simuDe = n; simuVue = fusion(n, simu); }
  return simuVue;
};
window.mmSimuler = (s) => { simu = s || null; globalThis.mmHeureSimulee = (s && s._heure) || null; simuVue = null; etatT = 0; etatNeuf = true; window.dispatchEvent(new Event('pb-reveil')); return !!simu; };
export const mmEtat = () => mmEtatPont().then(avecSimu);
const mmEtatPont = () => {
  if (etatObj && performance.now() - etatT < 700) return Promise.resolve(etatObj);
  if (etatP) return etatP;
  etatP = (async () => {
    try {
      const k = !etatNeuf && etatObj && etatObj.cle; etatNeuf = false;
      const r = await fetch('/mm/etat' + (k ? '?k=' + k : ''), { headers: PANEL_HEADERS, cache: 'no-store' });
      if (r.status === 204 && etatObj) { etatT = performance.now(); return etatObj; }
      if (!r.ok) throw new Error('pont ' + r.status);
      const n = await r.json();
      etatObj = n; etatT = performance.now();
      return n;
    } finally { etatP = null; }
  })();
  return etatP;
};
export const mmGet = async (p) => (await fetch('/mm' + p, { headers: PANEL_HEADERS, cache: 'no-store' })).json();
export const mmCmd = (c) => (etatAJour(), enCours(fetch('/mm/cmd?j=' + encodeURIComponent(JSON.stringify(c)), { headers: PANEL_HEADERS, cache: 'no-store' }).catch(() => {}).finally(etatAJour)));
// requêtes /v2 du pont (fiche lampe, mode manuel/auto, automatisations) : GET /mm/v2?j=<json> -> POST pont /v2
export const mmV2 = (c) => (etatAJour(), enCours(fetch('/mm/v2?j=' + encodeURIComponent(JSON.stringify(c)), { headers: PANEL_HEADERS, cache: 'no-store' }).then((r) => r.json()).catch(() => ({ ok: false, err: 'Pont injoignable' })).finally(etatAJour)));
export const ENC_NOM = { ahmed: 'Ahmed', parentale: 'Parents', baylassan: 'Baylassan', papa: 'Abderrazak' };
const SVG = {
  prec: 'M6 6h2v12H6zM9.5 12 18 6v12z', suiv: 'M16 6h2v12h-2zM6 18V6l8.5 6z',
  play: 'M8 5v14l11-7z', pause: 'M6 5h4v14H6zm8 0h4v14h-4z', stop: 'M6 6h12v12H6z', retour: 'M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z',
  radio: 'M3.2 6.3 15.6 1.5l.7 1.9L8.2 6.5H20a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7.3c0-.4.2-.8.2-1zM7.5 18a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM13 11v2h6v-2zm0 4v2h6v-2z',
  livre: 'M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm0 2v16h12V4zm2 2h8v2H8zm0 4h8v2H8z',
  yt: 'M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15V9l5.2 3z',
  note: 'M12 3v10.6A4 4 0 1 0 14 17V7h4V3z',
};
export const ico = (k) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.innerHTML = `<path d="${SVG[k]}"/>`; return s; };

// Rangée des haut-parleurs : case à cocher (= où ça joue) + volume de chacun. etat() rend le dernier /etat.
// auChangement(coches) : la page relance sa source sur les haut-parleurs cochés.
export function hautParleurs(box, etat, auChangement) {
  let coches = null, touche = 0;
  const info = (e, id) => (e.sonos || {})[id] || (e.google || {})[id] || {};
  const api = {
    coches: () => coches,
    prend(l) { coches = l.slice(); touche = 0; api.dessine(); },
    dessine() {
      const e = etat(); if (!e) return;
      if (!coches) coches = (e.selection || []).slice();
      if (Date.now() - touche < 1500) return;          // pas de redessin sous le doigt
      const v = e.enceintes_vis || {};
      box.replaceChildren(...[...(v.principales || []), ...(v.autres || [])].map((id) => {
        const i = info(e, id), on = coches.includes(id);
        const nom = h('button', 'qr-hp-nom' + (on ? ' on' : ''), h('span', 'qr-coche'), h('span', null, ENC_NOM[id] || id));
        nom.onclick = () => {
          coches = on ? coches.filter((x) => x !== id) : [...coches, id];
          if (!coches.length) coches = [id];
          mmCmd({ action: 'destination', enceintes: coches });
          auChangement?.(coches);
          touche = 0; api.dessine();
        };
        const vol = h('input', 'qr-vol'); vol.type = 'range'; vol.min = 0; vol.max = 100; vol.value = i.vol ?? 0;
        vol.style.setProperty('--p', (i.vol ?? 0) + '%');
        const val = h('span', 'qr-vv', (i.vol ?? '–') + ' %');
        let tm = null;
        const envoie = () => { touche = Date.now(); val.textContent = vol.value + ' %'; vol.style.setProperty('--p', vol.value + '%');
          clearTimeout(tm); tm = setTimeout(() => mmCmd({ action: 'volume', enceintes: [id], pct: +vol.value }), 250); };
        vol.oninput = envoie;
        const pm = (d, t) => { const b = h('button', 'qr-pm', t); b.onclick = () => { vol.value = Math.max(0, Math.min(100, +vol.value + d)); envoie(); }; return b; };
        const ici = i.station || i.titre || '';
        return h('div', 'qr-hp-c' + (on ? ' on' : '') + (i.dispo === false ? ' off' : ''), nom, h('div', 'qr-hp-v', pm(-5, '−'), vol, pm(5, '+'), val),
          h('div', 'qr-hp-e', i.dispo === false ? 'Hors ligne' : i.etat === 'playing' ? (ici || 'En lecture') : 'Libre'));
      }));
    },
  };
  return api;
}

// photo de pochette d'un récitant (assets de l'appli, hors ligne)
export const recitPhoto = (id) => 'mm-recit/' + String(id || '').toLowerCase().replace(/ /g, '-') + '.jpg';
export const pochette = (id, ar, cls = '') => { const p = h('div', 'pch ' + cls); const im = h('img'); im.src = recitPhoto(id); im.onerror = () => { im.remove(); p.classList.add('sans'); }; p.append(im, h('span', 'pch-ar qr-ar', ar || '')); return p; };

// Avant de lancer : demander sur quels haut-parleurs. Rend la liste choisie, ou null si annulé.
export function choisirHp(e, titre, deja) {
  return new Promise((ok) => {
    const v = e?.enceintes_vis || {}, ids = [...(v.principales || []), ...(v.autres || [])];
    let sel = (deja && deja.length ? deja : (e?.selection || [])).filter((x) => ids.includes(x));
    const info = (id) => (e.sonos || {})[id] || (e.google || {})[id] || {};
    const fond = h('div', 'hpc-fond'), boite = h('div', 'hpc');
    const liste = h('div', 'hpc-liste');
    const lancer = h('button', 'hpc-go', 'Lancer');
    const ferme = (r) => { fond.remove(); ok(r); };
    const dessine = () => {
      liste.replaceChildren(...ids.map((id) => {
        const i = info(id), on = sel.includes(id);
        const b = h('button', 'hpc-e' + (on ? ' on' : '') + (i.dispo === false ? ' off' : ''), h('span', 'qr-coche'), h('span', 'hpc-n', ENC_NOM[id] || id),
          h('span', 'hpc-s', i.dispo === false ? 'Hors ligne' : i.etat === 'playing' ? (i.station || i.titre || 'En lecture') : 'Libre'));
        b.onclick = () => { sel = on ? sel.filter((x) => x !== id) : [...sel, id]; dessine(); };
        return b;
      }));
      lancer.disabled = !sel.length;
    };
    const annule = h('button', 'hpc-an', 'Annuler');
    annule.onclick = () => ferme(null);
    lancer.onclick = () => { if (sel.length) { mmCmd({ action: 'destination', enceintes: sel }); ferme(sel); } };
    fond.onclick = (ev) => { if (ev.target === fond) ferme(null); };
    boite.append(h('div', 'hpc-t', 'Sur quels haut-parleurs ?'), h('div', 'hpc-q' + (/[\u0600-\u06FF]/.test(titre || '') ? ' qr-ar' : ''), titre || ''), liste, h('div', 'hpc-b', annule, lancer));
    fond.append(boite); document.body.append(fond); dessine();
  });
}
