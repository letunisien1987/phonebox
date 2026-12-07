// Ma Maison : page Média façon lecteur classique. À gauche la pochette de ce qui joue et les commandes,
// à droite les sources (Radio, Coran, YouTube), en bas les haut-parleurs (cocher + volume).
// Rien n'est rejoué ici : radios, Coran et YouTube restent ceux du pont Ma Maison.
import { h } from '../main.js';
import { W } from '../registry.js';
import { every } from './helpers.js';
import { mmEtat, mmGet, mmCmd, ico, hautParleurs, ENC_NOM, pochette, recitPhoto, choisirHp } from './mm-audio.js';
import { panneauEnceintes, minuteurChips, volGroupe, surQui } from './mm-enceintes.js';

const yti = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

W.mmmedia = {
  bare: true, needs: ['tick'],
  create(box) {
    let e = null, stations = [], src = localStorage.getItem('mm-src') || sessionStorage.getItem('mm-src') || 'radio', ytListe = null, ytTitre = 'Récents', sig = '', ytRecherche = '', ytErr = false;
    const art = h('div', 'md-art'), fond = h('div', 'md-fond'), titre = h('div', 'md-titre'), sous = h('div', 'md-sous'), cmds = h('div', 'md-cmds');
    const getE = () => e;
    const minu = minuteurChips(getE, () => tick()), vg = volGroupe(getE, () => tick());
    const gauche = h('div', 'md-now', fond, art, h('div', 'md-txt', titre, sous), cmds, vg.el, minu.el);
    const sur = h('div', 'md-sur');
    const onglets = h('div', 'md-tabs'), liste = h('div', 'md-liste');
    const droite = h('div', 'md-src', sur, onglets, liste);
    const hp = h('div', 'qr-hp md-hp'), encBox = h('div', 'md-enc');
    const enc = panneauEnceintes(encBox, getE, () => tick());
    box.classList.add('md'); box.append(gauche, droite, hp);
    const hpa = hautParleurs(hp, () => e, (coches) => {
      const n = maintenant(); if (!n || n.pause) return;
      if (n.type === 'coran') mmCmd({ action: 'coran', cmd: 'jouer', recitateur: e.coran.recitateur, enceintes: coches, sourates: (e.coran.file || []).slice(e.coran.index || 0) });
      else if (n.type === 'yt') mmCmd({ action: 'youtube', cmd: 'deplacer', enceintes: coches });
      else if (n.type === 'radio') mmCmd({ action: 'station', nom: n.station.nom, enceintes: coches });
    });
    const coches = () => hpa.coches() || e?.selection || [];
    const info = (id) => (e?.sonos || {})[id] || (e?.google || {})[id] || {};

    // ce qui joue sur les haut-parleurs cochés
    const maintenant = () => {
      if (!e) return null;
      const c = e.coran || {}, y = e.youtube || {};
      if (c.actif && c.en_cours) return { type: 'coran', pause: !!c.pause, titre: c.en_cours.nom_ar, sous: ((c.recitateurs || []).find((r) => r.id === c.recitateur) || {}).ar || c.recitateur, ar: true, img: recitPhoto(c.recitateur) };
      if (y.actif && y.en_cours) return { type: 'yt', pause: info(coches()[0]).etat !== 'playing', titre: y.en_cours.titre, sous: y.en_cours.chaine || 'YouTube', img: yti(y.en_cours.id) };
      for (const id of coches()) {
        const i = info(id);
        if (i.etat !== 'playing' && i.etat !== 'paused') continue;
        const st = stations.find((s) => s.nom === i.station);
        if (st) return { type: 'radio', pause: i.etat !== 'playing', titre: st.nom, sous: st.nom_ar + (st.ville ? ' · ' + st.ville : ''), img: '/mm' + st.logo, station: st };
        if (i.station || i.titre) return { type: 'autre', pause: i.etat !== 'playing', titre: i.station || i.titre, sous: i.artiste || ENC_NOM[id] };
      }
      return null;
    };

    const bouton = (k, f, cls = '') => { const b = h('button', 'qr-b ' + cls, ico(k)); b.onclick = f; return b; };
    const dessineNow = () => {
      const n = maintenant();
      art.replaceChildren(); art.className = 'md-art' + (n?.img ? '' : ' vide');
      if (n?.img) { const im = h('img'); im.src = n.img; im.onerror = () => im.remove(); art.append(im); fond.style.backgroundImage = `url("${n.img}")`; }
      else { fond.style.backgroundImage = ''; art.append(n?.ar ? h('div', 'md-art-ar qr-ar', n.titre) : ico(n?.type === 'coran' ? 'livre' : 'note')); }
      titre.className = 'md-titre' + (n?.ar ? ' qr-ar' : ''); titre.textContent = n ? n.titre : 'Rien en lecture';
      sous.className = 'md-sous' + (n?.ar ? ' qr-ar' : '');
      sous.textContent = n ? n.sous : 'Choisis une radio, une sourate ou une vidéo';
      const prec = () => n?.type === 'coran' ? mmCmd({ action: 'coran', cmd: 'precedente' }) : n?.type === 'yt' ? mmCmd({ action: 'youtube', cmd: 'precedent' }) : voisine(-1);
      const suiv = () => n?.type === 'coran' ? mmCmd({ action: 'coran', cmd: 'suivante' }) : n?.type === 'yt' ? mmCmd({ action: 'youtube', cmd: 'suivant' }) : voisine(1);
      const pp = () => {
        if (!n) return;
        if (n.type === 'coran') mmCmd({ action: 'coran', cmd: n.pause ? 'reprendre' : 'pause' });
        else mmCmd({ action: n.pause ? 'lecture' : 'pause', enceintes: coches() });
        n.pause = !n.pause; sig = ''; setTimeout(tick, 800);
      };
      const stop = () => {
        if (n?.type === 'coran') mmCmd({ action: 'coran', cmd: 'stop' });
        else if (n?.type === 'yt') mmCmd({ action: 'youtube', cmd: 'stop' });
        else mmCmd({ action: 'pause', enceintes: coches() });
        setTimeout(tick, 800);
      };
      cmds.replaceChildren(bouton('prec', prec), bouton(n && !n.pause ? 'pause' : 'play', pp, 'grand'), bouton('suiv', suiv), bouton('stop', stop));
    };
    const voisine = (d) => {
      const n = maintenant(); if (n?.type !== 'radio') return;
      const i = stations.findIndex((s) => s.nom === n.station.nom);
      const s = stations[(i + d + stations.length) % stations.length];
      mmCmd({ action: 'station', nom: s.nom, enceintes: coches() }); setTimeout(tick, 1500);
    };

    const tuile = (img, t, st, on, f, cls = '') => {
      const im = h('div', 'md-t-img ' + cls);
      if (img) { const x = h('img'); x.loading = 'lazy'; x.src = img; im.append(x); } else if (typeof t === 'object') im.append(t);
      const b = h('button', 'md-t' + (on ? ' on' : ''), im, h('div', 'md-t-n', typeof t === 'object' ? st : t), typeof t === 'object' ? '' : h('div', 'md-t-s', st || ''));
      b.onclick = f; return b;
    };
    const dessineListe = () => {
      onglets.replaceChildren(...[['radio', 'Radio', 'radio'], ['coran', 'Coran', 'livre'], ['yt', 'YouTube', 'yt'], ['enc', 'Enceintes', 'note']].map(([k, nom, ic]) => {
        const b = h('button', 'md-tab' + (src === k ? ' on' : ''), ico(ic), nom);
        b.onclick = () => { src = k; sessionStorage.setItem('mm-src', k); localStorage.setItem('mm-src', k); dessineListe(); if (k === 'yt' && !ytListe) chargeYt(); };
        return b;
      }));
      const n = maintenant();
      liste.className = 'md-liste md-l-' + src;
      sur.textContent = surQui(e);
      if (src === 'enc') { liste.replaceChildren(encBox); enc.dessine(); return; }
      if (src === 'radio') {
        liste.replaceChildren(...stations.map((s) => tuile('/mm' + s.logo, s.nom, s.nom_ar, n?.type === 'radio' && n.station.nom === s.nom,
          async () => { const ch = await choisirHp(e, s.nom, coches()); if (!ch) return; hpa.prend(ch); mmCmd({ action: 'station', nom: s.nom, enceintes: ch }); setTimeout(tick, 1500); })));
      } else if (src === 'coran') {
        const c = e?.coran || {};
        liste.replaceChildren(...(c.recitateurs || []).map((r) => {
          const b = h('button', 'md-t' + (c.actif && c.recitateur === r.id ? ' on' : ''), pochette(r.id, r.ar, 'md-t-img md-pch'), h('div', 'md-t-n', r.id));
          b.onclick = () => { sessionStorage.setItem('mm-album', r.id); window.dispatchEvent(new CustomEvent('mm-goto', { detail: 'mm-quran' })); };
          return b;
        }));
      } else {
        const chips = h('div', 'md-chips', ...['Récents', ...((e?.youtube || {}).raccourcis || [])].map((q) => {
          const b = h('button', 'md-chip' + (ytTitre === q ? ' on' : ''), q); b.onclick = () => chargeYt(q); return b;
        }));
        const champ = h('input', 'md-search'); champ.type = 'search'; champ.placeholder = 'Rechercher sur YouTube'; champ.value = ytRecherche;
        champ.onkeydown = (ev) => { if (ev.key === 'Enter' && champ.value.trim()) { ytRecherche = champ.value.trim(); chargeYt(ytRecherche); } };
        const go = h('button', 'md-chip on', 'Chercher'); go.onclick = () => { if (champ.value.trim()) { ytRecherche = champ.value.trim(); chargeYt(ytRecherche); } };
        const tout = h('button', 'md-chip on', 'Tout lire');
        tout.onclick = async () => { if (!ytListe?.length) return; const ch = await choisirHp(e, ytTitre, coches()); if (!ch) return; hpa.prend(ch); mmCmd({ action: 'youtube', cmd: 'jouer', file: ytListe, index: 0, enceintes: ch, source: { type: ytTitre === 'Récents' ? 'historique' : 'resultats', nom: ytTitre } }); setTimeout(tick, 2500); };
        chips.append(tout);
        const rech = h('div', 'md-rech', champ, go);
        const enCours = (e?.youtube || {}).en_cours?.id;
        liste.replaceChildren(rech, chips, h('div', 'md-note', 'Son seulement (enceintes Sonos / Google)'), ...(ytListe || []).map((v, i) => tuile(yti(v.id), v.titre, v.chaine, enCours === v.id,
          async () => { const ch = await choisirHp(e, v.titre, coches()); if (!ch) return; hpa.prend(ch); mmCmd({ action: 'youtube', cmd: 'jouer', file: ytListe, index: i, enceintes: ch, source: { type: ytTitre === 'Récents' ? 'historique' : 'resultats', nom: ytTitre } }); setTimeout(tick, 2500); }, 'yt')));
        if (!ytListe) liste.append(h('div', 'md-vide', 'Chargement…'));
        else if (!ytListe.length) liste.append(h('div', 'md-vide', ytErr ? 'Le pont ne répond pas' : ytTitre === 'Récents' ? 'Rien encore : cherche une vidéo' : 'Aucun résultat'));
      }
    };
    const chargeYt = async (q = 'Récents') => {
      ytTitre = q; ytListe = null; ytErr = false; dessineListe();
      try { const r = q === 'Récents' ? await mmGet('/yt/historique') : await mmGet('/yt/recherche?q=' + encodeURIComponent(q)); ytListe = (r.items || r.res || []).slice(0, 24); }
      catch { ytListe = []; ytErr = true; }
      if (src === 'yt') dessineListe();
    };

    const tick = every(3000, async () => {
      try { e = await mmEtat(); } catch { return false; }
      if (!stations.length) { try { stations = (await mmGet('/stations')).stations || []; } catch { /* plus tard */ } }
      const n = maintenant();
      const s = JSON.stringify([n?.type, n?.titre, n?.pause, src, (e.coran || {}).recitateurs?.length, stations.length, (e.youtube || {}).en_cours?.id, e.minuteur, (e.selection || []).join(), src === 'enc' ? JSON.stringify([e.sonos, e.google]) : 0]);
      if (s !== sig) { sig = s; dessineNow(); dessineListe(); }
      hpa.dessine(); vg.dessine(); minu.dessine();
    }, 10000);
    dessineNow(); dessineListe();
    return { update: () => tick() };
  },
};
