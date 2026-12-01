# mindmap_portable

Une carte mentale locale, en français, utilisable hors ligne dans un navigateur.

## Utilisation

Ouvrir `MindMap_Portable.html` dans un navigateur. Aucune installation ni connexion
à Internet n’est nécessaire.

- Modifier le **titre de la carte** dans le champ situé sous la barre d’outils.
  Le titre est enregistré automatiquement et sert de nom aux exports JSON et PNG.
  **Entrée** termine la saisie ; un titre vide reprend **Ma carte mentale**.
  **Ctrl+Z / Ctrl+Y** permettent d’annuler ou de rétablir le changement.
- Utiliser **Rechercher** ou **Ctrl+F** pour retrouver le texte d’une étiquette,
  un titre d’événement ou le nom d’une liaison, même dans une branche repliée.
  La recherche ignore la casse et les accents. Choisir un résultat centre la
  carte dessus et quitte le mode Exploration ; ses branches parentes sont
  dépliées, avec possibilité d’annuler cette ouverture par **Ctrl+Z**.
  **Entrée** ouvre le résultat suivant ; **Maj+Entrée** le précédent.
  **F3 / Maj+F3** continuent le parcours même après fermeture du panneau.
  **Échap** ferme la recherche. Les résultats sont affichés par lots de 50 ;
  **Afficher plus de résultats** permet de poursuivre la liste.
- Créer des étiquettes, les relier et les déplacer librement. Les liens contournent
  les étiquettes pour rendre leurs connexions plus lisibles.
- Ajouter une date et une heure à une étiquette, ou cocher **Période** pour préciser
  une fin. Les périodes apparaissent sous la frise chronologique.
  Le bouton **Périodes**, près du titre de la chronologie, affiche ou masque
  toutes les périodes en gardant les événements visibles. Elles sont repliées
  par défaut ; le choix d’affichage est conservé dans la sauvegarde de la carte.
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
  La confirmation **Nouvelle carte** garde le clavier dans la fenêtre : les
  raccourcis de création, suppression et annulation de la carte y sont suspendus.
- La section **Liaisons** des propriétés permet de parcourir les connexions avec
  **Tab**, puis de les choisir avec **Entrée** ou **Espace**. Le nom est alors
  sélectionné pour être modifié ; **Supprimer cette liaison** permet de la retirer.
  **Suppr** sur un bouton de cette liste supprime la liaison qui a le focus.
  La liste affiche les connexions des étiquettes sélectionnées, ou toutes les
  connexions sans sélection d’étiquette, y compris celles des branches repliées.
- La couleur d’une période suit immédiatement celle de son étiquette.
  Pendant un glissement ou un redimensionnement, les liens sont mis à jour au
  rythme des images d’animation en réutilisant leurs éléments graphiques.

## Sauvegarde et partage

La carte est sauvegardée automatiquement dans le navigateur utilisé. Le bouton
**Enregistrer** ou **Ctrl+S** exporte un fichier `.mindmap.json` pour conserver
une copie ou la transférer. **Ouvrir** recharge ce fichier, avec ses images,
ses périodes et sa mise en forme. Le bouton **PNG** exporte une image de la carte.

L’import vérifie le format, la version, les identifiants et les liaisons avant
de remplacer la carte. Un refus explique la cause et conserve la carte actuelle.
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
La version principale conserve la clé de sauvegarde locale des versions
précédentes et démarre avec une carte vide en l’absence de sauvegarde.

Les textes longs et leur mise en forme sont conservés intégralement au
rechargement et lors des échanges JSON. **Nouvelle carte** remplace la carte
affichée et sa sauvegarde locale si elle est active : exporter d’abord pour
conserver l’ancienne carte. Ctrl+Z permet de revenir en arrière uniquement
pendant la session en cours.

L’annulation et le rétablissement restaurent aussi le titre de la carte et les
réglages de la frise, notamment après un import. L’historique conserve jusqu’à
80 étapes et partage les données d’image inchangées entre ces étapes, sans les
resérialiser à chaque action.

Un seul onglet peut écrire dans la sauvegarde locale à la fois. Les autres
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

Le stockage du navigateur reste lié à son profil et au fichier HTML utilisé ;
le JSON exporté constitue la copie transférable à conserver. Si le stockage ou
la protection entre onglets (Web Locks) est indisponible, un bandeau indique
que l’export est nécessaire. Une fermeture avec des changements ni sauvegardés
ni exportés demande confirmation lorsque le navigateur le permet.

## Tests de non-régression

Avec une version récente de Node.js, exécuter
`node --test tests/p1-regressions.test.cjs tests/p2-regressions.test.cjs tests/p3-regressions.test.cjs tests/import-roundtrip.test.cjs tests/title-search.test.cjs`.
Ces tests couvrent les sauvegardes, les imports, les connexions, les images,
le texte du PNG, la réorganisation, l’historique, le rendu des liaisons et
l’aller-retour export/import au-delà des seuils d’avertissement, le titre éditable
et la recherche (correspondances, pagination, branches repliées et raccourcis),
avec un stockage isolé en mémoire.
Ils ne lisent ni ne modifient les cartes du navigateur.
