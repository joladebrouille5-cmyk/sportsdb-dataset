#!/usr/bin/env bash
# Builds the two Android files of each release (see docs/android-builds.md):
#   builds/MultiSportTCG-perso-<version>.apk      to install on your phone (separate app "Multi-Sport perso")
#   builds/MultiSportTCG-playstore-<version>.aab  to upload to the Google Play Console
#
#   npm run android            (GRADLE=/path/to/gradle npm run android to use another Gradle than the wrapper)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
GRADLE="${GRADLE:-./gradlew}"

if [ ! -f android/keys/signing.properties ]; then
  echo "Attention : pas de clés dans android/keys/ (voir docs/android-builds.md)."
  echo "  - l'APK perso sera signé avec la clé de test de cette machine : il ne s'installera pas par-dessus"
  echo "    une version perso signée avec les vraies clés ;"
  echo "  - le fichier Play Store ne sera pas signé : la Play Console le refusera."
fi

npm run -s build
npx cap sync android

cd android
rm -rf app/build/outputs/apk/perso app/build/outputs/bundle/release
$GRADLE assemblePerso bundleRelease --no-daemon -q

apk=$(ls app/build/outputs/apk/perso/*.apk)
aab=$(ls app/build/outputs/bundle/release/*.aab)
version=$(basename "$apk" | sed -E 's/^MultiSportTCG-(.*)-perso\.apk$/\1/')
mkdir -p "$ROOT/builds"
cp "$apk" "$ROOT/builds/MultiSportTCG-perso-$version.apk"
cp "$aab" "$ROOT/builds/MultiSportTCG-playstore-$version.aab"
echo "Version $version :"
ls -l "$ROOT/builds/MultiSportTCG-perso-$version.apk" "$ROOT/builds/MultiSportTCG-playstore-$version.aab"
