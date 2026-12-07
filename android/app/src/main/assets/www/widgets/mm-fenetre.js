// Ma Maison : FENÊTRE LAMPE façon Home Assistant (t_d3db6a9b, 07.12).
// Un seul modèle de code ; le contenu vient du pont pve (q = fen_lampe) : capacités lues dans HA (supported_color_modes,
// plage kelvin, effets), réglages propres à la lampe, scénarios HA liés avec leurs réglages clés déjà extraits.
// La tablette affiche et envoie seulement : lampes = mmCmd (lumiere, lumi, teinte, couleur, minuterie, lampe) ;
// scénarios = mmV2 (fen_regle, auto_actif, fen_auto, fen_analyse, auto_ecrire, fen_sauvegardes, fen_restaurer, auto_effacer).
// Le jeton HA reste sur pve ; chaque écriture d'automatisation est sauvegardée par le pont avant (retour arrière ici).
import { h, haptic } from '../main.js';
import { mmCmd, mmV2 } from './mm-audio.js';
import { p2 } from './mm-ui.js';

const PALETTE = ['#FF3B30', '#FF7A1A', '#FFC400', '#7ED321', '#00D5C0', '#21A7FF', '#7C4DFF', '#FF2B8E'];
const DUREES = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 300, 600, 900, 1200, 1800, 2700, 3600, 5400, 7200, 10800];
const MINUT = [0, 5, 10, 15, 30, 45, 60, 90, 120];
const KGRAD = 'linear-gradient(90deg,#FFA54F,#FFD9A8 35%,#FFF6EC 60%,#DCEBFF)';
const HGRAD = 'linear-gradient(90deg,#f00,#ff0 17%,#0f0 33%,#0ff 50%,#00f 67%,#f0f 83%,#f00)';
const TGRAD = 'linear-gradient(90deg,#1B2A4A,#3B5B9A 25%,#F5B544 45%,#FFE3A0 55%,#F08A4B 78%,#1B2A4A)';
const kfmt = (k) => String(Math.round(k)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' K';
const dfmt = (s) => (s < 60 ? s + ' s' : s < 3600 ? Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + (s % 60) + ' s' : '') : Math.floor(s / 3600) + ' h' + (s % 3600 ? ' ' + p2(Math.floor((s % 3600) / 60)) : ''));
const hm = (m) => p2(Math.floor(m / 60)) + ':' + p2(m % 60);
const hex2rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
const hsv2hex = (hh) => { const f = (n) => { const k = (n + hh / 60) % 6; return Math.round(255 * (1 - Math.max(0, Math.min(k, 4 - k, 1)))); }; return '#' + [f(5), f(3), f(1)].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase(); };
const hueOf = (x) => { if (!/^#[0-9A-Fa-f]{6}$/.test(x || '')) return 0; const [r, g, b] = hex2rgb(x).map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 0; let hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh *= 60; return hh < 0 ? hh + 360 : hh; };
const IC = { off: 'M11 3h2v10h-2zM6.3 5.7 7.7 7.1a7 7 0 1 0 8.6 0l1.4-1.4A9 9 0 1 1 6.3 5.7z', bulb: 'M9 21h6v-1H9zm3-19a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z', x: 'M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12 19 6.4 17.6 5 12 10.6z' };
const svg = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.innerHTML = `<path d="${d}"/>`; return s; };

// ------------------------------------------------------------------ curseurs façon HA
// curseur vertical « pilule » (luminosité) : rempli depuis le bas, envoi pendant le glissement (pas) et au lâcher
function pilule({ val, fn, dis, pas = 260 }) {
  const p = h('div', 'mf-pil' + (dis ? ' dis' : '')), r = h('div', 'mf-pilr'), t = h('div', 'mf-pilt');
  p.append(r, t);
  let der = -1, tp = 0, drag = false;
  const aff = (v) => { r.style.height = Math.max(0, v) + '%'; t.textContent = v > 0 ? v + ' %' : 'Éteinte'; };
  aff(val);
  const pct = (ev) => { const b = p.getBoundingClientRect(); return Math.round(Math.min(100, Math.max(1, ((b.bottom - ev.clientY) / b.height) * 100))); };
  const pousse = (v, fin) => { aff(v); const n = Date.now(); if ((v !== der && n - tp >= pas) || fin) { fn(v, fin); der = v; tp = n; } };
  p.onpointerdown = (ev) => { if (dis) return; drag = true; p.setPointerCapture(ev.pointerId); haptic(); p.classList.add('drag'); pousse(pct(ev), false); };
  p.onpointermove = (ev) => { if (drag) pousse(pct(ev), false); };
  p.onpointerup = (ev) => { if (drag) { drag = false; p.classList.remove('drag'); pousse(pct(ev), true); } };
  p.onpointercancel = () => { drag = false; p.classList.remove('drag'); };
  p.enGlisse = () => drag;
  return p;
}
// curseur horizontal à fond dégradé + pouce rond (blanc, couleur, heure, délai, valeur) ; fn appelé au lâcher
function curseur({ min, max, val, fond, fmt, fn, dis, pas = 1, snap }) {
  const c = h('div', 'mf-cur' + (dis ? ' dis' : '')), piste = h('div', 'mf-cpiste'), pouce = h('div', 'mf-cpouce'), txt = h('div', 'mf-cval');
  piste.style.background = fond || 'linear-gradient(90deg,#3A3A40,var(--mm-on))'; piste.append(pouce); c.append(piste, txt);
  let v = val ?? min, drag = false;
  const norm = (x) => { x = Math.min(max, Math.max(min, x)); x = snap ? snap(x) : Math.round(x / pas) * pas; return x; };
  const aff = () => { pouce.style.left = ((v - min) / (max - min || 1)) * 100 + '%'; txt.textContent = fmt ? fmt(v) : String(v); if (c.dataset.coul) pouce.style.background = hsv2hex(v); };
  aff();
  const lit = (ev) => { const b = piste.getBoundingClientRect(); v = norm(min + ((ev.clientX - b.left) / b.width) * (max - min)); aff(); };
  piste.onpointerdown = (ev) => { if (dis) return; drag = true; piste.setPointerCapture(ev.pointerId); haptic(); c.classList.add('drag'); lit(ev); };
  piste.onpointermove = (ev) => { if (drag) lit(ev); };
  piste.onpointerup = (ev) => { if (drag) { drag = false; c.classList.remove('drag'); lit(ev); fn(v); } };
  piste.onpointercancel = () => { drag = false; c.classList.remove('drag'); };
  c.enGlisse = () => drag;
  return c;
}
const interrupteur = (on, fn, dis) => { const b = h('button', 'mf-tg' + (on ? ' on' : '') + (dis ? ' dis' : ''), h('span', 'mf-tgb')); b.onclick = (ev) => { ev.stopPropagation(); if (dis) return; haptic(); fn(!on); }; return b; };
// curseur à crans (délais, minuterie) : chaque valeur de la liste a la même place, 10 s n'est plus collé au bord
const crans = (liste, val, fmt, fn, dis) => curseur({ min: 0, max: liste.length - 1, val: Math.max(0, liste.indexOf(val)), fmt: (i) => fmt(liste[i]), fn: (i) => fn(liste[i]), dis });
const snapIdx = (liste) => (x) => liste.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a), liste[0]);

// ------------------------------------------------------------------ la fenêtre
let ouverte = null;
export function ouvrirFenetre(id) {
  if (ouverte) ouverte.fermer();
  let f = null, onglet = 'reg', av = null, errAv = '', msgT = null, fermee = false, actT = Date.now();
  const optim = {};
  const now = () => Date.now();
  const opt = (k, v) => (optim[k] && now() - optim[k].t < 5000 ? optim[k].v : v);
  const pose = (k, v) => { optim[k] = { v, t: now() }; };
  const fond = h('div', 'mf-fond'), win = h('div', 'mf-win');
  fond.append(win);
  fond.onpointerdown = (ev) => { actT = now(); if (ev.target === fond) fermer(); };
  (document.getElementById('app') || document.body).append(fond);
  const msg = (t) => { let m = win.querySelector('.mf-msg'); if (!m) { m = h('div', 'mf-msg'); win.append(m); } m.textContent = t; clearTimeout(msgT); msgT = setTimeout(() => m.remove(), 2600); };
  const glisse = () => [...win.querySelectorAll('.mf-pil,.mf-cur')].some((x) => x.enGlisse && x.enGlisse());

  async function charge() { const r = await mmV2({ q: 'fen_lampe', id }); if (fermee) return; if (r && r.ok) { f = r; } else if (!f) f = { err: (r && r.err) || 'Pont injoignable' }; if (!glisse() && !av) draw(); }
  function fermer() { if (fermee) return; fermee = true; clearInterval(tm); fond.remove(); if (ouverte && ouverte.id === id) ouverte = null; }

  // ---------------- commandes lampe (mêmes actions que la page Lumières : logique sur le pont)
  // éteinte puis blanc / couleur / effet : le pont l'allume à sa luminosité mémorisée (60 % sinon) -> même chose à l'écran
  const allume = (l) => { pose('on.' + l.id, true); if (l.caps.bri && !(opt('bri.' + l.id, l.on ? l.bri : 0) > 0)) pose('bri.' + l.id, 60); };
  const L = {
    on: (l, v) => { pose('on.' + l.id, v); if (v && l.caps.bri && !(opt('bri.' + l.id, l.bri) > 0)) pose('bri.' + l.id, 100); mmCmd({ action: 'lumiere', id: l.id, on: v }); draw(); },
    bri: (l, v) => { pose('on.' + l.id, true); pose('bri.' + l.id, v); mmCmd({ action: 'lumi', id: l.id, pct: v }); },
    k: (l, v) => { allume(l); pose('k.' + l.id, v); pose('eff.' + l.id, null); mmCmd({ action: 'teinte', id: l.id, kelvin: v }); draw(); },
    coul: (l, x) => { allume(l); pose('rgb.' + l.id, x); pose('eff.' + l.id, null); mmCmd({ action: 'couleur', id: l.id, hex: x }); draw(); },
    eff: (l, e) => { if (e !== 'stop') allume(l); pose('eff.' + l.id, e === 'stop' ? null : e); mmV2({ q: 'fen_effet', id: l.id, effet: e }).then((r) => msg(r && r.ok ? (e === 'stop' ? 'Effet arrêté' : 'Effet lancé') : (r && r.err) || 'Échec')); draw(); },
    minut: (l, m) => { mmCmd({ action: 'minuterie', id: l.id, min: m }); msg(m ? 'Éteint dans ' + m + ' min' : 'Minuterie annulée'); },
    bay: (c, t) => { mmCmd({ action: 'lampe', cmd: c }); msg(t); },
  };

  function colLampe(l, seule) {
    const hors = !l.dispo, on = !hors && opt('on.' + l.id, l.on), c = l.caps;
    const col = h('div', 'mf-lampe' + (seule ? ' seule' : ''));
    const etat = hors ? 'Hors ligne' : on ? (c.bri ? (opt('bri.' + l.id, l.bri) ?? 0) + ' %' : 'Allumée') : 'Éteinte';
    col.append(h('div', 'mf-lt', h('div', null, h('div', 'mf-ln', l.nom), h('div', 'mf-ls' + (hors ? ' hors' : ''), etat)), interrupteur(on, (v) => L.on(l, v), hors)));
    const corps = h('div', 'mf-lc');
    if (c.bri) corps.append(pilule({ val: on ? opt('bri.' + l.id, l.bri ?? 0) : 0, dis: hors, pas: l.id === 'baylassan' ? 320 : 260, fn: (v) => L.bri(l, v) }));
    else { // interrupteur seul : grand bouton vertical façon HA
      // div et non <button> : le WebView de la murale ignore display:flex sur un bouton (rendu côte à côte en v73)
      const g = h('div', 'mf-big' + (on ? ' on' : '') + (hors ? ' dis' : ''), h('div', 'mf-bigh', 'Marche'), h('div', 'mf-bigb', 'Arrêt'));
      g.setAttribute('role', 'button');
      g.firstChild.onclick = () => { if (hors || on) return; haptic(); L.on(l, true); };
      g.lastChild.onclick = () => { if (hors || !on) return; haptic(); L.on(l, false); };
      corps.append(g);
    }
    const reg = h('div', 'mf-lr' + (hors ? ' hors' : ''));
    if (c.ct) {
      const k = opt('k.' + l.id, l.k || 0);
      reg.append(h('div', 'mf-sec', 'Blanc · chaud ↔ froid'), curseur({ min: c.kmin, max: c.kmax, val: k || Math.round((c.kmin + c.kmax) / 2), pas: 50, fond: KGRAD, fmt: (v) => (on && (k || optim['k.' + l.id]) ? kfmt(v) : '—'), dis: hors, fn: (v) => L.k(l, v) }));
    }
    if (c.blanc) { const b = h('button', 'mf-chip', 'Blanc'); b.onclick = () => { if (hors) return; haptic(); L.bay({ action: 'blanc' }, 'Blanc'); }; reg.append(h('div', 'mf-sec', 'Blanc'), h('div', 'mf-chips', b)); }
    if (c.coul) {
      const cur = opt('rgb.' + l.id, l.rgb), cc = curseur({ min: 0, max: 359, val: Math.round(hueOf(cur)), fond: HGRAD, fmt: () => '', dis: hors, fn: (v) => L.coul(l, hsv2hex(v)) });
      cc.dataset.coul = '1'; cc.querySelector('.mf-cpouce').style.background = hsv2hex(Math.round(hueOf(cur)));
      const past = PALETTE.map((x) => { const b = h('button', 'mf-pt'); b.style.background = x; b.onclick = () => { if (hors) return; haptic(); L.coul(l, x); }; return b; });
      reg.append(h('div', 'mf-sec', 'Couleur'), cc, h('div', 'mf-past', ...past));
    }
    if (c.effets && c.effets.length) {
      const act = opt('eff.' + l.id, l.effet);
      const chips = [['stop', 'Aucun'], ...c.effets.map((e) => [e.id, e.nom])].map(([e, n]) => { const b = h('button', 'mf-chip' + ((e === 'stop' ? !act : act === e) ? ' on' : '')); b.textContent = n; b.onclick = () => { if (hors) return; haptic(); L.eff(l, e); }; return b; });
      reg.append(h('div', 'mf-sec', 'Effet'), h('div', 'mf-chips', ...chips));
    }
    if (c.ambiances) {
      const amb = [['Dodo', { action: 'dodo' }], ['Lecture', { action: 'ambiance', couleur: '#FFFFFF', pct: 80 }], ['Jour', { action: 'allumer' }], ['Arc-en-ciel', { action: 'dodo', arcenciel: true }]];
      reg.append(h('div', 'mf-sec', 'Ambiances de Ma Lampe'), h('div', 'mf-chips', ...amb.map(([n, cmd]) => { const b = h('button', 'mf-chip', n); b.onclick = () => { if (hors) return; haptic(); L.bay(cmd, n); }; return b; })));
      const d = (f.special || {}).dodo; if (d && d.reste_min) reg.append(h('div', 'mf-note', 'Dodo : s’éteint dans ' + d.reste_min + ' min'));
    }
    if (c.minuterie) {
      const m = (f.special || {}).minuterie, reste = m && m.fin ? Math.max(0, Math.ceil((m.fin - now()) / 60000)) : 0;
      reg.append(h('div', 'mf-sec', 'Minuterie · éteindre dans' + (reste ? ' (reste ' + reste + ' min)' : '')), crans(MINUT, reste ? snapIdx(MINUT)(reste) : 0, (v) => (v ? v + ' min' : 'Aucune'), (v) => L.minut(l, v), hors || !on));
      if (!on && !hors) reg.append(h('div', 'mf-note', 'Allume la lampe pour régler une minuterie.'));
    }
    if (hors) reg.append(h('div', 'mf-note', l.id === 'baylassan' ? 'Ma Lampe est coupée à l’interrupteur : aucune commande n’est envoyée.' : 'Lampe hors ligne dans Home Assistant.'));
    if (!c.bri && !c.ct && !c.coul) reg.prepend(h('div', 'mf-note', 'Interrupteur : marche / arrêt seulement.'));
    corps.append(reg); col.append(corps);
    return col;
  }

  function vueReglages() {
    const sp = f.special || {}, box = h('div', 'mf-reg');
    const lampes = h('div', 'mf-lampes' + (f.lampes.length > 1 ? ' deux' : ''), ...f.lampes.map((l) => colLampe(l, f.lampes.length === 1)));
    box.append(lampes);
    const pied = h('div', 'mf-pied');
    if (sp.manuel) {
      const man = opt('man', sp.manuel.on);
      pied.append(h('div', 'mf-pc', h('div', null, h('div', 'mf-ln', 'Lumière automatique'), h('div', 'mf-ls', man ? 'Mode manuel : les automatisations attendent' : 'Les automatisations décident')), interrupteur(!man, (v) => { pose('man', !v); mmV2({ q: 'lampe_mode', id: f.lampes[0].id, manuel: !v }).then((r) => { msg(r && r.ok ? (v ? 'Mode automatique' : 'Mode manuel') : 'Échec'); charge(); }); draw(); })));
    }
    if (sp.detecteur) { const d = sp.detecteur, hs = d.etat === 'unavailable' || d.etat === 'unknown'; pied.append(h('div', 'mf-pc', h('div', null, h('div', 'mf-ln', 'Détecteur'), h('div', 'mf-ls' + (hs ? ' hors' : ''), hs ? 'Hors ligne' : (d.on ? 'Présence' : 'Personne') + (d.heure ? ' · depuis ' + d.heure : ''))))); }
    if (sp.derniere) pied.append(h('div', 'mf-pc', h('div', null, h('div', 'mf-ln', 'Dernière action'), h('div', 'mf-ls', sp.derniere))));
    if (pied.childNodes.length) box.append(pied);
    return box;
  }

  // ---------------- scénarios : vue simple
  const valAff = (r) => (r.type === 'heure' || r.type === 'heure_ent' ? r.val || '—' : r.type === 'duree' ? dfmt(r.val) : r.type === 'kelvin' ? kfmt(r.val) : r.type === 'bri' ? r.val + ' %' : r.type === 'num_ent' ? r.val + (r.unite ? ' ' + r.unite : '') : String(r.val));
  function ligneReglage(r, envoi, effets) {
    const lib = h('div', 'mf-rl', h('span', 'mf-rn', r.label), r.ctx ? h('span', 'mf-rc', r.ctx) : null, r.type.endsWith('_ent') ? h('span', 'mf-rc', '· réglage partagé') : null);
    let w;
    const t = r.type, v = r.val;
    if (t === 'heure' || t === 'heure_ent') { const m0 = v ? parseInt(v.slice(0, 2), 10) * 60 + parseInt(v.slice(3, 5), 10) : 0; w = curseur({ min: 0, max: 1435, pas: 5, val: m0, fond: TGRAD, fmt: hm, fn: (m) => envoi(hm(m)) }); }
    else if (t === 'duree') { const L2 = [...new Set([...DUREES, v || 0])].sort((a, b) => a - b); w = crans(L2, v || 0, dfmt, envoi); }
    else if (t === 'bri') w = curseur({ min: 1, max: 100, val: v, fmt: (x) => x + ' %', fn: envoi });
    else if (t === 'num_ent') w = curseur({ min: Number(r.min), max: Number(r.max), pas: Number(r.pas) || 1, val: v ?? Number(r.min), fmt: (x) => x + (r.unite ? ' ' + r.unite : ''), fn: envoi });
    else if (t === 'kelvin') w = curseur({ min: r.min || 2000, max: r.max || 6535, pas: 50, val: v, fond: KGRAD, fmt: kfmt, fn: envoi });
    else if (t === 'rgb') { w = curseur({ min: 0, max: 359, val: Math.round(hueOf(v)), fond: HGRAD, fmt: () => '', fn: (x) => envoi(hsv2hex(x)) }); w.dataset.coul = '1'; w.querySelector('.mf-cpouce').style.background = v; }
    else if (t === 'effet') { const ch = (effets || []).map((e) => { const b = h('button', 'mf-chip' + (e.id === v ? ' on' : ''), e.nom); b.onclick = () => { haptic(); envoi(e.id); }; return b; }); w = h('div', 'mf-chips', ...(ch.length ? ch : [h('span', 'mf-rc', v)])); }
    else w = h('div', 'mf-rc', valAff(r));
    return h('div', 'mf-rg', lib, w);
  }
  const effetsDe = () => (f.lampes.find((l) => l.caps.effets && l.caps.effets.length) || { caps: { effets: [] } }).caps.effets;
  function envoiRegle(s, r) {
    return (val) => { mmV2({ q: 'fen_regle', id: s.id, k: r.k, val }).then((x) => { msg(x && x.ok ? 'Enregistré dans Home Assistant' : x && x.code_demande ? 'Code requis' : (x && x.err) || 'Échec'); charge(); }); };
  }
  function vueScenarios() {
    const box = h('div', 'mf-scs');
    const nv = h('button', 'mf-btn', '+ Nouveau scénario'); nv.onclick = () => { haptic(); ouvrirAvance(null); };
    box.append(h('div', 'mf-scbar', h('div', 'mf-note', f.scenarios.length ? f.scenarios.length + ' automatisation' + (f.scenarios.length > 1 ? 's' : '') + ' de Home Assistant touchent ' + (f.lampes.length > 1 ? 'ces lampes' : 'cette lampe') : 'Aucune automatisation ne touche cette lampe.'), nv));
    for (const s of f.scenarios) {
      const actif = opt('auto.' + s.id, s.actif);
      const tg = interrupteur(actif, (v) => { if (!s.id) return; pose('auto.' + s.id, v); mmV2({ q: 'auto_actif', id: s.id, on: v }).then((r) => { msg(r && r.ok ? (v ? 'Scénario activé' : 'Scénario coupé') : (r && r.code_demande ? 'Code requis' : 'Échec')); charge(); }); draw(); }, !s.id);
      const cle = (s.reglages || []).filter((r) => r.cle), autres = (s.reglages || []).length - cle.length;
      const carte = h('div', 'mf-sc' + (actif ? '' : ' off'), h('div', 'mf-sct', h('div', 'mf-scn', h('div', 'mf-ln', s.nom), h('div', 'mf-ls', s.lecture_seule ? 'Lecture seule (fichier à part dans Home Assistant)' : (s.quand || 'Lancé à la main') + (s.via ? ' · ' + s.via : ''))), tg));
      for (const r of cle) carte.append(ligneReglage(r, envoiRegle(s, r), effetsDe()));
      if (!s.lecture_seule && s.id) { const b = h('button', 'mf-lien', 'Avancé' + (autres > 0 ? ' · ' + autres + ' autre' + (autres > 1 ? 's' : '') + ' réglage' + (autres > 1 ? 's' : '') : '') + ' ›'); b.onclick = () => { haptic(); ouvrirAvance(s.id); }; carte.append(b); }
      box.append(carte);
    }
    return box;
  }

  // ---------------- scénarios : éditeur avancé QUAND / SI / ALORS (modifier et créer)
  const det = () => ((f.special || {}).detecteur || {}).ent, man = () => ((f.special || {}).manuel || {}).ent;
  function presets(bloc) {
    const P = [];
    if (bloc === 'quand') {
      P.push(['À une heure', { trigger: 'time', at: '07:00:00' }]);
      if (det()) P.push(['Présence détectée', { trigger: 'state', entity_id: det(), from: 'off', to: 'on' }], ['Plus personne depuis…', { trigger: 'state', entity_id: det(), from: 'on', to: 'off', for: { hours: 0, minutes: 2, seconds: 0 } }]);
      P.push(['Coucher du soleil', { trigger: 'sun', event: 'sunset' }], ['Lever du soleil', { trigger: 'sun', event: 'sunrise' }]);
      for (const l of f.lampes) P.push([l.nom + ' s’allume', { trigger: 'state', entity_id: l.ent, to: 'on' }]);
    } else if (bloc === 'si') {
      P.push(['Entre deux heures', { condition: 'time', after: '22:00:00', before: '06:00:00' }], ['Du lundi au vendredi', { condition: 'time', weekday: ['mon', 'tue', 'wed', 'thu', 'fri'] }], ['Le week-end', { condition: 'time', weekday: ['sat', 'sun'] }]);
      if (det()) P.push(['Quelqu’un est là', { condition: 'state', entity_id: det(), state: 'on' }], ['Personne n’est là', { condition: 'state', entity_id: det(), state: 'off' }]);
      if (man()) P.push(['Mode automatique (pas manuel)', { condition: 'state', entity_id: man(), state: 'off' }]);
    } else {
      for (const l of f.lampes) {
        const dom = l.ent.split('.')[0], data = {};
        if (l.caps.bri) data.brightness_pct = 60;
        if (l.caps.ct) data.color_temp_kelvin = 3000;
        P.push(['Allumer ' + l.nom, { action: dom + '.turn_on', target: { entity_id: l.ent }, ...(l.caps.bri ? { data } : {}) }]);
        if (l.caps.coul) P.push(['Couleur ' + l.nom, { action: 'light.turn_on', target: { entity_id: l.ent }, data: { rgb_color: [255, 40, 140], brightness_pct: 30 } }]);
        if (l.caps.effets && l.caps.effets.length) P.push(['Effet ' + l.nom, { action: 'light.turn_on', target: { entity_id: l.ent }, data: { effect: l.caps.effets[0].id } }]);
        P.push(['Éteindre ' + l.nom, { action: dom + '.turn_off', target: { entity_id: l.ent } }]);
      }
      P.push(['Attendre', { delay: { hours: 0, minutes: 5, seconds: 0 } }]);
    }
    return P;
  }
  async function ouvrirAvance(aid) {
    errAv = '';
    if (aid) {
      av = { charge: true, id: aid }; draw();
      const r = await mmV2({ q: 'fen_auto', id: aid });
      if (!r || !r.ok) { av = null; msg((r && r.err) || 'Lecture impossible'); draw(); return; }
      av = { id: aid, alias: r.alias, mode: r.mode, description: r.description, quand: r.quand, si: r.si, alors: r.alors, txt: { quand: r.quand_txt, si: r.si_txt, alors: r.alors_txt }, reglages: r.reglages, efface: r.efface_ok, sale: false, sauv: null };
      mmV2({ q: 'fen_sauvegardes', id: aid }).then((x) => { if (av && av.id === aid && x && x.ok) { av.sauv = x.sauvegardes; draw(); } });
    } else {
      av = { id: '', alias: f.nom + ' · nouveau scénario', mode: 'single', description: '', quand: [], si: [], alors: [], txt: { quand: [], si: [], alors: [] }, reglages: [], efface: false, sale: true, sauv: [] };
    }
    draw();
  }
  let anaT = null;
  function reanalyse() { av.sale = true; clearTimeout(anaT); const a = av; anaT = setTimeout(async () => { const r = await mmV2({ q: 'fen_analyse', cfg: { quand: a.quand, si: a.si, alors: a.alors, alias: a.alias, mode: a.mode } }); if (av === a && r && r.ok) { a.txt = { quand: r.quand_txt, si: r.si_txt, alors: r.alors_txt }; a.reglages = r.reglages; draw(); } }, 150); draw(); }
  // même conversion que fenetre.valide() côté pve (le pont revalide à l'écriture)
  function appliqueLocal(r, val) {
    const p = JSON.parse(r.k.slice(2)); let o = av; for (const x of p.slice(0, -1)) o = o[x];
    const v = r.type === 'heure' ? val + ':00' : r.type === 'duree' ? { hours: Math.floor(val / 3600), minutes: Math.floor((val % 3600) / 60), seconds: val % 60 } : r.type === 'rgb' ? hex2rgb(val) : val;
    o[p[p.length - 1]] = v; reanalyse();
  }
  function editeurJson(bloc, i) {
    const t = h('textarea', 'mf-json'); t.value = JSON.stringify(av[bloc][i], null, 1); t.spellcheck = false;
    const e = h('div', 'mf-err'), ok = h('button', 'mf-btn on', 'Valider'), an = h('button', 'mf-btn', 'Annuler');
    const m = h('div', 'mf-modal', h('div', 'mf-mbox', h('div', 'mf-ln', 'Modifier (format Home Assistant)'), t, e, h('div', 'mf-chips', an, ok)));
    an.onclick = () => m.remove();
    ok.onclick = () => { try { const v = JSON.parse(t.value); if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('un seul élément { … }'); av[bloc][i] = v; m.remove(); reanalyse(); } catch (x) { e.textContent = 'Format invalide : ' + x.message; } };
    win.append(m); t.focus();
  }
  function vueAvance() {
    const a = av, box = h('div', 'mf-av');
    if (a.charge) { box.append(h('div', 'mf-note', 'Lecture de l’automatisation…')); return box; }
    const nomI = h('input', 'mf-inp'); nomI.value = a.alias; nomI.oninput = () => { a.alias = nomI.value; a.sale = true; };
    const ret = h('button', 'mf-btn', '‹ Scénarios'); ret.onclick = () => { if (a.sale && !confirm('Quitter sans enregistrer ?')) return; av = null; draw(); };
    const ok = h('button', 'mf-btn on', a.id ? 'Enregistrer' : 'Créer');
    ok.onclick = async () => {
      haptic(); errAv = ''; ok.disabled = true; ok.textContent = '…';
      const r = await mmV2({ q: 'auto_ecrire', id: a.id, cfg: { alias: a.alias, description: a.description, mode: a.mode, quand: a.quand, si: a.si, alors: a.alors } });
      if (r && r.ok) { msg(a.id ? 'Enregistré (ancienne version sauvegardée)' : 'Scénario créé'); av = null; await charge(); onglet = 'sc'; draw(); }
      else { errAv = r && r.code_demande ? 'Code requis' : (r && r.err) || 'Échec'; ok.disabled = false; draw(); }
    };
    box.append(h('div', 'mf-avtete', ret, nomI, ok));
    if (errAv) box.append(h('div', 'mf-err', errAv));
    const cols = h('div', 'mf-avcols');
    for (const [bloc, titre, vide] of [['quand', 'QUAND', 'Ajoute un déclencheur'], ['si', 'SI', 'Toujours (aucune condition)'], ['alors', 'ALORS', 'Ajoute une action']]) {
      const c = h('div', 'mf-avcol', h('div', 'mf-avt', titre));
      a[bloc].forEach((x, i) => {
        const t = (a.txt[bloc] || [])[i] || '…';
        const bH = h('button', 'mf-mini', '↑'), bE = h('button', 'mf-mini', '✎'), bS = h('button', 'mf-mini', '✕');
        bH.onclick = () => { if (!i) return; [a[bloc][i - 1], a[bloc][i]] = [a[bloc][i], a[bloc][i - 1]]; reanalyse(); };
        bE.onclick = () => editeurJson(bloc, i);
        bS.onclick = () => { a[bloc].splice(i, 1); reanalyse(); };
        c.append(h('div', 'mf-item', h('div', 'mf-it', t), h('div', 'mf-itb', bH, bE, bS)));
      });
      if (!a[bloc].length) c.append(h('div', 'mf-note', vide));
      const add = h('select', 'mf-add'); add.append(h('option', null, '+ Ajouter…'));
      const P = presets(bloc); P.forEach(([n], j) => { const o = h('option', null, n); o.value = String(j); add.append(o); });
      const o2 = h('option', null, 'Vide (format Home Assistant)…'); o2.value = 'vide'; add.append(o2);
      add.onchange = () => { const v = add.value; add.selectedIndex = 0; if (v === 'vide') { a[bloc].push(bloc === 'quand' ? { trigger: 'state', entity_id: '' } : bloc === 'si' ? { condition: 'state', entity_id: '', state: 'on' } : { action: '', target: { entity_id: '' } }); reanalyse(); editeurJson(bloc, a[bloc].length - 1); return; } const p = P[+v]; if (p) { a[bloc].push(JSON.parse(JSON.stringify(p[1]))); reanalyse(); } };
      c.append(add); cols.append(c);
    }
    box.append(cols);
    if (a.reglages && a.reglages.length) {
      const rg = h('div', 'mf-avreg', h('div', 'mf-avt', 'Réglages'));
      for (const r of a.reglages) rg.append(ligneReglage(r, r.k.startsWith('ent:') ? (a.id ? envoiRegle({ id: a.id }, r) : () => msg('Enregistre d’abord le scénario')) : (v) => appliqueLocal(r, v), effetsDe()));
      box.append(rg);
    }
    const bas = h('div', 'mf-avbas');
    if (a.sauv && a.sauv.length) {
      const sel = h('select', 'mf-add'); sel.append(h('option', null, 'Retour arrière (' + a.sauv.length + ' sauvegarde' + (a.sauv.length > 1 ? 's' : '') + ')…'));
      a.sauv.forEach((s) => { const o = h('option', null, 'Version du ' + s.quand); o.value = s.f; sel.append(o); });
      sel.onchange = async () => { const fi = sel.value; sel.selectedIndex = 0; if (!fi || !confirm('Remettre la version enregistrée ? (la version actuelle est sauvegardée avant)')) return; const r = await mmV2({ q: 'fen_restaurer', id: a.id, f: fi }); msg(r && r.ok ? 'Version restaurée' : (r && r.err) || 'Échec'); if (r && r.ok) { await charge(); ouvrirAvance(a.id); } };
      bas.append(sel);
    } else if (a.id) bas.append(h('div', 'mf-note', 'Aucune sauvegarde encore : la première est faite à la prochaine écriture.'));
    if (a.efface) { const d = h('button', 'mf-btn rouge', 'Supprimer'); d.onclick = async () => { if (!confirm('Supprimer ce scénario créé depuis la murale ?')) return; const r = await mmV2({ q: 'auto_effacer', id: a.id }); msg(r && r.ok ? 'Scénario supprimé (sauvegardé)' : (r && r.err) || 'Échec'); if (r && r.ok) { av = null; charge(); } }; bas.append(d); }
    box.append(bas);
    return box;
  }

  // ---------------- dessin
  function draw() {
    if (fermee) return;
    const st = win.querySelector('.mf-corps'), haut = st ? st.scrollTop : 0;
    const x = h('button', 'mf-x'); x.append(svg(IC.x)); x.setAttribute('aria-label', 'Fermer'); x.onclick = () => { haptic(); fermer(); };
    if (!f) { win.replaceChildren(h('div', 'mf-tete', h('div', 'mf-titre', '…'), x), h('div', 'mf-corps', h('div', 'mf-note', 'Lecture de la lampe…'))); return; }
    if (f.err) { win.replaceChildren(h('div', 'mf-tete', h('div', 'mf-titre', 'Lampe'), x), h('div', 'mf-corps', h('div', 'mf-note', f.err))); return; }
    const allumees = f.lampes.filter((l) => l.dispo && opt('on.' + l.id, l.on)).length, horsL = f.lampes.filter((l) => !l.dispo).length;
    const rond = h('div', 'mf-ic' + (allumees ? ' on' : '')); rond.append(svg(IC.bulb));
    const sous = f.lampes.length > 1 ? (allumees ? allumees + ' / ' + f.lampes.length + ' allumées' : 'Éteintes') : horsL ? 'Hors ligne' : allumees ? 'Allumée' : 'Éteinte';
    const tab = (k, t) => { const b = h('button', 'mf-tab' + (onglet === k && !av ? ' on' : '') + (onglet === k && av ? ' on' : ''), t); b.onclick = () => { haptic(); onglet = k; if (k === 'reg') av = null; draw(); }; return b; };
    const tete = h('div', 'mf-tete', rond, h('div', 'mf-tt', h('div', 'mf-titre', f.nom), h('div', 'mf-sous', sous)), h('div', 'mf-tabs', tab('reg', 'Réglages'), tab('sc', 'Scénarios · ' + f.scenarios.length)), x);
    const corps = h('div', 'mf-corps', onglet === 'reg' ? vueReglages() : av ? vueAvance() : vueScenarios());
    const m = win.querySelector('.mf-msg'), mo = win.querySelector('.mf-modal');
    win.replaceChildren(tete, corps); if (m) win.append(m); if (mo) win.append(mo);
    corps.scrollTop = haut;
  }
  const tm = setInterval(() => { if (now() - actT > 120000) { fermer(); return; } if (!win.querySelector('.mf-modal')) charge(); }, 3000);
  win.addEventListener('pointerdown', () => { actT = now(); });
  ouverte = { id, fermer };
  draw(); charge();
  return ouverte;
}
window.addEventListener('mm-fenetre', (ev) => ouvrirFenetre(ev.detail));
