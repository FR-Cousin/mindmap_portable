# mindmap_portable

Une carte mentale locale, en français, utilisable hors ligne dans un navigateur.

## Utilisation

Ouvrir `MindMap_Portable.html` dans un navigateur. Aucune installation ni connexion
à Internet n’est nécessaire.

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

## Sauvegarde et partage

La carte est sauvegardée automatiquement dans le navigateur utilisé. Le bouton
**Enregistrer** ou **Ctrl+S** exporte un fichier `.mindmap.json` pour conserver
une copie ou la transférer. **Ouvrir** recharge ce fichier, avec ses images,
ses périodes et sa mise en forme. Le bouton **PNG** exporte une image de la carte.

Le HTML contient l’application ; les fichiers JSON contiennent les cartes.
La version principale conserve la clé de sauvegarde locale des versions
précédentes et démarre avec une carte vide en l’absence de sauvegarde.
