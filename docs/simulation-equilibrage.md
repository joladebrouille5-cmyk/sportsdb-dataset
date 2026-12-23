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
