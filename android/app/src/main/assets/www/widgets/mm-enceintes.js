// Ma Maison : bloc « Enceintes » (Dans la maison) + minuteur, partagés par la page Média et la page Coran.
// Mêmes `action` que Ma Maison / mm.html : pause|lecture, volume{cible,pct}, muet{cible}, groupe{cible,on}, grouper, separer, couper, minuteur{valeur}.
// Rien n'est joué ici : on envoie la commande au pont, puis on relit /etat.
import { h } from '../main.js';
import { mmCmd, ico, ENC_NOM } from './mm-audio.js';

const NOM_LONG = { ahmed: 'Sonos Ahmed', papa: 'Sonos Abderrazak', parentale: 'Chambre parentale', baylassan: 'Chambre Baylassan' };
export const nomCourt = (id) => ENC_NOM[id] || id;
export const infoEnc = (e, id) => ((e || {}).sonos || {})[id] || ((e || {}).google || {})[id] || {};
export const ids = (e) => { const v = (e || {}).enceintes_vis || {}; return [...(v.principales || []), ...(v.autres || [])]; };
const SONOS = ['ahmed', 'papa'];
const secoue = (el) => { el.classList.add('md-secoue'); setTimeout(() => el.classList.remove('md-secoue'), 150); };

// Texte « Sur Ahmed + Parents » / « N enceintes » (C1-36, D-02) selon les enceintes qui jouent, sinon la sélection.
export function surQui(e) {
  if (!e) return '';
  const jouent = ids(e).filter((id) => infoEnc(e, id).etat === 'playing');
  const l = jouent.length ? jouent : (e.selection || []);
  if (!l.length) return 'Aucune enceinte';
  return (jouent.length ? 'En lecture sur ' : 'Sur ') + (l.length > 2 ? l.length + ' enceintes' : l.map(nomCourt).join(' + '));
}

// Minuteur radio/Coran : 15 min, 30 min, 1 h, Jamais -> {action:'minuteur',valeur}
export function minuteurChips(getE, apres) {
  const box = h('div', 'md-min');
  const dessine = () => {
    const cur = (getE() || {}).minuteur || 'Désactivé';
    box.replaceChildren(h('span', 'md-min-t', 'Minuteur'), ...[['15 min', '15 min'], ['30 min', '30 min'], ['1 h', '60 min'], ['Jamais', 'Désactivé']].map(([t, v]) => {
      const b = h('button', 'md-chip' + (cur === v ? ' on' : ''), t);
      b.onclick = () => { mmCmd({ action: 'minuteur', valeur: v }); const e = getE(); if (e) e.minuteur = v; dessine(); setTimeout(() => apres?.(), 900); };
      return b;
    }));
  };
  dessine();
  return { el: box, dessine };
}

// Volume du groupe (« Tout ensemble ») : − / NN % / + par pas de 5, sur les enceintes qui jouent.
export function volGroupe(getE, apres) {
  const box = h('div', 'md-vg');
  const dessine = () => {
    const e = getE(); if (!e) return;
    const jouent = ids(e).filter((id) => infoEnc(e, id).etat === 'playing' && infoEnc(e, id).vol != null);
    const moy = jouent.length ? Math.round(jouent.reduce((s, id) => s + infoEnc(e, id).vol, 0) / jouent.length) : null;
    const val = h('span', 'md-vg-v', moy == null ? '– %' : moy + ' %');
    const pm = (d, t) => {
      const b = h('button', 'qr-pm', t);
      b.onclick = () => {
        if (moy == null) { secoue(b); return; }
        const nv = Math.max(0, Math.min(100, moy + d));
        mmCmd({ action: 'volume', cible: 'groupe', pct: nv, enceintes: jouent });
        for (const id of jouent) infoEnc(e, id).vol = Math.max(0, Math.min(100, infoEnc(e, id).vol + d));
        dessine(); setTimeout(() => apres?.(), 900);
      };
      return b;
    };
    box.replaceChildren(h('span', 'md-vg-t', 'Volume'), pm(-5, '−'), val, pm(5, '+'));
  };
  dessine();
  return { el: box, dessine };
}

// Panneau « Dans la maison » : une ligne par enceinte (ICI, état, pause, muet, volume ±5, groupe) + Tout ensemble / Séparer / Tout couper.
export function panneauEnceintes(box, getE, apres) {
  let touche = 0;
  const api = {
    touche: () => { touche = Date.now(); },
    dessine() {
      const e = getE(); if (!e) return;
      if (Date.now() - touche < 1500) return;
      const liste = ids(e), rel = () => setTimeout(() => apres?.(), 900);
      const sn = liste.filter((id) => SONOS.includes(id) && infoEnc(e, id).dispo !== false);
      const groupees = sn.length > 1 && (infoEnc(e, 'ahmed').groupe || []).length > 1;
      const jouent = liste.filter((id) => infoEnc(e, id).etat === 'playing');
      const enPause = liste.filter((id) => infoEnc(e, id).etat === 'paused');
      const sous = h('div', 'md-e-sous', groupees ? '2 enceintes groupées' : 'Enceintes séparées',
        jouent.length || enPause.length ? ' · ' + (jouent.length ? 'En direct' : 'En pause') : ' · Rien ne joue');
      const lignes = liste.map((id) => {
        const i = infoEnc(e, id), hors = i.dispo === false, joue = i.etat === 'playing', pause = i.etat === 'paused';
        const nom = h('div', 'md-e-nom', nomCourt(id), id === 'ahmed' ? h('span', 'md-ici', 'ICI') : '');
        const etat = hors ? 'Hors ligne' : joue ? (i.station ? i.station + ' · en direct' : i.titre || 'En lecture') : pause ? 'En pause' : 'Arrêtée';
        const bloque = (b, f) => { b.onclick = () => { if (hors) { secoue(b.closest('.md-e-l') || b); return; } f(b); }; return b; };
        const bp = bloque(h('button', 'qr-b md-e-pp', ico(joue ? 'pause' : 'play')), () => {
          mmCmd({ action: joue ? 'pause' : 'lecture', cible: id, enceintes: [id] }); i.etat = joue ? 'paused' : 'playing'; api.dessine(); rel();
        });
        const bm = bloque(h('button', 'md-e-mu' + (i.muet ? ' on' : ''), i.muet ? 'Son coupé' : 'Couper le son'), () => {
          mmCmd({ action: 'muet', cible: id, enceintes: [id] }); i.muet = !i.muet; touche = 0; api.dessine(); rel();
        });
        const vol = h('input', 'qr-vol'); vol.type = 'range'; vol.min = 0; vol.max = 100; vol.value = i.vol ?? 0; vol.disabled = hors;
        vol.style.setProperty('--p', (i.vol ?? 0) + '%');
        const val = h('span', 'qr-vv', (i.vol ?? '–') + ' %');
        let tm = null;
        const envoie = () => { touche = Date.now(); val.textContent = vol.value + ' %'; vol.style.setProperty('--p', vol.value + '%'); i.vol = +vol.value;
          clearTimeout(tm); tm = setTimeout(() => { mmCmd({ action: 'volume', cible: id, enceintes: [id], pct: +vol.value }); rel(); }, 250); };
        vol.oninput = envoie;
        const pm = (d, t) => bloque(h('button', 'qr-pm', t), () => { vol.value = Math.max(0, Math.min(100, +vol.value + d)); envoie(); });
        const l = h('div', 'md-e-l' + (hors ? ' off' : '') + (joue ? ' on' : ''),
          h('div', 'md-e-tete', h('div', 'md-e-id', nom, h('div', 'md-e-et', etat)), bm, bp),
          h('div', 'qr-hp-v', pm(-5, '−'), vol, pm(5, '+'), val));
        const tete = l.firstChild;
        if (SONOS.includes(id)) {
          const dans = groupees || (infoEnc(e, id).groupe || []).length > 1;
          const g = bloque(h('button', 'md-e-sw' + (dans ? ' on' : ''), h('span', 'md-e-sw-c'), hors ? 'Hors ligne' : dans ? 'Dans le groupe' : 'Disponible'), () => {
            mmCmd({ action: 'groupe', cible: id, on: !dans }); touche = 0; rel();
          });
          tete.insertBefore(g, bm);
        }
        return l;
      });
      const eteintes = liste.filter((id) => infoEnc(e, id).dispo === false || (infoEnc(e, id).etat !== 'playing' && infoEnc(e, id).etat !== 'paused')).map(nomCourt);
      const act = (t, f, cls = '') => { const b = h('button', 'md-e-act ' + cls, t); b.onclick = () => { f(); touche = 0; rel(); }; return b; };
      const pied = h('div', 'md-e-pied',
        act('Tout ensemble', () => mmCmd({ action: 'grouper' }), groupees ? 'on' : ''),
        act('Séparer', () => mmCmd({ action: 'separer' })),
        act('Tout couper', () => { mmCmd({ action: 'couper' }); for (const id of jouent) infoEnc(e, id).etat = 'paused'; api.dessine(); }));
      box.replaceChildren(sous, ...lignes, pied, h('div', 'md-e-eteintes', eteintes.length ? eteintes.join(' · ') + ' · éteintes' : 'Toutes les enceintes sont en route'));
    },
  };
  return api;
}
