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
  VIT/TEC/PUI suivent le profil réel (poste, taille, poids, âge, façon de gagner). Chaque fiche affiche « Pourquoi 94 ? »
  avec 3 faits (« 8× Ballon d'Or », « Bilan 19-2 »). La rareté est le rang dans son sport (top 2 % Mythique).
- **Raretés** (chance par carte de pack) : Commun 70 % · Peu commun 20 % (+3 sur sa meilleure stat) ·
  Rare 7,5 % (+5 partout + une capacité) · Épique 2 % (capacité plus forte) · Mythique 0,5 % (capacité signature).
- **Packs** : 1 pack gratuit par jour ; Standard 100, Sport 150, Élite 500 pièces. Épique garantie au plus tard au 20ᵉ pack
  sans Épique, Mythique au 100ᵉ. Doublons → poussière pour fabriquer la carte de son choix.
- **Match « Terrains »** : deck de **12 cartes**, **6 tours**, énergie = numéro du tour (le chiffre en haut à droite d'une
  carte est son coût). 3 terrains tirés au hasard (dévoilés aux tours 1, 2, 3), **2 places par camp** sur un terrain, 3 sur les grands terrains, 1 dans l'Octogone (5 à 9 places en tout, connues dès le début).
  Les deux camps posent en secret, puis tout se révèle (celui qui mène révèle d'abord). Après le tour 6, gagne
  **2 terrains sur 3** (égalité : puissance totale).
  - Chaque terrain fait compter une stat (VIT, TEC, PUI ou ★) et a une règle (23 terrains).
  - **Temps forts** : après chaque révélation, chaque terrain où l'on a posé joue une action, dans le sport du terrain et
    le style de la meilleure stat de la carte (« Haaland frappe — BUT ! », « Gobert dunke — DUNK ! », « Makhachev étrangle —
    SOUMIS ! ») ; « ARRÊT ! / CONTRÉ ! » si l'autre camp garde l'avantage. Fin de match : MVP avec son palmarès.
  - **Puissance** d'une carte = sa **note** + des bonus tous annoncés : **+3 sport** pour les athlètes du sport du terrain (pelouse → foot, parquet → basket, cage → MMA, ring → catch), **+5** sur un terrain VIT/TEC/PUI pour les spécialistes de cette stat (leur meilleure stat), plus la règle du terrain, le collectif et les capacités. Touche une carte posée : « 54 de base +3 sport +2 terrain = 59 ».
    **Collectif** : +2 si un coéquipier du même club est sur le terrain, +1 pour la même nationalité.
  - **Capacités**, selon la rareté et la meilleure stat (le style de l'athlète) : Peu commun Régulier / Endurant, Rare
    Sprinteur (VIT) / Meneur (TEC) / Mur (PUI), Épique Clutch / Capitaine / Intimidation, Mythique Légende — et Ballon d'or
    pour les vrais lauréats.
- **Récompenses** : victoire 30 / 50 / 80 🪙 (Facile / Normal / Difficile), défaite ou nul 10 🪙.

## Développement

```bash
npm test                 # tests de la logique de jeu (vitest)
python3 -m pytest pipeline/tests -q
```

- `src/game/` : logique pure (packs, pitié, économie, deck, moteur de match `match.ts`, terrains, capacités, IA `matchAi.ts`).
- Équilibrage vérifié par simulation : avec ~20 packs ouverts et le deck auto, ~70 % de victoires contre l'IA Normal ;
  le deck auto bat un deck aléatoire ~76 % du temps.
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
combat, gabarit, lignes « Pourquoi ? », note visée) avec la raison de chaque correction ; `ratings.py` l'applique à chaque
recalcul. Aujourd'hui : Khabib Nurmagomedov, Gunther, Logan Paul.

Le script récupère le profil complet des ~4 300 footballeurs candidats via l'API TheSportsDB v2 (clé Premium requise ;
réponses mises en cache dans `pipeline/.cache/`), calcule les stats (notoriété, salaire, palmarès MMA, physique, poste),
les raretés par sport et le coût en énergie, puis télécharge uniquement les ~1 800 photos utiles en WebP.
Quotas : foot 900, NBA 400, MMA 380, catch 120 (`QUOTA` dans `pipeline/build.py`).

## Application Android (APK)

Le jeu est empaqueté avec [Capacitor](https://capacitorjs.com) (dossier `android/`). Pour reconstruire l'APK :

```bash
npm install
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug     # → android/app/build/outputs/apk/debug/app-debug.apk
```

Prérequis : JDK 21 et le SDK Android (plateforme 36, variable `ANDROID_HOME` ou `android/local.properties`).
Le bouton retour d'Android ramène à l'accueil (et quitte depuis l'accueil). La sauvegarde reste dans l'application.
