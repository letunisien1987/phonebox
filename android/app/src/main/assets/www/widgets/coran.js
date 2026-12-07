// Ma Maison : Coran comme une bibliothèque de musique. Les récitants sont les albums, les sourates sont les titres.
// Toucher une sourate = lecture à partir de celle-ci (puis la suite, comme un album). La lecture, la file, les enceintes
// et le suivi restent dans le pont Ma Maison (coran_pont.py) : ce widget ne fait que choisir et commander.
import { h } from '../main.js';
import { mmEtat, mmCmd, ico, hautParleurs, pochette, recitPhoto, choisirHp } from './mm-audio.js';
import { W } from '../registry.js';
import { minuteurChips, surQui, infoEnc } from './mm-enceintes.js';
import { every } from './helpers.js';

const NOMS = ["الفاتحة", "البقرة", "آل عمران", "النساء", "المائدة", "الأنعام", "الأعراف", "الأنفال", "التوبة", "يونس", "هود", "يوسف", "الرعد", "إبراهيم", "الحجر", "النحل", "الإسراء", "الكهف", "مريم", "طه", "الأنبياء", "الحج", "المؤمنون", "النور", "الفرقان", "الشعراء", "النمل", "القصص", "العنكبوت", "الروم", "لقمان", "السجدة", "الأحزاب", "سبأ", "فاطر", "يس", "الصافات", "ص", "الزمر", "غافر", "فصلت", "الشورى", "الزخرف", "الدّخان", "الجاثية", "الأحقاف", "محمد", "الفتح", "الحجرات", "ق", "الذاريات", "الطور", "النجم", "القمر", "الرحمن", "الواقعة", "الحديد", "المجادلة", "الحشر", "الممتحنة", "الصف", "الجمعة", "المنافقون", "التغابن", "الطلاق", "التحريم", "الملك", "القلم", "الحاقة", "المعارج", "نوح", "الجن", "المزمل", "المدثر", "القيامة", "الإنسان", "المرسلات", "النبأ", "النازعات", "عبس", "التكوير", "الإنفطار", "المطففين", "الإنشقاق", "البروج", "الطارق", "الأعلى", "الغاشية", "الفجر", "البلد", "الشمس", "الليل", "الضحى", "الشرح", "التين", "العلق", "القدر", "البينة", "الزلزلة", "العاديات", "القارعة", "التكاثر", "العصر", "الهمزة", "الفيل", "قريش", "الماعون", "الكوثر", "الكافرون", "النصر", "المسد", "الإخلاص", "الفلق", "الناس"];
W.coran = {
  bare: true, needs: ['tick'],
  create(box) {
    let c = null, album = null, ouvreId = sessionStorage.getItem('mm-album'); sessionStorage.removeItem('mm-album');   // album = récitant ouvert (null : la bibliothèque)
    const corps = h('div', 'qr-corps'), hp = h('div', 'qr-hp'), barre = h('div', 'qr-barre');
    let e = {};
    const minu = minuteurChips(() => e, () => tick());
    const sur = h('div', 'qr-sur'), live = h('button', 'md-chip qr-live', 'Quran Live'); live.onclick = () => quranLive();
    const haut = h('div', 'qr-haut', sur, live, minu.el);
    box.classList.add('qr'); box.append(haut, corps, hp, barre);
    const hpa = hautParleurs(hp, () => e, (coches) => {
      if (c?.actif && !c.pause && c.en_cours) mmCmd({ action: 'coran', cmd: 'jouer', recitateur: c.recitateur, enceintes: coches, sourates: (c.file || []).slice(c.index || 0) });
    });
    const dessineHp = () => hpa.dessine();
    // Mémoire par récitant (comme les applis de Coran) : sa file et la sourate où on s'est arrêté.
    const MEMO = 'mm-coran-memo';
    const memo = () => { try { return JSON.parse(localStorage.getItem(MEMO)) || {}; } catch { return {}; } };
    const retiens = () => {
      if (!c?.actif || !c.en_cours || !c.recitateur) return;
      const m = memo(), file = c.file || [], index = Math.max(0, file.indexOf(c.en_cours.n));
      const v = { n: c.en_cours.n, file, index, alea: file.length > 1 && file.some((x, k) => k && x !== file[k - 1] + 1) };
      if (JSON.stringify(m[c.recitateur]) === JSON.stringify(v)) return;
      m[c.recitateur] = v; m._dernier = c.recitateur; localStorage.setItem(MEMO, JSON.stringify(m));
    };
    const lance = async (rec, file, index = 0, tout = false) => {
      const ch = await choisirHp(e, NOMS[file[index] - 1] || '', hpa.coches()); if (!ch) return;
      hpa.prend(ch);
      mmCmd({ action: 'coran', cmd: 'jouer', recitateur: rec, enceintes: ch, sourates: file, index, ...(tout ? { tout: true } : {}) });
      if (c) { c.actif = true; c.pause = false; c.recitateur = rec; c.file = file; c.index = index; c.en_cours = { n: file[index], nom_ar: NOMS[file[index] - 1] }; }
      sig = ''; dessine(); setTimeout(tick, 1500);
    };
    const joue = (rec, n) => lance(rec, Array.from({ length: 115 - n }, (_, i) => n + i));
    const toutLeCoran = (rec) => lance(rec, Array.from({ length: 114 }, (_, i) => i + 1), 0, true);
    const raccourci = (rec, n) => lance(rec, [n]);
    const choisisRec = (r) => { album = r; if (c?.recitateur !== r.id) mmCmd({ action: 'reglage', cle: 'recitateur', valeur: r.id }); if (c) c.recitateur = r.id; dessine(); };
    const quranLive = () => {
      const live = ['ahmed', 'papa'].some((id) => infoEnc(e, id).etat === 'playing' && /quran live/i.test(infoEnc(e, id).station || ''));
      if (live) mmCmd({ action: 'pause' }); else mmCmd({ action: 'station', nom: 'Quran Live' });
      setTimeout(tick, 1500);
    };
    const continuer = (rec) => { const m = memo()[rec]; if (m?.file?.length) lance(rec, m.file, Math.min(m.index, m.file.length - 1)); else joue(rec, 1); };
    const aleatoire = (rec) => { const l = Array.from({ length: 114 }, (_, i) => i + 1); for (let i = l.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [l[i], l[k]] = [l[k], l[i]]; } lance(rec, l); };
    const dessine = () => {
      const recs = c?.recitateurs || [];
      const enCours = c?.actif ? c.en_cours : null;
      corps.replaceChildren();
      if (!album) {
        corps.append(h('div', 'qr-titre', 'Récitants'));
        const g = h('div', 'qr-albums');
        for (const r of recs) {
          const a = h('button', 'qr-album' + (c?.recitateur === r.id ? ' choisi' : ''),
            pochette(r.id, r.ar, 'qr-pochette'), h('div', 'qr-sous', c?.actif && c.recitateur === r.id && enCours ? 'En lecture' : memo()[r.id] ? 'Reprendre' : r.id), memo()[r.id] && !(c?.actif && c.recitateur === r.id) ? h('div', 'qr-sous qr-ar qr-memo', NOMS[memo()[r.id].n - 1] || '') : (c?.actif && c.recitateur === r.id && enCours ? h('div', 'qr-sous qr-ar qr-memo', enCours.nom_ar) : ''));
          a.onclick = () => choisisRec(r);
          g.append(a);
        }
        corps.append(g);
      } else {
        const ret = h('button', 'qr-ret', ico('retour'), 'Récitants'); ret.onclick = () => { album = null; dessine(); };
        const m = memo()[album.id], rec = album.id;
        const bt = (t, f, cls = '') => { const b = h('button', 'qr-tout ' + cls, t); b.onclick = f; return b; };
        const actions = h('div', 'qr-actions',
          m ? bt(h('span', null, 'Continuer · ', h('span', 'qr-ar', NOMS[m.n - 1] || '')), () => continuer(rec)) : '',
          bt('Depuis le début', () => joue(rec, 1), m ? 'gris' : ''),
          bt('Aléatoire', () => aleatoire(rec), 'gris'),
          bt('Tout le Coran', () => toutLeCoran(rec), 'gris'));
        corps.append(h('div', 'qr-tete', ret, pochette(album.id, '', 'qr-mini'), h('div', 'qr-nom qr-ar', album.ar), actions));
        const rac = h('div', 'qr-rac', h('span', 'qr-rac-t', 'Raccourcis'), ...[18, 36, 67, 56, 55].map((n) => { const b = h('button', 'md-chip', h('span', 'qr-ar', NOMS[n - 1])); b.onclick = () => raccourci(rec, n); return b; }));
        corps.append(rac);
        const l = h('div', 'qr-liste');
        NOMS.forEach((nom, i) => {
          const n = i + 1, ici = enCours && c.recitateur === album.id && enCours.n === n;
          const b = h('button', 'qr-s' + (ici ? ' on' : ''), h('span', 'qr-n', String(n)), h('span', 'qr-sn qr-ar', nom));
          b.onclick = () => joue(album.id, n);
          l.append(b);
        });
        corps.append(l);
        if (enCours) setTimeout(() => l.querySelector('.qr-s.on')?.scrollIntoView({ block: 'nearest' }), 0);
      }
      const recAr = (recs.find((r) => r.id === c?.recitateur) || {}).ar || '';
      const btn = (k, f, cls = '') => { const b = h('button', 'qr-b ' + cls, ico(k)); b.onclick = f; return b; };
      barre.replaceChildren(
        (enCours ? pochette(c.recitateur, '', 'qr-mini') : ''), h('div', 'qr-info', h('div', 'qr-cour' + (enCours ? ' qr-ar' : ''), enCours ? enCours.nom_ar : 'Rien en lecture'), h('div', 'qr-rec qr-ar', enCours ? recAr : ''), enCours && c.n ? h('div', 'qr-cpt', 'Sourate ' + ((c.index || 0) + 1) + ' sur ' + (c.file || []).length + ' · ' + enCours.n + '/114') : ''),
        btn('prec', () => mmCmd({ action: 'coran', cmd: 'precedente' })),
        c?.actif && !c.pause
          ? btn('pause', () => { mmCmd({ action: 'coran', cmd: 'pause' }); c.pause = true; dessine(); }, 'grand')
          : btn('play', () => { if (c?.pause) { mmCmd({ action: 'coran', cmd: 'reprendre' }); c.pause = false; c.actif = true; dessine(); } else continuer(album?.id || memo()._dernier || (c?.recitateurs || [])[0]?.id); }, 'grand'),
        btn('suiv', () => mmCmd({ action: 'coran', cmd: 'suivante' })),
        btn('stop', () => { mmCmd({ action: 'coran', cmd: 'stop' }); if (c) c.actif = false; dessine(); }),
      );
    };
    let sig = '';
    const tick = every(3000, async () => {
      try { e = await mmEtat(); c = e.coran || null; } catch { return false; }
      if (ouvreId && c?.recitateurs) { album = c.recitateurs.find((r) => r.id === ouvreId) || null; ouvreId = null; sig = ''; }
      const s = JSON.stringify([c?.actif, c?.pause, c?.recitateur, c?.en_cours?.n, (c?.recitateurs || []).length]);
      retiens();
      if (s !== sig) { sig = s; dessine(); }
      dessineHp(); sur.textContent = surQui(e); minu.dessine();
      live.classList.toggle('on', ['ahmed', 'papa'].some((id) => infoEnc(e, id).etat === 'playing' && /quran live/i.test(infoEnc(e, id).station || '')));
    }, 10000);
    dessine();
    return { update: () => { const o = sessionStorage.getItem('mm-album'); if (o) { sessionStorage.removeItem('mm-album'); ouvreId = o; } tick(); } };
  },
};
