// Ma Maison : page LUMIÈRES (Ecrans/Pages/FicheLampe/LumPage de l'appli 5.18.3), lue sur /mm/etat.
// Sous-vues internes (comme Ma Maison) : liste (scènes + lampes + couloir) · fiche lampe · scénarios lumières · éditeur.
// Mêmes `action` que l'appli : lumiere, lumi, teinte, couleur, lampe, minuterie, favori, scene, tout_eteindre, scenario_lum ;
// fiche lampe / mode / visible sur l'accueil / automatisations : /v2 du pont (q = lampe, lampe_mode, lampe_accueil, auto_actif).
import { h, haptic } from '../main.js';
import { W } from '../registry.js';
import { every, whileShown } from './helpers.js';
import { mmEtat, mmCmd, mmV2 } from './mm-audio.js';
import { appuiLong, mmMenu, glisseur, p2 } from './mm-ui.js';

const LAMPES = [['salon', 'Salon', 'Lustre'], ['sam', 'Salle à manger', 'Suspension'], ['couloir', 'Couloir', 'Plafonnier'], ['anneau', 'Anneau', 'LED couleur'], ['chambre', 'Chambre', 'Plafonnier'], ['baylassan', 'Baylassan', 'Ma Lampe']];
const NOM = Object.fromEntries(LAMPES.map((l) => [l[0], l[1]]));
const SCENES = [['soiree', 'Soirée'], ['nuit', 'Nuit'], ['sortir', 'Je sors'], ['coran', 'Coran']];
const COULEURS = ['#FF3B30', '#FF7A1A', '#FFC400', '#FFE9A8', '#7ED321', '#00C853', '#00D5C0', '#21A7FF', '#2962FF', '#7C4DFF', '#D500F9', '#FF2B8E'];
const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const DUREES = [15, 30, 60];
const kfmt = (k) => String(Math.round(k)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' K';
const duree = (m) => (m < 0 ? '' : m < 60 ? m + ' min' : m < 1440 ? Math.floor(m / 60) + ' h ' + p2(m % 60) : Math.floor(m / 1440) + ' j');
const IC = { off: 'M11 3h2v10h-2zM6.3 5.7 7.7 7.1a7 7 0 1 0 8.6 0l1.4-1.4A9 9 0 1 1 6.3 5.7z', bulb: 'M9 21h6v-1H9zm3-19a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z', star: 'M12 2l3 6.9 7.5.7-5.7 5 1.7 7.4L12 18l-6.5 4 1.7-7.4-5.7-5 7.5-.7z' };
const svg = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.innerHTML = `<path d="${d}"/>`; return s; };
const hexOk = (x) => /^#[0-9A-Fa-f]{6}$/.test(x || '');
const dist = (a, b) => { const p = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)); const A = p(a), B = p(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };

W.mmlum = {
  bare: true, needs: ['tick'],
  create(box) {
    let e = null, vu = 0, vue = { t: 'liste' }, optim = {}, fiche = null, ficheT = 0, msgT = null, edit = null, errEd = '';
    const page = h('div', 'ml-page'); box.append(page);
    const now = () => Date.now();
    const opt = (k, v) => (optim[k] && now() - optim[k].t < 4000 ? optim[k].v : v);
    const L0 = (id) => ((e || {}).lumieres || {})[id] || {};
    const minRest = (id) => { const m = ((e || {}).minuteries || {})[id]; if (!m || !m.fin) return -1; const r = Math.ceil((new Date(m.fin).getTime() - now()) / 60000); return r > 0 ? r : -1; };
    const msg = (t) => { let m = page.querySelector('.ml-msg'); if (!m) { m = h('div', 'ml-msg'); page.append(m); } m.textContent = t; clearTimeout(msgT); msgT = setTimeout(() => m.remove(), 2200); };
    const allume = (id, on) => { haptic(); optim['on.' + id] = { v: on, t: now() }; mmCmd({ action: 'lumiere', id, on }); draw(); };
    const lumi = (id) => (pct) => { optim['on.' + id] = { v: true, t: now() }; optim['bri.' + id] = { v: pct, t: now() }; mmCmd({ action: 'lumi', id, pct }); };
    const secouer = (b) => { b.classList.add('ml-sh'); setTimeout(() => b.classList.remove('ml-sh'), 160); };
    const retour = (t, fn) => { const b = h('button', 'mmu-retour', t); b.onclick = () => { haptic(); fn(); }; return b; };
    const aller = (v) => { vue = v; page.replaceChildren(); vu = 0; if (v.t === 'fiche') chargeFiche(v.id); draw(); };

    // ------------------------------------------------------------------ liste
    function vueListe() {
      const l = Object.keys((e || {}).lumieres || {}).filter((k) => NOM[k] && L0(k).on).length;
      const act = (e || {}).scene_active || '';
      const sc = h('div', 'ml-scs', ...SCENES.map(([id, nom]) => { const b = h('button', 'ml-sc' + (act === id ? ' on' : ''), nom + (act === id ? ' · Active' : '')); b.onclick = () => { haptic(); mmCmd({ action: 'scene', nom: id }); msg(nom + ' lancée'); }; return b; }),
        (() => { const b = h('button', 'ml-sc ml-eteindre', 'Tout éteindre'); b.onclick = () => { haptic(); for (const [id] of LAMPES) optim['on.' + id] = { v: false, t: now() }; mmCmd({ action: 'tout_eteindre' }); msg('Tout est éteint'); draw(); }; return b; })(),
        (() => { const b = h('button', 'ml-sc ml-lien', 'Scénarios'); b.onclick = () => { haptic(); aller({ t: 'scen' }); }; return b; })());
      const cach = (((e || {}).v2 || {}).lampes_cachees) || [];
      const tuiles = LAMPES.map(([id, nom, type]) => {
        const l0 = L0(id), hors = l0.dispo === false, on = !hors && opt('on.' + id, !!l0.on), bri = opt('bri.' + id, l0.bri ?? 0), r = minRest(id);
        const t = h('div', 'ml-tuile' + (on ? ' on' : '') + (hors ? ' hors' : ''));
        const rond = h('button', 'ml-rond'); rond.append(svg(IC.bulb)); rond.setAttribute('aria-label', 'Allumer ou éteindre ' + nom);
        rond.onclick = (ev) => { ev.stopPropagation(); if (hors) { secouer(t); return; } allume(id, !on); };
        const corps = h('div', 'ml-corps', h('div', 'ml-nom', nom), h('div', 'ml-etat', hors ? 'Hors ligne' : on ? (id === 'salon' || id === 'sam' || id === 'chambre' ? 'Allumé' : bri + ' %') + (r > 0 ? ' · ' + r + ' min' : '') : 'Éteint'), h('div', 'ml-type', type));
        t.append(rond, corps);
        t.onclick = () => { haptic(); aller({ t: 'fiche', id, retour: 'liste' }); };
        if (cach.includes(id)) t.classList.add('cachee');
        return t;
      });
      const couloir = h('div', 'ml-couloir'); couloir.dataset.cl = '1';
      page.replaceChildren(h('div', 'ml-tete', h('div', 'ml-titre', 'Lumières'), h('div', 'ml-sous', l ? l + ' allumée' + (l > 1 ? 's' : '') : 'Tout est éteint')), sc, h('div', 'ml-grille', ...tuiles), couloir);
      chargeCouloir(couloir);
    }
    let coulT = 0, coulF = null;
    async function chargeCouloir(el) {
      const rend = () => {
        const f = coulF; el.replaceChildren();
        if (!f || !f.ok) return;
        const d = f.detecteur, m = f.manuel;
        const txt = d ? (d.etat === 'unavailable' || d.etat === 'unknown' ? 'Hors ligne' : d.on ? 'Présence détectée' : 'Aucune présence') + (d.minutes >= 0 && d.etat !== 'unavailable' ? ' · depuis ' + duree(d.minutes) : '') : 'Aucun détecteur lié';
        const manuel = opt('manuel', m ? m.on : null);
        el.append(h('div', 'ml-lbl', 'Couloir'), h('div', 'ml-big2', txt));
        if (m) {
          const b1 = h('button', 'ml-ch' + (manuel ? ' on' : ''), 'Mode manuel'), b2 = h('button', 'ml-ch' + (manuel ? '' : ' on'), 'Mode automatique');
          const set = (v) => { haptic(); optim.manuel = { v, t: now() }; mmV2({ q: 'lampe_mode', id: 'couloir', manuel: v }).then((r) => { msg(r && r.ok ? (v ? 'Mode manuel' : 'Mode automatique') : 'Échec'); coulT = 0; }); rend(); };
          b1.onclick = () => set(true); b2.onclick = () => set(false);
          el.append(h('div', 'ml-ligne', b1, b2));
        }
      };
      if (now() - coulT > 6000) { coulT = now(); const r = await mmV2({ q: 'lampe', id: 'couloir' }); if (r && r.ok) coulF = r; }
      if (el.isConnected) rend();
    }

    // ------------------------------------------------------------------ fiche lampe
    async function chargeFiche(id) { const r = await mmV2({ q: 'lampe', id }); if (r && r.ok && r.id === id) { fiche = r; ficheT = now(); if (vue.t === 'fiche' && vue.id === id) draw(true); } else if (vue.t === 'fiche') { fiche = null; draw(true); } }
    let sliderDrag = false;
    function vueFiche() {
      const id = vue.id, nom = NOM[id] || id, l = L0(id), hors = l.dispo === false, on = !hors && opt('on.' + id, !!l.on), f = fiche && fiche.id === id ? fiche : null;
      if (sliderDrag && page.dataset.vue === 'fiche:' + id) return; // pas de redessin pendant un glissement
      page.dataset.vue = 'fiche:' + id;
      const manuel = f && f.manuel ? opt('man.' + id, f.manuel.on) : null;
      const tete = h('div', 'ml-ftete', retour('‹ Retour', () => aller({ t: 'liste' })), h('div', 'ml-ftitre', nom), h('span', 'ml-pastille' + (hors ? '' : on ? ' on' : ''), hors ? 'Hors ligne' : on ? 'Allumée' : 'Éteinte'), h('span', 'ml-pmode', manuel === null ? '' : manuel ? '· mode manuel' : '· mode auto'));
      const sw = h('button', 'ml-sw' + (on ? ' on' : '') + (hors ? ' hors' : '')); sw.setAttribute('aria-label', 'Marche / arrêt'); sw.append(svg(IC.off)); sw.onclick = () => { if (hors) { secouer(sw); return; } allume(id, !on); };
      tete.append(sw);
      const caps = f ? f.caps : null;
      const reg = h('div', 'ml-carte', h('div', 'ml-ct', 'Réglages'));
      if (!f) reg.append(h('div', 'ml-sous', 'Lecture de la lampe…'));
      else {
        if (caps.bri) { const bri = opt('bri.' + id, l.bri ?? 0); reg.append(h('div', 'ml-sec', 'Luminosité'), (() => { const g = glisseur({ val: on ? bri : 0, texte0: 'Éteinte', pas: id === 'baylassan' ? 300 : 250, fn: (p) => { sliderDrag = true; lumi(id)(p); } }); g.addEventListener('pointerup', () => setTimeout(() => { sliderDrag = false; }, 400)); if (hors) g.style.opacity = '.35', g.style.pointerEvents = 'none'; return g; })()); }
        if (caps.ct) {
          const kmin = caps.kmin || 2700, kmax = caps.kmax || 6500, k = opt('k.' + id, l.k || 0);
          const tx = h('div', 'ml-sous', on ? (k > 0 ? kfmt(k) : 'couleur') : '—');
          const r = h('input', 'ml-range'); r.type = 'range'; r.min = kmin; r.max = kmax; r.step = 50; r.value = k || kmin; r.disabled = hors;
          r.oninput = () => { sliderDrag = true; tx.textContent = kfmt(r.value); };
          r.onchange = () => { const v = Math.round(r.value / 50) * 50; optim['k.' + id] = { v, t: now() }; optim['on.' + id] = { v: true, t: now() }; mmCmd({ action: 'teinte', id, kelvin: v }); setTimeout(() => { sliderDrag = false; draw(); }, 300); };
          reg.append(h('div', 'ml-sec', 'Température du blanc'), r, tx);
        }
        if (caps.coul) {
          const cur = opt('rgb.' + id, l.rgb), favs = ((e.favoris || {})[id]) || [];
          const choisir = (hx) => { haptic(); optim['rgb.' + id] = { v: hx, t: now() }; optim['on.' + id] = { v: true, t: now() }; mmCmd({ action: 'couleur', id, hex: hx }); draw(); };
          const past = (hx, fn, lg) => { const b = h('button', 'mmu-pt2' + (on && hexOk(cur) && dist(cur, hx) < 70 ? ' on' : '')); b.style.background = hx; if (lg) appuiLong(b, lg, fn); else b.onclick = fn; return b; };
          reg.append(h('div', 'ml-sec', 'Couleur'), h('div', 'mmu-past', ...COULEURS.map((hx) => past(hx, () => choisir(hx)))));
          if (favs.length) reg.append(h('div', 'ml-sec', 'Favoris · appui long = enregistrer la couleur actuelle'), h('div', 'mmu-past', ...favs.map((hx, i) => past(hx, () => choisir(hx), () => { if (hexOk(cur)) { mmCmd({ action: 'favori', lampe: id, index: i, hex: cur.toUpperCase() }); msg('Favori ' + (i + 1) + ' enregistré'); } }))));
        }
        if (!caps.bri && !caps.ct && !caps.coul) reg.append(h('div', 'ml-sous', 'Interrupteur simple : marche / arrêt seulement'), h('div', 'ml-sous', '(pas de luminosité ni de couleur sur cette prise)'));
        // minuterie
        if (on) { const r = minRest(id); reg.append(h('div', 'ml-sec', 'Minuterie : éteindre dans' + (r > 0 ? ' · reste ' + r + ' min' : '')), h('div', 'ml-ligne', ...DUREES.map((m) => { const b = h('button', 'ml-ch', m + ' min'); b.onclick = () => { haptic(); mmCmd({ action: 'minuterie', id, min: m }); msg('Minuterie ' + m + ' min'); }; return b; }), ...(r > 0 ? [(() => { const b = h('button', 'ml-ch', 'Annuler'); b.onclick = () => { haptic(); mmCmd({ action: 'minuterie', id, min: 0 }); msg('Minuterie annulée'); }; return b; })()] : []))); }
        if (id === 'baylassan') { const amb = (c) => () => { haptic(); mmCmd({ action: 'lampe', cmd: c }); }; reg.append(h('div', 'ml-sec', 'Ambiance'), h('div', 'ml-ligne', ...[['Dodo', { action: 'dodo' }], ['Lecture', { action: 'ambiance', couleur: '#FFFFFF', pct: 80 }], ['Jour', { action: 'allumer' }], ['Arc-en-ciel', { action: 'dodo', arcenciel: true }]].map(([n, c]) => { const b = h('button', 'ml-ch', n); b.onclick = amb(c); return b; }))); }
      }
      // contrôle direct
      const ctl = h('div', 'ml-carte', h('div', 'ml-ct', 'Contrôle direct'));
      if (!f) ctl.append(h('div', 'ml-sous', '…'));
      else {
        if (f.manuel) { const b1 = h('button', 'ml-ch' + (manuel ? ' on' : ''), 'Mode manuel'), b2 = h('button', 'ml-ch' + (manuel ? '' : ' on'), 'Mode automatique'); const set = (v) => { haptic(); optim['man.' + id] = { v, t: now() }; mmV2({ q: 'lampe_mode', id, manuel: v }).then((r) => { msg(r && r.ok ? (v ? 'Mode manuel' : 'Mode automatique') : 'Échec'); chargeFiche(id); }); draw(); }; b1.onclick = () => set(true); b2.onclick = () => set(false); ctl.append(h('div', 'ml-ligne', b1, b2)); }
        else ctl.append(h('div', 'ml-sous', 'Pas de mode manuel/auto pour cette lampe'));
        const d = f.detecteur; ctl.append(h('div', 'ml-sec', 'Détecteur de présence'), h('div', 'ml-big2', d ? (d.etat === 'unavailable' || d.etat === 'unknown' ? 'Hors ligne' : d.on ? 'Quelqu’un' : 'Personne') + (d.minutes >= 0 && d.etat !== 'unavailable' ? ' · depuis ' + duree(d.minutes) : '') : 'Aucun détecteur lié'));
        const vis = opt('vis.' + id, f.accueil), bv = h('button', 'ml-ch' + (vis ? ' on' : ''), vis ? 'Visible sur l’accueil : Oui' : 'Visible sur l’accueil : Non (cachée)');
        bv.onclick = () => { haptic(); optim['vis.' + id] = { v: !vis, t: now() }; mmV2({ q: 'lampe_accueil', id, on: !vis }).then(() => { msg(!vis ? 'Visible sur l’accueil' : 'Cachée de l’accueil'); chargeFiche(id); }); draw(); };
        ctl.append(bv); if (f.derniere) ctl.append(h('div', 'ml-sous', 'Dernière action : ' + f.derniere));
      }
      // automatisations
      const au = h('div', 'ml-carte ml-autos', h('div', 'ml-ct', 'Automatisations de cette lampe' + (f ? ' · ' + f.autos.length : '')));
      if (f) {
        if (!f.autos.length) au.append(h('div', 'ml-sous', 'Aucune automatisation de Home Assistant ne touche cette lampe.'));
        for (const a of f.autos) {
          const actif = opt('auto.' + a.id, a.actif), sw2 = h('button', 'ml-sw ml-sw2' + (actif ? ' on' : '')); sw2.append(svg(IC.off));
          sw2.onclick = () => { if (!a.id) return; haptic(); optim['auto.' + a.id] = { v: !actif, t: now() }; mmV2({ q: 'auto_actif', id: a.id, on: !actif }).then((r) => { msg(r && r.ok ? (!actif ? 'Automatisation activée' : 'Automatisation coupée') : (r && r.code_demande ? 'Code requis : à faire dans Ma Maison' : 'Échec')); chargeFiche(id); }); draw(); };
          au.append(h('div', 'ml-auto', h('div', 'ml-ac', h('div', 'ml-an' + (actif ? '' : ' off'), a.nom), h('div', 'ml-sous', a.lecture_seule ? 'Lecture seule (fichier à part dans Home Assistant)' : (a.quand || 'Lancée à la main') + (a.alors ? ' → ' + a.alors : '') + (a.via ? ' · ' + a.via : ''))), a.id ? sw2 : h('span')));
        }
        au.append(h('div', 'ml-sous', 'Créer ou modifier une automatisation : dans Ma Maison (éditeur non reproduit ici).'));
      }
      page.replaceChildren(tete, h('div', 'ml-fcols', reg, ctl), au);
      if (msgT) { /* message conservé */ }
    }

    // ------------------------------------------------------------------ scénarios lumières
    function vueScen() {
      const liste = (e || {}).scenarios_lum || [];
      const t = h('div', 'ml-ftete', retour('‹ Retour', () => aller({ t: 'liste' })), h('div', 'ml-ftitre', 'Scénarios lumières'));
      const nv = h('button', 'ml-ch on', '+ Nouvelle auto'); nv.onclick = () => { haptic(); edit = { nom: '', heure: '21:00', jours: [0, 1, 2, 3, 4, 5, 6], lum: {}, bay: 0, pct: 25, min: 30, actif: true }; errEd = ''; aller({ t: 'edit' }); };
      t.append(nv);
      const rows = liste.length ? liste.map((s) => {
        const actif = opt('sc.' + s.id, s.actif), sw = h('button', 'ml-sw ml-sw2' + (actif ? ' on' : '')); sw.append(svg(IC.off));
        sw.onclick = (ev) => { ev.stopPropagation(); haptic(); optim['sc.' + s.id] = { v: !actif, t: now() * 1 + 2000 }; mmCmd({ action: 'scenario_lum', cmd: 'actif', id: s.id, on: !actif }); draw(); };
        const r = h('div', 'ml-auto ml-sce', h('div', 'ml-ac', h('div', 'ml-an' + (actif ? '' : ' off'), s.nom), h('div', 'ml-sous', resume(s))), sw);
        r.onclick = () => { haptic(); const lm = {}; for (const [k, v] of Object.entries(s.lumieres || {})) lm[k] = v === 'on' ? 1 : 2; const b = s.baylassan; edit = { id: s.id, nom: s.nom, heure: /^\d\d:\d\d/.test(s.heure || '') ? s.heure.slice(0, 5) : '21:00', jours: (s.jours && s.jours.length ? s.jours : [0, 1, 2, 3, 4, 5, 6]).slice(), lum: lm, bay: b ? { eteinte: 1, dodo: 2, pct: 3 }[b.mode] || 0 : 0, pct: (b && b.pct) || 25, min: (b && b.minutes) || 30, actif: !!actif }; errEd = ''; aller({ t: 'edit' }); };
        return r;
      }) : [h('div', 'ml-sous', 'Aucune pour l’instant. Touchez « + Nouvelle auto » pour en créer une.')];
      page.replaceChildren(t, h('div', 'ml-carte ml-autos', ...rows));
    }
    function resume(s) {
      const j = (s.jours || []).length === 7 || !(s.jours || []).length ? 'tous les jours' : s.jours.map((x) => JOURS[x]).join(' ');
      const lm = Object.entries(s.lumieres || {}).map(([k, v]) => (NOM[k] || k) + (v === 'on' ? ' allumé' : ' éteint'));
      const b = s.baylassan ? ['Baylassan ' + ({ eteinte: 'éteinte', dodo: 'dodo ' + (s.baylassan.minutes || '') + ' min', pct: (s.baylassan.pct || '') + ' %' }[s.baylassan.mode] || '')] : [];
      return [(s.heure || '').slice(0, 5), j, ...lm, ...b].filter(Boolean).join(' · ');
    }
    function vueEdit() {
      if (page.dataset.vue === 'edit' && page.firstChild) return; // l'éditeur ne se redessine pas tout seul
      page.dataset.vue = 'edit';
      const ed = edit, redraw = () => { page.dataset.vue = ''; vueEdit(); };
      const nom = h('button', 'ml-ch ml-nomch', ed.nom || 'Nom (touchez pour écrire)'); nom.onclick = () => { const v = window.prompt('Nom de l’automatisation (ex. : Veilleuse du soir)', ed.nom || ''); if (v != null) { ed.nom = v.replace(/\s+/g, ' ').trim().slice(0, 40); redraw(); } };
      const pas = (k, d, mod) => { const [hh, mm] = ed.heure.split(':').map(Number); const v = k === 0 ? [(hh + d + 24) % 24, mm] : [hh, (mm + d + 60) % 60]; ed.heure = p2(v[0]) + ':' + p2(v[1]); redraw(); };
      const bt = (t, f) => { const b = h('button', 'ml-ch', t); b.onclick = () => { haptic(); f(); }; return b; };
      const [hh, mm] = ed.heure.split(':');
      const heure = h('div', 'ml-ligne', bt('−', () => pas(0, -1)), h('b', 'ml-hh', hh), bt('+', () => pas(0, 1)), h('b', 'ml-hh', ':'), bt('−', () => pas(1, -5)), h('b', 'ml-hh', mm), bt('+', () => pas(1, 5)));
      const jours = h('div', 'ml-ligne', ...JOURS.map((n, i) => { const b = h('button', 'ml-ch' + (ed.jours.includes(i) ? ' on' : ''), n); b.onclick = () => { haptic(); ed.jours = ed.jours.includes(i) ? ed.jours.filter((x) => x !== i) : [...ed.jours, i].sort(); redraw(); }; return b; }));
      const ETAT = ['Inchangée', 'Allumer', 'Éteindre'];
      const lums = h('div', 'ml-ligne', ...LAMPES.filter(([k]) => k !== 'baylassan').map(([k, n]) => { const b = h('button', 'ml-ch' + (ed.lum[k] ? ' on' : ''), n + ' : ' + ETAT[ed.lum[k] || 0]); b.onclick = () => { haptic(); ed.lum[k] = ((ed.lum[k] || 0) + 1) % 3; if (!ed.lum[k]) delete ed.lum[k]; redraw(); }; return b; }));
      const BAY = ['Inchangée', 'Éteinte', 'Dodo', 'Luminosité'];
      const bay = h('div', 'ml-ligne', ...BAY.map((n, i) => { const b = h('button', 'ml-ch' + (ed.bay === i ? ' on' : ''), n); b.onclick = () => { haptic(); ed.bay = i; if (i === 3 && ed.min < 30) ed.min = 30; redraw(); }; return b; }));
      const extra = [];
      if (ed.bay === 3) extra.push(h('div', 'ml-ligne', bt('−', () => { ed.pct = Math.max(5, ed.pct - 5); redraw(); }), h('b', 'ml-hh', ed.pct + ' %'), bt('+', () => { ed.pct = Math.min(100, ed.pct + 5); redraw(); })));
      if (ed.bay === 2 || ed.bay === 3) extra.push(h('div', 'ml-sec', 'Durée'), h('div', 'ml-ligne', ...(ed.bay === 2 ? [15, 30, 45, 60, 90] : [30, 45, 60, 90]).map((m) => { const b = h('button', 'ml-ch' + (ed.min === m ? ' on' : ''), m + ' min'); b.onclick = () => { haptic(); ed.min = m; redraw(); }; return b; })));
      const err = h('div', 'ml-err', errEd);
      const sauve = h('button', 'ml-ch on', 'Enregistrer');
      sauve.onclick = () => {
        errEd = !ed.nom ? 'Donnez un nom' : !ed.jours.length ? 'Choisissez un jour' : (!Object.keys(ed.lum).length && !ed.bay) ? 'Choisissez au moins une lumière' : '';
        if (errEd) { err.textContent = errEd; return; }
        haptic();
        const sc = { nom: ed.nom, actif: ed.actif, heure: ed.heure, jours: ed.jours, lumieres: Object.fromEntries(Object.entries(ed.lum).map(([k, v]) => [k, v === 1 ? 'on' : 'off'])) };
        if (ed.id) sc.id = ed.id;
        if (ed.bay) sc.baylassan = { mode: ['', 'eteinte', 'dodo', 'pct'][ed.bay], pct: ed.pct, minutes: ed.min };
        mmCmd({ action: 'scenario_lum', cmd: 'enregistrer', scenario: sc }); msg('Enregistré'); setTimeout(() => aller({ t: 'scen' }), 1800);
      };
      const eff = ed.id ? (() => { const b = h('button', 'ml-ch ml-rouge', 'Effacer'); let c = false; b.onclick = () => { if (!c) { c = true; b.textContent = 'Confirmer ?'; setTimeout(() => { c = false; b.textContent = 'Effacer'; }, 4000); return; } mmCmd({ action: 'scenario_lum', cmd: 'supprimer', id: ed.id }); msg('Scénario effacé'); setTimeout(() => aller({ t: 'scen' }), 1800); }; return b; })() : null;
      page.replaceChildren(h('div', 'ml-ftete', retour('‹ Retour', () => aller({ t: 'scen' })), h('div', 'ml-ftitre', ed.id ? 'Modifier' : 'Nouvelle auto'), err, ...(eff ? [eff] : []), sauve),
        h('div', 'ml-carte ml-edit', nom, h('div', 'ml-sec', 'Heure'), heure, h('div', 'ml-sec', 'Jours'), jours, h('div', 'ml-sec', 'Lumières'), lums, h('div', 'ml-sec', 'Lampe de Baylassan'), bay, ...extra));
    }

    // ------------------------------------------------------------------ boucle
    function draw(force) {
      if (!e) { if (!page.firstChild) page.append(h('div', 'ml-sous', 'Pont injoignable…')); return; }
      if (vue.t === 'liste') { page.dataset.vue = 'liste'; vueListe(); } else if (vue.t === 'fiche') vueFiche(); else if (vue.t === 'scen') { page.dataset.vue = 'scen'; vueScen(); } else if (vue.t === 'edit') vueEdit();
    }
    const tick = every(2000, async () => {
      try { const n = await mmEtat(); if (!n || !n.lumieres) throw 0; e = n; if (n.v !== vu || !page.firstChild) { vu = n.v; draw(); } } catch { if (!e) draw(); return false; }
      if (vue.t === 'fiche' && now() - ficheT > 6000) chargeFiche(vue.id);
    }, 5000);
    tick();
    const t1 = whileShown(page, () => { if (e && (vue.t === 'liste' || vue.t === 'fiche')) draw(); }, 5000); // minuteries, délais optimistes
    window.addEventListener('mm-lampe', (ev) => { aller({ t: 'fiche', id: ev.detail, retour: 'liste' }); });
    return { update: () => tick(), destroy() { t1(); } };
  },
};
