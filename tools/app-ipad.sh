#!/bin/sh
# Monta o app de iPad (C5a): as telas da edição iPad (dist-ipad) dentro do app JUCE, igual ao app de Mac.
# Uso: sh tools/app-ipad.sh [teste] [simulador]
#   teste      versão de teste (G-STUDIO Teste: muda, com relatório em Documentos do app, build dist-test-ipad)
#   simulador  monta para o simulador do Xcode (sem assinatura); sem isso, para o iPad de verdade
# Para o iPad de verdade, o Xcode precisa do Apple ID e do time: GS_TEAM=<time> sh tools/app-ipad.sh
# Depois: xcrun devicectl device install app --device <UDID do iPad> <app>   (o caminho do app sai no fim)
set -e
cd "$(dirname "$0")/.."
TESTE=OFF; MODO=""; SDK=iphoneos; DEST="generic/platform=iOS"; B=native/build-ipad
for a in "$@"; do
  case "$a" in
    teste) TESTE=ON; MODO="--mode test"; B="$B-teste" ;;
    simulador) SDK=iphonesimulator; DEST="generic/platform=iOS Simulator"; B="$B-sim" ;;
    *) echo "opção desconhecida: $a (use teste e/ou simulador)"; exit 1 ;;
  esac
done
GS_EDITION=ipad npx vite build $MODO
# o JUCE já baixado pela montagem do Mac (native/build) serve; sem ele, a montagem baixa de novo
JUCE=""; [ -d native/build/_deps/juce-src ] && JUCE="-DFETCHCONTENT_SOURCE_DIR_JUCE=$PWD/native/build/_deps/juce-src"
cmake -S native -B "$B" -G Xcode -DCMAKE_SYSTEM_NAME=iOS -DCMAKE_OSX_SYSROOT=$SDK -DCMAKE_OSX_ARCHITECTURES=arm64 \
  -DCMAKE_XCODE_ATTRIBUTE_CODE_SIGN_STYLE=Automatic -DGS_AUTOTESTE=$TESTE $JUCE >/dev/null
ASSINA=""
if [ "$SDK" = iphoneos ]; then
  [ -n "$GS_TEAM" ] || { echo "Falta GS_TEAM (o time da conta Apple no Xcode) para assinar o app do iPad"; exit 1; }
  ASSINA="DEVELOPMENT_TEAM=$GS_TEAM -allowProvisioningUpdates"
fi
xcodebuild -project "$B/GStudio.xcodeproj" -scheme GStudio -configuration Release -destination "$DEST" $ASSINA build -quiet
APP=$(find "$B/GStudio_artefacts/Release" -maxdepth 1 -name '*.app' | head -1)
echo "APP=$APP"
