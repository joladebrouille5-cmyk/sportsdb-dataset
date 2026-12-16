# MultiSportTCG — polish & bugs visuels

Diagnostic fait à partir de l'APK (app Capacitor, CSS/JS bundlés) et des captures du 16/12/2026.
Les correctifs CSS ci-dessous sont des surcharges à coller à la fin du fichier CSS source
(ou à intégrer proprement dans les règles existantes).

## 1. Chevauchement nom / rareté sur les cartes (visible sur Mbappé Mythique)

Cause : `.tcg .nameband` fait 66 % de large, et `.tcg .rtag` (étoiles + « MYTHIQUE »)
s'étend vers la gauche depuis `right:.85em`. Avec 5 étoiles, le tag recouvre
le sous-titre (poste) de la bande de nom.

```css
.tcg .nameband { width: 56%; }
.tcg .sub { max-width: 82%; }
.tcg .rtag {
  max-width: 46%;
  font-size: .78em;
  padding: 0 .55em;
  gap: .25em;
  white-space: nowrap;
}
.tcg .rtag .stars { font-size: .92em; letter-spacing: -.12em; }
```

## 2. Badge « NOUVEAU » rogné en haut de l'écran récap d'ouverture

Cause : `.flip .tag` est en `top:-10px`, et `.reveal` n'a aucun padding haut :
le badge passe sous l'en-tête collant / est coupé.

```css
.reveal { padding-top: 16px; row-gap: 22px; }
.flip .tag { top: -12px; box-shadow: 0 2px 8px #0008; }
```

## 3. Zones sûres (encoche / barre de gestes Android)

Aucun `env(safe-area-inset-*)` dans le CSS actuel : l'en-tête collant et le bas
de page peuvent passer sous l'encoche ou la barre de navigation.

```css
.topbar-app { padding-top: calc(10px + env(safe-area-inset-top)); }
.app { padding-bottom: calc(40px + env(safe-area-inset-bottom)); }
```

## 4. Cibles tactiles trop petites

`.chip` (~30 px de haut) et `button.ghost` sont sous le minimum recommandé de 44 px.

```css
.chip { min-height: 40px; padding: 8px 14px; }
button.ghost { min-height: 44px; padding: 10px 8px; }
button:focus-visible, .chip:focus-visible {
  outline: 2px solid var(--primary); outline-offset: 2px;
}
```

## 5. Textes à pluraliser proprement (JS)

- `5 nouvelle(s) carte(s)` → `5 nouvelles cartes` / `1 nouvelle carte`
- `4 pack(s) en attente` → `4 packs en attente` / `1 pack en attente`
- `Touche le pack pour l'ouvrir` : OK, mais harmoniser le tutoiement partout.

```js
const plural = (n, sing, plur) => `${n} ${n > 1 ? plur : sing}`;
// plural(v, 'nouvelle carte', 'nouvelles cartes')
// plural(e.unopened.length, 'pack en attente', 'packs en attente')
```

## 6. Confort

```css
@media (prefers-reduced-motion: reduce) {
  .pack:after, .tcg .sheen, .tcg .sparkles, .tcg .aura,
  .flip:not(.flipped).glow-r3 .back .tcg,
  .flip:not(.flipped).glow-r4 .back .tcg { animation: none; }
}
```

## À vérifier sur appareil

- Écran boutique : prix des packs lisibles quand le solde est à 0
  (griser le bouton + afficher « Il te manque X pièces » plutôt qu'un bouton mort).
- Cartes size-xs dans la collection : le nom reste-t-il lisible à 4,6 px de base ?
- Rotation / petits écrans (< 360 px) : la grille `.grid` et `.reveal` doivent
  passer à 2 colonnes sans débordement horizontal.
