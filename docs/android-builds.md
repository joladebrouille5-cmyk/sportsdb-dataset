# Builds Android : perso et Play Store

À chaque version, une seule commande produit deux fichiers dans `builds/` :

```bash
npm run android      # GRADLE=/chemin/vers/gradle npm run android pour un autre Gradle que ./gradlew
```

| fichier | pour quoi | appli installée |
|---|---|---|
| `MultiSportTCG-perso-<version>.apk` | à installer directement sur ton téléphone | « Multi-Sport perso » (`com.multisport.tcg.perso`) |
| `MultiSportTCG-playstore-<version>.aab` | à envoyer dans la Google Play Console | « Multi-Sport TCG » (`com.multisport.tcg`) |

Outils : Node 22 ou plus, JDK 21, SDK Android 36. La CLI Capacitor reste en 8.x : la 9.x exige Node 24 et refuse
de démarrer sur Node 22 (`The Capacitor CLI requires NodeJS >=24.0.0`) ; on la passera en 9.x quand les machines de
build auront Node 24 (le projet utilise déjà `@capacitor/core` et `@capacitor/android` en 9.2).

La version est la date et l'heure du build en UTC (par exemple 2026.12.16.1544). Le numéro interne (versionCode)
avance d'une unité par minute : chaque build est plus récent que le précédent, quelle que soit la machine qui le fait.
Google Play refuse un numéro qu'il a déjà reçu.

## Pourquoi deux applis distinctes

Android n'installe une mise à jour que si elle est signée avec la même clé que la version déjà installée. Sinon il
répond « Application non installée » (package en conflit avec un package existant). C'est arrivé avec les premiers APK
de test : chaque session de travail avait sa propre clé de test, générée par la machine.

L'appli perso a donc son propre identifiant (`.perso`) et sa propre clé, fixe. Elle s'installe à côté de la version
Play Store et des anciens APK de test, se met à jour par-dessus elle-même et garde sa propre sauvegarde.

## Les clés de signature

Elles ne sont jamais dans git : le dépôt est public.

- `android/keys/multisport-cles.jks` contient deux clés : `upload` (clé d'envoi Google Play) et `perso` (APK perso).
- `android/keys/signing.properties` donne le nom du fichier et son mot de passe.
- Le dossier `android/keys/` est ignoré par git (`android/.gitignore`).

Le propriétaire du jeu en garde une copie (`cles-android-multisport.zip`). Dans une nouvelle session, décompresser ce
zip dans `android/keys/`, puis lancer `npm run android`.

Sans les clés, le script prévient et construit quand même :

- l'APK perso est signé avec la clé de test de la machine, il ne s'installe donc pas par-dessus l'appli perso déjà
  installée ;
- l'AAB n'est pas signé et la Play Console le refuse.

Si une clé est perdue :

- clé d'envoi : avec la signature d'applications par Google Play (activée par défaut), on demande une nouvelle clé
  d'envoi depuis la Play Console ;
- clé perso : désinstaller l'appli perso puis installer la nouvelle (la sauvegarde perso est perdue).

## Installer l'APK perso sur un téléphone

1. Enregistrer le fichier dans Téléchargements, puis l'ouvrir depuis l'appli Fichiers (ou les téléchargements du
   navigateur) plutôt que depuis l'appli où on l'a reçu.
2. Autoriser « Installer des applis inconnues » pour cette appli quand Android le demande.
3. Si Play Protect avertit : « Plus de détails », puis « Installer quand même ».
4. Sur Samsung, si l'installation est bloquée par le Blocage automatique : Paramètres, Sécurité et confidentialité,
   Blocage automatique, le désactiver le temps de l'installation.

## Première mise en ligne sur Google Play (résumé)

1. Créer un compte développeur Google Play (frais uniques, vérification d'identité).
2. Créer l'appli dans la Play Console, garder « Signature d'applications par Google Play », envoyer l'AAB en test
   interne.
3. Remplir la fiche du Store, la classification du contenu, la section « Sécurité des données » et l'adresse des règles
   de confidentialité.
4. Les comptes personnels récents doivent d'abord faire un test fermé avec plusieurs testeurs pendant quelques jours
   avant la production : la Play Console affiche les conditions exactes.

## À régler avant une mise en ligne publique : les droits

Le jeu utilise de vrais noms, des photos d'athlètes (TheSportsDB), des logos de clubs et des noms de compétitions
(UFC, NBA, WWE, Ligue des champions…). Publier tel quel sur Google Play expose à un refus, à un retrait et à des
plaintes des ayants droit (règles de Google Play sur la propriété intellectuelle). Pour une version publique : obtenir
les licences, ou remplacer photos et logos par des visuels propres au jeu.
