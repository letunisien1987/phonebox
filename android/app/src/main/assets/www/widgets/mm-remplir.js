// Ma Maison mm83 (t_85af35fd) : ZONE REMPLIE PAR PRIORITÉ — une page n'est jamais vide ni trop chargée.
// Brique générique, réglable dans l'éditeur (même liste que la Smart Stack : glisser, flèches, cocher, réglages) :
// on y range une liste ORDONNÉE de widgets (en premier = plus important). Chaque widget garde sa propre condition
// d'affichage (« Quand l'afficher » : toujours / si actif / plage horaire) et reçoit deux réglages de place :
//   _lignes  : hauteur souhaitée en lignes (1 ligne = « Hauteur d'une ligne » de la zone, px v75)
//   _largeur : pleine / demi / tiers (des widgets étroits qui se suivent partagent une rangée)
// Le moteur prend dans l'ordre les widgets visibles, les range en rangées tant qu'il reste de la place (ce qui ne
// rentre pas n'est pas affiché, un plus petit placé plus loin peut encore entrer), puis répartit la place restante
// entre les rangées montrées : la zone est toujours pleine, sans trou. Il se recalcule dès qu'un widget se cache ou
// réapparaît (ctx.reflow) et quand la zone change de taille. Fonctionne avec n'importe quel widget du catalogue.
import { h } from '../main.js';
import { W } from '../registry.js';
import { parseWidgets } from './stack.js';

const LARG = { pleine: 1, demi: 1 / 2, tiers: 1 / 3, deuxtiers: 2 / 3 };
const z0 = (box) => { const pg = box.closest('.page'); return Math.max(0.3, ((pg && pg.clientWidth) || 928) / 928); };

W.mmremplir = {
  bare: true, needs: [],
  create(box, ctx) {
    const o = ctx.o || {};
    const zone = h('div', 'mmr');
    box.append(zone);
    const enfants = [];
    const besoins = new Set();
    let prevu = 0, detruit = false;
    const relayout = () => { if (!prevu && !detruit) prevu = requestAnimationFrame(() => { prevu = 0; ranger(); }); };
    parseWidgets(o.widgets, 20).forEach((item, i) => {
      const def = W[item.type];
      if (!def || item.type === 'mmremplir') return;
      const sub = h('div', `w w-${item.type}${def.bare ? ' bare' : ' card'} mmr-e`);
      if (globalThis.PhoneBoxAppearance) PhoneBoxAppearance.widget(sub, ctx.appearance);
      sub.style.display = 'none'; // rien n'apparaît avant le premier rangement
      zone.append(sub);
      const io = item.options || {};
      const subW = { ...ctx.w, id: `${ctx.w.id}:${item.id || 'card-' + i}`, type: item.type, options: io };
      let inst = {};
      try { inst = def.create(sub, { page: ctx.page, w: subW, o: io, box: sub, appearance: ctx.appearance, at: ctx.at, reflow: relayout }) || {}; }
      catch (err) { console.warn('mmremplir: ' + item.type, err); sub.replaceChildren(h('div', 'empty', item.type + ': ' + err.message)); }
      const needs = inst.needs || def.needs || [];
      for (const n of needs) besoins.add(n);
      enfants.push({ sub, inst, needs, always: inst.always ?? def.always,
        lignes: Math.max(0.5, Math.min(12, parseFloat(io._lignes) || 1)), larg: LARG[io._largeur] || 1 });
    });

    // rangement : rangées dans l'ordre de priorité, jusqu'à ce que la zone soit pleine
    function ranger() {
      const z = z0(box), H = box.clientHeight, Wd = box.clientWidth;
      if (!H || !Wd) return;
      const ligne = Math.max(20, parseFloat(o.ligne) || 76) * z, ecart = Math.max(0, parseFloat(o.ecart ?? 10)) * z;
      const vis = enfants.filter((e) => !e.sub.hidden); // le widget décide lui-même s'il est visible (sa condition)
      const rangees = []; let haut = 0;
      const hauteurDe = (r) => Math.max(...r.map((e) => e.l)) * ligne;
      for (const e of vis) {
        // priorité d'abord : un widget plus haut qu'une ligne qui ne rentre pas entier est d'abord réduit à une ligne
        // (il se dessine en plus petit) avant de céder sa place au suivant
        for (const l of e.lignes > 1 ? [e.lignes, 1] : [e.lignes]) {
          e.l = l;
          const der = rangees[rangees.length - 1];
          // même rangée : widgets étroits qui se suivent, tant que la largeur le permet
          if (der && e.larg < 1 && der.every((x) => x.larg < 1) && der.reduce((s, x) => s + x.larg, 0) + e.larg <= 1.001) {
            const avant = hauteurDe(der), apres = hauteurDe([...der, e]);
            if (haut - avant + apres <= H + 0.5) { der.push(e); haut += apres - avant; break; }
          }
          const besoin = (rangees.length ? ecart : 0) + l * ligne;
          if (haut + besoin <= H + 0.5) { rangees.push([e]); haut += besoin; break; }
        }
      }
      // place restante : partagée entre les rangées (proportionnelle à leur hauteur) -> jamais de trou en bas
      const nb = rangees.length, net = H - ecart * Math.max(0, nb - 1);
      const base = rangees.map(hauteurDe), somme = base.reduce((s, x) => s + x, 0) || 1;
      const montres = new Set();
      let y = 0;
      rangees.forEach((r, i) => {
        const hr = i === nb - 1 ? H - y : Math.round((base[i] / somme) * net);
        const tot = r.reduce((s, x) => s + x.larg, 0);
        let x = 0;
        r.forEach((e, j) => {
          const wr = j === r.length - 1 ? Wd - x : Math.round(((Wd - ecart * (r.length - 1)) * e.larg) / tot);
          Object.assign(e.sub.style, { display: '', left: x + 'px', top: y + 'px', width: wr + 'px', height: hr + 'px' });
          montres.add(e); x += wr + ecart;
        });
        y += hr + ecart;
      });
      for (const e of enfants) if (!montres.has(e) && !e.sub.hidden) e.sub.style.display = 'none';
      zone.dataset.montres = String(montres.size);
      zone.dataset.caches = String(vis.length - montres.size);
    }
    const ro = new ResizeObserver(relayout); ro.observe(box);
    relayout();
    return {
      needs: [...besoins],
      always: enfants.some((e) => e.always),
      update(kind, background) {
        if (detruit) return;
        for (const e of enfants) if ((!background || e.always) && e.needs.includes(kind)) {
          try { e.inst.update?.(kind); } catch (err) { console.warn(err); }
        }
      },
      destroy() {
        detruit = true; ro.disconnect(); if (prevu) cancelAnimationFrame(prevu);
        for (const e of enfants) { try { e.inst.destroy?.(); } catch (_) {} }
      },
    };
  },
};
