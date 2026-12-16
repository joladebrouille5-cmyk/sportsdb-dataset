# Multi-Sport TCG v2 — visuels premium et mécanique « Terrains »

Date : 2026-12-16 · Statut : validé par l'utilisateur (« ça m'a l'air incroyable », « vas-y pour la mécanique on tente ça »)
Remplace : la section 4.4 (Duel) et la section 5 (Les cartes) de `2026-12-16-multisport-tcg-design.md`. Le reste du
document (catalogue, packs, économie, raretés) reste valable, sauf mention contraire ci-dessous.

## 1. Pourquoi

Retour de l'utilisateur sur la v1 : « le rendu design du jeu fait cheap » et « la mécanique est pauvre ».
- **Visuels** : l'effet holographique se résumait à un dégradé posé par-dessus la carte. L'interface était faite
  d'emojis et de panneaux génériques, et l'ouverture de packs n'avait aucune mise en scène.
- **Mécanique** : on choisissait une carte et une stat, et on comparait. Il y avait peu de décisions, et le mélange
  des sports ne changeait rien.

Le succès se mesure ainsi : en jouant sur son téléphone (APK), l'utilisateur trouve les cartes « vraiment quali »,
l'ouverture d'une grosse carte donne un frisson, et une partie demande de vrais choix.

**Anti-objectifs** : des effets qui saccadent sur un téléphone moyen ; une partie de plus de 3 à 4 minutes ; des
règles qu'on ne comprend pas en une partie.

## 2. Visuels (décidé : l'utilisateur a validé la direction)

Les références sont le projet « Pokémon Cards CSS » (Simon Goellner, CSS-Tricks), pour ses couches de reflet et
de brillance pilotées par le pointeur, et les « walkouts » de FIFA Ultimate Team, pour la tension par révélation
progressive.

### 2.1 Carte en 3D
- La carte est une scène 3D (`preserve-3d`) avec des plans séparés : le **décor** au fond, le **joueur** légèrement
  en avant (il « sort » du cadre, la tête dépasse en haut de la fenêtre photo), puis le **cadre et les textes**.
  L'inclinaison produit un vrai effet de parallaxe.
- L'inclinaison suit le pointeur sur ordinateur et le **gyroscope du téléphone** (APK et navigateur mobile).
  Le mouvement est amorti (ressort), et les cartes en grille ne s'animent qu'au survol ou au toucher, pour ménager
  les performances.
- La structure, la mise en page et les couleurs par rareté restent celles des visuels de référence de l'utilisateur
  (`visuels/`). On en améliore la finition : biseaux, ombres internes, textures, typographie.

### 2.2 Effets par rareté (en couches, pilotés par `--pointer-x/y` et `--pointer-from-center`)
| Rareté | Effets |
|---|---|
| Commun | métal mat, un léger reflet qui suit l'inclinaison |
| Peu commun | métal brossé turquoise (texture), un reflet spéculaire net |
| Rare | feuille d'or texturée, des paillettes qui scintillent selon l'angle, une brillance dorée |
| Épique | un cadre violet, de l'énergie et des éclairs (particules), une aura pulsée derrière le joueur |
| Mythique | un holographique à plusieurs couches (arc-en-ciel en bandes + texture « foil » + reflet), un halo doré, des étoiles |

Tout est en CSS (dégradés, `mix-blend-mode`, masques) et en petit canvas pour les particules. Pas de WebGL, pour
la légèreté de l'APK.

### 2.3 Ouverture de pack (mise en scène)
- Un **pack en 3D** (boîte CSS) qu'on fait pivoter, puis qu'on déchire en glissant ou en tapant (le haut s'arrache).
- Les cartes sortent en éventail, face cachée.
- **Walkout** pour une Épique ou une Mythique, quand c'est la meilleure du pack :
  1. écran assombri et faisceaux de lumière de la couleur de la rareté ;
  2. le drapeau du pays ;
  3. l'icône du sport et le poste ;
  4. le logo ou nom du club ;
  5. la carte qui jaillit, avec une explosion de particules et un léger tremblement.

  Chaque étape dure environ 0,8 s, et on peut passer en tapant. La couleur des faisceaux ne trahit pas la
  rareté avant l'étape 1.
- Les Rares ont un flash doré au retournement. Les Communes et Peu communes ont un retournement simple.

### 2.4 Interface
- Une **police sportive intégrée** à l'appli (fonctionne hors ligne) : une police condensée pour les titres et les
  noms, une police lisible pour les textes.
- Des **icônes SVG dessinées** (pièces, poussière, packs, équipe, collection…) à la place des emojis.
- Un fond « stade de nuit » animé (projecteurs, légère brume) et des transitions entre écrans.
- Des boutons et panneaux au style cohérent avec les cartes : métal, biseaux, liserés dorés.

## 3. Mécanique « Terrains » (décidé : l'utilisateur a validé la direction inspirée de Marvel Snap)

### 3.1 Règles
- **Deck** : 12 cartes de sa collection (mon choix : comme Marvel Snap). Il n'y a plus de budget à 15. Le joueur
  de départ reçoit au moins 12 cartes.
- **6 tours.** L'énergie disponible est égale au numéro du tour (1, 2, … 6). L'énergie non utilisée est perdue.
- **Main** : 3 cartes au départ, plus 1 pioche au début de chaque tour. Maximum 7 cartes en main.
- **3 terrains** tirés au hasard. Le 1ᵉʳ est révélé au tour 1, le 2ᵉ au tour 2, le 3ᵉ au tour 3 ; avant leur
  révélation, on peut quand même y jouer. Chaque camp a **4 places par terrain**.
- Les deux camps posent leurs cartes **en secret** pendant le tour, puis tout est révélé en même temps. Celui qui
  mène (le plus de terrains gagnés, sinon le plus de puissance totale) révèle en premier ; c'est l'ordre de
  résolution des capacités « À la pose ».
- **Fin** : après le tour 6, on gagne un terrain en y ayant plus de puissance. La partie va à celui qui gagne
  **2 terrains sur 3**. En cas d'égalité, c'est la puissance totale qui départage, sinon le match est nul.

### 3.2 Puissance d'une carte sur un terrain
- Chaque terrain indique **la stat qui compte** (VIT, END, TEC, PUI, ou « meilleure stat »).
- Puissance = une valeur dérivée de cette stat (bonus de rareté passifs compris), plus les bonus du terrain, plus les
  bonus de collectif, plus les capacités.
- **Affinité** : une carte posée sur un terrain de **son sport** gagne un bonus (stade → foot, parquet → basket,
  octogone → MMA, ring → catch). Les terrains neutres n'en donnent aucun.
- **Collectif** (inspiré de FUT) : sur un même terrain, chaque carte gagne un bonus si une autre carte de son camp
  partage son **club**, et un bonus plus petit pour la même **nationalité**.
- **Équilibrage** (laissé au constructeur, validé par simulation) : le rapport puissance par énergie ne doit pas
  rendre les cartes à 1 énergie systématiquement meilleures. Une carte à 5 énergie doit pouvoir gagner un terrain à
  elle seule contre deux ou trois cartes bon marché, sans être imbattable. Le coût en énergie (1 à 5) et sa formule
  peuvent être recalculés par le pipeline pour cela.

### 3.3 Terrains (une vingtaine)
Chaque terrain a un nom, un sport (ou neutre), une stat qui compte et une règle. Il est illustré par un visuel
d'ambiance en CSS ou par une photo de stade du jeu de données. Exemples :
- **Stade sous la pluie** (foot) : VIT ; les cartes VIT > 85 perdent 10.
- **Parquet du Garden** (basket) : TEC ; la première carte posée ici gagne +10.
- **Octogone** (MMA) : PUI uniquement ; 2 places par camp seulement.
- **Ring du main event** (catch) : meilleure stat ; les cartes à 5 énergie gagnent +15.
- **Derby** (neutre) : le bonus de club est doublé ici.
- **Altitude** (neutre) : END ; les cartes perdent 5 à chaque tour, sauf celles à END > 80.
- **Vestiaire** (neutre) : on ne peut pas y jouer après le tour 4.
- **Finale** (neutre) : la puissance compte double au tour 6.

La liste complète est laissée au constructeur : environ 20 terrains, au moins 3 par sport, des règles lisibles en une
ligne et implémentées par un petit ensemble d'effets génériques.

### 3.4 Bonus de rareté (remplacent Relance et Joker ; mon choix, à corriger si besoin)
- **Commun** : aucun.
- **Peu commun** : +3 sur sa meilleure stat (inchangé).
- **Rare** : +5 partout (inchangé) **et** une capacité « À la pose » simple.
- **Épique** : une capacité « À la pose » ou « Continue » plus forte.
- **Mythique** : une capacité **signature** très forte.
- Les capacités sont tirées d'une bibliothèque d'**archétypes** (environ 15), attribués par le pipeline selon le
  sport, le poste et les stats. Ce ne sont pas 360 textes écrits à la main. Exemples :
  - **Buteur** (attaquant) : +X si c'est ta seule carte sur ce terrain ;
  - **Mur** (défenseur, pivot) : les cartes adverses de ce terrain ont −Y ;
  - **Meneur** (milieu, meneur) : tes autres cartes de ce terrain ont +Z ;
  - **KO** (MMA) : détruit la carte adverse la plus faible de ce terrain ;
  - **Showman** (catch) : +W par carte adverse sur ce terrain ;
  - **Capitaine** : +V à toutes tes cartes du même sport.

  Les valeurs augmentent avec la rareté. Une ligne de texte FR apparaît sur la carte, au-dessus des stats.

### 3.5 IA, récompenses, écrans
- **IA** :
  - Facile : deck de Communes et Peu communes, placement simple ;
  - Normal : deck jusqu'aux Rares, placement glouton (meilleur gain de marge par terrain) ;
  - Difficile : deck complet, placement glouton avec anticipation des terrains et de ses capacités.

  L'IA ne voit pas les cartes posées par le joueur pendant le tour.
- **Récompenses** : inchangées (30, 50 ou 80 pièces en victoire, 10 en défaite ou nul).
- **Écrans** :
  - **Deck** : remplace « Équipe ». 12 cartes, avec une courbe de coût affichée et un bouton « Deck auto ».
  - **Plateau** : 3 terrains en colonnes (lisible sur un téléphone en portrait), la puissance de chaque camp par
    terrain, la main en bas. On tape une carte puis un terrain (ou on glisse la carte). Un bouton « Fin du tour »,
    puis une révélation animée.
  - Un **tutoriel** court au premier duel (3 bulles).

## 4. Approches envisagées

| Approche | Pour | Contre |
|---|---|---|
| **Terrains (Marvel Snap) — choisie** | décisions à chaque tour, le multi-sport au cœur du jeu (affinités), parties courtes | plus de règles et d'IA à écrire |
| Match de foot façon Match Attax (attaque contre défense) | simple | centré sur le foot, ne valorise pas le mélange des sports |
| Duel v1 enrichi (synergies, capacités) | peu de travail | reste un « Top Trumps », la base que l'utilisateur trouve pauvre |

## 5. Ce qui est laissé au constructeur
- Les valeurs exactes : formule de puissance, bonus d'affinité et de collectif, valeurs des capacités. Elles sont
  validées par simulation : en Normal, avec un deck de départ amélioré par environ 20 packs, on gagne environ
  60 à 70 % des parties ; le deck auto bat un deck aléatoire.
- La liste des terrains et des archétypes, dans les limites ci-dessus.
- La police (licence libre, intégrée), le détail des animations et les sons (optionnels).
- Les sauvegardes existantes : migration (équipe → deck auto, au moins 12 cartes garanties).

## 6. Ordre
1. Les visuels d'abord (cartes, ouverture de pack, interface). Ils sont montrés à l'utilisateur (captures + APK).
2. Ensuite la mécanique Terrains.
