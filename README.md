# Multi-Sport TCG

Jeu de cartes multi-sports (football, NBA, MMA, catch) jouable dans le navigateur : ouverture de packs avec raretés,
collection de **1 800 cartes** d'athlètes réels, et matchs sur 3 terrains contre l'ordinateur.
Données et photos issues de [`sportsdb-dataset1`](https://github.com/joladebrouille5-cmyk/sportsdb-dataset1) (TheSportsDB).

> Projet perso, à jouer **en local** : les photos d'athlètes réels ne sont pas destinées à une mise en ligne publique.

## Lancer le jeu

Prérequis : [Node.js](https://nodejs.org) 20 ou plus.

```bash
npm install
npm run dev
```

Ouvre ensuite l'adresse affichée (`http://localhost:5173`).

**Sur ton téléphone** (même Wi-Fi que l'ordinateur) : `npm run dev` affiche aussi une adresse « Network »
(par ex. `http://192.168.1.20:5173`) ; ouvre-la dans le navigateur du téléphone.
Version optimisée : `npm run build && npm run preview -- --host`.

La partie est sauvegardée dans le navigateur (par appareil).

## Règles en bref

- **Notes fondées sur le réel** : la note (45-97) de chaque athlète vient de son palmarès TheSportsDB — titres et
  distinctions pondérés (Ballon d'Or, MVP NBA, ceintures…), exploits (homme du match, matchs à 50 pts), bilans de combat
  UFC/PFL/KSW (victoires, KO, soumissions, combats pour le titre, têtes d'affiche), salaire et niveau actuel. Les stats
  VIT/TEC/PUI suivent le profil réel (poste, taille, poids lu dans la catégorie de l'athlète, âge, façon de gagner), et la
  meilleure garde son avance même au sommet (99, pas trois stats bloquées à 99). Chaque fiche affiche « Pourquoi 94 ? »
  avec 3 faits (« 8× Ballon d'Or », « Bilan 19-2 »). La rareté est le rang dans son sport (top 2 % Mythique).
- **Raretés** (chance par carte de pack) : Commun 70 %, Peu commun 20 % (petite capacité), Rare 7,5 % (capacité),
  Épique 2 % (capacité plus forte), Mythique 0,5 % (Légende, ou Ballon d'or pour les vrais lauréats). La capacité suit
  la meilleure stat de l'athlète : Sprinteur ou Clutch en Vitesse, Meneur ou Capitaine en Technique, Mur ou Intimidation
  en Puissance.
- **Packs** : 1 pack gratuit par jour ; Standard 100, Sport 150, Élite 500 pièces. Épique garantie au plus tard au 20ᵉ pack
  sans Épique, Mythique au 100ᵉ. Doublons → poussière pour fabriquer la carte de son choix.
- **Match « Terrains »** : deck de **12 cartes**, **6 tours**, énergie = numéro du tour (le chiffre en haut à droite d'une
  carte est son coût). 3 terrains tirés au hasard (dévoilés aux tours 1, 2, 3), **2 places par camp** sur un terrain,
  3 sur les 4 grands terrains (Stade plein à craquer, Parquet légendaire, Sous le panier, Ring du main event), 1 dans l'Octogone (environ 6 places par
  match, connues dès le début) : les places sont rares, les grandes cartes valent leur coût.
  Les deux camps posent en secret, puis tout se révèle (celui qui mène révèle d'abord). Après le tour 6, gagne
  **2 terrains sur 3** (égalité : puissance totale).
  - Chaque terrain fait compter une stat (VIT, TEC, PUI ou ★) et a une règle (23 terrains).
  - **Temps forts** : après chaque révélation, chaque terrain où l'on a posé joue une action, dans le sport du terrain et
    le style de la stat qui compte sur ce terrain, la meilleure de la carte sur un terrain « note » (« Haaland frappe — BUT ! », « Gobert dunke — DUNK ! », « Makhachev étrangle —
    SOUMIS ! ») ; « ARRÊT ! / CONTRÉ ! » si l'autre camp garde l'avantage. Fin de match : MVP avec son palmarès.
  - **Puissance** d'une carte = sa **base** + des bonus tous annoncés. Chaque terrain se joue sur une stat : sur un terrain **VIT**, la base est la Vitesse de la carte ; sur **TEC**, sa Technique ; sur **PUI**, sa Puissance ; sur un terrain « note » (et tant qu'un terrain est caché), sa **note**. Les 3 stats sont affichées sur chaque carte posée et en main, celle qui compte en jaune. Bonus : **+3 sport** pour les athlètes du sport du terrain (pelouse → foot, parquet → basket, cage → MMA, ring → catch), la règle du terrain, le collectif et les capacités. Touche une carte posée : « VIT 94 +3 sport +2 terrain = 99 » ; touche une carte de ta main : sa puissance sur chacun des 3 terrains.
    **Collectif** : +2 si un coéquipier du même club est sur le terrain, +1 pour la même nationalité.
    **Duos et rivalités réels** (`src/game/links.ts`) : Khabib et Makhachev, Curry et Durant, les Uso… +3 chacun s'ils
    jouent sur le même terrain ; une carte qui rejoint un terrain où son rival adverse était déjà (Messi / Ronaldo,
    Khabib / McGregor, Cody / Reigns…) gagne +5.
  - **Événements** (`src/game/twists.ts`) : un par tour à partir du tour 2, annoncé aux deux camps avant de jouer :
    Ola du public, Prime time, Jeunes pousses, Carton rouge, Blessure, Mercato, Remontada, Temps additionnel, Coupure de
    courant. Chaque effet apparaît dans le détail de la puissance sous le nom de l'événement.
  - **Capacités**, selon la rareté et la meilleure stat (le style de l'athlète) : Peu commun Régulier / Endurant, Rare
    Sprinteur (VIT) / Meneur (TEC) / Mur (PUI), Épique Clutch / Capitaine / Intimidation, Mythique Légende — et Ballon d'or
    pour les vrais lauréats.
- **Récompenses** : victoire 30 / 50 / 80 🪙 (Facile / Normal / Difficile), défaite ou nul 10 🪙.
- **Carrière** (`src/game/career.ts`) : 6 tournois à thème de 3 manches (quart, demi, finale), du Tournoi de quartier au
  Panthéon en passant par la Coupe des nations, la Nuit des combats, les Finales NBA et la Ligue des champions. Chaque
  adversaire joue les cartes de son thème (les Bleus, les Warriors, le Real Madrid…). Première victoire d'une manche :
  des pièces ; finale gagnée : des packs, et le tournoi suivant s'ouvre.
- **Missions du jour** (`src/game/missions.ts`) : 3 défis tirés chaque jour (gagner un match, poser 3 cartes d'un sport,
  gagner les 3 terrains…), payés en pièces ; les 3 réussies donnent un Pack Standard.
- **Aide au deck** : courbe d'énergie avec la cible conseillée par coût, alertes (pas assez de petites cartes, coût
  moyen trop haut, trop de cartes à 6), bouton « Compléter » qui garde tes choix, duos à former.

## Développement

```bash
npm test                 # tests de la logique de jeu (vitest)
FUZZ=2500 npx vitest run src/game/fuzz.test.ts   # le moteur sur 2 500 matchs aléatoires (120 par défaut)
python3 -m pytest pipeline/tests -q
```

- `src/game/` : logique pure (packs, pitié, économie, deck, moteur de match `match.ts`, terrains, capacités, IA `matchAi.ts`).
- Équilibrage vérifié par simulation (`npm run simulate`, `npm run progression`, détails dans
  `docs/simulation-equilibrage.md`) : un deck plus rare gagne plus souvent sans tout écraser, et la Carrière monte en
  difficulté d'un tournoi à l'autre.
- `src/ui/` : écrans React et rendu des cartes (`Card.tsx`, `card.css`).
- `pipeline/` : génération de `public/data/cards.json` et des images `public/img/`.

### Regénérer les cartes

```bash
git clone --depth 1 https://github.com/joladebrouille5-cmyk/sportsdb-dataset1 ../sportsdb-dataset1
pip install pillow
python3 pipeline/build.py --data ../sportsdb-dataset1/data   # photos, bios, écussons (si la liste de cartes change)
python3 pipeline/facts.py                                     # palmarès, distinctions, profils (cache pipeline/.cache/)
python3 pipeline/ratings.py ../sportsdb-dataset1/data         # notes, raretés, coûts, stats, capacités, faits -> cards-v2.json
python3 pipeline/merge_v2.py                                  # -> public/data/cards.json
```

`cards-v2.json` (racine) fait foi pour tout ce qui compte en match ; `ratings.py` le recalcule à partir des données
réelles (voir l'en-tête du script pour les pondérations) et `merge_v2.py` y ajoute la bio, le drapeau, l'écusson et l'id
TheSportsDB. Les ids ne changent jamais : les collections sauvegardées restent valides.

Quand TheSportsDB est incomplet, `pipeline/overrides.json` corrige une carte à la main (titres manquants, bilan de
combat, gabarit, style de jeu VIT/TEC/PUI, lignes « Pourquoi ? », note visée) avec la raison de chaque correction ; `ratings.py` l'applique à chaque
recalcul. Une note visée fixe le rang de la carte dans son sport ; quand plusieurs cartes visent la même note, la suivante
prend le rang juste en dessous. Aujourd'hui : Khabib Nurmagomedov, Gunther, Logan Paul, puis l'audit de décembre 2026
(Tom Aspinall, Georges St-Pierre, Daniel Cormier, Zhang Weili, Julianna Peña, Alexa Grasso, Raquel Pennington,
Belal Muhammad, Jéssica Andrade ; Damian Priest, Iyo Sky, Tiffany Stratton, Liv Morgan, Bianca Belair, Nia Jax,
Jade Cargill, LA Knight, Jacob Fatu, Alexa Bliss, et le rang d'anciens champions du monde qu'ils auraient fait reculer).
`merge_v2.py` unifie aussi les noms de club (« Paris SG » → « Paris Saint-Germain ») pour que le bonus de club marche.

Le script récupère le profil complet des ~4 300 footballeurs candidats via l'API TheSportsDB v2 (clé Premium requise ;
réponses mises en cache dans `pipeline/.cache/`), calcule les stats (notoriété, salaire, palmarès MMA, physique, poste),
les raretés par sport et le coût en énergie, puis télécharge uniquement les ~1 800 photos utiles en WebP.
Quotas : foot 900, NBA 400, MMA 380, catch 120 (`QUOTA` dans `pipeline/build.py`).

## Application Android : version perso et version Play Store

Le jeu est empaqueté avec [Capacitor](https://capacitorjs.com) (dossier `android/`). Chaque version donne deux fichiers :

```bash
npm install
npm run android     # → builds/MultiSportTCG-perso-<version>.apk et builds/MultiSportTCG-playstore-<version>.aab
```

- **APK perso** : appli « Multi-Sport perso », à installer directement sur ton téléphone. Elle a son propre identifiant,
  elle ne bloque donc ni la version Play Store ni d'anciens APK de test.
- **AAB Play Store** : à envoyer dans la Google Play Console.

Les clés de signature ne sont pas dans le dépôt (public) : voir [docs/android-builds.md](docs/android-builds.md), qui
explique aussi l'installation sur le téléphone et la mise en ligne sur Google Play.

Prérequis : JDK 21 et le SDK Android (plateforme 36, variable `ANDROID_HOME` ou `android/local.properties`).
Le bouton retour d'Android (comme la touche Échap) ferme d'abord la fiche ouverte ; pendant un match, il demande
confirmation avant d'abandonner la partie ; sinon il ramène à l'accueil, et il quitte depuis l'accueil.
La sauvegarde reste dans l'application ; si le téléphone ne peut plus l'écrire (stockage plein), un bandeau le dit.
