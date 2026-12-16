# MultiSportTCG — refonte cartes & stats (v2)

## Constat (données actuelles)
- Stats générées par rareté + bruit : distributions identiques pour VIT/END/TEC/PUI
  et pour les 4 sports. Aucun profil par poste.
- Moyennes : Commun 49, Peu commun 76, Rare 89, Épique 94, Mythique 96.
  Saut énorme puis écrasement en haut. Toutes les Épiques/Mythiques coûtent 5.

## v3 : notes fondées sur le palmarès réel (pipeline/facts.py + ratings.py)
- Source : TheSportsDB (titres et distinctions avec saisons, exploits, profil : taille, poids, âge, salaire) et les
  résultats UFC/PFL/KSW du dataset (victoires, KO, soumissions, combats pour le titre, têtes d'affiche).
- Score = 0,7 × max(palmarès, niveau actuel) + 0,3 × min : une légende et une star montante sont toutes deux bien placées.
  Palmarès en échelle log (8 Ballons d'Or ≫ 1 titre), titres individuels > titres d'équipe > coupes.
- Note = rang dans le sport, courbe monotone qui respecte les plages ci-dessous ; rareté = rang (2 / 6 / 12 / 25 / 55 %).
- Stats = note ± profil mesuré (poste, gabarit, âge ; MMA : part de KO → PUI, de soumissions → TEC, finitions rapides et
  catégorie légère → VIT). Capacité = rareté × meilleure stat ; Ballon d'or réservé aux lauréats.
- `facts` : 3 lignes affichées sous « Pourquoi 94 ? ». Ids inchangés ; 740 cartes changent de rareté (message unique).
- Simulation (1000 matchs, IA Normal) : victoires selon la rareté des cartes 47-52 %, équilibre conservé.
- Corrections à la main (`pipeline/overrides.json`) quand les données sont trouées : la carte prend dans son sport le rang
  qui donne la note visée, rareté et coût suivent, les parts de rareté restent fixes. Khabib 95 Mythique (29-0, champion
  UFC), Gunther 87 Épique (champion du monde WWE 2024), Logan Paul 76 Rare (champion des États-Unis WWE 2023).

- Audit de décembre 2026 : 22 cartes corrigées ou fixées (titres récents absents de TheSportsDB : Aspinall champion
  des lourds 2025, Priest champion du monde 2024, Iyo Sky, Tiffany Stratton, Nia Jax, Jacob Fatu… ; légendes retraitées
  sous-notées : St-Pierre, Cormier). Plusieurs cartes visant la même note prennent des rangs voisins ; d'anciens champions
  du monde (Owens, McIntyre, Rey Mysterio, Kofi, Sheamus, Bálor) gardent leur rang. Noms de club unifiés.

## v4 : « Prime Time », l'appli comme une soirée de sport à la télé
- Palette : nuit #070D1C (ciel du stade), plateaux studio #0F1930, craie #EEF2FA, or trophée #F2C14E pour l'unique
  action du moment, une couleur de chaîne par sport (foot #2F9E4F, basket #E0701F, MMA #C8272F, catch #2A62D6) qui ne
  sert qu'à dire le sport, vert / rose pour les deux camps.
- Typo : Big Shoulders Display (titres, chiffres, en casse de phrase), Archivo (texte).
- Grammaire télé : bandeaux « lower third » à bord biseauté (titres de section, annonces de tour), bouton principal en
  « slash » or incliné, liseré des 4 chaînes sous la barre du haut, score en « bug » télé, ticker « Direct ».
- Majuscules : seulement pour ce qui est imprimé ou « à l'antenne » (nom de maillot, nom sur la carte, pack, affiche
  « Toi vs … », numéro du tour, tampons Gagné / Perdu, ticker Direct). Tout le reste de l'interface en casse de phrase.
- Un élément fort par écran : le nom de ta star en géant derrière sa carte (accueil), le tableau de chaque tournoi
  (Carrière), la courbe d'énergie case par case (deck), l'annonce de l'arbitre rayée noir et blanc (événements en match),
  la présentation du joueur comme à la télé (walkout : faisceau de lumière, indices en grand, barres d'indices).
- Boutique : chaque pack posé sur une bande inclinée de sa couleur ; le pack Élite a un liseré or.
- Plancher qualité : jusqu'à 340 px de large, focus visible, animations coupées en « réduire les animations ».

## Nouveau modèle (cards-v2.json, 1 800 cartes, ids inchangés)
- `note` : note globale, puissance de base en match.
  Commun 45-65 · Peu commun 60-75 · Rare 72-85 · Épique 83-92 · Mythique 90-97.
  Zones chevauchantes : la rareté est un plafond, pas un passe-droit.
- `stats` : 3 axes VIT / TEC / PUI, profilés par poste et sport
  (défenseur lent mais puissant, ailier rapide mais fragile…).
  Écart plus marqué en basse rareté (identité), cartes complètes en Mythique.
- `cost` : lié à la note, de 1 à 6 (Mythique = tour 6 ou économie d'énergie).
- `ability` : aucune en Commun, simple en Peu commun, mot-clé en Rare,
  renforcée en Épique, signature en Mythique. Cohérente avec le profil
  (Mur pour un défenseur, Meneur/Capitaine pour un milieu…).
- Le classement relatif des cartes dans chaque rareté est conservé.

## Carte (visuel)
- Photo plein cadre + dégradé bas. Cadre coloré = rareté (rien d'autre).
- Haut-gauche : note en très gros + poste abrégé (BU, MDC, DC…).
- Haut-droite : coût ⚡. Bas : nom, club · pays, capacité en 1 ligne,
  3 stats en barres avec valeur.
- Supprimés : icônes des 4 sports, étoiles, mot de rareté, gemme,
  numéro /1800, mention MULTI-SPORT TCG, bio (à garder dans la fiche détail).

## Écran match
- Mini-carte posée : photo + puissance actuelle + coût. Rien d'autre.
  Détail complet au toucher (modale carte v2).
- Score de terrain en pastille à côté du terrain, jamais par-dessus les cartes.
- Terrain : nom + icône de l'axe concerné + effet en ≤ 6 mots,
  texte complet au toucher.
- Main : cartes lisibles (nom + note + coût), grisées seulement si injouables
  ce tour, avec la raison (« ⚡ insuffisante »).

## Migration
1. Remplacer cards.json par cards-v2.json (adapter le chargeur : stats est un objet).
2. Puissance en match = note + bonus terrain/capacité/synergie, tous annoncés (l'équilibre vient des places : 2 par terrain, 3 sur les grands, 1 dans l'Octogone).
   Terrain VIT/TEC/PUI : +5 pour les spécialistes de cette stat (leur meilleure stat), annoncé sur le terrain.
3. Sauvegardes : ids et raretés inchangés, collection conservée.
   Prévoir un message « Les cartes ont été rééquilibrées ».
