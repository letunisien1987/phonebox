// Ma Maison : briques d'interface PARTAGÉES par les pages natives (menu rapide, volet de détail, appui long).
// Les pages suivantes AJOUTENT ici ; ne pas recréer. Style : fond #0E0E10, cartes #18181B, accent #F5B544, zéro emoji.
import { h, haptic } from '../main.js';
import { mmCmd, mmGet } from './mm-audio.js';

export const goto = (id) => window.dispatchEvent(new CustomEvent('mm-goto', { detail: id }));
export const p2 = (n) => String(n).padStart(2, '0');
export const svgi = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.innerHTML = `<path d="${d}"/>`; return s; };

// Appui long 400 ms (annulé si le doigt bouge de > 18 px) ; toucher court = onClick. Échelle 0,96 pendant l'appui.
export function appuiLong(el, onLong, onClick) {
  let tm = null, long = false, x0 = 0, y0 = 0;
  const fin = () => { clearTimeout(tm); el.style.transform = ''; };
  el.addEventListener('pointerdown', (ev) => {
    long = false; x0 = ev.clientX; y0 = ev.clientY; el.style.transform = 'scale(.96)';
    tm = setTimeout(() => { long = true; haptic(); onLong(el); }, 400);
  });
  el.addEventListener('pointermove', (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 18) fin(); });
  for (const t of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(t, fin);
  el.addEventListener('click', (ev) => { if (long) { long = false; ev.preventDefault(); ev.stopPropagation(); return; } onClick?.(ev); }, true);
}

// Menu rapide : carte flottante ancrée, voile, fermeture en touchant dehors ou après 20 s sans toucher.
// spec = { titre, sous, largeur, lien:{texte, vers}, rows:[ {t:'section',texte} | {t:'chips',cols,items:[{texte,on,off,fn,fin}]}
//          | {t:'slider',val,texte0,min,pas,fn(pct,fin)} | {t:'lignes',items:[{texte}]} | {t:'bouton',texte,fn} ] }
export function mmMenu(anchor, spec) {
  document.querySelectorAll('.mmu-voile').forEach((n) => n.remove());
  const voile = h('div', 'mmu-voile'), carte = h('div', 'mmu-carte');
  carte.style.width = (spec.largeur || 400) + 'px';
  let t20 = null; const touche = () => { clearTimeout(t20); t20 = setTimeout(close, 20000); };
  const close = () => { clearTimeout(t20); voile.remove(); };
  voile.onpointerdown = (ev) => { if (ev.target === voile) close(); };
  carte.addEventListener('pointerdown', touche);
  if (spec.titre) carte.append(h('div', 'mmu-tete', h('div', 'mmu-titre', spec.titre), spec.sous ? h('div', 'mmu-sous', spec.sous) : null));
  for (const r of spec.rows || []) {
    if (r.t === 'section') carte.append(h('div', 'mmu-sec', r.texte));
    else if (r.t === 'node') carte.append(r.node);
    else if (r.t === 'pastilles') carte.append(h('div', 'mmu-past', ...r.items.map((hx) => { const b = h('button', 'mmu-pt2' + (r.cur && r.cur.toUpperCase() === hx.toUpperCase() ? ' on' : '')); b.style.background = hx; b.setAttribute('aria-label', hx); b.onclick = () => { haptic(); r.fn(hx); for (const x of b.parentNode.children) x.classList.remove('on'); b.classList.add('on'); }; return b; })));
    else if (r.t === 'lignes') carte.append(h('div', 'mmu-lignes', ...r.items.map((i) => h('div', 'mmu-lg', i.texte))));
    else if (r.t === 'chips') {
      const g = h('div', 'mmu-chips'); g.style.gridTemplateColumns = `repeat(${r.cols || r.items.length}, 1fr)`;
      for (const it of r.items) {
        const b = h('button', 'mmu-chip' + (it.on ? ' on' : '') + (it.off ? ' off' : ''), it.texte);
        b.onclick = () => { if (it.off) return; haptic(); it.fn?.(); if (it.fin) close(); else { for (const x of g.children) x.classList.remove('on'); if (!r.multi) b.classList.add('on'); } };
        g.append(b);
      }
      carte.append(g);
    } else if (r.t === 'bouton') {
      const b = h('button', 'mmu-btn', r.texte); b.onclick = () => { haptic(); r.fn?.(); close(); }; carte.append(b);
    } else if (r.t === 'slider') carte.append(glisseur(r));
  }
  if (spec.lien) { const l = h('button', 'mmu-lien', spec.lien.texte + ' →'); l.onclick = () => { close(); goto(spec.lien.vers); }; carte.append(l); }
  voile.append(carte); (document.getElementById('app') || document.body).append(voile);
  // placement : sous le bouton, sinon au-dessus ; borné à 12 px des bords
  const a = anchor.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight, c = carte.getBoundingClientRect();
  let x = Math.min(Math.max(12, a.left + a.width / 2 - c.width / 2), W - c.width - 12);
  let y = a.bottom + 10 + c.height > H - 12 ? a.top - 10 - c.height : a.bottom + 10; y = Math.min(Math.max(12, y), H - c.height - 12);
  carte.style.left = x + 'px'; carte.style.top = y + 'px';
  touche();
  return { close };
}

// Curseur « Glisseur » : un envoi par pas (fn(pct,fin)), valeur finale toujours envoyée, minimum 1 %.
export function glisseur(r) {
  const piste = h('div', 'mmu-sl'), rempl = h('div', 'mmu-slr'), txt = h('div', 'mmu-slt');
  piste.append(rempl, txt);
  let derniere = -1, tPas = 0;
  const aff = (v) => { rempl.style.width = Math.max(8, v) + '%'; txt.textContent = v <= 0 && r.texte0 ? r.texte0 : v + ' %'; };
  aff(r.val || 0);
  const pct = (ev) => { const b = piste.getBoundingClientRect(); return Math.round(Math.min(100, Math.max(r.min ?? 1, ((ev.clientX - b.left) / b.width) * 100))); };
  const pousse = (v, fin) => { aff(v); const t = Date.now(); if ((v !== derniere && t - tPas >= (r.pas || 300)) || fin) { if (!(fin && v === derniere)) r.fn(v, fin); derniere = v; tPas = t; } };
  let drag = false;
  piste.onpointerdown = (ev) => { drag = true; piste.setPointerCapture(ev.pointerId); haptic(); pousse(pct(ev), false); };
  piste.onpointermove = (ev) => { if (drag) pousse(pct(ev), false); };
  piste.onpointerup = (ev) => { if (drag) { drag = false; pousse(pct(ev), true); } };
  piste.onpointercancel = () => { drag = false; };
  return piste;
}

// Curseur VERTICAL réutilisable (v76) : luminosité d'une lampe, volume… Piste arrondie, remplissage depuis le bas, poignée
// blanche toujours visible (même à 0), graduations, valeur en haut, icône en bas. Éteint = poignée en bas + « Éteinte »
// et l'aide « glisser vers le haut ». Envoi pendant le glissement (un par pas, ms) et toujours au lâcher : fn(v, fin).
// { val, fn, dis, pas, min = 1, texte0 = 'Éteinte', icone } ; el.poser(v) met à jour sans rien envoyer.
export function curseurVertical({ val = 0, fn, dis, pas = 260, min = 1, texte0 = 'Éteinte', icone }) {
  const c = h('div', 'mmv' + (dis ? ' dis' : '')), r = h('div', 'mmv-r'), p = h('div', 'mmv-p'), t = h('div', 'mmv-t'), a = h('div', 'mmv-a');
  const gr = h('div', 'mmv-g', ...[1, 2, 3, 4].map(() => h('i', null)));
  c.append(gr, r, p, t, a);
  if (icone) c.append(h('div', 'mmv-ic', icone));
  let der = -1, tp = 0, drag = false;
  const aff = (v) => {
    const x = Math.max(0, Math.min(100, v));
    r.style.height = x + '%'; p.style.bottom = `calc(${x}% - ${x * 0.18}px)`;
    t.textContent = x > 0 ? x + ' %' : texte0; a.textContent = x > 0 ? '' : 'Glisser vers le haut';
    c.classList.toggle('zero', x <= 0);
  };
  aff(val);
  const pct = (ev) => { const b = c.getBoundingClientRect(); return Math.round(Math.min(100, Math.max(min, ((b.bottom - ev.clientY) / b.height) * 100))); };
  const pousse = (v, fin) => { aff(v); const n = Date.now(); if ((v !== der && n - tp >= pas) || fin) { if (!(fin && v === der)) fn(v, fin); der = v; tp = n; } };
  c.onpointerdown = (ev) => { if (dis) return; drag = true; c.setPointerCapture(ev.pointerId); haptic(); c.classList.add('drag'); pousse(pct(ev), false); };
  c.onpointermove = (ev) => { if (drag) pousse(pct(ev), false); };
  c.onpointerup = (ev) => { if (drag) { drag = false; c.classList.remove('drag'); pousse(pct(ev), true); } };
  c.onpointercancel = () => { drag = false; c.classList.remove('drag'); };
  c.enGlisse = () => drag;
  c.poser = (v) => { if (!drag) aff(v); };
  return c;
}

// Volet de détail plein écran (pages sans entrée dans la barre : transports, planning…). Fermer = bouton Retour.
export function mmVolet(titre, contenu) {
  document.querySelectorAll('.mmu-volet').forEach((n) => n.remove());
  const v = h('div', 'mmu-volet'), bk = h('button', 'mmu-retour', '‹ Retour');
  bk.onclick = () => { haptic(); v.remove(); };
  v.append(h('div', 'mmu-vtete', bk, h('div', 'mmu-vtitre', titre)), h('div', 'mmu-vcorps', contenu));
  (document.getElementById('app') || document.body).append(v);
  return { close: () => v.remove(), corps: v.lastChild };
}

export { mmCmd, mmGet };
