// Ma Maison : page « Appeler ». Deux grandes photos ; un toucher lance l'appel vidéo Linphone
// vers le compte de la famille (serveur appel.elghoudi.net). Photos : mm-appel/<compte>.jpg, sinon l'initiale.
import { h, bridge, haptic } from '../main.js';
import { W } from '../registry.js';

const GENS = [['ahmed', 'Papa'], ['ibtissem', 'Maman']];

W.mmappel = {
  bare: true,
  create(box) {
    const page = h('div', 'ap-page');
    const msg = h('div', 'ap-msg');
    for (const [compte, nom] of GENS) {
      const carte = h('button', 'ap-carte');
      const rond = h('div', 'ap-photo');
      const img = new Image();
      img.onload = () => { rond.textContent = ''; rond.style.backgroundImage = `url(mm-appel/${compte}.jpg)`; };
      img.src = `mm-appel/${compte}.jpg`;
      rond.textContent = nom[0];
      const t = h('div', 'ap-nom'); t.textContent = nom;
      const s = h('div', 'ap-sous'); s.textContent = 'Appeler en vidéo';
      carte.append(rond, t, s);
      carte.onclick = () => {
        haptic();
        carte.classList.add('on'); setTimeout(() => carte.classList.remove('on'), 1500);
        const ok = bridge && bridge.mmAppel ? bridge.mmAppel(compte) : false;
        msg.textContent = ok ? `Appel de ${nom}…` : 'Appel impossible sur cet écran';
      };
      page.append(carte);
    }
    box.append(page, msg);
    return {};
  },
};
