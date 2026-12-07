// Ma Maison : page « Appeler ». Une grande carte par contact ; un toucher lance l'appel Linphone vers l'adresse SIP
// complète du contact. Les contacts se règlent dans l'éditeur (option « contacts », une ligne par contact :
// « Nom | sip:adresse@serveur | photo »). La photo est facultative (adresse d'image ou chemin dans l'appli).
import { h, bridge, haptic } from '../main.js';
import { W } from '../registry.js';

export const CONTACTS_PAR_DEFAUT = [
  'Papa | sip:elghoudiahmed@sip.linphone.org',
  'Maman | sip:elghoudiibtissem@sip.linphone.org',
];

/** « Nom | sip:adresse | photo » -> {nom, adresse, photo} ; une ligne sans adresse sip:/sips: complète est ignorée. */
export function lireContacts(lignes) {
  const liste = Array.isArray(lignes) && lignes.length ? lignes : CONTACTS_PAR_DEFAUT;
  const out = [];
  for (const l of liste) {
    const [nom, adresse, photo] = String(l).split('|').map((s) => s.trim());
    if (nom && /^sips?:[^\s@]+@[^\s@]+$/i.test(adresse || '')) out.push({ nom, adresse, photo: photo || '' });
  }
  return out;
}

W.mmappel = {
  bare: true, needs: [],
  create(box, ctx) {
    const page = h('div', 'ap-page');
    const msg = h('div', 'ap-msg');
    const gens = lireContacts(ctx && ctx.o && ctx.o.contacts);
    if (!gens.length) msg.textContent = 'Aucun contact valide (réglages du widget : Nom | sip:adresse@serveur)';
    for (const { nom, adresse, photo } of gens) {
      const carte = h('button', 'ap-carte');
      const rond = h('div', 'ap-photo');
      rond.textContent = nom[0];
      if (photo) {
        const img = new Image();
        img.onload = () => { rond.textContent = ''; rond.style.backgroundImage = `url("${photo.replace(/"/g, '%22')}")`; };
        img.src = photo;
      }
      const t = h('div', 'ap-nom'); t.textContent = nom;
      const s = h('div', 'ap-sous'); s.textContent = 'Appeler en vidéo';
      carte.append(rond, t, s);
      carte.onclick = () => {
        haptic();
        carte.classList.add('on'); setTimeout(() => carte.classList.remove('on'), 1500);
        const ok = bridge && bridge.mmAppel ? bridge.mmAppel(adresse) : false;
        msg.textContent = ok ? `Appel de ${nom}…` : 'Appel impossible sur cet écran';
      };
      page.append(carte);
    }
    box.append(page, msg);
    return {};
  },
};
