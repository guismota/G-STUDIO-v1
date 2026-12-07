#!/bin/sh
# Monta o projeto de medição para o iPad de verdade (assinatura automática com o Apple ID gratuito do Xcode).
# Uso: sh native/engine/firmeza/preparar-ipad.sh   e depois abrir native/build/firmeza-ipad/GSFirmeza.xcodeproj
set -e
cd "$(dirname "$0")/../../.."
mkdir -p native/build/dados
node native/engine/data/house-novo.mjs club > native/build/dados/club.json
cp public/smp/*.wav native/build/dados/
# os gêneros do app de teste (a mesma lista de native/CMakeLists.txt): no iPad, cada um toca uma parte dos 15 min
rm -rf native/build/dados/generos; mkdir -p native/build/dados/generos
sed -n 's|.*engine/data/\([a-z-]*\.mjs\)" \([a-z0-9]*\) > .*/motor/\([a-z]*\)\.json.*|\1 \2 \3|p' native/CMakeLists.txt | while read f d g; do
  node "native/engine/data/$f" "$d" > "native/build/dados/generos/$g.json"
done
cmake -S native/engine/firmeza -B native/build/firmeza-${1:-ipad} -G Xcode -DCMAKE_SYSTEM_NAME=iOS -DCMAKE_OSX_SYSROOT=${2:-iphoneos} -DCMAKE_OSX_ARCHITECTURES=arm64 -DCMAKE_OSX_DEPLOYMENT_TARGET=16.0 -DCMAKE_XCODE_ATTRIBUTE_CODE_SIGN_STYLE=Automatic -DCMAKE_XCODE_ATTRIBUTE_TARGETED_DEVICE_FAMILY=2
