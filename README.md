# mindmap_portable

Une carte mentale locale, en français, utilisable hors ligne dans un navigateur.

## Utilisation

Ouvrir `MindMap_Portable.html` dans un navigateur. Aucune installation ni connexion
à Internet n’est nécessaire.

- Cliquer sur le fond de la carte pour afficher ses propriétés et modifier le
  **titre de la carte**. Ce champ apparaît dans le panneau de propriétés
  lorsqu’aucune étiquette ni liaison n’est sélectionnée.
  Le titre est enregistré automatiquement et sert de nom aux exports JSON et PNG.
  **Entrée** termine la saisie ; un titre vide reprend **Ma carte mentale**.
  **Ctrl+Z / Ctrl+Y** permettent d’annuler ou de rétablir le changement.
- Utiliser la **loupe**, près d’**Exploration** dans la barre principale, ou
  **Ctrl+F** pour retrouver le texte d’une étiquette, un titre d’événement ou
  le nom d’une liaison, même dans une branche repliée.
  Un nouvel appui sur **Ctrl+F** ferme la recherche et retire le surlignage.
  La recherche ignore la casse et les accents. Choisir un résultat centre la
  carte dessus et quitte le mode Exploration ; ses branches parentes sont
  dépliées, avec possibilité d’annuler cette ouverture par **Ctrl+Z**.
  **Entrée** ouvre le résultat suivant ; **Maj+Entrée** le précédent.
  **F3 / Maj+F3** continuent le parcours même après fermeture du panneau.
  Le type de contenu et le résultat apparaissent sur la même ligne. Les termes
  trouvés sont surlignés dans les résultats et directement sur la carte
  (textes, titres d’événements et liaisons), sans modifier leur mise en forme
  enregistrée. Le surlignage reste visible après l’ouverture d’un résultat.
  Effacer la saisie, fermer avec **×** ou appuyer sur **Échap** retire le
  surlignage ; **Échap** ferme aussi le panneau de recherche.
  Les résultats sont affichés par lots de 50 ;
  **Afficher plus de résultats** permet de poursuivre la liste.
- Les commandes **Nouvelle carte**, **Ouvrir**, **Enregistrer** et **PNG** sont
  représentées par des icônes dans la barre principale. Survoler une icône
  affiche son infobulle.
- Régler le zoom de la carte avec le groupe **− / pourcentage / +** de la barre
  principale. La chronologie utilise le même contrôle compact. Les pourcentages
  affichent au maximum deux décimales, sans arrondir la position réelle de la vue.
  Le pourcentage peut être saisi directement : **Entrée** ou quitter le champ
  applique la valeur et **Échap** annule la saisie. Dans la chronologie,
  **100 %** affiche toute la frise ; **0** fait de même quand la frise a le focus,
  hors saisie du pourcentage.
- Créer des étiquettes, les relier et les déplacer librement. Les liens contournent
  les étiquettes pour rendre leurs connexions plus lisibles.
- Ajouter une date et une heure à une étiquette, ou cocher **Période** pour préciser
  une fin. Les périodes apparaissent sous la frise chronologique.
  La case **Périodes**, près du titre de la chronologie, affiche ou masque
  toutes les périodes en gardant le choix des événements visibles. Elle indique
  une sélection partielle si seules certaines périodes sont affichées.
  L’**icône de filtre**, à côté de **Périodes**, ouvre le choix des événements et
  périodes visibles. Elle permet de **Tout sélectionner / Tout désélectionner** ;
  le compteur d’éléments affichés est sur la même ligne que ces commandes. Ces choix masquent
  seulement les éléments dans la chronologie : les étiquettes et leurs dates
  restent dans la carte. La frise réorganise l’espace autour des éléments visibles.
  Les périodes sont masquées par défaut ; les choix d’affichage sont conservés
  dans la sauvegarde et l’export JSON de chaque carte. **Ctrl+Z / Ctrl+Y** permettent
  d’annuler ou de rétablir un changement d’affichage. **Échap** ferme le menu.
  Dans les propriétés d’une étiquette, le bouton **Afficher**, à côté de
  **Période**, active ou désactive sa présence sur la frise sans perdre le titre,
  la date de début ni la date de fin. Il reste synchronisé avec le menu de filtre.
  La commande **Effacer les dates** retire réellement l’horodatage.
  Toutes les périodes restent accessibles : lorsqu’elles sont nombreuses,
  faire défiler leur zone verticalement avec la molette. **Ctrl + molette** ou
  les boutons **+ / −** permettent de zoomer ; les événements restent visibles
  en haut de la frise pendant le défilement.
  Les repères sont espacés régulièrement dans l’ordre des dates pour éviter les
  superpositions, y compris à date identique. Les distances sur la frise ne sont
  pas proportionnelles aux durées ; les périodes restent alignées sur leurs dates.
- Double-cliquer dans une étiquette et sélectionner du texte pour afficher la
  barre de mise en forme. Le bouton **Aa** propose des tailles et les commandes
  **+ / −** ; dans la colonne de propriétés, ces réglages concernent tout le texte.
- Redimensionner une étiquette avec sa poignée ou utiliser **Ajuster au contenu**.
- Activer **Exploration** pour parcourir les connexions d’une étiquette. Cliquer
  sur le fond pour revenir à la carte entière.
- Utiliser **Réorganiser**, à droite d’Exploration, pour placer les étiquettes
  les plus connectées au centre de chaque groupe et les extrémités autour.
  L’ordre des branches tient compte de tous les liens pour réduire les
  croisements et les tracés superposés. Les zones très connectées disposent
  de davantage d’espace ; les étiquettes gardent leurs dimensions et ne se
  chevauchent pas. Certains croisements peuvent subsister sur les cartes denses.
  **Ctrl+Z** annule la réorganisation ; **Ctrl+Y** la rétablit.
  Le calcul s’exécute séparément de l’interface, avec une progression par groupe.
  **Annuler** ou **Échap** l’interrompt sans déplacer les étiquettes. Un calcul
  dépassant 15 secondes est interrompu ; si la carte change pendant le calcul,
  son résultat est abandonné pour préserver les modifications.
- Les boutons de repli des branches fonctionnent avec **Entrée** et **Espace**.
- Le panneau **Raccourcis** regroupe les commandes de toute l’application dans
  des sections repliables : carte, sélection et déplacements, recherche,
  chronologie, texte et saisie, menus et navigation.
- Cliquer directement sur une liaison dans la carte pour afficher ses propriétés,
  modifier son nom ou utiliser **Supprimer cette liaison**.
- La couleur d’une période suit immédiatement celle de son étiquette.
  Pendant un glissement ou un redimensionnement, les liens sont mis à jour au
  rythme des images d’animation en réutilisant leurs éléments graphiques.

## Mes cartes

Le bouton **Mes cartes**, dans la barre principale, ouvre un menu compact avec
les titres des cartes. Choisir un titre ouvre la carte correspondante. L’icône
**Gérer les cartes** de ce menu ouvre la bibliothèque complète, qui affiche le
titre et la date de modification de chaque carte. Chaque carte conserve sa
propre sauvegarde automatique.

- **Nouvelle carte** crée une carte vide et conserve les précédentes dans la
  bibliothèque.
- Ouvrir une carte de la liste permet de reprendre son travail.
- Dans la bibliothèque complète, **Renommer** ouvre la carte et sélectionne son
  titre dans le panneau de propriétés. Modifier ce champ renomme la carte dans
  la bibliothèque.
- **Dupliquer** crée une copie indépendante de la carte, avec ses étiquettes,
  liaisons, images, événements et mise en forme.

La bibliothèque reste dans le navigateur utilisé. Exporter les cartes en JSON
permet de les conserver ailleurs ou de les transférer vers un autre navigateur.
Avant de créer, d’importer ou de changer de carte, l’application enregistre la
carte courante. Si cet enregistrement échoue, elle conserve le travail affiché
et explique le problème. Si une nouvelle carte importée dépasse la capacité de
stockage, elle reste affichée et exportable, et les précédentes restent sauvegardées.
La fenêtre de gestion des cartes se ferme avec **Échap** ; les raccourcis de
modification de la carte y sont suspendus.
Le menu compact se parcourt avec les flèches ; **Échap** le ferme et rend le
focus au bouton **Mes cartes**.

## Sauvegarde et partage

La carte est sauvegardée automatiquement dans le navigateur utilisé. Le bouton
**Enregistrer** ou **Ctrl+S** exporte un fichier `.mindmap.json` pour conserver
une copie ou la transférer. **Ouvrir** importe ce fichier comme une nouvelle
carte dans la bibliothèque, avec ses images, ses périodes et sa mise en forme ;
la carte précédente reste disponible. Le bouton **PNG** exporte une image de
la carte.

L’import vérifie le format, la version, les identifiants et les liaisons avant
de créer la nouvelle carte. Un refus explique la cause et conserve la carte actuelle.
Les anciens fichiers sans numéro de version restent acceptés si leur graphe
est valide. Au-delà de **32 Mo**, **2 000 étiquettes** ou **10 000 liaisons**,
l’application demande confirmation avant d’ouvrir la carte. Ce sont des seuils
d’avertissement, pas des plafonds : les grandes cartes exportées restent
réimportables, sans troncature. Une seule confirmation est demandée par import ;
pour un fichier de plus de 32 Mo, elle précède sa lecture. Annuler conserve la
carte courante et son historique. La validation du format reste obligatoire.
Les très grandes cartes peuvent ralentir le navigateur ou dépasser la capacité
de sauvegarde locale ; conserver le fichier JSON exporté reste nécessaire.
Les emojis, accents combinés et séquences de caractères composés sont conservés
ensemble lors du dessin du PNG. L’ajout d’une image reste lié à l’étiquette
choisie au lancement, même si la sélection change pendant sa lecture.
Les images JPEG restent en JPEG ; les autres images sont conservées en PNG
après redimensionnement, pour préserver la transparence et les contours des
schémas. La dimension maximale reste de 1 400 pixels. Le PNG peut occuper plus
de place ; si le stockage local est plein, le bandeau propose d’exporter la carte.

Le HTML contient l’application ; les fichiers JSON contiennent les cartes.
La carte sauvegardée par une version précédente est reprise automatiquement dans
**Mes cartes**, sans réécriture au démarrage. La création, l’import ou la duplication
d’une autre carte enregistre la liste des cartes tout en conservant l’ancienne.
En l’absence de sauvegarde, l’application démarre avec une carte vide.

Les textes longs et leur mise en forme sont conservés intégralement au
rechargement et lors des échanges JSON. **Nouvelle carte** conserve l’ancienne
carte dans **Mes cartes**. Sa création ne s’annule pas avec **Ctrl+Z** : pour
revenir à la précédente, ouvrir celle-ci depuis la bibliothèque.

L’annulation et le rétablissement restaurent aussi le titre de la carte et les
réglages de la frise. L’historique est limité à la carte active pendant la session
en cours et repart à zéro à chaque changement de carte, y compris après un import,
une création ou une duplication. Il conserve jusqu’à 80 étapes et partage les
données d’image inchangées entre ces étapes, sans les resérialiser à chaque action.

Un seul onglet ou une seule fenêtre peut écrire dans la bibliothèque locale à la
fois, même lorsque des cartes différentes sont ouvertes. Les autres
restent utilisables et permettent d’exporter leur travail ; pour y activer la
sauvegarde, fermer l’onglet qui la détient puis recharger. Une modification
externe de la sauvegarde suspend aussi l’écriture pour éviter d’écraser une
autre version. Un onglet inchangé n’écrit rien à sa fermeture.

Si une sauvegarde locale est illisible, elle reste intacte et peut être
téléchargée depuis le bandeau de récupération. **Enregistrer cette carte à la
place** demande confirmation et conserve d’abord l’original dans une copie
distincte, téléchargeable également après un rechargement. Si cette copie ne
peut pas être créée, le remplacement est refusé. Les copies ne sont pas
supprimées automatiquement.
Si une carte est endommagée ou manquante, les autres cartes saines restent
accessibles dans **Mes cartes**. Toute modification de la carte temporaire doit
d’abord être exportée. Une bibliothèque illisible reste intacte et ses écritures
sont suspendues.

Le stockage du navigateur reste lié à son profil et au fichier HTML utilisé ;
le JSON exporté constitue la copie transférable à conserver. Si le stockage ou
la protection entre onglets (Web Locks) est indisponible, un bandeau indique
que l’export est nécessaire. Une fermeture avec des changements ni sauvegardés
ni exportés demande confirmation lorsque le navigateur le permet.

## Tests de non-régression

Avec une version récente de Node.js, exécuter
`node --test tests/p1-regressions.test.cjs tests/p2-regressions.test.cjs tests/p3-regressions.test.cjs tests/import-roundtrip.test.cjs tests/title-search.test.cjs tests/library.test.cjs tests/compact-controls.test.cjs tests/timeline-filters.test.cjs`.
Ces tests couvrent les sauvegardes, les imports, les connexions, les images,
le texte du PNG, la réorganisation, l’historique, le rendu des liaisons et
l’aller-retour export/import au-delà des seuils d’avertissement, le titre éditable
et la recherche (correspondances, pagination, branches repliées et raccourcis),
ainsi que la bibliothèque **Mes cartes**, son menu compact, la saisie du zoom
et les propriétés de la carte, avec un stockage isolé en mémoire.
Ils ne lisent ni ne modifient les cartes du navigateur.

## Backlog

- **Dupliquer une branche entière** : copier ses étiquettes, les liens internes
  à la branche et leur mise en forme pour réutiliser une structure dans une carte.
  Cette fonctionnalité reste à réaliser ; **Dupliquer** dans **Mes cartes**
  concerne actuellement une carte complète.
