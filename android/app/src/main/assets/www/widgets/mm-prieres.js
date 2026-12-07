// Ma Maison : page PRIÈRES (Ecrans/Pages 5.18.3 : prayer, semaine, reglages, adhan), lue sur /mm/etat.
// Sous-vues internes comme Ma Maison : prières · semaine · réglages adhan · aperçu/alerte adhan.
// Mêmes `action` que l'appli : auto {id,on}, adhan_volume {priere,pct 5-60}, adhan_stop, adhan_moins, scene {nom:'soiree'}, tout_eteindre.
// RIEN ici ne lance un adhan : « Aperçu adhan » est un affichage (comme Ma Maison), jamais une commande de lecture.
import { h, haptic } from '../main.js';
import { W } from '../registry.js';
import { every, whileShown } from './helpers.js';
import { mmEtat, mmCmd } from './mm-audio.js';
import { appuiLong, mmMenu, p2 } from './mm-ui.js';

const PRI = [['fajr', 'Fajr'], ['dhuhr', 'Dhuhr'], ['asr', 'Asr'], ['maghrib', 'Maghrib'], ['isha', 'Isha']];
const SIX = [['fajr', 'Fajr'], ['shuruq', 'Shourouq'], ['dhuhr', 'Dhuhr'], ['asr', 'Asr'], ['maghrib', 'Maghrib'], ['isha', 'Isha']];
const NOMP = Object.fromEntries(SIX.map(([k, n]) => [k, n]));
const JOURS_C = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const VOLS = [15, 20, 25, 30, 40];
const IC = {
  cloche: 'M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6v-5c0-3.1-1.6-5.6-4.5-6.3V4a1.5 1.5 0 0 0-3 0v.7C7.6 5.4 6 7.9 6 11v5l-2 2v1h16v-1z',
};
const svgIc = (d, barre) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24');
  s.innerHTML = `<path d="${d}"/>` + (barre ? '<path d="M4 4 20 20" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/>' : '');
  return s;
};
// durée comme Ecrans.duree : « H h MM » ou « N min »
export const dureeP = (ms) => { const m = Math.max(1, Math.round(ms / 60000)); return m >= 60 ? Math.floor(m / 60) + ' h ' + p2(m % 60) : m + ' min'; };
const mmss = (s) => Math.floor(s / 60) + ':' + p2(Math.floor(s % 60));
const hhmm = (v) => (v && /^\d{1,2}:\d{2}$/.test(v) ? v : '—');
// heure locale « HH:MM » du jour `d` (YYYY-MM-DD) -> ms
const msDe = (d, hm) => { if (!d || !/^\d{1,2}:\d{2}$/.test(hm || '')) return NaN; const [y, m, j] = d.split('-').map(Number), [H, M] = hm.split(':').map(Number); return new Date(y, m - 1, j, H, M, 0).getTime(); };
const ymd = (ms) => { const x = new Date(ms); return x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate()); };

// fraction écoulée entre la prière précédente et la prochaine (Pages.java:449-459), bornée 0..1
export function fractionAnneau(e, now) {
  const P = (e || {}).prieres; if (!P || !P.prochaine) return 0;
  const s0 = (P.semaine || [])[0]; const nxt = P.prochaine.ts; if (!s0 || !nxt) return 0;
  let prev = -Infinity;
  const veille = (P.semaine && P.semaine[0] && P.semaine[0].t.isha) ? msDe(s0.d, s0.t.isha) - 86400000 : NaN;
  if (!isNaN(veille) && veille <= now) prev = veille;
  for (const [k] of PRI) { const t = msDe(s0.d, s0.t[k]); if (!isNaN(t) && t <= now && t > prev) prev = t; }
  if (!isFinite(prev) || nxt <= prev) return 0;
  return Math.min(1, Math.max(0, (now - prev) / (nxt - prev)));
}

W.mmpri = {
  bare: true, needs: ['tick'],
  create(box) {
    let e = null, vu = 0, vue = { t: 'prieres' }, optim = {}, msgT = null, ferme = 0, vueT = 0, sel = null, autoOuvert = 0;
    const page = h('div', 'ml-page mp-page'); box.append(page);
    const now = () => Date.now();
    const opt = (k, v) => (optim[k] && now() - optim[k].t < 4000 ? optim[k].v : v);
    const P0 = () => (e || {}).prieres || {};
    const CFG = (p) => ((e || {}).adhan_cfg || {})[p] || null;
    const msg = (t) => { let m = page.querySelector('.ml-msg'); if (!m) { m = h('div', 'ml-msg'); page.append(m); } m.textContent = t; clearTimeout(msgT); msgT = setTimeout(() => m.remove(), 2200); };
    const aller = (v) => { vue = v; vueT = now(); page.replaceChildren(); vu = 0; draw(); };
    const retour = (t, fn) => { const b = h('button', 'mmu-retour', t); b.onclick = () => { haptic(); fn(); }; return b; };
    const auto = (p) => opt('auto.' + p, !!(P0().auto || {})[p]);
    const setAuto = (p, on) => { haptic(); optim['auto.' + p] = { v: on, t: now() }; mmCmd({ action: 'auto', id: p, on }); msg('Adhan ' + NOMP[p] + (on ? ' activé' : ' coupé')); draw(); };
    const setVol = (p, pct) => { pct = Math.min(60, Math.max(5, Math.round(pct))); optim['vol.' + p] = { v: pct, t: now() }; mmCmd({ action: 'adhan_volume', priere: p, pct }); msg('Volume ' + NOMP[p] + ' : ' + pct + ' %'); };
    const vol = (p) => { const c = CFG(p); return opt('vol.' + p, c ? c.vol : null); };
    const refPriere = () => { const n = ((P0().prochaine || {}).nom || '').toLowerCase(); return PRI.some(([k]) => k === n) ? n : 'dhuhr'; };

    // menu adhan (appui long sur une cloche) : Menu.java:489-502
    const menuAdhan = (anchor, p) => {
      const on = auto(p), v = vol(p);
      mmMenu(anchor, {
        largeur: 400, titre: 'Adhan de ' + NOMP[p], sous: (on ? 'Activé' : 'Coupé') + (v != null ? ' · volume ' + v + ' %' : ''),
        rows: [
          { t: 'chips', cols: 2, items: [{ texte: 'Activer', on, fn: () => setAuto(p, true), fin: true }, { texte: 'Couper', on: !on, fn: () => setAuto(p, false), fin: true }] },
          { t: 'section', texte: 'Volume de l’adhan' },
          { t: 'chips', cols: 5, items: VOLS.map((n) => ({ texte: n + ' %', on: v === n, fn: () => setVol(p, n), fin: true })) },
          { t: 'bouton', texte: 'Réglages adhan', fn: () => { sel = p; aller({ t: 'reglages' }); } },
        ],
      });
    };

    // ------------------------------------------------------------------ prières
    function anneau(f) {
      const R = 86, C = 2 * Math.PI * R, s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.setAttribute('viewBox', '0 0 200 200'); s.setAttribute('class', 'mp-anneau');
      s.innerHTML = `<circle cx="100" cy="100" r="${R}" fill="none" stroke="#2F2F35" stroke-width="12"/>` +
        (f > 0.002 ? `<circle cx="100" cy="100" r="${R}" fill="none" stroke="#F5B544" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(C * f).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 100 100)"/>` : '');
      return s;
    }
    function vuePrieres() {
      const P = P0(), pr = P.prochaine; const s0 = (P.semaine || [])[0];
      if (!pr) { page.replaceChildren(h('div', 'ml-sous', 'Horaires indisponibles…')); return; }
      const t = now(), reste = pr.ts - t, nom = pr.nom || '';
      const centre = h('div', 'mp-centre', h('div', 'mp-avant', reste > 0 ? dureeP(reste) : '—'), h('div', 'mp-avant2', 'avant ' + nom));
      const ring = h('div', 'mp-ring', anneau(fractionAnneau(e, t)), centre);
      const gauche = h('div', 'mp-gauche', ring,
        h('div', 'mp-nom', nom + (pr.demain ? ' · demain' : '')), h('div', 'mp-heure', hhmm(pr.heure)),
        h('div', 'mp-iq', (pr.demain ? 'Demain' : 'Aujourd’hui') + (pr.iqama ? ' · iqama ' + pr.iqama : '')),
        h('div', 'mp-mosq', P.mosquee || ''));
      const lignes = SIX.map(([k, n]) => {
        const hr = hhmm(((s0 || {}).t || {})[k] || (P.jour || {})[k]), iq = (P.iqama || {})[k];
        const estProch = (nom || '').toLowerCase() === k;
        const r = h('div', 'mp-lig' + (estProch ? ' next' : ''), h('div', 'mp-ln', n), h('div', 'mp-lh', hr), h('div', 'mp-li', iq ? 'iqama ' + iq : ''));
        if (k === 'shuruq') { const c = h('div', 'mp-cl off'); c.append(svgIc(IC.cloche, true)); c.setAttribute('aria-label', 'Chourouq : sans adhan'); r.append(c); } else {
          const on = auto(k), c = h('button', 'mp-cl' + (on ? ' on' : ' off')); c.append(svgIc(IC.cloche, !on));
          c.setAttribute('aria-label', (on ? 'Couper l’adhan de ' : 'Activer l’adhan de ') + n);
          appuiLong(c, () => menuAdhan(c, k), () => setAuto(k, !on));
          r.append(c);
        }
        return r;
      });
      const jum = P.jumua ? h('div', 'mp-jum', 'Joumoua ' + hhmm(P.jumua)) : null;
      const bt = (txt, fn, cls) => { const b = h('button', 'ml-sc' + (cls ? ' ' + cls : ''), txt); b.onclick = () => { haptic(); fn(); }; return b; };
      const boutons = h('div', 'mp-boutons', bt('Semaine', () => aller({ t: 'semaine' })), bt('Réglages adhan', () => { sel = null; aller({ t: 'reglages' }); }), bt('Aperçu adhan', () => aller({ t: 'adhan', apercu: true })),
        bt('Tout éteindre', () => { mmCmd({ action: 'tout_eteindre' }); msg('Tout est éteint'); }, 'ml-eteindre'));
      page.replaceChildren(h('div', 'ml-tete', h('div', 'ml-titre', 'Prières'), h('div', 'ml-sous', P.mosquee || '')),
        h('div', 'mp-corps', gauche, h('div', 'mp-droite', ...lignes, ...(jum ? [jum] : []))), boutons);
    }

    // ------------------------------------------------------------------ semaine
    function vueSemaine() {
      const P = P0(), sem = P.semaine || [];
      const pr = P.prochaine || {}; const jourProch = pr.ts ? ymd(pr.ts) : '', colProch = (pr.nom || '').toLowerCase();
      const tete = h('div', 'mp-sg mp-sh', h('div', 'mp-sj', ''), ...SIX.map(([, n]) => h('div', 'mp-sc', n)));
      const lignes = sem.slice(0, 7).map((d, i) => {
        const lib = d && d.j != null ? (i === 0 ? 'Auj. · ' + JOURS_C[(d.wd + 1) % 7].toLowerCase() + ' ' + d.j : JOURS_C[(d.wd + 1) % 7] + ' ' + d.j) : '—';
        const j = h('div', 'mp-sj', lib); if (d && d.wd === 4) j.append(h('span', 'mp-jm', 'Jumu’a' + (P.jumua ? ' ' + hhmm(P.jumua) : '')));
        return h('div', 'mp-sg' + (i === 0 ? ' auj' : ''), j, ...SIX.map(([k]) => h('div', 'mp-sc' + (d && d.d === jourProch && k === colProch ? ' next' : ''), hhmm(((d || {}).t || {})[k]))));
      });
      page.replaceChildren(h('div', 'ml-ftete', retour('‹ Retour', () => aller({ t: 'prieres' })), h('div', 'ml-ftitre', 'Semaine')),
        h('div', 'ml-carte mp-sem', tete, ...(lignes.length ? lignes : [h('div', 'ml-sous', 'Pas de données…')])));
    }

    // ------------------------------------------------------------------ réglages adhan
    function vueReglages() {
      const P = P0(); if (!sel) sel = refPriere();
      const p = sel, c = CFG(p), v = vol(p);
      const lignes = PRI.map(([k, n]) => {
        const cc = CFG(k), on = auto(k);
        const sous = cc ? 'Adhan ' + (cc.vol != null ? opt('vol.' + k, cc.vol) + ' %' : '—') + (cc.apres ? ' · puis ' + cc.apres : '') : '—';
        const r = h('div', 'mp-rg' + (k === p ? ' sel' : ''), h('div', 'mp-rgt', h('div', 'mp-rgn', 'Adhan ' + n), h('div', 'mp-rgs', sous + (cc && cc.ramadan_off ? ' · coupé pendant le Ramadan' : ''))));
        const sw = h('button', 'ml-sw mp-sw' + (on ? ' on' : '')); sw.append(svgIc(IC.cloche, !on)); sw.setAttribute('aria-label', 'Adhan ' + n);
        sw.onclick = (ev) => { ev.stopPropagation(); setAuto(k, !on); };
        r.append(sw); r.onclick = () => { haptic(); sel = k; draw(true); };
        return r;
      });
      // panneau de droite = prière choisie (défaut : la prochaine)
      const chipsVoix = h('div', 'ml-ligne', h('div', 'ml-ch mp-ro', c && c.voix ? String(c.voix) : 'Voix de la maison (non lue ici)'));
      const enc = h('div', 'ml-ligne', h('div', 'ml-ch mp-ro' + (c && c.ahmed ? ' on' : ''), 'Ahmed'), h('div', 'ml-ch mp-ro' + (c && c.papa ? ' on' : ''), 'Abderrazak'));
      const rg = h('input', 'ml-range'); rg.type = 'range'; rg.min = 5; rg.max = 60; rg.step = 5; rg.value = v != null ? Math.min(60, Math.max(5, v)) : 5;
      const aff = h('div', 'mp-vv', v != null ? v + ' %' : '—');
      const barre = h('div', 'mp-bar', h('div', 'mp-barf'));
      barre.firstChild.style.width = Math.max(0.01, (v || 0)) + '%';
      rg.oninput = () => { aff.textContent = rg.value + ' %'; barre.firstChild.style.width = rg.value + '%'; };
      rg.onchange = () => { haptic(); setVol(p, +rg.value); };
      const droite = h('div', 'ml-carte mp-rd',
        h('div', 'ml-ct', 'Volume · ' + NOMP[p]), aff, barre, rg,
        h('div', 'ml-sec', 'Voix de l’adhan'), chipsVoix,
        h('div', 'ml-sec', 'Sortie'), enc,
        h('div', 'ml-sec', 'Après l’adhan'), h('div', 'ml-ligne', h('div', 'ml-ch mp-ro', c && c.apres ? 'Puis ' + c.apres : 'Rien (musique reprise telle quelle)')),
        h('div', 'mp-fixes', h('div', 'mp-fx', h('span', null, 'Mettre la musique en pause'), h('b', null, 'Oui')), h('div', 'mp-fx', h('span', null, 'Rappel avant l’iqama'), h('b', null, 'Non'))),
        h('div', 'mp-note', 'Volume et interrupteur se règlent ici. Voix, sorties, radio de reprise, pause et rappel dépendent des automatisations de la maison : affichés, non modifiables depuis cette page.'));
      page.replaceChildren(h('div', 'ml-ftete', retour('‹ Retour', () => aller({ t: 'prieres' })), h('div', 'ml-ftitre', 'Réglages adhan')),
        h('div', 'mp-rgcols', h('div', 'mp-rglist', ...lignes), droite));
    }

    // ------------------------------------------------------------------ adhan (aperçu manuel / alerte plein écran)
    function vueAdhan() {
      const P = P0(), ec = P.en_cours, x = ec || P.prochaine;
      if (!x) { page.replaceChildren(h('div', 'ml-ftete', retour('‹ Retour', () => aller({ t: 'prieres' }))), h('div', 'ml-sous', 'Pas d’adhan à afficher…')); return; }
      const k = (x.nom || '').toLowerCase(), c = CFG(k), pr = P.prochaine || {};
      const suite = ec ? (c && c.apres ? 'puis ' + c.apres : 'musique mise en pause') : (pr.demain ? 'demain' : 'dans ' + dureeP(pr.ts - now()));
      const ligne = (x.iqama ? 'Iqama à ' + x.iqama + ' · ' : '') + suite;
      const sonos = (e || {}).sonos || {};
      const enc = !c ? 'Sonos' : (c.ahmed && c.papa ? 'Ahmed + Abderrazak' : c.ahmed ? 'Ahmed' : 'Abderrazak');
      const lig2 = enc + (c && c.vol != null ? ' · ' + c.vol + ' %' : '');
      let pos = null, dur = null;
      if (ec) for (const id of ['ahmed', 'papa']) { const s = sonos[id]; if (s && s.etat === 'playing' && s.duree) { dur = s.duree; const t0 = s.pos_t ? new Date(s.pos_t).getTime() : now(); pos = (s.pos || 0) + Math.max(0, (now() - t0) / 1000); break; } }
      const txtPos = ec ? (dur ? mmss(Math.min(pos, dur)) + ' / ' + mmss(dur) : '—') : '';
      const barre = h('div', 'mp-bar mp-bar6', h('div', 'mp-barf')); barre.firstChild.style.width = (dur ? Math.max(0.01, Math.min(1, pos / dur) * 100) : 0) + '%';
      const bt = (txt, fn, cls) => { const b = h('button', 'ml-sc' + (cls ? ' ' + cls : ''), txt); b.onclick = () => { haptic(); fn(); }; return b; };
      const btns = [];
      if (ec) { btns.push(bt('Arrêter l’adhan', () => { mmCmd({ action: 'adhan_stop' }); msg('Adhan arrêté'); }, 'ml-eteindre'), bt('Moins fort', () => { mmCmd({ action: 'adhan_moins' }); msg('Volume −5 %'); })); }
      btns.push(bt('Scène Soirée', () => { mmCmd({ action: 'scene', nom: 'soiree' }); msg('Soirée lancée'); }));
      btns.push(bt('Fermer', () => { if (ec) { ferme = ec.debut; aller({ t: 'prieres' }); window.dispatchEvent(new CustomEvent('mm-goto', { detail: 'mm-accueil' })); } else aller({ t: 'prieres' }); }, 'ml-lien'));
      page.replaceChildren(h('div', 'mp-adhan', h('div', 'mp-at', ec ? 'Adhan en cours' : 'Prochain adhan' + (vue.apercu ? ' · aperçu' : '')),
        h('div', 'mp-anom', x.nom || ''), h('div', 'mp-aheure', hhmm(x.heure)), h('div', 'mp-aiq', ligne), h('div', 'mp-aenc', lig2),
        ...(ec ? [h('div', 'mp-apos', txtPos), barre] : []), h('div', 'mp-boutons mp-abt', ...btns)));
    }

    // ------------------------------------------------------------------ boucle
    function draw() {
      if (!e) { if (!page.firstChild) page.append(h('div', 'ml-sous', 'Pont injoignable…')); return; }
      if (!e.prieres) { page.replaceChildren(h('div', 'ml-sous', 'Horaires indisponibles…')); return; }
      page.dataset.vue = vue.t;
      if (vue.t === 'prieres') vuePrieres(); else if (vue.t === 'semaine') vueSemaine(); else if (vue.t === 'reglages') vueReglages(); else if (vue.t === 'adhan') vueAdhan();
    }
    const tick = every(2000, async () => {
      try { const n = await mmEtat(); if (!n || !n.prieres) throw 0; e = n; } catch { if (!e) draw(); return false; }
      const ec = (e.prieres || {}).en_cours;
      // alerte automatique (Vue.java:117) : jamais si fermée à la main pour ce `debut` ; fermeture à la fin ou après 480 s
      if (ec && vue.t !== 'adhan' && ec.debut !== ferme) { autoOuvert = now(); window.dispatchEvent(new CustomEvent('mm-goto', { detail: 'mm-prieres' })); aller({ t: 'adhan', apercu: false, auto: true }); return; }
      if (vue.t === 'adhan') {
        if (vue.auto && ((!ec) || now() - autoOuvert > 480000)) { if (ec) ferme = ec.debut; aller({ t: 'prieres' }); window.dispatchEvent(new CustomEvent('mm-goto', { detail: 'mm-accueil' })); return; }
        if (!vue.auto && now() - vueT > 180000) { aller({ t: 'prieres' }); return; }
      }
      if (e.v !== vu || !page.firstChild) { vu = e.v; draw(); }
    }, 5000);
    tick();
    const t1 = whileShown(page, () => { if (e && (vue.t === 'prieres' || vue.t === 'adhan') && !document.querySelector('.mmu-voile')) draw(); }, 5000); // compte à rebours, anneau, position
    return { update: () => tick(), destroy() { t1(); } };
  },
};
