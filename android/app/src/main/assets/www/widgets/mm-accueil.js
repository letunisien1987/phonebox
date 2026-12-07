// Ma Maison : ACCUEIL 5.18.3 en MISE EN PAGE LIBRE (t_87767dff) : toile 928×640 px logiques (Ma Maison dessine en
// 1024×640, barre de gauche 96 comprise ; ici la barre est widgets/mm-nav.js), mise à l'échelle de l'écran.
// Positions, tailles et polices reprises de Ma Maison (murale-spec/MESURES-ACCUEIL-NAV.md §3), plus la grille PhoneBox.
// Données : /mm/etat du pont (pve). Commandes : les mêmes que l'appli (lumiere, scene, lecture|pause, volume).
// « Seulement l'important » (t_7b902f57, décisions d'Ahmed 07.12) : la tablette est SEULEMENT un écran. Quoi afficher,
// quand, textes, minutes, comptages, conseils « à prendre » : tout vient du bloc etat.accueil calculé sur pve
// (/opt/victoria/maison/accueil.py). Ici on affiche et on renvoie les touchers, rien d'autre.
// Toujours : heure, météo, prière, scènes, 5 lampes, déchets, voyage. Selon le pont : enceintes, pastille colis,
// carte Baylassan, agenda, départs. Le bas est une grille qui se recompose sans trou quand une carte disparaît.
// Lampes : Couloir (plafonnier + LED) toucher = fiche ; les 4 autres toucher = allumer/éteindre, appui long = fiche.
import { h, haptic } from '../main.js';
import { W } from '../registry.js';
import { every, whileShown } from './helpers.js';
import { mmEtat, mmCmd, mmGet } from './mm-audio.js';
import { mmMenu, mmVolet, appuiLong } from './mm-ui.js';
import { icone, aIcone } from './mm-icones.js';
import { ouvrirFenetre } from './mm-fenetre.js';

const PIECES = [['salon', 'Salon'], ['sam', 'Salle à manger'], ['couloir', 'Couloir'], ['chambre', 'Chambre'], ['baylassan', 'Baylassan']];
const SCENES = [['soiree', 'Soirée', 'mn_sparkles'], ['nuit', 'Nuit', 'mn_moon'], ['sortir', 'Je sors', 'mn_power'], ['coran', 'Coran', 'livre']];
const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const PRIERES = [['fajr', 'Fajr'], ['dhuhr', 'Dhuhr'], ['asr', 'Asr'], ['maghrib', 'Maghrib'], ['isha', 'Isha']];
const p2 = (n) => String(n).padStart(2, '0');
const goto = (id) => window.dispatchEvent(new CustomEvent('mm-goto', { detail: id }));
const svg = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.innerHTML = `<path d="${d}"/>`; return s; };
const IC = { moins: 'M5 11h14v2H5z', plus: 'M5 11h6V5h2v6h6v2h-6v6h-2v-6H5z', play: 'M8 5v14l11-7z', pause: 'M6 5h4v14H6zm8 0h4v14h-4z' };
const ICP = 'M12 5v14M5 12h14'; // « + » au trait
const plus = (cls) => { const s = svg(ICP); s.setAttribute('class', cls); s.firstChild.setAttribute('fill', 'none'); s.firstChild.setAttribute('stroke', 'currentColor'); s.firstChild.setAttribute('stroke-width', '2'); s.firstChild.setAttribute('stroke-linecap', 'round'); return s; };
// place un élément sur la toile (px logiques)
const pos = (el, x, y, w, hh) => { Object.assign(el.style, { left: x + 'px', top: y + 'px' }); if (w != null) el.style.width = w + 'px'; if (hh != null) el.style.height = hh + 'px'; return el; };
// réduit la police jusqu'à ce que le texte tienne sur une ligne (comme « tient 16→11 » de Ma Maison)
// v75 : géométrie verticale (prière + iqamas plus haute, tuiles -18 %, bas en bandeaux)
const PR_Y = 16, PR_H = 158, LUM_Y = 184, TUILE_Y = 228, TUILE_H = 80, BAS_Y = 320;
const tenir = (el, max, min) => { let f = max; el.style.fontSize = f + 'px'; while (f > min && el.scrollWidth > el.clientWidth + 0.5) { f -= 0.5; el.style.fontSize = f + 'px'; } };

W.mmhome = {
  bare: true, needs: ['tick'],
  create(box) {
    let e = null, vu = 0, optim = {}, scOpt = null;
    const toile = h('div', 'mx');
    box.append(toile);
    const ech = () => { const s = box.clientWidth / 928 || 1; toile.style.transform = `scale(${s}, ${(box.clientHeight / 640) || s})`; };
    const ro = new ResizeObserver(ech); ro.observe(box); ech();

    // horloge, date, météo (sans carte)
    const clock = pos(h('div', 'mx-heure'), 25, 22), date = pos(h('div', 'mx-date'), 27, 86);
    const mEx = h('span', 'mx-mt'), mIn = h('span', 'mx-mt mx-mu'), mCo = h('span', 'mx-mt mx-mu'), mIc = h('span', 'mx-mic');
    const meteo = pos(h('button', 'mx-meteo', mIc, mEx, mIn, h('span', 'mx-mco', icone('vent', 'mx-i16'), mCo, h('span', 'mx-chev', '›'))), 25, 114);
    meteo.onclick = () => { haptic(); goto('mm-maison'); };
    // voyage (etat.voyage, calculé sur pve)
    const vNom = h('div', 'mx-vn'), vJ = h('div', 'mx-vj');
    const voyage = pos(h('div', 'mx-voyage', icone('pl_voyage', 'mx-vic'), h('div', null, vNom, vJ)), 196, 38);
    // pastille « colis livré » (seulement si le pont la rend visible) -> page Colis
    const coT = h('span', null);
    const colis = pos(h('button', 'mx-colis', icone('co_livre', 'mx-i18'), coT), 196, 44);
    colis.onclick = () => { haptic(); goto('mm-colis'); };

    // prochaine prière (carte)
    const prMos = h('div', 'mx-prmos'), prNom = h('span', 'mx-prnom'), prHeure = h('span', 'mx-prheure'), prInfo = h('div', 'mx-prinfo'), prRang = h('div', 'mx-prrang');
    const pr = pos(h('button', 'mx-carte mx-prie', h('div', 'mx-titre', 'Prochaine prière'), prMos, h('div', 'mx-prl', prNom, prHeure), prInfo, h('div', 'mx-trait'), prRang), 470, PR_Y, 441, PR_H);
    pr.onclick = () => { haptic(); goto('mm-prieres'); };

    // lumières : en-tête + pastilles de scènes à droite + tuiles
    const nlum = h('span', 'mx-lmu');
    const lumT = pos(h('button', 'mx-lumt', h('span', null, 'Lumières'), nlum), 18, LUM_Y + 6);
    lumT.onclick = () => { haptic(); goto('mm-lumieres'); };
    const scBtn = SCENES.map(([id, nom, ic]) => {
      const b = h('button', 'mx-sc', h('span', 'mx-scr', icone(ic, 'mx-i18')), h('span', null, nom));
      appuiLong(b, () => menuScene(id, nom, b), () => { haptic(); scOpt = { id, t: Date.now() }; mmCmd({ action: 'scene', nom: id }); draw(); });
      return { id, b };
    });
    const scPlus = h('button', 'mx-sc mx-scplus', h('span', 'mx-scr', plus('mx-i18')), h('span', null, 'Scène'));
    scPlus.onclick = () => { haptic(); goto('mm-lumieres'); };
    const scenes = pos(h('div', 'mx-scenes', ...scBtn.map((x) => x.b), scPlus), 0, LUM_Y, 911);
    // fenêtre lampe façon HA (t_d3db6a9b) : flottante au-dessus de l'accueil, contenu propre à chaque lampe (pont pve)
    const fiche = (id) => { haptic(); ouvrirFenetre(id); };
    const tuileA = (id) => (((acc().lampes || {}).tuiles) || []).find((x) => x.id === id) || {};
    const tuiles = PIECES.map(([id, nom]) => {
      const rond = h('span', 'mx-trond', icone('mn_lampe', 'mx-tic')), n = h('div', 'mx-tn', nom), s = h('div', 'mx-ts');
      const t = h('button', 'mx-tuile', rond, n, s);
      // Couloir (2 lampes) : toucher court = fenêtre ; autres : toucher = allumer/éteindre, appui long = fenêtre
      if (id === 'couloir') t.onclick = () => fiche(id);
      else appuiLong(t, () => fiche(id), () => {
        const a = tuileA(id);
        if (a.hl) { t.classList.add('mx-sec'); setTimeout(() => t.classList.remove('mx-sec'), 300); return; }
        haptic();
        const on = !(id in optim && now() - optim[id].t < 4000 ? optim[id].v : a.on);
        optim[id] = { v: on, t: Date.now() };
        mmCmd({ action: 'lumiere', id, on }); draw();
      });
      return { id, t, n, s };
    });
    const rang = pos(h('div', 'mx-tuiles', ...tuiles.map((x) => x.t)), 18, TUILE_Y, 893, TUILE_H);

    // v75 (retours d'Ahmed 07.12 14:15) : le bas de l'écran est une pile de BANDEAUX longs et peu hauts
    // [colonne d'étiquette | contenu] : carte Baylassan, agenda, enceintes, puis départs (toujours) + déchets (toujours,
    // une ligne). Les bandeaux sont des <div role=button> : la WebView de la murale ignore flex sur <button>.
    const bande = (cls, ...k) => { const d = h('div', 'mx-band ' + cls, ...k); d.setAttribute('role', 'button'); return d; };
    const lab = (...k) => h('div', 'mx-blab', ...k);
    // enceintes (lecteur)
    const station = h('div', 'mx-st'), pstate = h('div', 'mx-sub'), spk = h('div', 'mx-sub'), vol = h('div', 'mx-vol');
    const bVm = h('button', 'mx-ico'), bPlay = h('button', 'mx-ico mx-grand'), bVp = h('button', 'mx-ico');
    bVm.setAttribute('aria-label', 'Baisser le volume'); bVp.setAttribute('aria-label', 'Monter le volume'); bPlay.setAttribute('aria-label', 'Mettre en pause');
    bVm.append(svg(IC.moins)); bVp.append(svg(IC.plus));
    const volume = (d) => { haptic(); const v = Math.max(0, Math.min(100, (volCourant() ?? 0) + d)); optim.vol = { v, t: Date.now() }; mmCmd({ action: 'volume', cible: 'groupe', pct: v }); draw(); };
    bVm.onclick = () => volume(-3); bVp.onclick = () => volume(3);
    appuiLong(bPlay, () => menuMusique(bPlay), () => { haptic(); const j = !joue(); optim.joue = { v: j, t: Date.now() }; mmCmd({ action: j ? 'lecture' : 'pause' }); draw(); });
    const ctl = h('div', 'mx-ctl', bVm, bPlay, bVp, vol);
    const lect = bande('mx-lect', lab(h('div', 'mx-bt', 'Enceintes'), spk), h('div', 'mx-bc', station, pstate), ctl);
    lect.addEventListener('click', (ev) => { if (!ev.target.closest('button')) { haptic(); goto('mm-media'); } });

    // agenda : bandeau long, titre sur 2 lignes au plus (jamais coupé à la 1re ligne)
    const agQ = h('div', 'mx-bq'), agV = h('div', 'mx-agv'), agS = h('div', 'mx-ags');
    const ag = bande('mx-ag', lab(h('div', 'mx-bt', 'Agenda'), agQ, agS), h('div', 'mx-bc', agV));
    ag.onclick = () => { haptic(); goto('mm-maison'); };
    // carte école Baylassan : bandeau long ; ligne 1 programme, ligne 2 « à prendre » + pastilles
    const byN = h('div', 'mx-bt mx-btw'), byD = h('div', 'mx-bq'), byQ = h('span', 'mx-byq'), byP = h('div', 'mx-byp'), byL = h('span', 'mx-byl');
    const by = bande('mx-by', lab(byN, byD), h('div', 'mx-bc', byP, h('div', 'mx-byr', byQ, byL)));
    by.onclick = () => { haptic(); voletPlanning(); };
    // départs (toujours) : 1 ligne quand la place manque, sinon 3 prochains départs par ligne
    const dep = (ic, coul) => { const l = h('span', 'mx-dl'), n = h('span', 'mx-dns'); const i = icone(ic, 'mx-di'); i.style.color = coul; const row = h('div', 'mx-dep', i, l, n); return { row, l, n }; };
    const dBus = dep('bus', '#4FA3FF'), dTrain = dep('train', '#9AD07B');
    const tr = bande('mx-tr', lab(h('div', 'mx-bt', 'Départs'), h('div', 'mx-bq mx-mu2', '→ Bienne')), h('div', 'mx-bc mx-deps', dBus.row, dTrain.row));
    tr.onclick = () => { haptic(); voletTransports(); };
    // déchets (toujours) : bandeau compact sur une ligne
    const deIc = h('span', 'mx-deic'), deN = h('span', 'mx-den'), deC = h('span', 'mx-dec');
    const de = bande('mx-de', deIc, deN, deC);
    de.onclick = () => { haptic(); goto('mm-dechets'); };
    const pied = h('div', 'mx-pied', tr, de);   // départs + déchets : côte à côte, ou empilés quand il reste de la place
    const bas = pos(h('div', 'mx-bas'), 18, BAS_Y, 893, 640 - 14 - BAS_Y);

    const hors = pos(h('div', 'mx-hors', h('span', 'mx-pt'), 'Pont injoignable'), 27, 150);
    hors.style.display = 'none';
    bas.append(by, ag, lect, pied);
    toile.append(clock, date, meteo, voyage, colis, pr, lumT, scenes, rang, bas, hors);

    const now = () => Date.now();
    const acc = () => (e || {}).accueil || {};   // tout ce que l'Accueil affiche, décidé par le pont
    const optV = (k, v) => (optim[k] && now() - optim[k].t < 4000 ? optim[k].v : v);
    const spkIds = () => { const s = (e || {}).sonos || {}, g = (e || {}).google || {}; return { a: s.ahmed || {}, p: s.papa || {}, par: g.parentale || {}, bay: g.baylassan || {} }; };
    function joue() { return optV('joue', !!(acc().enceintes || {}).joue); }
    function volCourant() { return optV('vol', (acc().enceintes || {}).vol); }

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


    function draw() {
      const t = new Date();
      clock.textContent = p2(t.getHours()) + ':' + p2(t.getMinutes());
      voyage.style.left = Math.max(196, clock.offsetLeft + clock.offsetWidth + 18) + 'px'; // jamais collé à l'heure
      date.textContent = JOURS[t.getDay()] + ' ' + t.getDate() + ' ' + MOIS[t.getMonth()];
      hors.style.display = e === null && vu ? '' : 'none';
      if (!e) return;
      const f1 = (v) => (v == null ? null : (Math.round(v * 10) / 10).toFixed(1).replace('.', ','));
      const ext = e.ext || {}, it = e.int || {};
      mIc.replaceChildren(icone(aIcone(ext.ic) ? ext.ic : 'nuage', 'mx-i20'));
      mEx.textContent = ext.t != null ? f1(ext.t) + '° ' + (ext.lieu || 'Brügg') : '— Brügg';
      mIn.textContent = it.t != null ? f1(it.t) + '° int.' : '— int.';
      mCo.textContent = it.co2 != null ? 'CO₂ ' + Math.round(it.co2) : 'CO₂ —';
      const A = acc();
      // voyage
      const vy = A.voyage || {};
      voyage.style.display = vy.visible ? '' : 'none';
      vNom.textContent = vy.nom || ''; vJ.textContent = vy.quand || '';
      // pastille colis livré
      const co = A.colis || {};
      colis.style.display = co.visible ? '' : 'none'; coT.textContent = co.texte || '';
      colis.style.left = (vy.visible ? voyage.offsetLeft + voyage.offsetWidth + 16 : Math.max(196, clock.offsetLeft + clock.offsetWidth + 18)) + 'px';
      // prière (« Dans … » calculé par le pont)
      const P = e.prieres || {}, pn = P.prochaine || {};
      prMos.textContent = P.mosquee || 'Mosquée Madretsch';
      prNom.textContent = pn.nom || '—'; prHeure.textContent = pn.heure || '';
      prInfo.textContent = (A.priere || {}).dans || '';
      // 5 prières + iqama de chacune (« +7 » ou heure fixe), textes prêts du pont (v75)
      const PL = (A.priere || {}).liste;
      if (PL && PL.length) prRang.replaceChildren(...PL.map((x) => h('div', 'mx-pr' + (x.prochaine ? ' on' : ''), h('span', null, x.nom), h('b', null, x.adhan), h('i', null, x.iq_txt))));
      else { const jour = ((P.semaine || [])[0] || {}).t || P.jour || {}; prRang.replaceChildren(...PRIERES.map(([k, n]) => h('div', 'mx-pr' + (pn.nom && pn.nom.toLowerCase() === k ? ' on' : ''), h('span', null, n), h('b', null, jour[k] || '—')))); }
      // lumières : 5 tuiles, états + textes + minuteries + comptage venus du pont
      for (const x of tuiles) {
        const a = tuileA(x.id), opt = x.id in optim && now() - optim[x.id].t < 4000;
        const eff = opt ? optim[x.id].v : !!a.on;
        x.t.classList.toggle('on', !a.hl && eff); x.t.classList.toggle('hl', !!a.hl);
        x.s.textContent = opt && eff !== !!a.on ? (eff ? 'Allumé' : 'Éteint') : (a.sous || '—');
      }
      if (!rang.dataset.tenu) { rang.dataset.tenu = 1; for (const x of tuiles) tenir(x.n, 15, 11); }
      nlum.textContent = ' · ' + ((A.lampes || {}).texte || '');
      // scènes
      const act = scOpt && now() - scOpt.t < 4000 ? scOpt.id : e.scene_active;
      for (const x of scBtn) x.b.classList.toggle('on', x.id === act);
      // enceintes : seulement si quelque chose joue ou est en pause (décision du pont)
      const EN = A.enceintes || {}, j = joue();
      station.textContent = EN.titre || 'Média';
      pstate.textContent = j ? (EN.etat_txt === 'En pause' ? 'En direct' : EN.etat_txt || 'En direct') : 'En pause';
      spk.textContent = EN.noms || '';
      vol.textContent = volCourant() != null ? volCourant() + ' %' : '— %';
      bPlay.replaceChildren(svg(j ? IC.pause : IC.play)); bPlay.setAttribute('aria-label', j ? 'Mettre en pause' : 'Lecture');
      // agenda (rendez-vous aujourd'hui ou demain) : titre complet, 2 lignes au plus
      const AG = A.agenda || {};
      if (AG.visible) { agV.textContent = AG.premier.titre; agQ.textContent = AG.premier.quand; agS.textContent = AG.autres ? '+' + AG.autres + ' autre' + (AG.autres > 1 ? 's' : '') : ''; }
      // carte école Baylassan (journée / cet après-midi / demain matin)
      const B = A.baylassan || {};
      if (B.visible) {
        byN.textContent = B.prenom || 'Baylassan'; byD.textContent = B.quand || '';
        byQ.textContent = (B.prendre || []).length ? 'À prendre' + (B.meteo ? ' · ' + B.meteo : '') : (B.meteo || '');
        byP.textContent = B.programme || '';
        byL.replaceChildren(...(B.prendre || []).map((x) => h('span', 'mx-byi', x)));
      }
      // départs (toujours ; minutes et listes calculées par le pont)
      const D = A.departs || {};
      // déchets (toujours ; accent la veille et le jour même) : « Déchets verts · demain » + consigne courte
      const DE = A.dechets || {};
      de.classList.toggle('loin', !DE.proche);
      deIc.replaceChildren(icone(aIcone(DE.icone) ? DE.icone : 'dech_ordures', 'mx-i24'));
      deN.textContent = DE.ligne || [DE.nom, DE.quand].filter(Boolean).join(' · ');
      deC.textContent = DE.court || '';
      // pile de bandeaux : seuls les visibles ; la place qui reste va aux départs (jamais de trou)
      lect.style.display = EN.visible ? '' : 'none'; ag.style.display = AG.visible ? '' : 'none'; by.style.display = B.visible ? '' : 'none';
      mise(D);
    }
    // départs : remplit la ligne bus / train selon le mode (1 = prochain départ, 3 = trois prochains)
    function departsTxt(D, n) {
      for (const [x, k] of [[dBus, 'bus'], [dTrain, 'train']]) {
        const L = D[k] || {}, s = (L.suivants || []).slice(0, n);
        x.l.textContent = L.ligne || '';
        x.n.replaceChildren(...(s.length ? s : [{ txt: L.txt || '—' }]).map((d, i) => h('span', 'mx-dn' + (i ? ' mx-dn2' : ''), d.txt, n > 1 && d.heure && d.txt !== d.heure ? h('small', null, d.heure) : null, d.retard_txt ? h('em', null, d.retard_txt) : null)));
      }
    }
    // mise en page du bas, mesurée (px logiques de la toile) : côte à côte si la place manque, sinon empilés
    function mise(D) {
      const H = bas.clientHeight, G = 10;
      const haut = [by, ag, lect].filter((x) => x.style.display !== 'none').reduce((s, x) => s + x.offsetHeight + G, 0);
      const reste = H - haut, DE_H = 54;
      const empile = reste - DE_H - G >= 84;
      pied.classList.toggle('empile', empile);
      tr.classList.toggle('liste', empile);
      tr.classList.toggle('grand', empile && reste - DE_H - G >= 150);
      departsTxt(D, empile ? 3 : 1);
      pied.style.height = Math.max(DE_H, reste) + 'px';
    }

    const tick = every(5000, async () => {
      let n; try { n = await mmEtat(); vu = 1; } catch { if (!e) vu = 1; e = null; draw(); return false; }
      // mm81 : même état (le pont a répondu « rien de changé ») et aucun affichage optimiste à corriger -> rien à redessiner
      if (n === e && !Object.values(optim).some((o) => Date.now() - o.t < 6000)) return;
      e = n; draw();
    }, 5000);
    draw();
    const clockTimer = whileShown(box, draw, 15000);
    return { update: () => tick(), destroy() { clockTimer(); ro.disconnect(); } };
  },
};
