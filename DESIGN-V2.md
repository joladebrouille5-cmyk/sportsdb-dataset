# MultiSportTCG — refonte cartes & stats (v2)

## Constat (données actuelles)
- Stats générées par rareté + bruit : distributions identiques pour VIT/END/TEC/PUI
  et pour les 4 sports. Aucun profil par poste.
- Moyennes : Commun 49, Peu commun 76, Rare 89, Épique 94, Mythique 96.
  Saut énorme puis écrasement en haut. Toutes les Épiques/Mythiques coûtent 5.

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
   Terrain « TEC » : bonus basé sur l'écart TEC - note (spécialiste récompensé).
3. Sauvegardes : ids et raretés inchangés, collection conservée.
   Prévoir un message « Les cartes ont été rééquilibrées ».
