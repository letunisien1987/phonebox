// Ma Maison : ACCUEIL classique (Ecrans.home, appli 5.18.3), lu sur /mm/etat. Mêmes données, mêmes libellés,
// appui long 400 ms = menu rapide (mm-ui.js) ; cartes Départs / Planning = volets de détail ; mêmes commandes au pont que l'appli : lumiere, scene, lecture|pause, volume (cible groupe, ∓3).
import { h, haptic } from '../main.js';
import { W } from '../registry.js';
import { every } from './helpers.js';
import { mmEtat, mmCmd, mmGet } from './mm-audio.js';
import { mmMenu, mmVolet, appuiLong } from './mm-ui.js';

const PIECES = [['salon', 'Salon'], ['sam', 'Salle à manger'], ['couloir', 'Couloir'], ['chambre', 'Chambre'], ['baylassan', 'Baylassan']];
const SCENES = [['soiree', 'Soirée'], ['nuit', 'Nuit'], ['sortir', 'Je sors'], ['coran', 'Coran']];
const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_C = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const JOURS_C = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];
const PRIERES = [['fajr', 'Fajr'], ['dhuhr', 'Dhuhr'], ['asr', 'Asr'], ['maghrib', 'Maghrib'], ['isha', 'Isha']];
const p2 = (n) => String(n).padStart(2, '0');
const goto = (id) => window.dispatchEvent(new CustomEvent('mm-goto', { detail: id }));
const duree = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + p2(m % 60); };
const svg = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.innerHTML = `<path d="${d}"/>`; return s; };
const IC = { moins: 'M5 11h14v2H5z', plus: 'M5 11h6V5h2v6h6v2h-6v6h-2v-6H5z', play: 'M8 5v14l11-7z', pause: 'M6 5h4v14H6zm8 0h4v14h-4z',
  chev: 'M9.4 6 8 7.4 12.6 12 8 16.6 9.4 18l6-6z', off: 'M11 3h2v10h-2zM6.3 5.7 7.7 7.1a7 7 0 1 0 8.6 0l1.4-1.4A9 9 0 1 1 6.3 5.7z' };

W.mmhome = {
  bare: true, needs: ['tick'],
  create(box) {
    let e = null, vu = 0, optim = {}, scOpt = null;
    const page = h('div', 'mh-page');
    const clock = h('div', 'mh-clock'), date = h('div', 'mh-date');
    const meteo = h('button', 'mh-carte mh-meteo');
    const mEx = h('div', 'mh-big'), mIn = h('div', 'mh-sub'), mCo = h('div', 'mh-sub');
    meteo.append(mEx, mIn, mCo); meteo.onclick = () => { haptic(); goto('mm-maison'); };
    const pr = h('button', 'mh-carte mh-prie');
    const prMos = h('div', 'mh-sub'), prNom = h('div', 'mh-prnom'), prHeure = h('div', 'mh-prheure'), prInfo = h('div', 'mh-sub'), prRang = h('div', 'mh-prrang');
    pr.append(prMos, h('div', 'mh-lbl', 'Prochaine prière'), h('div', 'mh-prl', prNom, prHeure), prInfo, prRang);
    pr.onclick = () => { haptic(); goto('mm-prieres'); };

    // lumières
    const lumTitre = h('div', 'mh-lbl', 'Lumières'), nlum = h('div', 'mh-sub');
    const regl = h('button', 'mh-lien', 'Réglages'); regl.onclick = () => { haptic(); goto('mm-lumieres'); };
    const tuiles = PIECES.map(([id, nom]) => {
      const t = h('button', 'mh-tuile'), n = h('div', 'mh-tn', nom), s = h('div', 'mh-ts');
      t.append(n, s);
      appuiLong(t, () => { haptic(); goto('mm-lumieres'); setTimeout(() => window.dispatchEvent(new CustomEvent('mm-lampe', { detail: id })), 0); }, () => {
        const l = ((e || {}).lumieres || {})[id] || {};
        if (l.dispo === false) { t.classList.add('mh-sec'); setTimeout(() => t.classList.remove('mh-sec'), 300); return; }
        haptic();
        const on = !(id in optim ? optim[id].v : l.on);
        optim[id] = { v: on, t: Date.now() };
        mmCmd({ action: 'lumiere', id, on }); draw();
      });
      return { id, t, s };
    });
    const lum = h('div', 'mh-carte mh-lum', h('div', 'mh-lumtete', h('div', null, lumTitre, nlum), regl), h('div', 'mh-tuiles', ...tuiles.map((x) => x.t)));

    // scènes
    const scBtn = SCENES.map(([id, nom]) => {
      const b = h('button', 'mh-sc', nom);
      appuiLong(b, () => menuScene(id, nom, b), () => { haptic(); scOpt = { id, t: Date.now() }; mmCmd({ action: 'scene', nom: id }); draw(); });
      return { id, b };
    });
    const sc = h('div', 'mh-carte mh-scenes', h('div', 'mh-lbl', 'Scènes'), h('div', 'mh-scb', ...scBtn.map((x) => x.b)));

    // lecteur compact
    const station = h('div', 'mh-st'), pstate = h('div', 'mh-sub'), spk = h('div', 'mh-sub'), vol = h('div', 'mh-vol');
    const bVm = h('button', 'mh-ico'), bPlay = h('button', 'mh-ico mh-grand'), bVp = h('button', 'mh-ico');
    bVm.setAttribute('aria-label', 'Baisser le volume'); bVp.setAttribute('aria-label', 'Monter le volume'); bPlay.setAttribute('aria-label', 'Mettre en pause');
    bVm.append(svg(IC.moins)); bVp.append(svg(IC.plus));
    const volume = (d) => { haptic(); const v = Math.max(0, Math.min(100, (volCourant() ?? 0) + d)); optim.vol = { v, t: Date.now() }; mmCmd({ action: 'volume', cible: 'groupe', pct: v }); draw(); };
    bVm.onclick = () => volume(-3); bVp.onclick = () => volume(3);
    appuiLong(bPlay, () => menuMusique(bPlay), () => { haptic(); const j = !joue(); optim.joue = { v: j, t: Date.now() }; mmCmd({ action: j ? 'lecture' : 'pause' }); draw(); });
    const lect = h('div', 'mh-carte mh-lect', h('div', 'mh-lbl', 'Média'), station, pstate, spk, h('div', 'mh-ctl', bVm, bPlay, bVp, vol));
    lect.addEventListener('click', (ev) => { if (!ev.target.closest('button')) goto('mm-media'); });

    // cartes d'info
    const carte = (cls, dest) => { const b = h('button', 'mh-carte mh-info ' + cls), t = h('div', 'mh-lbl'), v = h('div', 'mh-big2'), s = h('div', 'mh-sub'); b.append(t, v, s); if (dest) b.onclick = () => { haptic(); goto(dest); }; return { b, t, v, s }; };
    const ag = carte('mh-ag', 'mm-maison'), co = carte('mh-co', 'mm-colis'), de = carte('mh-de', 'mm-dechets'), tr = carte('mh-tr'), pl = carte('mh-pl');
    ag.t.textContent = 'Agenda'; co.t.textContent = 'Colis'; de.t.textContent = 'Déchets'; tr.t.textContent = 'Départs vers Bienne'; pl.t.textContent = 'Planning de Baylassan';

    tr.b.onclick = () => { haptic(); voletTransports(); }; pl.b.onclick = () => { haptic(); voletPlanning(); };
    // appui long 1 s sur l'horloge = Consommation (page cachée de l'appli) : page absente dans PhoneBox, rien à ouvrir
    const hors = h('div', 'mh-hors', h('span', 'mh-pt'), 'Pont injoignable');
    hors.style.display = 'none';
    const gauche = h('div', 'mh-hd', h('div', 'mh-hc', clock, date), meteo);
    page.append(gauche, pr, lum, sc, lect, ag.b, co.b, de.b, tr.b, pl.b, hors);
    box.append(page);

    const now = () => Date.now();
    const optV = (k, v) => (optim[k] && now() - optim[k].t < 4000 ? optim[k].v : v);
    const spkIds = () => { const s = (e || {}).sonos || {}, g = (e || {}).google || {}; return { a: s.ahmed || {}, p: s.papa || {}, par: g.parentale || {}, bay: g.baylassan || {} }; };
    function joue() { const { a, p, par, bay } = spkIds(); return optV('joue', [a, p, par, bay].some((x) => x.dispo !== false && x.etat === 'playing')); }
    function volCourant() { const { a, p } = spkIds(); const v = a.vol ?? p.vol; return optim.vol && now() - optim.vol.t < 4000 ? optim.vol.v : v; }


    // ---------- menus rapides (appui long), mêmes commandes que Menu.java ----------
    const L0 = (id) => ((e || {}).lumieres || {})[id] || {};
    const minRest = (id) => { const m = ((e || {}).minuteries || {})[id]; if (!m || !m.fin) return -1; const r = Math.ceil((new Date(m.fin).getTime() - now()) / 60000); return r > 0 ? r : -1; };
    const allumer = (id, on) => { optim[id] = { v: on, t: Date.now() }; mmCmd({ action: 'lumiere', id, on }); setTimeout(draw, 50); };
    const lumi = (id) => (pct, fin) => mmCmd({ action: 'lumi', id, pct: Math.max(1, pct) });
    function menuLumiere(id, anchor, tab = 0) {
      const l = L0(id);
      if (id === 'couloir') {
        const an = L0('anneau'), cur = tab === 1 ? an : l, lid = tab === 1 ? 'anneau' : 'couloir';
        const K = (k) => (k < 3450 ? 'blanc chaud' : k < 5250 ? 'blanc neutre' : 'blanc froid');
        if (l.dispo === false && an.dispo === false) return;
        const rows = [{ t: 'chips', cols: 2, items: [
          { texte: 'Plafonnier · ' + (l.dispo === false ? 'Hors ligne' : !l.on ? 'Éteint' : (l.bri ?? 0) + ' % · ' + K(l.k || 2900)), on: tab === 0, fn: () => setTimeout(() => menuLumiere(id, anchor, 0), 0) },
          { texte: 'LED couleur · ' + (an.dispo === false ? 'Hors ligne' : !an.on ? 'Éteinte' : (an.bri ?? 0) + ' %'), on: tab === 1, fn: () => setTimeout(() => menuLumiere(id, anchor, 1), 0) }] }];
        if (cur.dispo === false) rows.push({ t: 'lignes', items: [{ texte: (tab ? 'LED coupée' : 'Plafonnier coupé') + ' à l’interrupteur' }] });
        else {
          rows.push({ t: 'chips', cols: 2, items: [{ texte: 'Allumer', on: !!cur.on, fn: () => allumer(lid, true) }, { texte: 'Éteindre', on: !cur.on, fn: () => allumer(lid, false) }] });
          rows.push({ t: 'slider', val: cur.on ? cur.bri || 0 : 0, texte0: tab ? 'Éteinte' : 'Éteint', fn: lumi(lid) });
          if (tab === 0 && l.ct) rows.push({ t: 'chips', cols: 3, items: [['Blanc chaud', 2900], ['Blanc neutre', 4000], ['Blanc froid', 6500]].map(([n, k]) => ({ texte: n, on: l.on && Math.abs((l.k || 2900) - k) < 600 && K(l.k || 2900) === K(k), fn: () => mmCmd({ action: 'teinte', id: 'couloir', kelvin: k }) })) });
          if (tab === 1) rows.push({ t: 'pastilles', items: ((e.favoris || {}).anneau || []), fn: (hex) => mmCmd({ action: 'couleur', id: 'anneau', hex }), cur: an.rgb });
        }
        return mmMenu(anchor, { largeur: 420, rows, lien: { texte: 'Plus de réglages', vers: 'mm-lumieres' } });
      }
      if (l.dispo === false) return;
      if (id === 'baylassan') {
        const amb = !l.on ? '' : l.mode === 'dodo' ? (l.arcenciel ? 'Arc-en-ciel' : 'Dodo') : (l.rgb || '').toUpperCase() === '#FFFFFF' ? 'Lecture' : 'Jour';
        const lampe = (cmd) => () => mmCmd({ action: 'lampe', cmd });
        return mmMenu(anchor, { titre: 'Baylassan', sous: 'Ma Lampe · ' + (l.on ? (l.bri ?? 0) + ' %' : 'Éteint') + (amb ? ' · ' + amb : ''), lien: { texte: 'Plus de réglages', vers: 'mm-lumieres' }, rows: [
          { t: 'chips', cols: 2, items: [{ texte: 'Allumer', on: !!l.on, fn: () => allumer(id, true) }, { texte: 'Éteindre', fn: () => allumer(id, false) }] },
          { t: 'slider', val: l.on ? l.bri || 0 : 0, texte0: 'Éteint', pas: 300, fn: lumi(id) },
          { t: 'pastilles', items: ((e.favoris || {}).baylassan || l.ronds || []), fn: (hex) => mmCmd({ action: 'couleur', id, hex }), cur: l.rgb },
          { t: 'chips', cols: 4, items: [['Dodo', { action: 'dodo' }], ['Lecture', { action: 'ambiance', couleur: '#FFFFFF', pct: 80 }], ['Jour', { action: 'allumer' }], ['Arc-en-ciel', { action: 'dodo', arcenciel: true }]].map(([n, c]) => ({ texte: n, on: !!l.on && amb === n, fn: lampe(c) })) }] });
      }
      if (!l.on) return; // salon, salle à manger, chambre : pas de menu si éteinte (la minuterie n'a de sens qu'allumée)
      const r = minRest(id), nom = (PIECES.find((p) => p[0] === id) || [])[1];
      mmMenu(anchor, { titre: nom, sous: r > 0 ? 'Allumé · Éteint dans ' + r + ' min' : 'Allumé', lien: { texte: 'Plus de réglages', vers: 'mm-lumieres' }, rows: [
        { t: 'section', texte: 'Minuterie : éteindre dans' },
        { t: 'chips', cols: 3, items: [15, 30, 60].map((m) => ({ texte: m + ' min', fn: () => mmCmd({ action: 'minuterie', id, min: m }) })) },
        ...(r > 0 ? [{ t: 'chips', cols: 1, items: [{ texte: 'Annuler la minuterie', fin: true, fn: () => mmCmd({ action: 'minuterie', id, min: 0 }) }] }] : [])] });
    }
    async function menuScene(id, nom, anchor) {
      const active = e && e.scene_active === id;
      const lignes = h('div', 'mmu-lignes', h('div', 'mmu-lg', 'Chargement de l’aperçu…'));
      const m = mmMenu(anchor, { titre: nom, sous: active ? 'Scène active' : 'Scène · ce qu’elle va faire', lien: { texte: 'Plus de réglages', vers: 'mm-lumieres' }, rows: [{ t: 'node', node: lignes }, { t: 'bouton', texte: 'Lancer la scène', fn: () => { scOpt = { id, t: now() }; mmCmd({ action: 'scene', nom: id }); setTimeout(draw, 50); } }] });
      try {
        const ap = await mmGet('/apercu'); const l = (ap || {})[id] || [];
        lignes.replaceChildren(...(l.length ? l.map((x) => h('div', 'mmu-lg', typeof x === 'string' ? x : x.texte || x.t || '')) : [h('div', 'mmu-lg', 'Aperçu indisponible')]));
      } catch { lignes.replaceChildren(h('div', 'mmu-lg', 'Aperçu indisponible')); }
      return m;
    }
    function menuMusique(anchor) {
      const { a, p } = spkIds(); if (a.dispo === false && p.dispo === false) return;
      const j = joue(), vol = volCourant(), sel = (e.selection || []), vis = e.enceintes_vis || {};
      const ENC = { ahmed: 'Ahmed', parentale: 'Parents', baylassan: 'Baylassan', papa: 'Abderrazak' };
      let coches = sel.slice();
      const ids = [...(vis.principales || []), ...(vis.autres || [])];
      mmMenu(anchor, { largeur: 440, titre: e.station || 'Média', sous: (j ? 'En direct' : 'En pause') + ' · volume ' + (vol ?? '—') + ' % · ' + sel.map((x) => ENC[x] || x).join(' + '), lien: { texte: 'Plus de réglages', vers: 'mm-media' }, rows: [
        { t: 'section', texte: 'Stations favorites' },
        { t: 'chips', cols: 2, items: ['Zitouna FM', 'Quran Live', 'Mosaïque FM', 'Jawhara FM'].map((n) => ({ texte: n, on: j && e.station === n, fin: true, fn: () => mmCmd({ action: 'station', nom: n, enceintes: sel }) })) },
        { t: 'section', texte: 'Volume' },
        { t: 'chips', cols: 3, items: [10, 20, 30].map((n) => ({ texte: n + ' %', on: vol != null && Math.abs(vol - n) <= 1, fn: () => { optim.vol = { v: n, t: now() }; mmCmd({ action: 'volume', cible: 'groupe', pct: n }); } })) },
        { t: 'chips', cols: 1, items: [{ texte: j ? 'Pause' : 'Lecture', fn: () => { optim.joue = { v: !j, t: now() }; mmCmd({ action: j ? 'pause' : 'lecture' }); }, fin: true }] },
        { t: 'section', texte: 'Enceintes' },
        { t: 'chips', cols: 2, multi: true, items: ids.map((id) => ({ texte: ENC[id] || id, on: coches.includes(id), fn: () => { coches = coches.includes(id) ? coches.filter((x) => x !== id) : [...coches, id]; if (!coches.length) coches = [id]; mmCmd({ action: 'destination', enceintes: coches }); } })) }] });
    }

    // ---------- volets de détail : Départs vers Bienne, Planning de Baylassan ----------
    function minTxt(d) { const m = d.min != null ? d.min : Math.round(((d.reel_ts || 0) - now()) / 60000); return m <= 0 ? 'maint.' : m < 60 ? m + ' min' : (d.reel || d.prevu); }
    function voletTransports() {
      const T = (e || {}).transports || {};
      const bloc = (cle, titre, coul) => { const b = T[cle] || {}; return h('div', 'mmu-bloc', h('div', 'mmu-bt', h('span', 'mmu-pt', null), titre + (b.ligne ? ' · ligne ' + b.ligne : '')), h('div', 'mmu-sous', (b.arret || '') + (b.vers ? ' → ' + b.vers : '')),
        ...((b.departs || []).slice(0, 6).map((d) => h('div', 'mmu-dep', h('b', null, minTxt(d)), minTxt(d) === (d.reel || d.prevu) ? null : h('span', null, d.reel || d.prevu), d.retard ? h('i', null, '+' + d.retard + ' min') : null, d.quai ? h('span', 'mmu-sous', 'quai ' + d.quai) : null))), (b.departs || []).length ? null : h('div', 'mmu-sous', '—')); };
      mmVolet('Départs vers Bienne', h('div', 'mmu-cols', bloc('bus', 'Bus'), bloc('train', 'Train')));
    }
    function voletPlanning() {
      const P = (e || {}).planning || {};
      const seg = (x) => (x ? x.mot + (x.de ? ' ' + x.de + '–' + x.a : '') + (x.lieu ? ' · ' + x.lieu : '') + (x.plus ? ' · ' + x.plus : '') : '—');
      const jour = (j) => h('div', 'mmu-jour' + (j.ferie || j.vacances ? ' conge' : ''), h('b', null, (j.court || '') + ' ' + (j.num || '')), h('div', null, j.ferie ? 'Férié' : j.vacances ? 'Vacances' : seg(j.matin)), h('div', null, j.ferie || j.vacances ? '' : seg(j.apresmidi)), j.sac_sport ? h('i', null, 'Sac de sport') : null);
      const vac = (P.prochaines_vacances || []).slice(0, 3).map((v) => h('div', 'mmu-lg', v.nom + ' · ' + (v.du || '') + ' → ' + (v.au || '') + ' · ' + (v.dans || '')));
      mmVolet('Planning de ' + (P.prenom || 'Baylassan'), h('div', null, h('div', 'mmu-sous', P.semaine_titre || ''), h('div', 'mmu-semaine', ...(P.semaine || []).map(jour)), vac.length ? h('div', 'mmu-sec', 'Prochaines vacances') : null, ...vac));
    }

    function jourRel(d) {
      const t = new Date(); const a = new Date(t.getFullYear(), t.getMonth(), t.getDate());
      const b = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const n = Math.round((b - a) / 86400000);
      return n === 0 ? 'Aujourd’hui' : n === 1 ? 'Demain' : `${JOURS_C[d.getDay()]} ${d.getDate()} ${MOIS_C[d.getMonth()]}`;
    }

    function draw() {
      const t = new Date();
      clock.textContent = p2(t.getHours()) + ':' + p2(t.getMinutes());
      date.textContent = JOURS[t.getDay()] + ' ' + t.getDate() + ' ' + MOIS[t.getMonth()];
      hors.style.display = e === null && vu ? '' : 'none';
      if (!e) return;
      const f1 = (v) => (v == null ? null : (Math.round(v * 10) / 10).toFixed(1).replace('.', ','));
      const ext = e.ext || {}, it = e.int || {};
      mEx.textContent = ext.t != null ? f1(ext.t) + '° ' + (ext.lieu || 'Brügg') : '— Brügg';
      mIn.textContent = it.t != null ? f1(it.t) + '° int.' : '— int.';
      mCo.textContent = it.co2 != null ? 'CO₂ ' + Math.round(it.co2) : 'CO₂ —';
      // prière
      const P = e.prieres || {}, pn = P.prochaine || {};
      prMos.textContent = P.mosquee || 'Mosquée Madretsch';
      prNom.textContent = pn.nom || '—'; prHeure.textContent = pn.heure || '';
      const reste = pn.ts ? duree(pn.ts - now()) : '';
      prInfo.textContent = pn.ts ? (pn.demain ? 'Demain, dans ' : 'Dans ') + reste + (pn.iqama ? ' · iqama ' + pn.iqama : '') : '';
      const jour = ((P.semaine || [])[0] || {}).t || P.jour || {};
      prRang.replaceChildren(...PRIERES.map(([k, n]) => h('div', 'mh-pr' + (pn.nom && pn.nom.toLowerCase() === k ? ' on' : ''), h('span', null, n), h('b', null, jour[k] || '—'))));
      // lumières
      const L = e.lumieres || {}; let nOn = 0;
      const tele = ((e.tv || {}).tele || {}).on || ((e.tv || {}).lg || {}).alim === 'Active';
      const min = e.minuteries || {};
      for (const x of tuiles) {
        const l = L[x.id] || {}; const hl = l.dispo === false;
        const eff = x.id in optim && now() - optim[x.id].t < 4000 ? optim[x.id].v : l.on;
        x.t.classList.toggle('on', !hl && !!eff); x.t.classList.toggle('off', hl);
        let s = hl ? 'Hors ligne' : !eff ? 'Éteint' : (x.id === 'couloir' || x.id === 'baylassan') && l.bri != null ? l.bri + ' %' : 'Allumé';
        const m = min[x.id]; if (!hl && eff && m && m.fin) { const r = Math.ceil((new Date(m.fin).getTime() - now()) / 60000); if (r > 0) s += ' · ' + r + ' min'; }
        x.s.textContent = s; if (!hl && eff) nOn++;
      }
      nlum.textContent = nOn === 0 ? (tele ? 'TV allumée' : 'tout est éteint') : nOn + (nOn > 1 ? ' allumées' : ' allumée') + (tele ? ' + TV' : '');
      // scènes
      const act = scOpt && now() - scOpt.t < 4000 ? scOpt.id : e.scene_active;
      for (const x of scBtn) x.b.classList.toggle('on', x.id === act);
      // lecteur
      const { a, p, par, bay } = spkIds(); const j = joue();
      const co2 = e.coran || {};
      station.textContent = e.station || 'Média'; pstate.textContent = j ? 'En direct' : 'En pause';
      const ENC = { ahmed: 'Ahmed', parentale: 'Chambre parentale', baylassan: 'Baylassan', papa: 'Abderrazak' };
      const sel = e.selection || [];
      spk.textContent = sel.length ? sel.map((x) => ENC[x] || x).join(' + ') : 'Aucune enceinte';
      if (co2.actif) { const en = co2.en_cours || {}; station.textContent = (en.nom_ar || en.nom || '') + ' · ' + (co2.recitateur_ar || co2.recitateur || ''); pstate.textContent = en.n ? en.n + '/114' : ''; }
      const v = volCourant(); vol.textContent = v != null ? v + ' %' : '— %';
      bPlay.replaceChildren(svg(j ? IC.pause : IC.play)); bPlay.setAttribute('aria-label', j ? 'Mettre en pause' : 'Lecture');
      // agenda
      const ev = (((e.agenda || {}).evenements) || [])[0];
      if (ev) {
        const d = new Date(ev.debut);
        ag.v.textContent = String(ev.titre || '').replace('À faire : ', '').replace('Baylassan : ', '');
        ag.s.textContent = jourRel(d) + (ev.journee ? ' · Toute la journée' : ' · ' + p2(d.getHours()) + ':' + p2(d.getMinutes())) + (ev.lieu ? ' · ' + ev.lieu : '');
      } else { ag.v.textContent = e.agenda ? 'Aucun rendez-vous' : 'Agenda'; ag.s.textContent = 'dans les 21 prochains jours'; }
      // colis (carte seulement s'il y en a)
      const cl = (e.colis || {}).colis || [];
      co.b.style.display = cl.length ? '' : 'none';
      if (cl.length) { co.v.textContent = (e.colis.n_route || 0) + ' en route'; co.s.textContent = cl[0].court || ''; co.b.classList.toggle('alerte', !!(e.colis.n_alerte)); }
      // déchets (veille de ramassage seulement)
      const dp = ((e.dechets || {}).prochains || [])[0];
      const veille = dp && dp.jours <= 1;
      de.b.style.display = veille ? '' : 'none';
      if (veille) { de.v.textContent = dp.nom_court || dp.nom; de.s.textContent = (dp.rel || '') + (dp.court ? ' · ' + dp.court : ''); }
      // départs
      const bus = ((e.transports || {}).bus || {}).departs || [];
      const trm = (x) => { const m = x.min != null ? x.min : Math.round(((x.reel_ts || 0) - now()) / 60000); return m <= 0 ? 'maint.' : m < 60 ? m + ' min' : (x.reel || x.prevu); };
      tr.v.textContent = bus.slice(0, 3).map(trm).join('  ') || '—';
      tr.s.textContent = bus.length ? 'Ligne ' + (e.transports.bus.ligne || '') + (bus[0].retard ? ' · +' + bus[0].retard + ' min' : '') : '';
      // planning
      const au = ((e.planning || {}).aujourdhui) || null;
      if (au) {
        const seg = (x) => (x ? x.mot + (x.de ? ' ' + x.de : '') : ''); 
        pl.v.textContent = [seg(au.matin), seg(au.apresmidi)].filter(Boolean).join(' · ') || (au.ferie || au.vacances ? 'Congé' : '—');
        pl.s.textContent = au.sac_sport ? 'Sac de sport' : '';
      }
    }

    const tick = every(5000, async () => {
      try { e = await mmEtat(); vu = 1; } catch { if (!e) vu = 1; e = null; draw(); return false; }
      draw();
    }, 5000);
    draw();
    const clockTimer = setInterval(draw, 15000);
    return { update: () => tick(), destroy() { clearInterval(clockTimer); } };
  },
};
