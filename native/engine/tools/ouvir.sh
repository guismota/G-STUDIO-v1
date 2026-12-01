#!/bin/sh
# Monta o motor de console, confere e gera os WAVs de comparação (atual, depois novo). Nunca toca som.
# Uso: sh native/engine/tools/ouvir.sh <pasta de saída> [versão da bateria, padrão E]
set -e
OUT="$1"; KIT="${2:-E}"; [ -n "$OUT" ] || { echo "diga a pasta de saída"; exit 2; }
cd "$(dirname "$0")/../../.."
W=native/build/motor; T=native/engine/tools; mkdir -p "$W" "$OUT"
clang++ -std=c++17 -O3 -Wall -Wextra -Wno-misleading-indentation -o $W/motor $T/motor.cpp
node $T/genre-json.mjs house > $W/house.json
$W/motor confere $W/house.json public/smp
node $T/atual.mjs $W/atual
rm -rf $W/novo; $W/motor gera $W/house.json $T/roteiros.json public/smp $W/novo "$KIT" > $W/niveis.txt
par() { $W/motor monta "$OUT/$2 - atual, novo.wav" $3 $W/atual/$1.wav $W/novo/$1-$KIT.wav > /dev/null; }
par cenas "00 House inteiro, 4 cenas" 1:-12
for i in 1 2 3 4; do par cena$i "0$i Cena $i" 1:-12; done
par extra "05 Outros sons juntos" 1:-13
par bass0 "11 Bass Riff" .6:-16; par bass2 "12 Bass Rolling" .6:-16; par bass3 "13 Bass 101" .6:-16; par sub1 "14 Sub" .6:-16
par chord0 "21 Stabs Stab" .6:-18; par chord1 "22 Stabs Piano" .6:-18; par chord2 "23 Stabs Dub" .6:-18; par chord3 "24 Stabs Rhodes" .6:-18
par pad0 "31 Pad Strings" .6:-18; par pad1 "32 Pad Warm" .6:-18; par pad2 "33 Pad Choir" .6:-18; par pad3 "34 Pad Swell" .6:-18
par arp0 "41 Arp Up" .6:-18; par arp3 "42 Arp Sparkle" .6:-18
par lead0 "51 Vocal Diva" .6:-18; par lead1 "52 Vocal Hook" .6:-18; par lead2 "53 Vocal Bell" .6:-18; par lead3 "54 Vocal Lets go" .6:-18
par fx0 "61 FX Riser" .6:-18; par fx1 "62 FX Impact" .6:-18; par fx2 "63 FX Down" .6:-18; par fx3 "64 FX Reverse" .6:-18
echo "pronto: $OUT"
# House novo (duas direções): native/engine/data/house-novo.mjs
for i in soul club; do node native/engine/data/house-novo.mjs $i > $W/$i.json; $W/motor musica $W/$i.json $T/roteiro-musica.json public/smp $i "$OUT/House $i.wav"; done
