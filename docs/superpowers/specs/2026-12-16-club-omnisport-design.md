# FC Omnisport : document de conception

Date : 2026-12-16 · Statut : validé par l'utilisateur (« réalise-moi ce jeu »), avec les décisions de la
section 15 (5 grands championnats pour le foot, remplacement de l'appli actuelle, son, références).
Remplace : `2026-12-16-multisport-tcg-design.md` et `2026-12-16-v2-visuels-et-terrains-design.md`. Le jeu de
cartes à terrains est abandonné. On garde les données, le pipeline des notes, les images et la chaîne de
construction Android.

## 1. Intention

Un jeu mobile solo où tu **construis ton club omnisports** avec des athlètes réels, à la manière d'EA FC Ultimate
Team. Le sentiment recherché est celui d'un jeu de studio : chaque écran mis en scène, chaque ouverture de pack
vécue comme un événement.

- **Construire son équipe est le cœur du jeu.** Chaque sport a sa propre équipe, composée comme dans le vrai
  sport : un onze en formation pour le foot, un cinq majeur pour le basket, un coureur par rôle pour le cyclisme.
- **Sept sections :** football, basket, tennis, cyclisme, F1, combat et catch.
- **Les matchs se jouent en accéléré (1 à 2 minutes) et tu coaches.** Tu choisis une tactique avant le match.
  Pendant, le jeu s'arrête 2 ou 3 fois pour te faire décider, et les temps forts sont racontés avec les vrais noms.
- **Le lien multisport est la signature du jeu.** Mbappé, Wembanyama, Gane et Gasly ensemble donnent un bonus
  « France » à tout le club. Aucun autre jeu ne fait ça.

### Objectifs
- Un jeu solo complet, sans serveur ni compte. La sauvegarde est sur le téléphone.
- Une qualité visuelle de studio : mise en scène, lumière, mouvement, son et vibrations.
- Les 7 sections jouables, chacune avec un match propre à son sport.
- Une boucle de progression qui tient des semaines : saisons, divisions, défis, collection.
- Android d'abord : une version perso (APK) et une version Play Store (AAB), comme aujourd'hui.

### Hors périmètre (v1)
- Jeu en ligne, échanges entre joueurs, classement mondial.
- Paiements réels. Le jeu tourne uniquement avec des pièces gagnées en jouant.
- Matchs en 3D avec des joueurs animés.
- Le marché des transferts entre joueurs. Il est remplacé par un « mercato du jour » tenu par le jeu.

## 2. La boucle de jeu

```
   jouer des matchs ──► gagner des pièces
         ▲                        │
         │                        ▼
  battre des clubs          ouvrir des packs, finir des défis
     plus forts                   │
         ▲                        ▼
         └──── améliorer ses 7 équipes (notes, collectif) ◄──┘
```

Une session type de 10 minutes : un match de saison dans 2 ou 3 sports, un pack ouvert, un remplacement
dans une équipe, un défi fini.

## 3. Le club et ses 7 sections

Le club a un nom, un blason (choisi parmi des modèles, avec couleurs au choix) et une **note de club**. Cette
note est la moyenne des notes des 7 équipes, pondérée par le nombre de postes de chaque équipe.

| Section | Titulaires | Remplaçants | Postes | D'où viennent les athlètes |
|---|---|---|---|---|
| Football | 11 | 5 | Formation au choix (4-3-3, 4-4-2, 4-2-3-1, 3-5-2, 5-3-2). Postes G, DD, DC, DG, MDC, MC, MOC, AD, AG, BU | Les 5 grands championnats : Premier League, Liga, Serie A, Bundesliga, Ligue 1 |
| Basket | 5 | 3 | Meneur, arrière, ailier, ailier fort, pivot | NBA |
| Tennis | 2 | 1 | 1 joueur (ATP) et 1 joueuse (WTA) | ATP, WTA |
| Cyclisme | 6 | 2 | Leader, 2 grimpeurs, sprinteur, 2 rouleurs | UCI World Tour |
| F1 | 2 pilotes et 1 écurie | 1 pilote | La carte écurie donne la note de la voiture | F1 |
| Combat | 4 | 0 | 1 combattant par catégorie : léger, welter, moyen, lourd (avec 4 catégories femmes en v1.1) | UFC, PFL, KSW, fiches manuelles |
| Catch | 6 | 0 | 2 main event, 2 midcard, 2 femmes | WWE |

- **Un athlète hors de son poste joue moins bien :** −10 % hors poste, −20 % complètement hors poste (un
  gardien en attaque, par exemple).
- **Une carte ne peut être que dans une seule section**, celle de son sport. Le lien entre sports passe par le
  collectif (section 5), pas par les cartes.

## 4. Les cartes

### 4.1 Contenu
Chaque carte représente un athlète réel. Elle porte :
- la photo détourée ;
- la note globale (45 à 99) et le poste ;
- le drapeau de la nation et le blason du club, de l'écurie ou de l'organisation ;
- **3 stats propres au sport**, qui servent dans le match (section 6) ;
- au dos, 1 à 3 faits réels (« 2 titres du Grand Chelem », « Bilan 27-1, 9 KO »).

| Sport | Stat 1 | Stat 2 | Stat 3 |
|---|---|---|---|
| Football | Attaque | Création | Défense |
| Basket | Tir | Jeu | Défense |
| Tennis | Service | Échange | Mental |
| Cyclisme | Montagne | Sprint | Chrono |
| F1 (pilote) | Qualif | Course | Gestion des pneus |
| F1 (écurie) | Vitesse | Fiabilité | Stand |
| Combat | Debout | Au sol | Cardio |
| Catch | Puissance | Technique | Charisme |

### 4.2 D'où viennent les notes
- On garde le principe du pipeline actuel (`pipeline/ratings.py`) : **chaque note vient de faits réels**,
  classés à l'intérieur du sport. Ces faits sont les palmarès TheSportsDB, les bilans de combat et le niveau du
  championnat.
- Pour les nouveaux sports, les faits seront :
  - tennis : titres du Grand Chelem et du circuit ;
  - cyclisme : grands tours et classiques ;
  - F1 : titres, victoires et podiums.
- **Si les palmarès de TheSportsDB sont trop pauvres** pour un sport, les 100 premiers athlètes sont notés à la
  main dans `overrides.json`, en partant des classements officiels. C'est à vérifier au début du chantier.
- Les stats suivent le profil réel de l'athlète : grimpeur ou sprinteur, serveur ou relanceur, frappeur ou
  lutteur. Le meilleur athlète d'un sport a sa meilleure stat à 99.

### 4.3 Raretés et éditions
- **Bronze** (note < 65), **Argent** (65–74), **Or** (75–84), **Élite** (85 et plus). Ces seuils sont ajustés par
  sport pour que chaque sport ait environ 3 % d'Élite.
- **Éditions spéciales**, à partir de la v1.1 :
  - **Légendes**, tirées de l'historique déjà dans la base (NBA depuis 1960, UFC depuis 1993) ;
  - **Joueur du moment**, avec une note augmentée pour un temps limité.
- La rareté change l'habillage : bronze, argent, or mat, élite holographique.

### 4.4 Taille du catalogue
Environ 4 800 cartes à la sortie, réparties ainsi :

| Sport | Cartes |
|---|---|
| Football | 2 460 (tous les joueurs des 5 grands championnats qui ont une photo détourée, sur 2 603) |
| Basket | 450 |
| Tennis | 300 |
| Cyclisme | 450 |
| F1 | 20 pilotes et 10 écuries |
| Combat | 700 |
| Catch | 300 |

Seuls les athlètes avec une photo détourée deviennent des cartes.

## 5. Le collectif (les liens)

Le collectif remplace la « chimie » d'EA FC. Il est affiché sur un sur 100 pour chaque équipe.

### 5.1 Dans une section
Chaque titulaire gagne des points de lien avec ses voisins. Les voisins dépendent du sport :
- au foot et au basket, ce sont les joueurs proches sur le terrain ;
- dans les autres sports, ce sont tous les autres titulaires de l'équipe.

| Lien | Exemples | Points |
|---|---|---|
| Même club, écurie ou équipe cycliste | Vinícius et Mbappé, Gasly et son équipier | 3 |
| Même championnat ou organisation | Deux joueurs de Liga, deux combattants UFC | 1 |
| Même nation | Hernandez et Saliba | 1 |

- **Le collectif de l'équipe** est la somme des points, ramenée sur 100, avec un plafond par joueur.
- **Effet en match :** chaque titulaire voit ses stats modifiées de −6 % (collectif 0) à +6 % (collectif 100).
- **Le collectif est montré, pas seulement calculé :**
  - au foot, des traits sur le terrain relient les joueurs : doré pour le même club, blanc pour le même pays ou
    championnat, rouge pointillé quand il n'y a aucun lien ;
  - en match, il sert de cause à des temps forts (« Ta défense centrale a craqué : Hernandez et Van Dijk n'ont
    aucun lien »).

### 5.2 Entre les sections : le lien de nation
- **Quand une nation compte des titulaires dans au moins 3 sections**, tout le club gagne un bonus.
- Le bonus monte avec le nombre de sections :

| Sections avec la même nation | Bonus sur toutes les stats du club |
|---|---|
| 3 | +1 |
| 4 | +2 |
| 5 | +3 |
| 6 et plus | +4 |

- On ne compte que la meilleure nation du club.
- **C'est le levier qui rend le jeu unique.** Il pousse à chercher un Français dans chaque sport, ou un Espagnol
  (Alcaraz, Yamal, Topuria…), au lieu de prendre simplement les plus grosses notes.

## 6. Le match en accéléré

### 6.1 Le moteur commun
Tous les sports utilisent le même moteur. Seuls les phases, les tactiques, les décisions et les textes changent.

1. **Avant le match :** l'écran présente l'adversaire (son blason et ses 3 meilleurs athlètes), compare les deux
   forces et te fait choisir **une tactique parmi 3**.
2. **Le match se déroule en phases.** À chaque phase :
   - le moteur compare les stats utiles des deux équipes (stats de base, poste, collectif, lien de nation,
     fatigue et tactique) ;
   - il tire un résultat avec une part de hasard maîtrisée ;
   - il produit 0 à 2 temps forts, racontés avec les vrais noms.
3. **Le jeu s'arrête 2 ou 3 fois sur une décision,** à des moments qui comptent (mené au score, fin de match
   serrée, blessure). Tu as 3 choix, avec leur effet annoncé en clair (« plus d'occasions, défense exposée »), et
   10 secondes pour décider. Sans réponse, l'option neutre s'applique.
4. **Après le match :** le score, l'homme du match, les notes de chaque athlète, les pièces gagnées et la
   progression des objectifs.

**Durée :** 60 à 120 secondes, avec un bouton « accélérer » et un bouton « résultat direct » quand on est pressé.

**Le hasard est réglé :** une équipe 10 points au-dessus gagne environ 75 % du temps, et 5 points au-dessus
environ 62 %. Ces chiffres sont vérifiés par des simulations automatiques, comme aujourd'hui.

**Le tirage est déterministe :** le résultat dépend d'une graine. On peut donc rejouer un match en test et
corriger un bug à l'identique.

### 6.2 Par sport

| Sport | Phases | Tactiques avant le match | Décisions pendant le match | Ce qui compte |
|---|---|---|---|---|
| Football | 6 tranches de 15 minutes | Pressing haut, équilibré, contre-attaque | Remplacement, tout pour l'attaque, fermer le jeu | Attaque contre défense, création, collectif, fatigue |
| Basket | 4 quart-temps | Course, jeu posé, défense de zone | Temps mort, faire tourner, défense agressive | Tir et jeu contre défense, banc |
| Tennis | 2 matchs en simple (le tien et la tienne), 3 sets chacun, puis un double mixte si égalité | Agressif, régulier, au filet | Changer de plan après un set, appeler le kiné | Service contre échange, mental dans les jeux décisifs |
| Cyclisme | Une étape en 5 segments (plat, côte, col, descente, arrivée), dont le profil est tiré au sort et annoncé à l'avance | Protéger le leader, échappée, tout pour le sprint | Attaquer dans le col, rouler pour rattraper, lancer le sprint | Montagne ou sprint selon le profil, rouleurs pour la poursuite |
| F1 | 5 blocs de tours, plus les qualifs en introduction | Pneus tendres, médiums ou durs au départ | Moment de l'arrêt au stand, attaquer ou économiser, réagir à la voiture de sécurité | Qualif pour la grille, course et pneus, écurie pour la vitesse et le stand |
| Combat | 4 combats (un par catégorie), 3 rounds chacun | Debout, amener au sol, gérer la distance | Entre les rounds : pression, prudence, chercher la finition | Debout ou au sol selon le style de l'adversaire, cardio aux rounds 3 |
| Catch | 3 matchs (main event, midcard, femmes), en phases d'élan | Puissance, technique, show | Le moment de la prise de finition, l'interruption extérieure | Élan, charisme pour le public, prise de finition |

- **Résultat d'une rencontre :** au foot et au basket, c'est le score. En tennis, en combat et en catch, c'est le
  nombre de matchs gagnés sur l'ensemble. En cyclisme et en F1, ce sont les points de classement de tes athlètes
  contre ceux de l'adversaire, selon le barème du vrai sport.
- **Les temps forts** viennent de banques de phrases par sport, avec des variantes, et toujours avec les vrais
  noms : « 67' Mbappé, frappe du gauche, BUT ! », « Pogačar attaque à 4 km du sommet », « Arrêt au stand en
  2,3 s pour Gasly ».

## 7. Les modes de jeu (solo)

### 7.1 Saison
- **10 divisions.** Une saison dure 10 journées.
- **6 clubs par division** (le tien et 5 clubs de l'ordinateur), en matchs aller et retour. Chaque club joue à
  chaque journée, sans journée de repos, et chaque adversaire devient un vrai rival qu'on affronte deux fois.
- À chaque journée, tu affrontes un club de l'ordinateur sur **3 sports tirés au sort** parmi les 7 (un seul
  sport, le foot, tant que les autres sections ne sont pas construites).
- Points : 3 par victoire, 1 par égalité.
- En fin de saison : les 2 premiers montent, les 2 derniers descendent, avec des récompenses selon la division et
  le classement.
- **Les clubs de l'ordinateur** ont un nom et un blason, et sont construits avec les mêmes cartes que toi. Leur
  niveau monte avec la division, ce qui garde le jeu équitable.

### 7.2 Week-end multisport
- Un événement ouvert du vendredi au dimanche, qui se joue à n'importe quel moment.
- Ton club affronte un club fort sur **5 épreuves** tirées au sort parmi tes sections. Le plus de victoires
  l'emporte.
- Les récompenses vont jusqu'à un pack Élite.
- **C'est le mode où un club complet, avec ses 7 équipes, est récompensé.**

### 7.3 Défis d'équipe
- Tu échanges un groupe de cartes qui remplit une condition contre une récompense. Ça donne une utilité aux
  doublons et aux cartes faibles.
- Exemples :
  - « 5 Français venant de 3 sports » ;
  - « Une équipe de cyclisme avec 6 nations différentes » ;
  - « 3 Élite de sports différents ».
- Une dizaine de défis permanents, plus des défis qui changent chaque semaine.

### 7.4 Objectifs
3 objectifs par jour et 5 par semaine, par exemple :
- « Gagne un match de F1 avec une stratégie à un arrêt » ;
- « Marque avec un Brésilien ».

### 7.5 Le démarrage
1. Tu crées ton club : nom, blason, couleurs.
2. Tu ouvres le **pack de bienvenue**. Il remplit chaque section avec des cartes bronze et argent, plus **une
   carte Or garantie**. Cette ouverture est la première mise en scène du jeu.
3. Un premier match guidé en foot apprend la tactique et la décision.
4. Les autres sports sont présentés la première fois qu'on les joue, avec un tutoriel de 20 secondes.

## 8. L'économie

- **La monnaie unique est la pièce.**
  - Un match de saison rapporte 150 à 400 pièces, selon la division et le résultat.
  - Les objectifs et les défis rapportent des pièces et des packs.
- **Les packs :**

| Pack | Prix | Contenu |
|---|---|---|
| Classique | 1 000 | 5 cartes, au moins 1 Or |
| Sport | 2 500 | 6 cartes d'un sport choisi, au moins 2 Or |
| Élite | 7 500 | 5 cartes, au moins 1 Élite |
| Gratuit du jour | 0 | 3 cartes |

- Les taux de chaque pack sont affichés dans le jeu.
- **Un compteur de pitié** garantit un Élite au plus tous les 15 packs Classiques.
- **Les doublons** se revendent automatiquement, de 50 à 2 000 pièces selon la rareté.
- **Le mercato du jour :** 6 cartes proposées à prix fixe, renouvelées chaque jour, dont une dans un sport où ton
  équipe est faible.
- **Les réglages sont faits avant la sortie par simulation**, comme aujourd'hui (`npm run progression`).
  L'objectif : un joueur régulier, avec 30 minutes par jour, complète une équipe Or dans chaque sport en 2
  semaines et touche ses premiers Élite en 1 semaine.

## 9. La direction artistique

### 9.1 Les principes
1. **Mise en scène de cinéma.**
   - Chaque écran a pour fond une vraie photo de stade, de salle ou de circuit tirée de la base. Elle est
     assombrie et étalonnée, avec un léger flou de profondeur.
   - Les athlètes sont détourés, éclairés sur les bords à la couleur de leur sport, et ont une ombre au sol.
2. **Des matières, pas des aplats** : or brossé, verre fumé, reflet holographique sur l'Élite.
3. **Un moment fort par écran.** Le reste reste calme et lisible.
4. **Le mouvement est la qualité.** Les transitions entre écrans sont enchaînées, la profondeur réagit quand on
   incline le téléphone, et les vibrations accompagnent les moments forts (ouverture de pack, but, KO).
5. **Le son :** une ambiance par écran (foule, salle, circuit), des bruits d'interface discrets et des sons
   signature pour l'ouverture de pack. Tous les sons sont sous licence libre ou créés pour le jeu.

### 9.2 Les repères visuels
- **Fond encre**, vert très sombre `#06120F`. **Or** en dégradé (`#FFF3CF` → `#E9C46A` → `#B8862F`), réservé à la
  rareté, aux notes et aux actions principales. **Ivoire** `#F4EFE4` pour le texte.
- **Une couleur par sport**, utilisée seulement pour la lumière et les repères :

| Sport | Couleur |
|---|---|
| Foot | Vert `#2E9E67` |
| Basket | Orange `#E07A2E` |
| Tennis | Vert balle `#C9DB4A` |
| Cyclisme | Jaune maillot `#F2C230` |
| F1 | Rouge `#E8463A` |
| Combat | Rouge sang `#B8322E` |
| Catch | Violet `#9358E0` |

- **Typographie :** Big Shoulders Display (900) pour les noms, notes et titres, et Archivo pour le texte. Les deux
  sont déjà dans le projet.

### 9.3 Les moments signature
1. **L'ouverture de pack** (séquence revue le 23 décembre) :
   - le pack flotte dans une tribune ; le doigt découpe la bande du haut, la lumière sort par la fente, la bande
     s'enroule et s'envole ; un simple toucher fait toute la coupe ;
   - les cartes sortent du pack une par une, de la plus faible à la meilleure ; une lueur annonce l'argent et l'or ;
   - la meilleure sort en dernier. Si elle est Or ou Élite, les indices la précèdent sous un projecteur : nation,
     puis club, puis note ; puis la carte se retourne en 3D (reflet holographique et silence avant une Élite).
   - Pas d'affiche du joueur en pied : on passe directement des indices à la carte.
2. **L'entrée en match :** les deux blasons face à face, puis les 3 meilleurs athlètes de chaque équipe, avec un
   habillage de retransmission TV.
3. **Le temps fort en match :** la photo de l'athlète glisse dans le cadre, la ligne du temps fort s'affiche et
   le score bascule.
4. **La montée de division :** confettis or et blason agrandi.

### 9.4 Règles de qualité des images
Les leçons du prototype :
- **Ne jamais afficher une photo à plus de 1,25 fois sa taille réelle.** Les photos de la base font environ 700 px
  de haut. On les montre donc en buste sur les cartes et dans les panneaux, jamais en plein écran.
- **Pas de contour lumineux autour des athlètes** : ça les fait ressembler à des autocollants. La lumière de bord
  doit être fine et venir d'un seul côté.
- **Le texte doré en dégradé est réservé aux notes.** Les grands noms sont en ivoire, avec une ombre douce.
- **Les photos sont exportées par le pipeline** en WebP à deux tailles : 360 px pour les listes et 720 px pour les
  cartes ouvertes.

## 10. Les données

- **Sources :**
  - le dépôt `sportsdb-dataset1`, avec les dossiers `soccer`, `basketball`, `fighting`, et les nouveaux `tennis`,
    `cycling` et `motorsport` ;
  - les images, sur la branche `assets` ;
  - les fiches manuelles de `data/manual/`, pour Parnasse, Doumbè et tout athlète manquant ou mal renseigné.
    Elles passent avant les données de l'API.
- **Le pipeline Python est étendu :**
  - un module par sport pour lire les profils et les palmarès et calculer les notes et stats ;
  - un fichier de cartes par sport (`public/data/foot.json`, puis un par sport ajouté), plus les images.
- **Les fonds de mise en scène** (stades, salles, circuits) sont choisis à la main parmi les images de la base :
  une douzaine par sport.
- **Budget de taille :** l'application installée doit rester sous 150 Mo.
  - Toutes les cartes ont une image de 360 px en WebP (environ 17 Ko, mesuré sur les images actuelles), soit
    environ 80 Mo pour 4 800 cartes.
  - Les cartes Or et Élite ont en plus une image de 720 px pour la carte ouverte, en AVIF (environ deux fois plus
    léger que le WebP à cette taille).
  - Le pipeline affiche le total à chaque construction. Si on dépasse, les Bronze passent à 280 px.

## 11. L'architecture technique

- On garde **React, TypeScript, Vite et Capacitor**, avec les deux builds Android et la gestion des clés de
  signature déjà en place.
- **La sauvegarde est locale.** Le stockage de Capacitor est versionné, avec une migration à chaque changement de
  format, et un export/import de la sauvegarde dans les réglages.
- Le code part d'un nouveau dossier, organisé par responsabilités :

| Dossier | Contenu |
|---|---|
| `src/data/` | Chargement et index des cartes |
| `src/club/` | Club, équipes, postes, collectif, lien de nation |
| `src/match/engine.ts` | Les types et le déroulé communs à tous les sports |
| `src/match/sports/` | Un dossier par sport : phases, tactiques, décisions, textes |
| `src/modes/` | Saison, week-end, défis, objectifs |
| `src/economy/` | Pièces, packs, mercato |
| `src/ui/` | Écrans et composants, système de mouvement, son, vibrations |

- **Le moteur de match est séparé de l'affichage.** Il produit une liste d'événements, puis l'écran les joue. On
  peut ainsi le tester et le simuler des milliers de fois sans interface.
- **Les animations** passent par CSS et la Web Animations API, et visent 60 images par seconde. Pas de 3D lourde :
  la carte « 3D » est faite en CSS.
- **Les tests :**
  - tests unitaires pour le collectif, l'économie et le moteur de chaque sport ;
  - simulations d'équilibre (chances de victoire selon l'écart de note, durée de progression) ;
  - un parcours complet joué automatiquement dans un navigateur, de la création du club à la fin d'une saison.

## 12. Critères de qualité avant chaque sortie

- 60 images par seconde dans les animations sur un téléphone Android de milieu de gamme (référence : quatre ans
  d'âge). Démarrage en moins de 3 secondes.
- Aucune image floue : la règle des 1,25 fois est vérifiée automatiquement par le pipeline.
- Les simulations d'équilibre sont dans les cibles de la section 6.1, et la progression dans celles de la
  section 8.
- Tous les tests sont verts et le parcours automatique passe sans erreur.
- Une revue visuelle écran par écran, avec des captures, avant de t'envoyer chaque version.

## 13. L'ordre de construction

Chaque étape se termine par les deux builds Android, envoyés pour que tu les essaies.

| Étape | Contenu | Ce que tu peux tester |
|---|---|---|
| 1. Socle | Nouveau squelette de l'appli, système visuel (fonds, matières, typo, mouvement), son, sauvegarde, pipeline des cartes du foot | Le nouvel habillage, la collection qu'on peut parcourir |
| 2. Le foot complet | Club, onze en formation, collectif, ouverture de pack, match foot avec tactique et décisions, saison, économie, objectifs, mercato et pack du jour | **Le jeu complet sur un sport** : la tranche qui valide tout |
| 3. Basket | Cartes, équipe et match basket | Deux sports dans la saison |
| 4. Tennis | Cartes, équipe et match tennis | |
| 5. Cyclisme | Cartes, équipe et étape | |
| 6. F1 | Cartes, pilotes, écurie et course | |
| 7. Combat et catch | Cartes, équipes et matchs | Les 7 sections |
| 8. Le multisport | Lien de nation, week-end multisport, défis d'équipe, objectifs et mercato étendus à tous les sports | Le jeu complet |
| 9. Finitions | Son, vibrations, tutoriels, réglages fins d'équilibre, performance, page Crédits | Version candidate pour le Play Store |

L'étape 2 est la plus importante : si le foot n'est pas au niveau « studio », on corrige avant d'ajouter les
autres sports. Le pipeline des cartes de chaque sport arrive avec son étape : un pack ne contient que des cartes
d'un sport jouable, et les réglages de l'économie sont faits sur le foot d'abord.

## 14. Risques et points ouverts

1. **Droits à l'image.**
   - Les noms, photos et blasons d'athlètes et de clubs réels appartiennent à leurs propriétaires : clubs,
     ligues, UFC, PFL, F1, WWE.
   - Pour un usage perso, ce n'est pas un problème. **Pour le Play Store, c'est un vrai risque** : retrait de
     l'application ou réclamation.
   - Avant toute mise en ligne publique, il faudra choisir entre garder l'appli privée, demander des licences,
     ou basculer vers des noms et visuels génériques.
   - Ce choix ne bloque pas la construction.
2. **Notes des nouveaux sports.** Les palmarès de TheSportsDB pour le tennis, le cyclisme et la F1 sont à
   vérifier au début de l'étape de chaque sport. S'ils sont pauvres, les meilleurs athlètes sont notés à la main.
3. **Fraîcheur des données.** Les effectifs changent (transferts, retraites). Une mise à jour des données par
   saison réelle suffit, avec le script d'ingestion existant.
4. **Taille de l'application.** Voir le budget de la section 10.
5. **Équilibre entre sports.** Chaque sport doit être aussi intéressant à jouer. Les simulations vérifient que
   les chances de victoire suivent les mêmes cibles dans les 7 sports.

## 15. Décisions de l'utilisateur et règles de fabrication

### 15.1 Décisions (16 décembre)
- **Football : uniquement les 5 grands championnats** (Premier League, Liga, Serie A, Bundesliga, Ligue 1).
  98 clubs, 2 603 joueurs, dont 2 461 avec photo détourée.
- **Le nouveau jeu remplace l'appli actuelle :** même identifiant Android, mêmes clés de signature, nouveau nom
  « FC Omnisport ». La sauvegarde de l'ancien jeu n'est pas reprise.
- **Références à égaler :** EA FC Ultimate Team (packs, cartes, menus animés) et les meilleurs jeux mobiles
  (Clash Royale, Top Eleven) pour le rythme court et les récompenses.
- **Son : ambiance et effets**, réglables séparément et coupables.
- **Livraisons :** l'étape 1 est montrée en captures et en vidéo. Les builds Android commencent à l'étape 2,
  quand le jeu est jouable, puisque la mise à jour remplace l'ancien jeu sur le téléphone.

### 15.2 Ne pas faire « jeu fait par une IA »
L'utilisateur rejette les quatre défauts : visuels génériques, textes de robot, interface figée, contenu qui sonne
faux. Chaque écran est relu contre ces règles avant d'être livré.

**Visuels**
- Pas de dégradé décoratif, pas de lueur autour des éléments, pas de grille de cartes arrondies identiques.
- Le langage graphique vient du sport lui-même : lignes du terrain, habillage de retransmission (bandeaux coupés en
  biais, chiffres larges), matières des cartes.
- Chaque écran a une composition qui lui est propre : le terrain pour l'équipe, la tribune pour les packs, le
  plateau TV pour le match.
- Des photos réelles partout : athlètes, stades, blasons. Aucune illustration générique, aucun emoji.

**Textes**
- Court et dans le vocabulaire du sport (« contre », « bloc bas », « relance », « à la limite du hors-jeu »).
- Les temps forts sont écrits comme un commentateur, avec des variantes, jamais deux fois la même phrase dans un
  match.
- Pas de phrase qui explique ce que l'écran montre déjà. Pas de « Félicitations ! » ni de point d'exclamation en
  série.

**Vie de l'interface**
- Tout ce qui change est animé : apparition, déplacement, comptage des chiffres, transitions entre écrans.
- Chaque geste a un retour : son, vibration, rebond.
- Les écrans au repos respirent : lumière qui balaie la carte, foule qui bouge en fond, chiffres qui défilent.
- Réglage « réduire les animations » pour l'accessibilité.

**Contenu crédible**
- Uniquement de vrais athlètes, avec leurs vrais club, poste, nation et photo.
- Les notes sont relues sport par sport : les 30 meilleurs de chaque sport et de chaque championnat doivent
  sembler justes à un fan.
- Les clubs adverses de l'ordinateur ont des noms de vraies villes (« Racing Albi », « US Saint-Malo »), jamais
  des noms de grands clubs.
- Les chiffres du match restent plausibles : environ 2,7 buts par match, 10 à 15 tirs par équipe.

### 15.3 La boîte à outils
Recherche du 16 décembre ; tout est gratuit et utilisable dans une appli distribuée.

| Outil | Rôle | Licence |
|---|---|---|
| Motion 15 (`motion/react`) | Transitions d'écran, animations de mise en page, gestes | MIT |
| GSAP 3.15, avec SplitText | Séquences chorégraphiées (packs, avant-match, fin de match), texte animé | Licence gratuite GSAP, usage commercial autorisé depuis 2025 |
| Howler 2.2 | Sons : ambiance en boucle, effets, mixage | MIT |
| @capacitor/haptics 9 | Vibrations | MIT |
| @capacitor/preferences 9 | Sauvegarde sur le téléphone | MIT |
| @tanstack/react-virtual | Collection de milliers de cartes sans ralentir | MIT |
| WebGL écrit à la main | Faisceaux de lumière et particules de l'ouverture de pack | — |

- **Sons :**
  - ambiances de stade, réactions de foule et sifflets : enregistrements Freesound sous licence CC0 (domaine
    public), par exemple une ambiance de match à San Siro ;
  - sons d'interface : packs Kenney, CC0, récupérés sur OpenGameArt ;
  - sons d'ouverture de pack : montées, souffles et impacts créés pour le jeu ;
  - tous les sons sont listés dans la page Crédits.
- **Pas de three.js en v1.** La carte en 3D CSS avec reflet holographique a fait ses preuves dans le prototype et
  coûte bien moins cher en batterie. three.js reste une option pour la v1.1 si l'ouverture de pack doit monter
  encore d'un cran.
