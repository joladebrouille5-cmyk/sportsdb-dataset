#!/usr/bin/env bash
# Signing keys of the Android builds (see docs/android-builds.md). They are never in git: the repository is public.
#
#   npm run android:keys -- chemin/vers/cles-android-multisport.zip   put the keys back in android/keys/ (new machine)
#   scripts/android-keys.sh check                                     are the keys in android/keys/ the real ones?
#   scripts/android-keys.sh verify <fichier.apk|.aab> perso|upload    was this build signed with that key?
#
# The fingerprints below are public (any signed APK shows them): they tell the real keys from any other, so a build
# can never go out signed with a key the phone or the Play Console would refuse.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
KEYS="$ROOT/android/keys"
declare -A SHA256=(
  [perso]="91ECA5F6C42F9ED92259CCD7A4B7EDE53F656567906316BA9B4B958BC780BF90"
  [upload]="AE6F0ABF1583A78C5AF17F5483CB0F80342D17C2E8D1A6F14F9B3800A7B08180"
)

die() { echo "$*" >&2; exit 1; }
norm() { tr -d ':[:space:]' | tr '[:lower:]' '[:upper:]'; }
prop() { grep -E "^$1=" "$2" | head -1 | cut -d= -f2- | tr -d '\r'; }

# 0 when $1 holds signing.properties and a keystore with the real "perso" and "upload" keys
check_dir() {
  local dir="$1" props="$1/signing.properties" store pass alias got bad=0
  [ -f "$props" ] || { echo "Pas de clés dans $dir (signing.properties manque)." >&2; return 1; }
  store="$(prop storeFile "$props")"
  pass="$(prop storePassword "$props")"
  case "$store" in "" | */* | ..*) echo "signing.properties : storeFile doit être un simple nom de fichier." >&2; return 1 ;; esac
  [ -f "$dir/$store" ] || { echo "Fichier de clés introuvable : $dir/$store" >&2; return 1; }
  for alias in perso upload; do
    got="$(keytool -list -v -keystore "$dir/$store" -storepass "$pass" -alias "$alias" 2>/dev/null |
      sed -n 's/^[[:space:]]*SHA256: //p' | head -1 | norm)"
    if [ "$got" != "${SHA256[$alias]}" ]; then
      echo "La clé « $alias » de $dir/$store n'est pas celle de Multi-Sport TCG${got:+ (empreinte $got)}." >&2
      bad=1
    fi
  done
  return "$bad"
}

apksigner_bin() {
  if command -v apksigner >/dev/null 2>&1; then command -v apksigner; return; fi
  local sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
  [ -n "$sdk" ] && ls -d "$sdk"/build-tools/*/apksigner 2>/dev/null | sort -V | tail -1
}

verify() {
  local file="$1" alias="$2" got tool
  [ -f "$file" ] || die "Fichier introuvable : $file"
  [ -n "${SHA256[$alias]:-}" ] || die "Clé inconnue : $alias (perso ou upload)"
  case "$file" in
    *.apk)
      tool="$(apksigner_bin)"
      [ -n "$tool" ] || { echo "apksigner introuvable (SDK Android) : signature de $file non vérifiée." >&2; return 0; }
      "$tool" verify "$file" >/dev/null 2>&1 || die "$file : signature invalide."
      got="$("$tool" verify --print-certs "$file" 2>/dev/null | sed -n 's/^Signer #1 certificate SHA-256 digest: //p' | norm)" ;;
    *.aab)
      jarsigner -verify "$file" 2>/dev/null | grep -q "jar verified" || die "$file : pas signé, ou signature invalide."
      got="$(keytool -printcert -jarfile "$file" 2>/dev/null | sed -n 's/^[[:space:]]*SHA256: //p' | head -1 | norm)" ;;
    *) die "Fichier .apk ou .aab attendu : $file" ;;
  esac
  [ "$got" = "${SHA256[$alias]}" ] || die "$file n'est pas signé avec la clé « $alias »${got:+ (empreinte $got)}."
  echo "$(basename "$file") : signé avec la clé « $alias »."
}

restore() {
  local zip="${1:-}" tmp props src store
  [ -n "$zip" ] || die "Usage : npm run android:keys -- chemin/vers/cles-android-multisport.zip"
  [ -f "$zip" ] || die "Zip introuvable : $zip"
  if [ -f "$KEYS/signing.properties" ]; then
    check_dir "$KEYS" 2>/dev/null && { echo "Les clés sont déjà en place dans android/keys/."; return 0; }
    die "android/keys/ contient d'autres clés : mets-les de côté avant de restaurer."
  fi
  tmp="$(mktemp -d)"
  trap "rm -rf '$tmp'" EXIT
  unzip -q -o "$zip" -d "$tmp"
  props="$(find "$tmp" -name signing.properties | head -1)"
  [ -n "$props" ] || die "Ce zip ne contient pas signing.properties."
  src="$(dirname "$props")"
  check_dir "$src" || die "Ce zip ne contient pas les clés de Multi-Sport TCG : rien n'a été copié."
  store="$(prop storeFile "$props")"
  mkdir -p "$KEYS"
  chmod 700 "$KEYS"
  install -m 600 "$props" "$KEYS/signing.properties"
  install -m 600 "$src/$store" "$KEYS/$store"
  echo "Clés restaurées dans android/keys/ (perso et upload vérifiées). Lance maintenant : npm run android"
}

case "${1:-}" in
  check) check_dir "$KEYS" ;;
  verify) verify "${2:-}" "${3:-}" ;;
  restore) restore "${2:-}" ;;
  *) die "Usage : scripts/android-keys.sh check | verify <fichier> perso|upload | restore <zip>" ;;
esac
