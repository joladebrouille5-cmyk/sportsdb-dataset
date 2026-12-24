# Simulation d'équilibrage du match de foot

## Le modèle en dix lignes

1. Six tranches de 15 minutes, jouées minute par minute (temps additionnel de 1 à 5 minutes), tirage à graine.
2. Attaque, création, défense et gardien : stats des joueurs selon la ligne de leur poste, × poste (1, 0,9, 0,8),
   × collectif (−6 % à +6 %, titulaires seulement), × fraîcheur (0,85 à 1), × 0,85 par joueur manquant.
3. La possession suit la création ; le nombre de tirs (loi de Poisson) suit la possession et attaque / défense adverse.
4. Un tir entre selon le tireur contre le gardien ; sinon arrêt, poteau, contre ou à côté.
5. Tactiques : pressing > équilibré > contre-attaque > pressing (plus de tirs pour qui a le dessus).
6. Attaque : tirs créés et concédés × 1,25. Jeu fermé : créés × 0,7, concédés × 0,75.
7. Fatigue : −6 par tranche (−8 en pressing) ; un remplaçant entre à 100.
8. L'ordinateur change jusqu'à 3 joueurs sous 80 de fraîcheur à la 60e, attaque s'il est mené à la 70e, ferme à la 80e
   s'il mène d'un but, et joue son style 7 fois sur 10.
9. Au plus 2 temps forts par tranche (buts et penalties manqués toujours montrés) ; au plus 3 décisions, mi-temps incluse.
10. « Résultat direct » : le même match, avec le choix neutre à chaque décision.

Les constantes sont en tête de `src/match/sports/foot/sim.ts`, sauf les lignes et le jeu à dix (`forces.ts`) et
l'avantage tactique (`tactics.ts`).

## La table

Ordinateur contre ordinateur, équipes composées (`autoBuild`) de vraies cartes autour d'une note de 75, collectif 50
des deux côtés sauf pour son cas. « Victoires » : le camp avantagé (nuls exclus pour les écarts de note).

4000 matchs par cas, graine 1

| cas | victoires | nuls | buts par match | tirs par équipe |
|---|---:|---:|---:|---:|
| Équipes égales | 37,3 % | 25,8 % | 2,68 | 11,88 |
| +5 de note (nuls exclus) | 62,2 % | 25,2 % | 2,72 | 11,92 |
| +10 de note (nuls exclus) | 71,5 % | 22,8 % | 2,78 | 11,99 |
| Collectif 100 contre 0 | 53,4 % | 23,3 % | 2,78 | 11,99 |
| 3 joueurs hors poste | 30,7 % | 25,5 % | 2,61 | 11,82 |
| Pressing haut contre équilibré | 45,8 % | 25,1 % | 2,71 | 12,00 |
| Équilibré contre contre-attaque | 44,0 % | 25,6 % | 2,69 | 11,96 |
| Contre-attaque contre pressing haut | 44,5 % | 25,5 % | 2,70 | 11,95 |

## La lancer

```
npm run simulate                  # 4 000 matchs par cas, graine 1
npm run simulate -- 20000 7       # nombre de matchs par cas, graine
npx vitest run src/match          # les mêmes cibles, vérifiées
```

Cibles : 2,4 à 3,0 buts, 20 à 32 % de nuls et 10 à 15 tirs par équipe à forces égales ; +5 de note 57 à 67 % ; +10
70 à 80 % ; collectif 100 contre 0 45 à 55 % ; 3 joueurs hors poste au moins 5 points de moins ; la bonne tactique 42 à
48 %.

# Progression d'un joueur régulier

Un joueur simulé, avec les fonctions du jeu : chaque jour le pack gratuit et 8 matchs de saison (30 minutes), les
récompenses des objectifs touchées dès qu'elles sont gagnées, la tactique demandée par un objectif, un Pack Classique
dès 1 000 pièces, « Équipe auto » après chaque pack. Il n'achète rien au mercato et ne vend rien à la main. « Premier
Élite » et « onze Or » (les 11 titulaires Or ou Élite) : part des joueurs qui l'ont eu au plus tard ce jour-là.
Cibles (spec 8) : 80 % pour le premier Élite au jour 7, 80 % pour le onze Or au jour 14.

200 joueurs, 14 jours, graine 1 (division et cartes : valeurs médianes en fin de journée)

| jour | premier Élite | onze Or | sans objectifs : Élite | sans objectifs : onze Or | division | cartes |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 19 % | 0 % | 15 % | 0 % | 10 | 34 |
| 2 | 71 % | 5 % | 69 % | 4 % | 9 | 75 |
| 3 | 91 % | 35 % | 88 % | 24 % | 8 | 112 |
| 4 | 100 % | 66 % | 98 % | 56 % | 7 | 153 |
| 5 | 100 % | 75 % | 99 % | 68 % | 7 | 170 |
| 6 | 100 % | 89 % | 100 % | 82 % | 7 | 206 |
| 7 | 100 % | 94 % | 100 % | 94 % | 6 | 246 |
| 8 | 100 % | 99 % | 100 % | 99 % | 5 | 285 |
| 9 | 100 % | 100 % | 100 % | 99 % | 5 | 321 |
| 10 | 100 % | 100 % | 100 % | 100 % | 5 | 339 |
| 11 | 100 % | 100 % | 100 % | 100 % | 4 | 375 |
| 12 | 100 % | 100 % | 100 % | 100 % | 3 | 415 |
| 13 | 100 % | 100 % | 100 % | 100 % | 3 | 449 |
| 14 | 100 % | 100 % | 100 % | 100 % | 3 | 484 |

Par joueur : 112 matchs (54 % gagnés), 84,9 Classiques (80,7 sans objectifs), 37,3 objectifs du jour sur 42, 11,4 de la
semaine.

Les deux cibles sont atteintes en foot, seul sport jouable ici, y compris sans aucun objectif : les matchs, les prix de
saison et les doublons paient à eux seuls environ 6 Classiques par jour. La cible de la spec est une équipe Or dans
chaque sport, avec une seule monnaie pour tous : ce rythme sera partagé quand les autres sports arriveront, et les prix
comme les probabilités des packs restent tels quels. Les récompenses des objectifs ajoutent peu (+5 % de packs).

## Les récompenses des objectifs

| Du jour (3 parmi ceux-ci) | Pièces | De la semaine (victoires, et 4 autres) | Récompense |
|---|---:|---|---|
| Gagne un match / 2 matchs | 150 / 250 | Gagne 15 matchs | Pack Foot |
| Marque 3 buts / 5 buts | 150 / 250 | Marque 30 buts | Pack Classique |
| Gagne avec une tactique donnée | 200 | 5 victoires avec une tactique | 800 |
| Ouvre un pack | 100 | Ouvre 5 packs | 500 |
| Joue avec un collectif d'au moins 25 | 200 | 5 matchs avec un collectif d'au moins 30 | 600 |
| Garde ta cage inviolée | 250 | 4 fois cage inviolée | 900 |
| Marque avec un joueur d'une nation | 250 | 5 buts avec des joueurs d'une nation | 800 |
| Gagne avec 2 buts d'écart | 200 | 5 fois avec 2 buts d'écart | 900 |

Un objectif de collectif n'est tiré que si les cartes du club peuvent l'atteindre (`src/club/reach.ts` compose une équipe
qui le prouve) ; sinon un autre objectif le remplace. Sur 100 clubs au seul pack de bienvenue, placés à la main en
4-3-3, 85 peuvent atteindre 25 et 55 peuvent atteindre 30 ; après 3 Classiques, tous.

```
npm run progression                 # 200 joueurs, 14 jours, graine 1
npm run progression -- 60 21 7      # joueurs, jours, graine
npx vitest run src/economy          # les deux cibles, vérifiées sur 60 joueurs
```
