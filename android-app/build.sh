#!/bin/sh
set -eu
PROJECT=${1:-.}
cd "$PROJECT"
MIN_SDK=${MIN_SDK:-26}
TARGET_SDK=${TARGET_SDK:-34}
VERSION_CODE=${VERSION_CODE:-1}
VERSION_NAME=${VERSION_NAME:-1.0}
KEYSTORE=${KEYSTORE:-$HOME/.android/debug.keystore}
KS_ALIAS=${KS_ALIAS:-androiddebugkey}
KS_PASS=${KS_PASS:-android}
export KS_PASS
fail() { echo "build-apk: $*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || fail "$1 is not installed."; }
for tool in aapt2 javac jar d8 apksigner keytool; do need "$tool"; done
[ -f AndroidManifest.xml ] || fail "AndroidManifest.xml not found"
if [ -z "${ANDROID_JAR:-}" ]; then
    ANDROID_JAR=$(ls -d "$HOME"/android-sdk/platforms/android-*/android.jar 2>/dev/null | sort | tail -n 1 || true)
fi
[ -n "${ANDROID_JAR:-}" ] && [ -f "$ANDROID_JAR" ] || fail "android.jar not found"
PACKAGE=$(sed -n 's/.*package="\([^"]*\)".*/\1/p' AndroidManifest.xml | head -n 1)
[ -n "$PACKAGE" ] || fail "no package"
rm -rf build
mkdir -p build/classes build/dex build/gen
LINK_INPUTS=""
if [ -d res ] && [ -n "$(ls -A res 2>/dev/null)" ]; then
    aapt2 compile --dir res -o build/res.zip
    LINK_INPUTS="build/res.zip"
fi
# Sincroniza a página jogável de web-preview para os assets do APK.
WEB_PREVIEW="../web-preview"
if [ -d "$WEB_PREVIEW" ]; then
    mkdir -p assets/moto
    cp "$WEB_PREVIEW/trail.html" "$WEB_PREVIEW/trail.js" "$WEB_PREVIEW/trail-core.js" \
        "$WEB_PREVIEW/three.min.js" assets/
    cp "$WEB_PREVIEW"/moto/*.js assets/moto/
    echo "build-apk: assets sincronizados de $WEB_PREVIEW"
fi

ASSET_ARGS=""
[ -d assets ] && ASSET_ARGS="-A assets"
aapt2 link -I "$ANDROID_JAR" --manifest AndroidManifest.xml $ASSET_ARGS \
    --java build/gen --min-sdk-version "$MIN_SDK" --target-sdk-version "$TARGET_SDK" \
    --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
    -o build/base.apk $LINK_INPUTS
CLASSPATH_JARS="$ANDROID_JAR"
find src build/gen -name '*.java' > build/sources.txt
[ -s build/sources.txt ] || fail "no java sources"
javac -source 8 -target 8 -bootclasspath "$CLASSPATH_JARS" -Xlint:-options \
    -d build/classes @build/sources.txt
jar cf build/classes.jar -C build/classes .
d8 --min-api "$MIN_SDK" --lib "$ANDROID_JAR" --output build/dex build/classes.jar
cp build/base.apk build/unsigned.apk
for dex in build/dex/classes*.dex; do
    jar --update --file build/unsigned.apk -C build/dex "$(basename "$dex")"
done
if [ ! -f "$KEYSTORE" ]; then
    mkdir -p "$(dirname "$KEYSTORE")"
    keytool -genkeypair -keystore "$KEYSTORE" -storepass "$KS_PASS" -keypass "$KS_PASS" \
        -alias "$KS_ALIAS" -keyalg RSA -keysize 2048 -validity 10000 \
        -dname "CN=Android Debug,O=Android,C=US"
fi
OUT="build/$PACKAGE.apk"
apksigner sign --ks "$KEYSTORE" --ks-key-alias "$KS_ALIAS" \
    --ks-pass env:KS_PASS --key-pass env:KS_PASS --out "$OUT" build/unsigned.apk
apksigner verify "$OUT"
echo "APK: $(pwd)/$OUT"
