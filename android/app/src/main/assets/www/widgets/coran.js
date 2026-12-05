// Ma Maison : Coran comme une bibliothèque de musique. Les récitants sont les albums, les sourates sont les titres.
// Toucher une sourate = lecture à partir de celle-ci (puis la suite, comme un album). La lecture, la file, les enceintes
// et le suivi restent dans le pont Ma Maison (coran_pont.py) : ce widget ne fait que choisir et commander.
import { h } from '../main.js';
import { mmEtat, mmCmd, ico, hautParleurs, pochette, recitPhoto, choisirHp } from './mm-audio.js';
import { W } from '../registry.js';
import { every } from './helpers.js';

const NOMS = ["الفاتحة", "البقرة", "آل عمران", "النساء", "المائدة", "الأنعام", "الأعراف", "الأنفال", "التوبة", "يونس", "هود", "يوسف", "الرعد", "إبراهيم", "الحجر", "النحل", "الإسراء", "الكهف", "مريم", "طه", "الأنبياء", "الحج", "المؤمنون", "النور", "الفرقان", "الشعراء", "النمل", "القصص", "العنكبوت", "الروم", "لقمان", "السجدة", "الأحزاب", "سبأ", "فاطر", "يس", "الصافات", "ص", "الزمر", "غافر", "فصلت", "الشورى", "الزخرف", "الدّخان", "الجاثية", "الأحقاف", "محمد", "الفتح", "الحجرات", "ق", "الذاريات", "الطور", "النجم", "القمر", "الرحمن", "الواقعة", "الحديد", "المجادلة", "الحشر", "الممتحنة", "الصف", "الجمعة", "المنافقون", "التغابن", "الطلاق", "التحريم", "الملك", "القلم", "الحاقة", "المعارج", "نوح", "الجن", "المزمل", "المدثر", "القيامة", "الإنسان", "المرسلات", "النبأ", "النازعات", "عبس", "التكوير", "الإنفطار", "المطففين", "الإنشقاق", "البروج", "الطارق", "الأعلى", "الغاشية", "الفجر", "البلد", "الشمس", "الليل", "الضحى", "الشرح", "التين", "العلق", "القدر", "البينة", "الزلزلة", "العاديات", "القارعة", "التكاثر", "العصر", "الهمزة", "الفيل", "قريش", "الماعون", "الكوثر", "الكافرون", "النصر", "المسد", "الإخلاص", "الفلق", "الناس"];
W.coran = {
  bare: true, needs: ['tick'],
  create(box) {
    let c = null, album = null, ouvreId = sessionStorage.getItem('mm-album'); sessionStorage.removeItem('mm-album');   // album = récitant ouvert (null : la bibliothèque)
    const corps = h('div', 'qr-corps'), hp = h('div', 'qr-hp'), barre = h('div', 'qr-barre');
    box.classList.add('qr'); box.append(corps, hp, barre);
    let e = {};
    const hpa = hautParleurs(hp, () => e, (coches) => {
      if (c?.actif && !c.pause && c.en_cours) mmCmd({ action: 'coran', cmd: 'jouer', recitateur: c.recitateur, enceintes: coches, sourates: (c.file || []).slice(c.index || 0) });
    });
    const dessineHp = () => hpa.dessine();
    const joue = async (rec, n) => { const ch = await choisirHp(e, n === 1 && false ? '' : (NOMS[n - 1] || ''), hpa.coches()); if (!ch) return; hpa.prend(ch); mmCmd({ action: 'coran', cmd: 'jouer', recitateur: rec, enceintes: ch, sourates: Array.from({ length: 115 - n }, (_, i) => n + i) }); if (c) { c.actif = true; c.pause = false; c.recitateur = rec; c.en_cours = { n, nom_ar: NOMS[n - 1] }; } dessine(); };
    const dessine = () => {
      const recs = c?.recitateurs || [];
      const enCours = c?.actif ? c.en_cours : null;
      corps.replaceChildren();
      if (!album) {
        corps.append(h('div', 'qr-titre', 'Récitants'));
        const g = h('div', 'qr-albums');
        for (const r of recs) {
          const a = h('button', 'qr-album' + (c?.recitateur === r.id ? ' choisi' : ''),
            pochette(r.id, r.ar, 'qr-pochette'), h('div', 'qr-sous', c?.actif && c.recitateur === r.id && enCours ? 'En lecture · ' + enCours.nom_ar : r.id));
          a.onclick = () => { album = r; dessine(); };
          g.append(a);
        }
        corps.append(g);
      } else {
        const ret = h('button', 'qr-ret', ico('retour'), 'Récitants'); ret.onclick = () => { album = null; dessine(); };
        const tout = h('button', 'qr-tout', 'Tout le Coran'); tout.onclick = () => joue(album.id, 1);
        corps.append(h('div', 'qr-tete', ret, pochette(album.id, '', 'qr-mini'), h('div', 'qr-nom qr-ar', album.ar), tout));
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
        (enCours ? pochette(c.recitateur, '', 'qr-mini') : ''), h('div', 'qr-info', h('div', 'qr-cour' + (enCours ? ' qr-ar' : ''), enCours ? enCours.nom_ar : 'Rien en lecture'), h('div', 'qr-rec qr-ar', enCours ? recAr : '')),
        btn('prec', () => mmCmd({ action: 'coran', cmd: 'precedente' })),
        c?.actif && !c.pause
          ? btn('pause', () => { mmCmd({ action: 'coran', cmd: 'pause' }); c.pause = true; dessine(); }, 'grand')
          : btn('play', () => { if (c?.pause) { mmCmd({ action: 'coran', cmd: 'reprendre' }); c.pause = false; c.actif = true; dessine(); } else if (album) joue(album.id, 1); }, 'grand'),
        btn('suiv', () => mmCmd({ action: 'coran', cmd: 'suivante' })),
        btn('stop', () => { mmCmd({ action: 'coran', cmd: 'stop' }); if (c) c.actif = false; dessine(); }),
      );
    };
    let sig = '';
    const tick = every(3000, async () => {
      try { e = await mmEtat(); c = e.coran || null; } catch { return false; }
      if (ouvreId && c?.recitateurs) { album = c.recitateurs.find((r) => r.id === ouvreId) || null; ouvreId = null; sig = ''; }
      const s = JSON.stringify([c?.actif, c?.pause, c?.recitateur, c?.en_cours?.n, (c?.recitateurs || []).length]);
      if (s !== sig) { sig = s; dessine(); }
      dessineHp();
    }, 10000);
    dessine();
    return { update: () => { const o = sessionStorage.getItem('mm-album'); if (o) { sessionStorage.removeItem('mm-album'); ouvreId = o; } tick(); } };
  },
};
