# Personnalisations « Ma Maison » de PhoneBox

Base officielle : **PhoneBox 0.10.13** (`https://github.com/ersinkoc/phonebox`, tag `v0.10.13`).
Version maison : **0.10.13-mm77** (versionCode 77).

## Structure Git

| Élément | Rôle |
|---|---|
| remote `officiel` | `https://github.com/ersinkoc/phonebox` (dépôt de l'auteur, lecture seule) |
| branche `upstream` | l'officiel **tel quel** (jamais de commit à nous dessus) |
| branche `ma-maison` | `upstream` + nos commits ; c'est elle qu'on construit et qu'on installe |
| tag `officiel-X.Y.Z` | la version officielle sur laquelle on s'est basé |
| tag `maison-X.Y.Z-mmNN` | notre version livrée (NN = versionCode installé sur la murale) |

Procédure de mise à jour : `murale-spec/MISE-A-JOUR-PHONEBOX.md` (dossier de Victoria).

## Règle

Nos ajouts vivent dans des fichiers **à nous**. On retouche le moins possible les fichiers officiels,
et **chaque** retouche est listée ci-dessous (fichier, raison, comment la refaire si une fusion la perd).
Vérifier que la liste est complète :

```
git diff --name-status officiel-0.10.13 ma-maison
```

## Fichiers à nous (pas de conflit possible à la fusion)

| Fichier | Contenu |
|---|---|
| `agent/PhoneBox.Agent/widgets-maison.json` | catalogue des widgets Ma Maison pour l'éditeur (catégorie « Ma Maison ») |
| `android/app/src/main/assets/www/mamaison.css` | tous les styles Ma Maison |
| `android/app/src/main/assets/www/fonts/Manrope.ttf` | police Ma Maison |
| `android/app/src/main/assets/www/mm-recit/*.jpg` | photos des récitateurs (page Coran) |
| `android/app/src/main/assets/www/widgets/mm-*.js` | widgets et composants Ma Maison (cartes v76, accueil, barre, fenêtre lampe, ui, icônes, audio, lumières, prières, TV, enceintes) |
| `android/app/src/main/assets/www/widgets/appel.js`, `coran.js`, `media.js` | pages Appeler, Coran, Médias. Appeler (v77) : type de widget `mmappel`, contacts réglables dans l'éditeur (option `contacts`, une ligne « Nom \| sip:compte@serveur \| photo »), valeurs par défaut Papa/Maman sur sip.linphone.org |
| `android/app/src/main/java/net/oxog/phonebox/deskpanel/Kiosque.kt` | **kiosque complet (propriétaire de l'appareil)**, brique générique : récepteur `KiosqueAdmin` (device admin, `support-transfer-ownership`), liste d'applis autorisées, HOME persistant, `startLockTask` |
| `android/app/src/main/java/net/oxog/phonebox/deskpanel/KiosqueAppels.kt` | kiosque complet : l'écran d'appel entrant d'une appli autorisée (notification « call » avec écran plein) passe devant le panneau |
| `android/app/src/main/res/xml/mm_kiosque_admin.xml` | règles du device admin (force-lock, transfert de propriétaire accepté) |
| `docs/PERSONNALISATIONS.md` | ce fichier |

## Retouches de fichiers officiels (14 fichiers)

### Agent (CT 140 : éditeur visuel et enregistrement de la config)

| Fichier officiel | Raison | Comment la refaire |
|---|---|---|
| `agent/PhoneBox.Agent/Catalog.cs` | ajouter nos widgets au catalogue sans toucher `widgets.json` | `WidgetsJson = Merge(Read("widgets.json"), TryRead("widgets-maison.json"))` + fonctions `Merge` (insère nos widgets en tête) et `TryRead` |
| `agent/PhoneBox.Agent/PhoneBox.Agent.csproj` | embarquer `widgets-maison.json` | `<EmbeddedResource Include="widgets-maison.json" LogicalName="widgets-maison.json" />` à côté de `widgets.json` |
| `agent/PhoneBox.Agent/Config.cs` | garder la grille fine et l'option « remonter » à l'enregistrement | `PageConfig.Grain` (2 à 8) et `PageConfig.Reflow` (`"remonter"`) ; bornes x/y/w/h multipliées par le grain  ; `ToPublic()` les transmet aussi à la tablette (test `MaMaisonPublicConfigTests`) |
| `agent/PhoneBox.Agent/Program.cs` | aperçu de l'éditeur avec les vraies données de la maison | `app.MapGet("/mm/etat", …)` en **lecture seule** vers le pont (`MM_PONT`, défaut `http://192.168.1.3:8100`), jamais `/mm/cmd` |
| `agent/PhoneBox.Agent/settings.html` | grille fine dans l'éditeur ; bon nombre de lignes pour la murale | `grainOf`, `editGrain`, `gridCols/gridRows × grain`, `widgetDef` mis à l'échelle, `addWidget` × grain ; réglages de page « Précision de la grille » et « Quand un widget se cache » ; lignes des écrans `tablet`/`wide` prises dans `grid.js` (`designGrid(..., { tabletRows: true })`, murale = 12×14) |

### Appli Android (murale)

| Fichier officiel | Raison | Comment la refaire |
|---|---|---|
| `android/app/build.gradle.kts` | numéro de version Ma Maison | `versionCode` = dernier installé + 1 (ne **jamais** redescendre, la murale refuse) ; `versionName = "X.Y.Z-mmNN"` |
| `android/app/src/main/java/net/oxog/phonebox/deskpanel/MainActivity.kt` | relais vers le pont pve ; réveil de Ma Maison ; appel vidéo | 1) dans `shouldInterceptRequest` : `/mm/etat`, `/mm/annee`, `/mm/cmd`, `/mm/v2`, `/mm/stations`, `/mm/apercu`, `/mm/jaquette`, `/mm/logos/*`, `/mm/yt/historique`, `/mm/yt/recherche` → `mmProxy(url)` (pont `192.168.1.3:8100` ; `cmd`/`v2` = POST du paramètre `j`) ; 2) `mmReveil(event)` en tête de `dispatchTouchEvent` (broadcast `ch.elghoudi.mamaison.VISAGE_SIMULE`, au plus toutes les 15 s) ; 3) `@JavascriptInterface mmAppel(key, adresse)` : accepte seulement une adresse `sip:`/`sips:` complète (regex `sipAdresse`), ouvre Linphone (`setPackage org.linphone`) ; aucune liste de comptes ni serveur dans le code (v77) |
| `android/app/src/main/assets/www/index.html` | charger nos styles | `<link rel="stylesheet" href="mamaison.css">` après `style.css` |
| `android/app/src/main/assets/www/main.js` | brancher nos widgets ; grille fine ; « remonter » ; navigation | imports `./widgets/coran.js, media.js, mm-accueil.js, mm-cartes.js, mm-lumieres.js, mm-prieres.js, mm-tv.js, mm-nav.js, appel.js` ; `'mmAppel'` dans la liste des fonctions du pont Android ; `export const pageGrain` + `pageLayout` (cols/rows × grain, `fine`) ; classes `mm-toile` / `mm-cartes` sur la section ; `reflowPage` : `page.reflow === 'remonter'` (+ option de widget `grandir`) ; écoute `mm-goto` ; événement `mm-page` au changement de page |
| `android/app/src/main/assets/www/style.css` | classe `.grid.fine` | quelques règles en fin de fichier (gap 0, marge par widget) |
| `android/app/src/main/assets/www/grid.js` | murale 1280×800 densité 1,5 = 533 px de haut | `TABLET_MIN_PX = 500` ; lignes tablette × 1,65 (murale = 14 lignes) |
| `android/app/src/main/assets/www/widgets/basic.js` | anciennes pages « mm:… » (Titre détourné) ; lien `goto` | widget texte : `needs: ['tick']`, `create(box, ctx)` ; si `o.text` = `mm:coran`, `mm:media`, `mm:accueil`, `mm:lumieres`, `mm:prieres`, `mm:tv`, `mm:appel` → widget Ma Maison correspondant ; option `goto` → événement `mm-goto` |
| `android/app/src/main/assets/www/widgets/pc.js` | états HA en français ; ancienne fiche lampe (appui long) | table `FR` dans la mise en forme d'état ; bloc `MM_LAMPE` / `mmFiche` |
| `android/app/src/main/assets/www/widgets/prayer-times.js` | horaires Mawaqit d'un an (adhan + iqama) venus du pont, gardés hors ligne | import `PANEL_HEADERS` ; bloc `MM_AN`, `mmCharger`, `mmCle`, `mmIqama`, `mmJour` (localStorage `mm-annee2`, `/mm/annee` après 3 h) |

### Kiosque complet (v78-v79, carte t_b6c98b17)

| Fichier officiel | Raison | Comment la refaire |
|---|---|---|
| `android/app/src/main/AndroidManifest.xml` | déclarer la brique | récepteur `.KiosqueAdmin` (`BIND_DEVICE_ADMIN`, meta `mm_kiosque_admin`, actions `DEVICE_ADMIN_ENABLED` + `TRANSFER_OWNERSHIP_COMPLETE`) ; service `.KiosqueAppels` (`BIND_NOTIFICATION_LISTENER_SERVICE`, `enabled=false`) |
| `android/app/src/main/java/.../MainActivity.kt` | brancher l'option d'affichage existante | dans `setPinned` : `if (Kiosque.applique(this, on)) return` ; dans `setHomeScreen` : ne rien lever si le kiosque tient l'accueil ; au démarrage : `if (Kiosque.voulu && proprietaire) applique(true)` ; `@JavascriptInterface mmKiosqueApps(key, apps)` (liste reçue avant `setPinned`, `main.js`). Non propriétaire → épinglage officiel inchangé |
| `agent/PhoneBox.Agent/Config.cs` | liste réglable | `DisplayConfig.KioskApps` (défaut `org.linphone, com.android.settings`), normalisée à l'enregistrement (noms de paquet valides, 20 max) |
| `agent/PhoneBox.Agent/settings.html` | réglage dans l'éditeur | champ « Kiosque complet : applis autorisées (Ma Maison) » (`display.kioskApps`) à côté de « Pin the panel » |
| `android/app/src/main/assets/www/main.js` | transmettre la liste | `'mmKiosqueApps'` dans la liste du pont Android ; appel avant `setPinned` |

**Comportement** : réglage d'affichage **Pin the panel** (`display.pin`).
- PhoneBox **pas** propriétaire : épinglage officiel (rien ne change).
- PhoneBox **propriétaire** (`dpm list-owners` → `net.oxog.phonebox.deskpanel/.KiosqueAdmin`) : pin = on →
  `setLockTaskPackages(PhoneBox + display.kioskApps)`, `setLockTaskFeatures(HOME | NOTIFICATIONS | GLOBAL_ACTIONS)` (Accueil ramène au panneau ; pas de Récents), barre d'état et écran de verrouillage désactivés,
  `addPersistentPreferredActivity(HOME → PhoneBox)`, `startLockTask`, écoute des appels (`KiosqueAppels`) ;
  pin = off → `clearPackagePersistentPreferredActivities`, `stopLockTask`, liste vidée. Rien d'autre à coder par tablette.
- Une appli autorisée (Linphone) peut s'ouvrir depuis le panneau ; Accueil ramène au panneau.
- Appel entrant : Android 10+ bloque l'écran d'appel lancé en arrière-plan (`Abort background activity starts`)
  et l'appli décroche alors sans caméra. `KiosqueAppels` relance l'écran plein de la notification depuis PhoneBox.
  Une fois par tablette : `cmd notification allow_listener net.oxog.phonebox.deskpanel/net.oxog.phonebox.deskpanel.KiosqueAppels`.

**Devenir propriétaire sans remise à zéro** : seul le propriétaire actuel peut appeler
`DevicePolicyManager.transferOwnership(son admin, ComponentName(PhoneBox, KiosqueAdmin), null)`.
Sur la murale : petite Ma Maison jetable 5.18.4-transfert (versionCode 116, même signature, sources
`pve:/opt/victoria/maison/sources-appli/v5.18.4-transfert`), lancée par
`am start -n ch.elghoudi.mamaison/.MainActivity --es transfert phonebox` ; elle efface aussi ses préférences HOME.
Sur une tablette neuve (sans comptes) : `dpm set-device-owner net.oxog.phonebox.deskpanel/.KiosqueAdmin`.

**Retour arrière** : régler `display.pin = false` (kiosque levé, HOME libre) ; `pm enable ch.elghoudi.mamaison`.
Rendre la propriété à Ma Maison est **impossible sans remise à zéro** (Ma Maison n'accepte pas de transfert ;
`dpm set-device-owner` refuse une tablette avec comptes). PhoneBox reste donc propriétaire.

## Banc de test

`/opt/data/cache/scratch/bench` : `pont.py` (faux pont, port 8198), agent du fork (`--port 8799`, `MM_PONT`),
`dev.py` (éditeur + panneau depuis le fork, port 8797), `banc.py` (aperçu `?preview=1&mm-rendu=1` = vrai rendu,
sans aucune commande). Copie dans le workspace de la carte t_afa2329c, dossier `captures/`.

## Retour arrière (une commande, sur pve)

- Sauvegarde de la config des pages (avant toute mise à jour) : `sh /root/pb-sauve-config.sh`
- Agent officiel + config sauvegardée : `sh /root/pb-retour-agent.sh`
- APK précédent (reconstruit avec un versionCode plus haut) : `sh /root/pb-retour-apk.sh`

## mm83 — Zone remplie par priorité (t_85af35fd, 07.12.2026)
- Nouveau widget `mmremplir` (`www/widgets/mm-remplir.js`) : liste ordonnée de widgets (éditeur Smart Stack réutilisé, 20 max) ; chaque enfant garde sa condition « Quand l'afficher » et reçoit « Place dans la zone » (hauteur en lignes, largeur pleine/2/3/demi/tiers). Le moteur range dans l'ordre, réduit à 1 ligne avant d'abandonner, cache ce qui ne rentre pas, étire le reste : jamais de vide, jamais de surcharge.
- `mmprevision` (prévision par heure, `meteo.heures` du pont) ; sources bandeau `lampes` (affichage seul) et `enroute`.
- `window.mmSimuler(etat)` (mm-audio.js) : banc de test, fusion locale sur l'état du pont, `_heure` force la plage horaire ; `null` = réel.
- Agent : `StackWidgets.cs` (mmremplir = conteneur comme stack), `settings.html` (max et `childOptions` par option, nom de ligne avec la source).

## mm84 — Texte jamais coupé, compte des lampes, carte prière pleine (t_cb482436, 07.12.2026)
- `mm-cartes.js` `widget()` : règle de la brique `ajuster()` après chaque dessin : si un élément (overflow caché / ellipse / lignes limitées) ne montre pas tout son texte (scrollWidth > clientWidth ou scrollHeight > clientHeight), essais dans l'ordre : 2 lignes, 3 lignes, contenu raccourci (`court: true` dans la source du bandeau → `c.court`), police réduite. Plus de « … » visible. `window.mmCoupes()` = mesure des textes coupés de la page affichée (ellipse comprise), utilisée par les tests.
- Bandeau `lampes` : compte calculé avec les mêmes tuiles que les noms (« Couloir (2) », « 3 allumées »).
- Bandeau `enroute` : nom + statut ; si ça ne rentre pas en 2-3 lignes, nom seul.
- `mmpriere` grande : ligne « Iqama » en grand (prochaine prière) ; tableau des 5 prières ancré en bas de la carte (aucun vide).
- Fichiers : `www/widgets/mm-cartes.js`, `www/mamaison.css` (fin de fichier), version 0.10.13-mm84.
