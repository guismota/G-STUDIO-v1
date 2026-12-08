#!/bin/zsh
# Pacote do app de Mac para os testadores (sem conta Apple): assina o app por inteiro com assinatura simples (ad-hoc),
# põe num .dmg (com atalho para Aplicativos) e junta o .dmg e o LEIA-ME num .zip, na pasta "G-STUDIO <versão> para testadores" na Mesa.
# Antes: npm run app:mac. O LEIA-ME vem de tools/LEIA-ME-testadores.txt ({versao} vira a versão). Uso: tools/pacote-testadores.sh
set -e
R=${0:A:h:h}; V=$(node -p "require('$R/package.json').appVersion")
APP="$R/native/build/GStudio_artefacts/Release/G-STUDIO.app"
D=~/Desktop/"G-STUDIO $V para testadores"; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
[ -d "$APP" ] || { echo "Falta o app: rode npm run app:mac"; exit 1; }
VA=$(plutil -extract CFBundleShortVersionString raw "$APP/Contents/Info.plist")
[ "$VA" = "$V" ] || { echo "O app montado é $VA e o package.json diz $V: rode npm run app:mac"; exit 1; }
[ -e "$D" ] && { echo "Já existe: $D (apague ou renomeie antes)"; exit 1; }
lipo -archs "$APP/Contents/MacOS/G-STUDIO"

# 1. app assinado por inteiro (ad-hoc), numa cópia
mkdir "$T/dmg"; ditto "$APP" "$T/dmg/G-STUDIO.app"
codesign --force --deep -s - "$T/dmg/G-STUDIO.app"
codesign --verify --deep --strict "$T/dmg/G-STUDIO.app"
ln -s /Applications "$T/dmg/Aplicativos"

# 2. .dmg
DMG="G-STUDIO $V (Mac).dmg"
hdiutil create -quiet -volname "G-STUDIO $V" -srcfolder "$T/dmg" -fs HFS+ -format UDZO "$T/$DMG"
hdiutil verify -quiet "$T/$DMG"

# 3. LEIA-ME e .zip
mkdir "$T/zip"; mv "$T/$DMG" "$T/zip/"
sed "s/{versao}/$V/g" "$R/tools/LEIA-ME-testadores.txt" > "$T/zip/LEIA-ME.txt"
ZIP="G-STUDIO $V (Mac).zip"
(cd "$T/zip" && zip -q -X "$T/$ZIP" "LEIA-ME.txt" "$DMG")

# 4. conferência do próprio .zip: abre numa pasta à parte, monta o .dmg só para leitura e confere o app de dentro
mkdir "$T/ver"; ditto -x -k "$T/$ZIP" "$T/ver"
M=$(hdiutil attach -nobrowse -readonly -noautoopen "$T/ver/$DMG" | awk -F'\t' '/\/Volumes\//{print $NF}')
A2="$M/G-STUDIO.app"
codesign --verify --deep --strict "$A2" && echo "assinatura: certa"
echo "versão dentro: $(plutil -extract CFBundleShortVersionString raw "$A2/Contents/Info.plist")"
echo "nome interno: $(plutil -extract CFBundleIdentifier raw "$A2/Contents/Info.plist")"
echo "arquiteturas: $(lipo -archs "$A2/Contents/MacOS/G-STUDIO")"
echo "gêneros do motor: $(ls "$A2/Contents/Resources/web/motor" | wc -l | tr -d ' ')"
ls -l "$M"
hdiutil detach -quiet "$M"

# 5. entrega
mkdir -p "$D"; mv "$T/$ZIP" "$D/"; cp "$T/zip/LEIA-ME.txt" "$D/"
ls -l "$D"
