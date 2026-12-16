# Multi-Sport TCG

Jeu de cartes multi-sports (football, NBA, MMA, catch) jouable dans le navigateur : ouverture de packs avec raretés,
collection de **1 800 cartes** d'athlètes réels, et duels de stats contre l'ordinateur.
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

- **Raretés** (chance par carte de pack) : Commun 70 % · Peu commun 20 % (+3 sur sa meilleure stat) ·
  Rare 7,5 % (+5 partout) · Épique 2 % (**Relance**) · Mythique 0,5 % (**Joker**).
- **Packs** : 1 pack gratuit par jour ; Standard 100 🪙, Sport 150 🪙, Élite 500 🪙. Épique garantie au plus tard au 20ᵉ pack
  sans Épique, Mythique au 100ᵉ. Doublons → poussière ✨ pour fabriquer la carte de son choix.
- **Duel** : équipe de 5 cartes pour **15 énergie** max (le chiffre en haut à droite de chaque carte). 5 manches, le premier à 3.
  Le meneur choisit sa carte et la stat (VIT, END, TEC, PUI) ; l'autre pose sa carte sans connaître la stat.
  - **Joker** (Mythique non meneuse) : change la stat après la révélation.
  - **Relance** (Épique qui perd) : rejoue la comparaison sur une autre stat, une fois par duel.
- **Récompenses** : victoire 30 / 50 / 80 🪙 (Facile / Normal / Difficile), défaite ou nul 10 🪙.

## Développement

```bash
npm test                 # tests de la logique de jeu (vitest)
python3 -m pytest pipeline/tests -q
```

- `src/game/` : logique pure (packs, pitié, économie, équipe, duel, IA).
- `src/ui/` : écrans React et rendu des cartes (`Card.tsx`, `card.css`).
- `pipeline/` : génération de `public/data/cards.json` et des images `public/img/`.

### Regénérer les cartes

```bash
git clone --depth 1 https://github.com/joladebrouille5-cmyk/sportsdb-dataset1 ../sportsdb-dataset1
pip install pillow
python3 pipeline/build.py --data ../sportsdb-dataset1/data
```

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
