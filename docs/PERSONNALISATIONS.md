# Personnalisations « Ma Maison » dans les fichiers officiels de PhoneBox

Règle : nos ajouts vivent dans des fichiers à nous (`www/widgets/mm-*.js`, `www/mamaison.css`,
`agent/PhoneBox.Agent/widgets-maison.json`). Ce tableau liste **chaque** retouche d'un fichier officiel,
pour la refaire après une nouvelle version officielle si la fusion la perd.

| Fichier officiel | Raison | Comment la refaire |
|---|---|---|
| `agent/PhoneBox.Agent/Catalog.cs` | ajouter nos widgets au catalogue de l'éditeur sans toucher `widgets.json` | `WidgetsJson = Merge(Read("widgets.json"), TryRead("widgets-maison.json"))` + fonctions `Merge` (insère nos widgets en tête) et `TryRead` |
| `agent/PhoneBox.Agent/PhoneBox.Agent.csproj` | embarquer `widgets-maison.json` | une ligne `EmbeddedResource` à côté de `widgets.json` |
| `agent/PhoneBox.Agent/Config.cs` | garder la grille fine et l'option « remonter » à l'enregistrement | `PageConfig.Grain` (2 à 8) et `PageConfig.Reflow` ; bornes x/y/w/h multipliées par le grain |
| `agent/PhoneBox.Agent/Program.cs` | aperçu de l'éditeur avec les vraies données de la maison | `GET /mm/etat` en lecture seule vers le pont (`MM_PONT`), jamais `/mm/cmd` |
| `agent/PhoneBox.Agent/settings.html` | grille fine dans l'éditeur | `grainOf`, `editGrain`, `gridCols/gridRows × grain`, `widgetDef` mis à l'échelle, `addWidget` × grain ; réglages de page « Précision de la grille » et « Quand un widget se cache » |
| `android/app/src/main/assets/www/main.js` | grille fine et « remonter » pour toutes les pages | `pageGrain` (2 à 8), `pageLayout`, `reflowPage` (option `grandir`), import de `widgets/mm-cartes.js` |
| `android/app/src/main/assets/www/style.css` | classe `.grid.fine` | quelques règles en fin de fichier |
| `android/app/build.gradle` | numéro de version Ma Maison | `versionCode` 76 (ne jamais redescendre) |

Banc de test : `/opt/data/cache/scratch/bench` (copie dans le workspace de la carte t_afa2329c, dossier `captures/`) :
`pont.py` (faux pont, port 8198), agent du fork (port 8799), `dev.py` (éditeur + panneau depuis le fork, port 8797),
`banc.py` (aperçu `?preview=1&mm-rendu=1` = vrai rendu, sans aucune commande).
