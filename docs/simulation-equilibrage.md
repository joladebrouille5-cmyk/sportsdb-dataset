# Simulation d'équilibrage — règles actuelles et cards-v2.json

Script : `scripts/simulate.ts`, à lancer avec `npm run simulate -- [matchs] [niveau IA] [graine] [K] [cartes.json]`.
Les matchs se jouent IA contre IA avec le vrai moteur (`src/game`). Chaque deck compte 12 cartes tirées au hasard
selon une courbe de coûts réaliste (coût moyen tiré entre 2,2 et 3,8), avec un profil de rareté propre à chaque deck.
> **Mise à jour 2 — règle actuelle : puissance = note + bonus, et places comptées.** Pour que la puissance affichée
> parte toujours de la note (lisibilité), le décalage « note − 48 » a été retiré. L'équilibre vient désormais des
> **places** : 2 par camp sur un terrain, 3 sur les grands terrains, 1 dans l'Octogone (≈ 7 places par match). Quand
> les places manquent, chaque camp pose à peu près autant de cartes, et la carte chère redevient rentable. Le bonus
> d'axe devient fixe et annoncé (+5 pour les spécialistes). Voir « Règle actuelle » en fin de section propositions.
> Les tableaux ci-dessous décrivent la toute première règle (« puissance = note », 4 places).
>
> **Mise à jour 3 (v4).** Les grands terrains passent de 11 à 4 (≈ 6,4 places par match) pour que la rareté compte de
> nouveau. Voir « v4 » en fin de section propositions, avec la progression d'un joueur dans la Carrière.
>
> **Mise à jour 4 (v5).** Sur un terrain VIT, TEC ou PUI, chaque carte joue avec sa stat de cet axe au lieu de sa note,
> et les stats sont corrigées à la source. Voir « v5 » en fin de section propositions.

Précision : avec 1000 matchs (2000 decks), une tranche de 300 decks a une marge d'environ ±3 points ; une tranche de 50 decks, ±7.

## Verdict

1. **Une rareté écrase les autres, mais à l'envers : les decks Communs et bon marché gagnent.**
   Un deck plus rare que l'adversaire de 0,5 à 1 point de rareté moyenne ne gagne que **27 %** de ses matchs, et
   un deck de coût moyen ≥ 3,5 environ **25 %**. L'IA Difficile donne le même résultat (300 matchs).
2. **Les cartes coût 6 se jouent, mais elles font perdre.** Quand elles sont en main au tour 6, l'IA Normal en pose
   85 % (l'IA Difficile seulement 36 %). Un deck qui en contient au moins une gagne **33 %**, contre 55 % sans.
3. **La cause est la règle « puissance de base = note », pas les valeurs.** Les notes vont de 45 à 97 (× 2,2) alors
   que les coûts vont de 1 à 6 (× 6). Une carte à 1 ⚡ rend environ **50 points de puissance par énergie**, une carte
   à 6 ⚡ environ **16**. Avec 21 énergies et 12 places par match, c'est le nombre de cartes posées qui décide.

## Résultats — règles actuelles (1000 matchs, IA Normal, graine 7)

### Victoires selon la rareté moyenne du deck (0 = Commun … 4 = Mythique)

| tranche | decks | victoires |
|---|---:|---:|
| 0 – 0.5 | 46 | 78.3 % |
| 0.5 – 1 | 506 | 64.6 % |
| 1 – 1.5 | 872 | 51.1 % |
| 1.5 – 2 | 485 | 34.2 % |
| 2 – 2.5 | 90 | 27.8 % |
| 2.5 – 3 | 1 | 0.0 % |

### Victoires selon l'écart de rareté moyenne avec l'adversaire

| tranche | decks | victoires |
|---|---:|---:|
| < -1.5 | 6 | 100.0 % |
| -1.5 – -1 | 69 | 87.0 % |
| -1 – -0.5 | 314 | 75.5 % |
| -0.5 – -0.15 | 440 | 60.5 % |
| -0.15 – +0.15 | 342 | 50.0 % |
| +0.15 – +0.5 | 388 | 39.9 % |
| +0.5 – +1 | 342 | 27.2 % |
| +1 – +1.5 | 88 | 13.6 % |
| > +1.5 | 11 | 0.0 % |

### Victoires selon le coût moyen du deck

| tranche | decks | victoires |
|---|---:|---:|
| < 2 | 39 | 66.7 % |
| 2 – 2.5 | 290 | 77.2 % |
| 2.5 – 3 | 616 | 61.0 % |
| 3 – 3.5 | 604 | 43.5 % |
| 3.5 – 4 | 350 | 25.4 % |
| ≥ 4 | 101 | 21.8 % |

### Par rareté des cartes : présence, taux de jeu, victoires quand la carte est dans le deck

| rareté | decks contenant | jouée (si dans le deck) | victoires du deck |
|---|---:|---:|---:|
| Commun | 5580 | 57.5 % | 58.7 % |
| Peu commun | 9392 | 45.3 % | 51.5 % |
| Rare | 7134 | 53.1 % | 44.8 % |
| Épique | 1679 | 61.5 % | 36.7 % |
| Mythique | 215 | 70.2 % | 35.3 % |

### Par coût

| coût | cartes | decks contenant | jouée (si dans le deck) | victoires du deck | note moy. | note / ⚡ |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 470 | 2724 | 66.9 % | 64.0 % | 49.7 | 49.7 |
| 2 | 630 | 5567 | 52.1 % | 56.4 % | 60.1 | 30.0 |
| 3 | 367 | 7410 | 43.4 % | 50.1 % | 69.6 | 23.2 |
| 4 | 170 | 5542 | 51.0 % | 43.5 % | 78.8 | 19.7 |
| 5 | 129 | 2230 | 59.5 % | 36.5 % | 87.1 | 17.4 |
| 6 | 34 | 527 | 64.3 % | 32.8 % | 93.9 | 15.7 |

Cartes coût 6 en main au tour 6 : 400, posées : 339 (84.8 %).
Decks avec ≥ 1 carte coût 6 : 33.1 % de victoires (432) · sans : 54.7 % (1568).

### Les 10 cartes les plus présentes dans les decks gagnants

| carte | rareté | coût | note | capacité | dans un deck gagnant | victoires quand dans le deck |
|---|---|---:|---:|---|---:|---:|
| Tony Ferguson | Rare | 3 | 73 | Mur | 27 | 69.2 % (39) |
| Rani Yahya | Rare | 3 | 73 | Sprinteur | 26 | 68.4 % (38) |
| Andre Drummond | Rare | 3 | 73 | Mur | 26 | 65.0 % (40) |
| Cade Cunningham | Rare | 3 | 74 | Meneur | 25 | 58.1 % (43) |
| Chucky Hepburn | Rare | 3 | 73 | Meneur | 24 | 61.5 % (39) |
| Jonathan Martinez | Peu commun | 2 | 64 | Endurant | 24 | 75.0 % (32) |
| Clint Capela | Rare | 3 | 73 | Mur | 24 | 70.6 % (34) |
| Joel Embiid | Rare | 4 | 79 | Mur | 24 | 64.9 % (37) |
| Sean Longstaff | Rare | 3 | 73 | Meneur | 23 | 57.5 % (40) |
| Mason Mount | Rare | 4 | 81 | Meneur | 22 | 48.9 % (45) |

### Recoupement avec l'IA Difficile (300 matchs, graine 11)

| rareté moyenne du deck | victoires | | coût moyen du deck | victoires |
|---|---:|---|---|---:|
|  0 – 0.5  |  54.5 %  | |  < 2  |  80.0 %  |
|  0.5 – 1  |  70.2 %  | |  2 – 2.5  |  75.0 %  |
|  1 – 1.5  |  49.8 %  | |  2.5 – 3  |  58.7 %  |
|  1.5 – 2  |  31.3 %  | |  3 – 3.5  |  50.8 %  |
|  2 – 2.5  |  47.1 %  | |  3.5 – 4  |  21.3 %  |
| | | | ≥ 4 | 4.3 % |

Cartes coût 6 en main au tour 6 : 124, posées : 45 (36.3 %).
Decks avec ≥ 1 carte coût 6 : 33.1 % de victoires (130) · sans : 54.7 % (470).

## Propositions chiffrées

### Pourquoi les notes et les coûts seuls ne suffisent pas

Dans cards-v2.json, le coût est une fonction stricte de la note :

| coût | notes | note moyenne | note / ⚡ |
|---:|---|---:|---:|
| 1 | 45 – 54 | 49,7 | 49,7 |
| 2 | 55 – 64 | 60,1 | 30,0 |
| 3 | 65 – 74 | 69,6 | 23,2 |
| 4 | 75 – 83 | 78,8 | 19,7 |
| 5 | 84 – 91 | 87,1 | 17,4 |
| 6 | 92 – 97 | 93,9 | 15,7 |

Tant que la puissance de base est égale à la note, il faudrait une note d'environ 300 pour qu'une carte à 6 ⚡ rende
autant par énergie qu'une carte à 1 ⚡. C'est impossible dans la plage 45-97, quel que soit le rebrassage des coûts.
En revanche, la grille de coûts suit presque exactement `note ≈ 40 + 10 × coût`. Elle est cohérente si l'on compte
la puissance **au-dessus d'un plancher** plutôt que la note brute.

### Proposition 1 (appliquée avec K = 48) : puissance de base = note − K, avec un minimum de 1

Le bonus d'axe `max(0, stat − note)` ne change pas. La note affichée sur la carte reste la même ; seule la puissance
en match est décalée de K. Résultats sur 1000 matchs (IA Normal, graine 7) :

| K | deck rareté 0,5-1 | 1-1,5 | 1,5-2 | 2-2,5 | deck +0,5 à +1 de rareté que l'adversaire | coût moyen ≥ 4 | decks avec un coût 6 |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 0 (actuel) | 64,6 % | 51,1 % | 34,2 % | 27,8 % | 27,2 % | 21,8 % | 33,1 % |
| 40 | 56,7 % | 54,4 % | 40,0 % | 18,3 % | 36,5 % | 13,8 % | 38,4 % |
| 45 | 53,5 % | 54,3 % | 43,1 % | 36,5 % | 47,5 % | 32,9 % | 41,5 % |
| **48** | **48,6 %** | **53,3 %** | **48,3 %** | **50,7 %** | **50,7 %** | 39,8 % | **43,9 %** |
| 50 | 44,3 % | 55,9 % | 50,5 % | 42,3 % | 57,0 % | 35,2 % | 46,6 % |

- **K = 48** neutralise la rareté : les quatre tranches principales (98 % des decks) sont entre 48 et 54 %, dans la marge de bruit.
  Les cas extrêmes restent faibles : decks presque tout Communs 22 % (40 decks), coût moyen < 2 à 14 % (35 decks), coût moyen ≥ 4 à 40 %.
- **K = 50** donne un léger avantage aux decks plus rares (57 % à +0,5-1 de rareté), si tu veux que la collection
  pèse un peu.
- **Minimum de 1 obligatoire** : à K = 48, une Commune notée 45 aurait une puissance de base de −3.
- **Conséquences pour l'app** : les puissances affichées en match deviennent plus petites (de 1 à 49 au lieu de
  45 à 97). Les bonus fixes (+2 sport, +2 club, effets de terrain, capacités +1 à +5) pèsent alors vraiment, ce qui
  rend les synergies intéressantes. Le bonus d'axe (jusqu'à environ +20) devient lui aussi décisif ; il faudra
  peut-être le diviser par 2. Le tutoriel et le texte « Puissance = note » sont à mettre à jour.

### Proposition 2 (secondaire) : coût 6 → 5 pour les 16 cartes notées 92-93

À tester seulement en plus de la proposition 1. Avec K = 48, les decks qui ont un coût 6 passent de 43,9 % à 46,3 % de
victoires et les cartes coût 6 en main au tour 6 sont posées à 89 % au lieu de 86 %. Mais les decks de coût moyen ≥ 4
reculent (39,8 % → 35,4 %). L'effet reste dans la marge de bruit : **non recommandé pour l'instant**. Une fois K fixé,
les cartes coût 6 ne sont plus injouables en pratique.

### Après application (règle du jeu actuelle)

Dans le jeu, le minimum de 1 vaut pour la base **et** pour la puissance finale d'une carte : un Mur adverse ne peut
pas la rendre négative. La simulation de départ ne l'avait pas, d'où de petits écarts avec la ligne K = 48.

| | IA Normal, 1000 matchs | IA Difficile, 300 matchs |
|---|---:|---:|
| deck rareté 0,5 – 1 | 51,5 % | 44,5 % |
| deck rareté 1 – 1,5 | 52,5 % | 55,5 % |
| deck rareté 1,5 – 2 | 48,1 % | 48,9 % |
| deck rareté 2 – 2,5 | 41,7 % | 43,3 % (30 decks) |
| deck +0,5 à +1 de rareté que l'adversaire | 50,0 % | 59,0 % |
| coût moyen 2 – 2,5 | 52,6 % | 41,4 % |
| coût moyen 3,5 – 4 | 42,8 % | 44,5 % |
| coût moyen ≥ 4 | 34,9 % (83 decks) | 33,3 % (21 decks) |
| decks avec ≥ 1 coût 6 | 45,4 % (sans : 51,3 %) | 40,8 % (sans : 52,6 %) |
| coûts 6 posés quand en main au tour 6 | 86 % | 44 % |

Avant, l'écart allait de 28 % à 78 % selon la rareté ; les decks de rareté moyenne 0,5 à 2 (93 % des
decks) sont maintenant tous entre 48 et 53 % avec l'IA Normal. Restent un peu faibles : les decks très chers (coût moyen ≥ 4) et ceux presque tout Communs, deux cas rares.

### Règle actuelle : note + bonus, places comptées

La note − 48 rendait les chiffres du plateau difficiles à relier à la carte (73 affiché 25). La puissance repart donc
de la note, et le levier d'équilibrage change : les places. Avec 4 places par terrain, personne ne les remplit (6,2
cartes posées sur 11,7 places) : poser beaucoup de petites cartes gagne (+40 de note par carte en plus). Avec environ
7 places, les deux camps remplissent le plateau et la question devient « qui mérite une place ».

| places par terrain | places / match | cartes posées | rareté 0,5-1 | 1-1,5 | 1,5-2 | 2-2,5 | deck plus rare (+0,5 à +1) | coût moyen ≥ 4 | decks avec un coût 6 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 4 | 11,7 | 6,2 | 69,7 % | 50,6 % | 33,6 % | 20,4 % | 25,4 % | 9,5 % | 31,9 % |
| 3 | 8,8 | 6,2 | 64,0 % | 53,3 % | 36,2 % | 22,6 % | 32,2 % | 14,1 % | 33,1 % |
| 2 | 6,0 | 5,4 | 33,6 % | 50,5 % | 65,7 % | 68,5 % | 72,6 % | 62,8 % | 57,4 % |
| **2, 3 sur 11 grands terrains, 1 dans l'Octogone** | **7,3** | **5,9** | **46,7 %** | **52,7 %** | **50,3 %** | **54,8 %** | **51,6 %** | 32,6 % | **48,1 %** |

(1000 matchs, IA Normal, graine 7. Bonus actuels : +3 sport, +5 spécialiste.) Avec l'IA Difficile (300 matchs) :
41,1 / 51,6 / 57,6 / 54,2 % selon la rareté, deck plus rare 57,1 %, decks avec un coût 6 : 56,8 %. Un léger avantage
aux collections plus rares, sans écrasement. Grands terrains (3 places) : Stade plein, Parquet légendaire, Sous le
panier, Salle d'entraînement, Ring du main event, Terrain vague, Derby, Choc des sports, Tournoi international,
Centre de formation, Finale.

### Notes recalculées sur le palmarès réel (v3)

Les notes, raretés, coûts, stats et capacités viennent maintenant du palmarès réel (`pipeline/ratings.py`). La répartition
des raretés et des coûts reste la même (Commun 990, Peu commun 450, Rare 216, Épique 108, Mythique 36 ; coûts 523 / 534 /
415 / 189 / 109 / 30), l'équilibre aussi :

| | IA Normal (1000 matchs, graine 7) | IA Difficile (300 matchs, graine 11) |
|---|---:|---:|
| victoires du deck selon la rareté de la carte : Commun / Peu commun / Rare / Épique / Mythique | 47,7 / 51,8 / 50,9 / 47,5 / 46,8 % | 45,5 / 50,9 / 52,7 / 49,3 / 55,1 % |
| decks de rareté moyenne 0,5-1 / 1-1,5 / 1,5-2 | 50,2 / 53,4 / 50,5 % | 36,8 / 56,0 / 55,5 % |
| decks avec un coût 6 | 46,8 % (sans : 51,0 %) | 56,3 % (sans : 48,3 %) |
| cartes posées par camp | 5,8 sur 7,3 places | 6,4 sur 7,4 places |

### v4 : la rareté compte, événements, duos et rivalités

En v3, la rareté ne changeait presque rien (50 / 53 / 50 % de victoires selon la rareté moyenne du deck) : ouvrir des
packs ne rendait pas plus fort. Les grands terrains passent donc de 11 à 4 : Stade plein à craquer, Parquet légendaire,
Sous le panier et Ring du main event gardent 3 places par camp, l'Octogone 1, les autres terrains 2. Un match offre
environ 6,4 places au lieu de 7,3 : chaque place compte, et la carte chère redevient rentable.

Les événements de match (un par tour, du tour 2 au tour 6), les duos (+3 pour chaque carte) et les rivalités (+5) font
partie du moteur, donc de la simulation. L'audit des notes (décembre 2026) a corrigé une trentaine de cartes MMA et catch.

| | IA Normal (1000 matchs, graine 7) | IA Difficile (300 matchs, graine 11) |
|---|---:|---:|
| decks de rareté moyenne 0-0,5 / 0,5-1 / 1-1,5 / 1,5-2 / 2-2,5 | 10,6 / 37,0 / 53,5 / 59,5 / 51,2 % | 0,0 / 27,0 / 53,7 / 69,4 / 68,3 % |
| deck plus rare que l'adversaire de 0,15 à 0,5 / de 0,5 à 1 | 63,4 / 68,5 % | 66,7 / 79,4 % |
| victoires du deck selon la rareté de la carte : Commun / Peu commun / Rare / Épique / Mythique | 43,9 / 49,9 / 53,6 / 55,8 / 53,3 % | 37,7 / 50,1 / 57,1 / 61,0 / 66,5 % |
| coût moyen du deck < 2 / 2-2,5 / 2,5-3 / 3-3,5 / 3,5-4 / ≥ 4 | 16,7 / 31,1 / 48,7 / 57,3 / 57,7 / 53,2 % | 4,8 / 23,7 / 40,6 / 62,6 / 69,4 / 69,6 % |
| decks avec un coût 6 | 53,0 % (sans : 49,1 %) | 65,0 % (sans : 46,1 %) |
| cartes posées par camp | 5,7 sur 6,4 places | 6,0 sur 6,4 places |
| matchs nuls | 0,2 % | 0 % |

Une collection plus rare gagne plus souvent, sans écraser l'IA Normal. L'IA Difficile, qui pose mieux ses grosses
cartes, en profite davantage : un deck plus rare de 0,5 à 1 point gagne 79 % de ses matchs. Les tranches extrêmes
comptent peu de decks (47 pour 0-0,5, 130 pour 2-2,5 avec l'IA Normal), leurs chiffres sont donc moins sûrs.

#### Progression d'un joueur et Carrière

`scripts/progression.ts` suit un joueur qui commence comme une nouvelle sauvegarde (cartes de départ et 3 packs
Standard), puis ouvre d'autres packs. À chaque étape, son meilleur deck (le « Deck auto » de l'appli) affronte les trois
niveaux d'IA et chaque manche de la Carrière. Le joueur est joué par le cerveau de l'IA Normal, une bonne image d'un
joueur occasionnel. 80 matchs par case (marge d'environ ±11 points), graine 13 ; pour les tournois, la finale.

| packs ouverts | rareté moy. du deck | Facile | Normal | Difficile | Quartier | Nations | Combats | NBA | LDC | Panthéon |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 3 | 0,78 | 83 % | 38 % | 39 % | 61 % | 25 % | 33 % | 21 % | 15 % | 8 % |
| 13 | 1,28 | 95 % | 76 % | 51 % | 88 % | 44 % | 53 % | 39 % | 36 % | 28 % |
| 33 | 1,52 | 95 % | 83 % | 61 % | 91 % | 64 % | 66 % | 46 % | 54 % | 30 % |
| 83 | 1,67 | 95 % | 90 % | 75 % | 95 % | 56 % | 62 % | 39 % | 54 % | 29 % |

Toutes les manches, à 3 / 13 / 33 packs :

| tournoi | 1ʳᵉ manche | 2ᵉ manche | finale |
|---|---|---|---|
| Quartier | Les espoirs 99 / 98 / 99 % | Le club du coin 86 / 99 / 98 % | Les vieux briscards 63 / 85 / 90 % |
| Nations | Les Bleus 54 / 83 / 85 % | La Seleção 25 / 55 / 61 % | Albiceleste 18 / 40 / 56 % |
| Combats | Main event UFC 18 / 60 / 63 % | WrestleMania 21 / 51 / 64 % | UFC 229 24 / 51 / 55 % |
| NBA | Los Angeles Lakers 55 / 85 / 81 % | Golden State Warriors 33 / 68 / 66 % | Boston Celtics 21 / 41 / 43 % |
| LDC | Bayern Munich 19 / 33 / 31 % | FC Barcelone 24 / 46 / 38 % | Real Madrid 21 / 31 / 48 % |
| Panthéon | Dream Team 9 / 54 / 55 % | Ballons d'or 19 / 34 / 40 % | Panthéon 14 / 19 / 34 % |

La difficulté monte d'un tournoi à l'autre, et chaque tournoi devient jouable après quelques packs. La finale NBA
(Boston Celtics) passe de l'IA Difficile à l'IA Normal : elle plafonnait à 25 % avec 13 packs, plus dure que la finale
de la Ligue des champions qui vient après. Le Panthéon reste le défi de fin de jeu (34 % en finale à 33 packs).

### v5 : la stat du terrain sert de base

Les trois stats ne servaient presque à rien : seul un +5 pour les spécialistes les faisait entrer en jeu. Désormais, sur
un terrain VIT, TEC ou PUI révélé, chaque carte joue avec sa stat de cet axe au lieu de sa note (le +5 disparaît). Sur
les terrains « ★ », et tant qu'un terrain est caché, elle joue avec sa note. La même carte vaut donc plus ou moins selon
le terrain : un sprinteur domine sous la pluie, un costaud dans l'Octogone.

Les stats sont corrigées en même temps, dans `pipeline/ratings.py` :

- les meilleures cartes ne sont plus bloquées à 99 dans deux ou trois stats, ce qui effaçait leur style : la meilleure
  stat vaut 99 et les autres gardent leur écart (Messi, Curry et Makhachev passent en Technique) ;
- le gabarit des combattantes et des catcheuses se lit dans leur propre catégorie de poids. Sur l'échelle des hommes,
  toutes passaient pour légères, donc rapides : 91 % des combattantes MMA avaient la Vitesse pour meilleure stat et 2 %
  la Puissance, contre 52 % et 37 % maintenant (hommes : 40 % et 46 %) ;
- dix athlètes dont le dataset ne montre pas le style reçoivent un profil à la main (`style` dans
  `pipeline/overrides.json`, avec la raison) : Mbappé, Haaland, Jokić, Adesanya, Topuria, Oliveira, Shevchenko,
  Mackenzie Dern, Bianca Belair et Kofi Kingston.

90 cartes sur 1800 changent de stats, 16 de capacité ; notes, raretés et coûts ne bougent pas.

| | v4 | v5, règle seule | v5, règle et stats corrigées |
|---|---:|---:|---:|
| IA Normal : decks de rareté moyenne 0-0,5 / 0,5-1 / 1-1,5 / 1,5-2 / 2-2,5 | 10,6 / 37,0 / 53,5 / 59,5 / 51,2 % | 11,8 / 38,8 / 53,0 / 55,7 / 60,0 % | 8,6 / 38,8 / 52,7 / 56,1 / 60,7 % |
| IA Normal : deck plus rare que l'adversaire de 0,15 à 0,5 / de 0,5 à 1 | 63,4 / 68,5 % | 61,8 / 64,0 % | 61,3 / 64,8 % |
| IA Normal : victoires du deck selon la rareté de la carte, de Commun à Mythique | 43,9 / 49,9 / 53,6 / 55,8 / 53,3 % | 43,9 / 49,9 / 53,5 / 56,6 / 50,9 % | 43,6 / 49,8 / 53,6 / 56,8 / 52,1 % |
| IA Normal : decks avec un coût 6 (sans) | 53,0 % (49,1 %) | 50,1 % (50,0 %) | 51,7 % (49,5 %) |
| IA Difficile : decks de rareté moyenne 0,5-1 / 1-1,5 / 1,5-2 / 2-2,5 | 27,0 / 53,7 / 69,4 / 68,3 % | 33,3 / 50,2 / 63,4 / 71,9 % | 30,2 / 49,4 / 68,5 / 70,4 % |
| IA Difficile : deck plus rare de 0,5 à 1 | 79,4 % | 73,4 % | 71,0 % |
| IA Normal : puissance moyenne d'un camp sur un terrain en fin de match | 138 | 142 | 142 |

(IA Normal : 1000 matchs, graine 7. IA Difficile : 300 matchs, graine 11.) L'équilibre tient : les écarts avec la v4
restent dans la marge des tirages (environ ±5 points pour 300 decks, ±8 pour 140), et une collection plus rare gagne
toujours plus souvent, du bas au haut de l'échelle.

Progression d'un joueur (80 matchs par case, graine 13) :

| packs ouverts | rareté moy. du deck | Facile | Normal | Difficile | Quartier | Nations | Combats | NBA | LDC | Panthéon |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 3 | 0,78 | 86 % | 39 % | 30 % | 63 % | 23 % | 28 % | 24 % | 30 % | 20 % |
| 13 | 1,25 | 96 % | 75 % | 51 % | 83 % | 44 % | 57 % | 43 % | 38 % | 30 % |
| 33 | 1,48 | 96 % | 76 % | 56 % | 81 % | 51 % | 61 % | 53 % | 51 % | 41 % |
| 83 | 1,64 | 96 % | 80 % | 69 % | 86 % | 52 % | 63 % | 53 % | 50 % | 38 % |

Même forme qu'en v4, à la marge près (±11 points par case) : chaque palier de packs rend plus fort, et le Panthéon reste
le défi de fin de jeu.

### Ce qui reste inchangé

Les ids (les sauvegardes restent valides). Depuis la v3, raretés et capacités suivent le palmarès réel.

## Reproduire

```bash
npm run simulate -- 1000 1 7            # règle du jeu (stat du terrain ou note, + bonus ; places comptées)
npm run simulate -- 300 2 11            # IA Difficile
npm run progression -- 80 13            # progression d'un joueur : niveaux d'IA et manches de la Carrière
SLOTS="3,octogone=2" npm run simulate -- 1000 1 7   # hypothèse : 3 places partout, 2 dans l'Octogone
npm run simulate -- 1000 1 7 0 cartes-modifiées.json    # proposition 2 (fichier de cartes au même schéma)
```
