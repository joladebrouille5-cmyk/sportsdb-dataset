#!/usr/bin/env bash
# Builds the two Android files of each release (see docs/android-builds.md):
#   builds/MultiSportTCG-perso-<version>.apk      to install on your phone (separate app "Multi-Sport perso")
#   builds/MultiSportTCG-playstore-<version>.aab  to upload to the Google Play Console
#
#   npm run android            (GRADLE=/path/to/gradle npm run android to use another Gradle than the wrapper)
#   npm run android:keys -- chemin/vers/cles-android-multisport.zip     first, on a machine without the keys
#
# An Android app only updates over itself when signed with the same key. Without the real keys the script stops,
# rather than make files the phone ("Application non installée") or the Play Console would refuse.
# CLE_DE_TEST=1 npm run android builds anyway a throwaway APK signed with this machine's test key, named so.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
GRADLE="${GRADLE:-./gradlew}"
KEYS_SH="$ROOT/scripts/android-keys.sh"

test_key=""
if [ -f android/keys/signing.properties ]; then
  "$KEYS_SH" check || { echo "Arrêt : android/keys/ ne contient pas les clés de Multi-Sport TCG." >&2; exit 1; }
elif [ "${CLE_DE_TEST:-}" = 1 ]; then
  echo "CLE_DE_TEST=1 : APK signé avec la clé de test de cette machine. Il ne s'installera pas par-dessus l'appli"
  echo "perso déjà sur un téléphone ; pas de fichier Play Store."
  test_key=1
else
  cat >&2 <<'EOF'
Arrêt : les clés de signature ne sont pas dans android/keys/ (elles ne sont jamais dans git).
Sans elles, l'APK perso ne s'installerait pas par-dessus l'appli déjà sur le téléphone, et la Play Console refuserait
le fichier Play Store.
  1. Remets les clés :  npm run android:keys -- chemin/vers/cles-android-multisport.zip
  2. Relance :          npm run android
Essai jetable avec la clé de test de cette machine :  CLE_DE_TEST=1 npm run android
EOF
  exit 1
fi

npm run -s build
npx cap sync android

cd android
rm -rf app/build/outputs/apk/perso app/build/outputs/bundle/release
if [ -n "$test_key" ]; then
  $GRADLE assemblePerso --no-daemon -q
else
  $GRADLE assemblePerso bundleRelease --no-daemon -q
fi

apk=$(ls app/build/outputs/apk/perso/*.apk)
version=$(basename "$apk" | sed -E 's/^MultiSportTCG-(.*)-perso\.apk$/\1/')
mkdir -p "$ROOT/builds"
if [ -n "$test_key" ]; then
  out="$ROOT/builds/MultiSportTCG-perso-$version-CLE-DE-TEST.apk"
  cp "$apk" "$out"
  echo "Version $version (clé de test, à ne pas envoyer) :"
  ls -l "$out"
  exit 0
fi
aab=$(ls app/build/outputs/bundle/release/*.aab)
cp "$apk" "$ROOT/builds/MultiSportTCG-perso-$version.apk"
cp "$aab" "$ROOT/builds/MultiSportTCG-playstore-$version.aab"
# last guard: each file is signed with the key its destination expects
"$KEYS_SH" verify "$ROOT/builds/MultiSportTCG-perso-$version.apk" perso
"$KEYS_SH" verify "$ROOT/builds/MultiSportTCG-playstore-$version.aab" upload
echo "Version $version :"
ls -l "$ROOT/builds/MultiSportTCG-perso-$version.apk" "$ROOT/builds/MultiSportTCG-playstore-$version.aab"
