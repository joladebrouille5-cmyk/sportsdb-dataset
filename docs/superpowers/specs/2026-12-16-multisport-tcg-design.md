# Multi-Sport TCG — document de conception

Date : 2026-12-16 · Statut : en attente de validation

## 1. Intention

Un jeu de cartes **multi-sports** jouable dans le navigateur. On y mélange des athlètes réels issus du dépôt
`sportsdb-dataset1` : football, NBA, MMA (UFC/PFL/KSW) et catch (WWE). Le jeu repose sur deux boucles :

1. **Collectionner** : ouvrir des packs. Les cartes rares sont vraiment difficiles à obtenir, comme dans les
   systèmes de packs du commerce (FUT, Hearthstone…).
2. **Jouer** : des duels de stats contre l'ordinateur, avec une équipe limitée par un budget d'énergie. Gagner des
   duels rapporte des pièces, et les pièces achètent des packs.

Le plaisir vient de l'**ouverture de pack** (animation, suspense, reflets holographiques) et de la stratégie du
duel. Celui qui possède les plus grosses cartes ne doit pas gagner à coup sûr.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Environ 1 800 cartes (fourchette demandée : 1 500 à 2 000), toutes des athlètes réels avec photo détourée.
- 5 raretés. Chaque rareté au-dessus de « Commun » apporte un bonus en duel.
- Ouverture de packs avec des taux bas pour les grosses cartes, un compteur de pitié et la poussière des doublons.
- Duel solo contre l'ordinateur, avec un budget d'énergie pour composer l'équipe.
- Un pack gratuit par jour et des pièces gagnées en duel.
- Jouable sur téléphone (mise en page mobile d'abord) comme sur ordinateur.

**Non-objectifs (v1)**
- Multijoueur en ligne, échanges entre joueurs, classement. Mise en ligne publique.
- Comptes, serveur, synchronisation entre appareils.
- Export ou impression des cartes en PNG (possible plus tard).

**Anti-objectifs** (le jeu échoue même s'il fonctionne techniquement dans ces cas)
- **Pas d'argent réel**, aucun achat intégré.
- Des cartes moches ou « génériques » : elles doivent ressembler aux visuels de référence (section 5).
- Des Mythiques trop faciles à obtenir, au point d'en avoir plusieurs dès la première heure.
- Un duel gagné d'avance par celui qui a les meilleures cartes : le budget d'énergie est là pour l'empêcher.

## 3. Contraintes

- **Données** : `joladebrouille5-cmyk/sportsdb-dataset1`. Les JSON sont sur `main`, les images dans des zips sur la
  branche `assets`, soit **~20 Go** au total. Il ne faut donc **jamais** tout cloner : on n'extrait que les images
  des cartes retenues.
- **Aucune note de jeu dans les données**. Les stats sont **calculées** à partir de ce qui existe (section 4.3).
- Le jeu vit dans le dépôt `joladebrouille5-cmyk/sportsdb-dataset`, aujourd'hui vide. C'est un site statique sans
  serveur.
- **Pas de mise en ligne publique pour l'instant** (décision de l'utilisateur, à cause des droits à l'image) : le jeu
  se lance en local (`npm run dev`, ou `npm run build` puis `npm run preview -- --host` pour y jouer depuis un
  téléphone sur le même Wi-Fi). Le dossier `dist/` reste publiable plus tard sans modification.
- La sauvegarde est locale (`localStorage`). La triche est possible en modifiant le stockage, ce qui est acceptable
  pour un jeu solo.
- Les photos d'athlètes réels conviennent à un usage perso. Une publication commerciale poserait une question de
  droits (hors périmètre).

## 4. Le jeu

### 4.1 Raretés (décidé)

| Rareté | Cadre (voir visuels) | Part du catalogue | Chance par carte de pack | Bonus en duel |
|---|---|---|---|---|
| Commun | gris métal | ~55 % (~990) | 70 % | aucun |
| Peu commun | turquoise brossé | ~25 % (~450) | 20 % | **+3** sur sa meilleure stat |
| Rare ★★★ | or brillant, paillettes | ~12 % (~215) | 7,5 % | **+5** sur toutes ses stats |
| Épique ★★★★ | violet, éclairs animés | ~6 % (~110) | 2 % | **Relance** (voir 4.4) |
| Mythique ★★★★★ | holographique arc-en-ciel, couronne | ~2 % (~36) | 0,5 % | **Joker** (voir 4.4) |

Une carte = un athlète = une rareté fixe. Il n'y a pas de variantes d'un même athlète en plusieurs raretés.

Pour qu'il y ait des stars dans chaque sport, la rareté est attribuée **par sport**, selon le rang du score de
notoriété et de niveau (4.3) au sein de ce sport. Par exemple, les ~2 % les mieux classés de chaque sport sont
Mythiques.

### 4.2 Composition du catalogue (~1 800 cartes)

| Sport | Cartes | Source et filtre |
|---|---|---|
| Football | ~900 | uniquement des joueurs (pas de staff) avec `strCutout_local`, pris en priorité dans : Premier League, Liga, Serie A, Bundesliga, Ligue 1, Ligue des champions, puis les autres grandes ligues jusqu'au quota |
| Basket (NBA) | ~400 | joueurs avec photo détourée, ni coachs ni staff (548 disponibles), statut Active en priorité |
| MMA | ~380 | UFC (~330 parmi les 1 784 avec photo et palmarès), PFL (~40), KSW (~10) |
| Catch (WWE) | ~120 | catcheurs avec photo détourée (150 disponibles) |

Quotas ajustables. Le total doit rester entre 1 500 et 2 000.

**Profils foot (mon choix, vérifié)** : dans `sportsdb-dataset1`, les footballeurs n'ont **que** le nom, le club,
le poste, la date de naissance et les images. Il n'y a ni bio, ni taille, ni identifiants externes, donc rien pour
repérer les stars. Le pipeline va donc chercher le **profil complet** de chaque candidat (~3 900 joueurs avec photo
détourée dans le top 5 et la C1) via l'API TheSportsDB v2 (`/api/v2/json/lookup/player/<id>`), accessible dans
l'environnement. Testé sur Messi, l'API renvoie la bio, la taille, le poids, le salaire (`strWage`) et les
identifiants Wikidata, ESPN et Transfermarkt. Les réponses sont mises en cache, et l'étape peut être interrompue
puis reprise.

### 4.3 Stats, score et coût

**4 stats** affichées : **VIT** (vitesse), **END** (endurance), **TEC** (technique), **PUI** (puissance), chacune
de 30 à 99.

Elles sont calculées par sport, à partir des données disponibles, puis **normalisées par percentile au sein du
sport**, pour qu'un 85 en foot « vaille » un 85 en MMA. Les ingrédients (les pondérations sont laissées au
constructeur) :

- **Notoriété** (tous sports) : nombre d'images renseignées (render, fanart, thumb…), présence et longueur de la
  biographie, `intLoved`, présence d'identifiants externes (Wikidata, ESPN). C'est le meilleur indicateur de star
  disponible.
- **Physique** : taille, poids (→ PUI), âge (jeune → VIT, expérience → TEC/END).
- **Football** : le salaire (`strWage`) quand il est présent, qui est un fort indicateur de star ; puis un profil
  selon le poste (attaquant : VIT/TEC, milieu : END/TEC, défenseur : PUI/END,
  gardien : TEC/END), plus le niveau de la ligue (top 5 et C1 > reste).
- **NBA** : un profil selon le poste (meneur : VIT/TEC, pivot : PUI…), plus la taille et le poids.
- **MMA** : un palmarès calculé depuis les `results` des événements (victoires, défaites, ratio, nombre de
  combats), plus la catégorie de poids (→ PUI).
- **Catch** : notoriété, poids et taille.

Le **score global** (notoriété + niveau + moyenne des stats) sert à classer les athlètes au sein de leur sport. Il
détermine la **rareté** (4.1).

Le **coût en énergie** (le chiffre en haut à droite de la carte) va de 1 à 5 :
- il est déterminé par la moyenne des 4 stats **bonus de rareté inclus**, découpée en 5 tranches réparties de façon
  à peu près égale sur le catalogue ;
- les Épiques coûtent au moins 4 et les Mythiques coûtent toujours 5.

### 4.4 Duel (décidé : budget d'énergie)

- **Équipe** : 5 cartes de sa collection, avec un **coût total ≤ 15 énergie**. On ne peut donc pas aligner cinq
  cartes à 5, ce qui oblige à mélanger stars et cartes moyennes. Le mélange de sports est libre.
- **Déroulé** : 5 manches, le premier à 3 manches gagnées l'emporte.
  1. Le **meneur** de la manche (alternance, le joueur commence) choisit **secrètement** la carte qu'il joue et
     **la stat** de la manche.
  2. L'adversaire choisit secrètement sa carte **sans connaître la stat**.
  3. Révélation : la stat choisie, bonus compris, est comparée. La plus haute gagne la manche. En cas d'égalité,
     on compare la somme des 4 stats, puis la manche est nulle.
  4. Chaque carte n'est jouée qu'une fois par duel.
- **Bonus de rareté** :
  - Peu commun et Rare : bonus de stats passifs (4.1), toujours actifs.
  - **Épique, Relance** : une fois par duel, si une Épique perd sa manche, son propriétaire peut faire **rejouer la
    comparaison sur une autre stat de son choix**.
  - **Mythique, Joker** (mon choix) : **après la révélation**, le propriétaire d'une Mythique non-meneur peut
    **remplacer la stat de la manche** par celle de son choix. Il voit alors les deux cartes, ce qui fait une
    contre-attaque très forte, mais le meneur a déjà vu sa carte partir. Quand la Mythique est jouée par le meneur,
    il choisit déjà la stat, donc le Joker n'apporte rien de plus. Si les deux cartes sont Mythiques, le meneur
    garde le choix et le Joker ne s'applique pas.
  - **Ordre de résolution d'une manche** : (1) révélation sur la stat du meneur, (2) Joker éventuel,
    (3) comparaison, (4) Relance éventuelle de l'Épique perdante, (5) nouvelle comparaison, qui est définitive. Le
    Joker ne peut pas répondre à une Relance.
- **Adversaire (IA)** : 3 niveaux, Facile, Normal et Difficile. L'IA tire une équipe valide (≤ 15 énergie) dans le
  catalogue complet, avec une qualité qui monte selon le niveau. Elle joue de façon raisonnable : en tant que meneur,
  elle choisit la meilleure stat de sa carte. Elle n'a aucune triche (pas de connaissance de la carte cachée du
  joueur).
- **Récompenses** : victoire 30 / 50 / 80 pièces (Facile / Normal / Difficile), défaite 10 pièces.

### 4.5 Packs et économie (décidé : pack quotidien + pièces)

| Pack | Prix | Contenu |
|---|---|---|
| Pack quotidien | gratuit, 1 par jour (remis à zéro à minuit, heure locale) | Pack Standard |
| Pack Standard | 100 pièces | 5 cartes aux taux de 4.1, **au moins 1 Peu commun ou mieux** |
| Pack Sport | 150 pièces | comme Standard, mais un seul sport choisi par le joueur |
| Pack Élite | 500 pièces | 5 cartes, **au moins 1 Rare ou mieux**, taux Épique ×3 et Mythique ×3 |

- **Compteurs de pitié** (comptés en packs, tous types confondus) :
  - au plus tard **20 packs** sans Épique ou mieux, le pack suivant en contient une ;
  - au plus tard **100 packs** sans Mythique, le pack suivant en contient une.
- **Doublons** : une carte déjà possédée est convertie en **poussière** : C 5, PC 20, R 50, É 200, M 800.
- **Fabrication** : avec la poussière, on peut fabriquer une carte précise de la collection : C 40, PC 100, R 400,
  É 1 600, M 6 400. Un Mythique précis coûte donc 8 doublons Mythiques.
- **Démarrage** : au premier lancement, le joueur reçoit un **deck de départ** de 10 cartes (Communes et Peu
  communes, tous sports, assez pour former une équipe valide) et **3 packs Standard** gratuits.
- Il faut environ 2 victoires en Normal pour un pack. Une Mythique précise reste un objectif de très long terme,
  et c'est voulu.

### 4.6 Écrans

1. **Accueil** : solde de pièces et de poussière, pack quotidien (bouton ou compte à rebours), boutons Jouer,
   Boutique et Collection.
2. **Boutique** : les 3 types de packs et leurs prix.
3. **Ouverture de pack** : le pack se déchire, puis 5 cartes apparaissent face cachée. Un **liseré coloré** annonce
   la rareté avant le retournement (suspense). On retourne les cartes au clic ou au tap, avec un effet plus fort
   pour Épique et Mythique (flash, particules). Un récapitulatif indique ensuite les nouvelles cartes et la
   poussière gagnée.
4. **Collection** : une grille filtrable par sport, rareté et coût, avec la progression (x / 1 800). Les cartes non
   possédées apparaissent en silhouette. On peut fabriquer une carte depuis sa fiche. La fiche agrandie montre aussi
   la bio (FR si dispo, sinon EN).
5. **Équipe** : choisir 5 cartes, avec une jauge d'énergie de 0 à 15. L'équipe est mémorisée d'un duel à l'autre.
6. **Duel** : choix du niveau, puis le plateau (ses cartes restantes, les manches gagnées, le choix de la stat, la
   révélation animée).
7. **Résultat** : victoire ou défaite, et les pièces gagnées.

## 5. Les cartes (visuels de référence fournis)

Les 5 visuels fournis par l'utilisateur sont **la référence** (copiés dans `docs/superpowers/specs/visuels/`).
Chaque carte, au format portrait d'environ 3:4, contient :

- **En haut à gauche** : le blason du jeu, puis les 4 icônes de sport (foot, basket, MMA, catch). L'icône du sport
  de la carte est mise en avant.
- **En haut à droite** : le **coût en énergie** dans un rond, stylisé selon la rareté (soleil doré pour les
  Mythiques).
- **Au centre** : la **photo détourée** de l'athlète (`strCutout`) sur un **décor** :
  - foot et NBA : la photo du **stade ou de la salle du club** (`venues.json` → `strThumb` ou `strFanart*`), légèrement
    floutée ou assombrie pour que le joueur ressorte ;
  - à défaut, et pour MMA et catch : un décor générique par sport (octogone, ring), fait en CSS ou avec une image du
    jeu de données.
- **Le bandeau du nom** : le nom en grand, puis en dessous « SPORT • POSTE ou CATÉGORIE » (ex. « BASKET • MENEUR »,
  « MMA • POIDS LÉGERS »).
- **L'étiquette de rareté** à droite du nom, avec les étoiles (★★★ à ★★★★★).
- **La barre des stats** : `VIT | END | TEC | PUI`. Si un bonus s'applique, la stat bonifiée l'indique (ex. couleur
  ou petit « +5 »).
- **Le pied de carte** : `#NNN/1800` à gauche, nom du jeu à droite.
- **Les effets selon la rareté** : aucun pour Commun, un léger reflet pour Peu commun, des paillettes et de la
  brillance pour Rare, des éclairs violets animés pour Épique, et pour Mythique un **reflet holographique qui suit la
  souris, le doigt ou l'inclinaison**, avec un halo doré.

Le nom du jeu, le blason et les icônes sont à créer. Il n'y a pas de marque réelle (pas de logos de ligues sur le
cadre).

## 6. Approches envisagées

| Approche | Pour | Contre |
|---|---|---|
| **A. Jeu web, cartes dessinées en direct (HTML/CSS) à partir d'un `cards.json` (choisie)** | effets animés (holo, éclairs), modifier le design ou l'équilibrage ne demande aucune régénération, jeu léger | pas de fichiers image de cartes à imprimer |
| B. Cartes pré-générées en PNG et jeu qui les affiche | imprimable, partageable | effets figés, tout régénérer à chaque retouche, plusieurs centaines de Mo |
| C. Moteur de jeu (Unity, Godot) | — | démesuré pour un jeu de cartes |

**L'utilisateur a choisi A**, parce que l'ouverture de packs repose sur l'animation.

## 7. Comment c'est construit

**Décidé avec l'utilisateur**
- Un jeu web ; les cartes sont rendues en direct depuis les données.
- Le jeu est dans le dépôt `sportsdb-dataset`, et les données viennent de `sportsdb-dataset1`.

**Mes choix (à corriger si besoin)**
- **Un pipeline de données en Python** (`pipeline/`) : il lit les JSON de `sportsdb-dataset1` (en local ou en
  clone superficiel de `main`), sélectionne les athlètes, calcule les stats, la rareté et le coût, puis écrit
  `public/data/cards.json`. Il récupère **seulement** les images nécessaires (photos détourées et photos de
  stades), soit en extrayant les fichiers voulus des zips de la branche `assets`, soit par les URL d'origine.
  Il les redimensionne en WebP (~400 px de large pour les joueurs). Le poids total visé est de moins de 100 Mo.
  Le pipeline est relançable et ses résultats sont versionnés pour que le jeu soit autonome.
- **Le jeu** : Vite + TypeScript + React. Les cartes sont un composant CSS, et les effets sont faits en CSS
  (dégradés coniques pour l'holo, animations) avec un peu de JS (suivi du pointeur et de l'inclinaison). Aucun
  serveur.
- **La sauvegarde** : un seul objet versionné dans `localStorage` (collection, pièces, poussière, compteurs de
  pitié, date du dernier pack quotidien, équipe).
- **Les tirages aléatoires** passent par un générateur unique, ce qui permet de tester les taux et la pitié.
- **Les tests** : les tirages de packs (taux sur de nombreuses simulations, garanties, pitié), la validation
  d'équipe (budget), la résolution des manches (bonus, Relance, Joker, égalités) et l'économie (poussière,
  fabrication, pack quotidien).
- **Le déploiement** : aucun pour l'instant, le jeu tourne en local (voir 3). Un `README` explique comment le
  lancer sur ordinateur et y accéder depuis un téléphone.

**Laissé au constructeur**
- Les pondérations exactes des formules de stats et de notoriété, à condition de respecter : la normalisation par
  sport, une répartition des raretés proche de 4.1, et des stars connues qui se retrouvent en haut (vérification à
  la main de quelques noms par sport).
- Le choix précis des ligues de foot au-delà du top 5 et de la C1.
- Les décors par défaut de MMA et catch, le blason, le nom du jeu (provisoire : « Multi-Sport TCG ») et les icônes.
- Le détail des animations et des sons (optionnels).
- Le comportement exact de l'IA dans les limites de 4.4.
