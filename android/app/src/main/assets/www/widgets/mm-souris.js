// mm82 : surface « souris » façon Magic Remote (portage de Souris.java de Ma Maison).
// Glisser = déplacer ; toucher = OK / clic ; double toucher = recentrer ; deux doigts = défiler ; appui long = Retour.
// Canal temps réel : brique générique Android « lineSend » (une ligne TCP par événement vers le pont, 192.168.1.3:8101,
// fermé 20 s après la fermeture de la surface). Le pont choisit la cible (télé LG = pointeur, Shield = flèches ou souris) et
// renvoie « c <cible> ». Aucune logique dans la tablette : elle envoie le doigt brut, le pont filtre et accélère.
// Réutilisable : ouvrirSouris(zone, { hote, port, cible }) peut servir à tout autre canal du même protocole.
import { h, haptic, bridge, PREVIEW } from '../main.js';

const HOTE = '192.168.1.3', PORT = 8101;
const AUTO_FERME_MS = 15000, APPUI_LONG_MS = 550, DOUBLE_MS = 320;
const GAIN = {}; // le gain/accélération est appliqué par le pont (doigt brut)
const PAS = 34, PAS_MIN = 12, PAS_VITESSE = 0.35, PAS_DEFILE = 22;

let cibleDuPont = null, ouverte = null;
// lignes reçues du pont (brique Android) : « c lg|sh|aucune »
window.mmLineIn = (hp, l) => { if (typeof l === 'string' && l.startsWith('c ')) { cibleDuPont = l.slice(2).trim(); if (ouverte) ouverte.cible(cibleDuPont); } };

/** envoi d'une ligne ; `window.mmLineTest` (banc / captures) remplace le canal réel, jamais d'envoi depuis l'aperçu */
export function envoyerLigne(l, hote = HOTE, port = PORT) {
  if (typeof window.mmLineTest === 'function') { window.mmLineTest(l); return true; }
  if (PREVIEW) return false;
  return !!(bridge && bridge.lineSend && bridge.lineSend(hote, port, l));
}

export function ouvrirSouris(zone, opt = {}) {
  if (ouverte) ouverte.ferme('déjà ouverte');
  const hote = opt.hote || HOTE, port = opt.port || PORT;
  let dernier = 0; // le socket se ferme après 20 s sans envoi : on rejoue l'en-tête à la reprise
  const send = (l) => { const t = Date.now(); if (t - dernier > 15000 && l !== 'f') envoyerLigne(`h 0 ${mode} 2`, hote, port); dernier = t; return envoyerLigne(l, hote, port); };
  let mode = localStorage.getItem('mm:souris_mode') || 'fleches';
  let cible = cibleDuPont || opt.cible || 'sh';
  const r = zone.getBoundingClientRect();
  const voile = h('div', 'sr-surface');
  Object.assign(voile.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  const x = h('button', 'sr-x', '×');
  const aide = h('div', 'sr-aide', 'Glissez pour déplacer', h('br'), 'Toucher = OK · Deux doigts = défiler', h('br'), 'Appui long = Retour');
  const bF = h('button', 'sr-mode', 'Flèches'), bS = h('button', 'sr-mode', 'Souris');
  const modes = h('div', 'sr-modes', bF, bS);
  const onde = h('div', 'sr-onde');
  voile.append(x, aide, modes, onde);
  (document.getElementById('app') || document.body).append(voile);
  requestAnimationFrame(() => voile.classList.add('ouvert'));

  const pointeur = () => cible !== 'aucune' && !(cible === 'sh' && mode === 'fleches');
  const majMode = () => { modes.style.display = cible === 'sh' ? '' : 'none'; bF.classList.toggle('on', mode === 'fleches'); bS.classList.toggle('on', mode === 'souris'); voile.dataset.cible = cible; };
  majMode();
  send('o ' + mode);

  let tFerme = null, ferme_ = false;
  const touche = () => { clearTimeout(tFerme); tFerme = setTimeout(() => ferme('15 s sans toucher'), AUTO_FERME_MS); };
  function ferme(pourquoi) {
    if (ferme_) return; ferme_ = true; clearTimeout(tFerme); clearTimeout(tLong);
    send('f'); voile.classList.remove('ouvert'); setTimeout(() => voile.remove(), 200);
    if (ouverte && ouverte.voile === voile) ouverte = null;
    if (typeof opt.finie === 'function') opt.finie(pourquoi);
  }
  ouverte = { voile, ferme, cible: (c) => { cible = c; majMode(); } };
  touche();

  // ------------------------------------------------------------ gestes
  const ptrs = new Map(); // pointerId -> {x,y}
  let zone_ = 0, geste = false, bouge = false, long_ = false, defile = false;
  let x0 = 0, y0 = 0, lx = 0, ly = 0, t0 = 0, lt = 0, ax = 0, ay = 0, dAcc = 0, vit = 0, sy0 = 0, tLong = null, tTap = 0, xTap = 0, yTap = 0;
  const ms = (ev) => Math.round(ev.timeStamp);
  const rel = (ev) => { const b = voile.getBoundingClientRect(); return [ev.clientX - b.left, ev.clientY - b.top]; };
  const zoneDe = (px, py) => {
    const b = voile.getBoundingClientRect();
    if (Math.hypot(px - (b.width - 26), py - 26) <= 26) return 1;
    return 0;
  };
  const touche1 = (k) => send('k ' + k);
  function fleches(dx, dy) {
    ax += dx; ay += dy;
    const pas = Math.max(PAS_MIN, PAS / (1 + 1.6 * Math.max(0, vit - PAS_VITESSE)));
    for (let n = 0; n < 4; n++) {
      if (Math.abs(ax) >= Math.abs(ay) && Math.abs(ax) >= pas) { const s = ax > 0 ? 1 : -1; ax -= s * pas; ay *= 0.5; touche1(s > 0 ? 'right' : 'left'); }
      else if (Math.abs(ay) > Math.abs(ax) && Math.abs(ay) >= pas) { const s = ay > 0 ? 1 : -1; ay -= s * pas; ax *= 0.5; touche1(s > 0 ? 'down' : 'up'); }
      else break;
    }
  }
  const montreOnde = (px, py) => { onde.style.left = px + 'px'; onde.style.top = py + 'px'; onde.classList.remove('go'); void onde.offsetWidth; onde.classList.add('go'); };

  voile.addEventListener('pointerdown', (ev) => {
    if (ev.target.closest('.sr-mode')) return;
    ev.preventDefault(); touche();
    voile.setPointerCapture?.(ev.pointerId);
    const [px, py] = rel(ev); ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (ptrs.size === 1) {
      geste = true; bouge = false; long_ = false; defile = false; x0 = lx = px; y0 = ly = py; t0 = lt = ev.timeStamp; ax = ay = 0; dAcc = 0; vit = 0;
      zone_ = zoneDe(px, py); aide.style.opacity = 0;
      if (zone_ === 0) { clearTimeout(tLong); tLong = setTimeout(() => { if (!geste || bouge || defile || zone_ !== 0) return; long_ = true; haptic(); send('b'); }, APPUI_LONG_MS); if (pointeur()) send('d'); }
      else haptic();
    } else if (ptrs.size === 2 && zone_ === 0 && geste) {
      defile = true; bouge = true; clearTimeout(tLong);
      const [a, b] = [...ptrs.values()]; sy0 = (a.y + b.y) / 2; dAcc = 0;
    }
  });
  voile.addEventListener('pointermove', (ev) => {
    if (!geste || !ptrs.has(ev.pointerId)) return;
    ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); touche();
    if (zone_ !== 0) return;
    if (defile) {
      if (ptrs.size < 2) return;
      const [a, b] = [...ptrs.values()]; const cy = (a.y + b.y) / 2;
      dAcc += sy0 - cy; sy0 = cy;
      if (pointeur()) { if (dAcc !== 0) send(`S 0 ${dAcc.toFixed(2)} ${ms(ev)}`); dAcc = 0; return; }
      while (Math.abs(dAcc) >= PAS_DEFILE) { const s = dAcc > 0 ? 1 : -1; dAcc -= s * PAS_DEFILE; touche1(s > 0 ? 'down' : 'up'); }
      return;
    }
    if (ptrs.size > 1) return;
    const [px, py] = rel(ev); const dx = px - lx, dy = py - ly, dt = Math.max(1, ev.timeStamp - lt);
    lx = px; ly = py; lt = ev.timeStamp;
    if (!bouge && Math.hypot(px - x0, py - y0) > 10) { bouge = true; clearTimeout(tLong); }
    if (!bouge || long_) return;
    vit = vit * 0.6 + (Math.hypot(dx, dy) / dt) * 0.4;
    if (cible === 'sh' && mode === 'fleches') fleches(dx, dy);
    else if (cible !== 'aucune') send(`M ${dx.toFixed(2)} ${dy.toFixed(2)} ${ms(ev)}`);
  });
  const leve = (ev) => {
    if (!ptrs.has(ev.pointerId)) return;
    const n = ptrs.size; ptrs.delete(ev.pointerId);
    if (n > 1) return; // un doigt reste posé : le geste continue
    clearTimeout(tLong);
    if (!geste) return;
    const [px, py] = rel(ev), now = ev.timeStamp;
    if (ev.type === 'pointercancel') { geste = false; return; }
    if (zone_ === 1 && zoneDe(px, py) === 1) ferme('bouton ×');
    else if (zone_ === 0 && !bouge && !long_ && !defile && now - t0 < 450) {
      haptic(); montreOnde(px, py);
      if (cible === 'sh' && mode === 'fleches') touche1('ok');
      else if (now - tTap < DOUBLE_MS && Math.hypot(px - xTap, py - yTap) < 40) { send('z'); tTap = 0; }
      else { send('c'); tTap = now; xTap = px; yTap = py; }
    } else if (zone_ === 0 && pointeur()) { if (defile) send('e'); else if (bouge) send('u'); }
    geste = false;
  };
  voile.addEventListener('pointerup', leve); voile.addEventListener('pointercancel', leve);
  x.addEventListener('click', () => ferme('bouton ×'));
  const choisir = (m) => { mode = m; localStorage.setItem('mm:souris_mode', m); send('o ' + m); majMode(); touche(); };
  bF.addEventListener('click', () => choisir('fleches')); bS.addEventListener('click', () => choisir('souris'));
  return ouverte;
}
export { GAIN };
