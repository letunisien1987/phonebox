// Ma Maison : ACCUEIL classique (Ecrans.home, appli 5.18.3), lu sur /mm/etat. Mêmes données, mêmes libellés,
// mêmes commandes au pont que l'appli : lumiere, scene, lecture|pause, volume (cible groupe, ∓3).
import { h, haptic } from '../main.js';
import { W } from '../registry.js';
import { every } from './helpers.js';
import { mmEtat, mmCmd } from './mm-audio.js';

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
      let lp = null, long = false;
      t.onpointerdown = () => { long = false; lp = setTimeout(() => { long = true; haptic(); window.dispatchEvent(new CustomEvent('mm-lampe', { detail: id })); }, 400); };
      const fin = () => clearTimeout(lp);
      t.onpointerup = fin; t.onpointerleave = fin; t.onpointercancel = fin;
      t.onclick = () => {
        if (long) { long = false; return; }
        const l = ((e || {}).lumieres || {})[id] || {};
        if (l.dispo === false) { t.classList.add('mh-sec'); setTimeout(() => t.classList.remove('mh-sec'), 300); return; }
        haptic();
        const on = !(id in optim ? optim[id].v : l.on);
        optim[id] = { v: on, t: Date.now() };
        mmCmd({ action: 'lumiere', id, on }); draw();
      };
      return { id, t, s };
    });
    const lum = h('div', 'mh-carte mh-lum', h('div', 'mh-lumtete', h('div', null, lumTitre, nlum), regl), h('div', 'mh-tuiles', ...tuiles.map((x) => x.t)));

    // scènes
    const scBtn = SCENES.map(([id, nom]) => {
      const b = h('button', 'mh-sc', nom);
      b.onclick = () => { haptic(); scOpt = { id, t: Date.now() }; mmCmd({ action: 'scene', nom: id }); draw(); };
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
    bPlay.onclick = () => { haptic(); const j = !joue(); optim.joue = { v: j, t: Date.now() }; mmCmd({ action: j ? 'lecture' : 'pause' }); draw(); };
    const lect = h('div', 'mh-carte mh-lect', h('div', 'mh-lbl', 'Média'), station, pstate, spk, h('div', 'mh-ctl', bVm, bPlay, bVp, vol));
    lect.addEventListener('click', (ev) => { if (!ev.target.closest('button')) goto('mm-media'); });

    // cartes d'info
    const carte = (cls, dest) => { const b = h('button', 'mh-carte mh-info ' + cls), t = h('div', 'mh-lbl'), v = h('div', 'mh-big2'), s = h('div', 'mh-sub'); b.append(t, v, s); if (dest) b.onclick = () => { haptic(); goto(dest); }; return { b, t, v, s }; };
    const ag = carte('mh-ag', 'mm-maison'), co = carte('mh-co', 'mm-colis'), de = carte('mh-de', 'mm-dechets'), tr = carte('mh-tr', 'mm-maison'), pl = carte('mh-pl', 'mm-maison');
    ag.t.textContent = 'Agenda'; co.t.textContent = 'Colis'; de.t.textContent = 'Déchets'; tr.t.textContent = 'Départs vers Bienne'; pl.t.textContent = 'Planning de Baylassan';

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
      const noms = [];
      const aJ = a.etat === 'playing' && a.dispo !== false, pJ = p.etat === 'playing' && p.dispo !== false;
      if (aJ || !pJ) noms.push('Ahmed'); if (pJ || (a.groupe || []).length > 1) noms.push('Abderrazak');
      if (par.etat === 'playing') noms.push('Chambre parentale'); if (bay.etat === 'playing') noms.push('Baylassan');
      spk.textContent = j || noms.length ? noms.join(' + ') : 'Aucune enceinte';
      if (!j && !aJ && !pJ) spk.textContent = 'Aucune enceinte';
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
      tr.v.textContent = bus.slice(0, 3).map((x) => x.reel || x.prevu).join('  ') || '—';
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
