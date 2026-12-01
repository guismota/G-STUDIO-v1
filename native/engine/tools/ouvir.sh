#!/bin/sh
# Monta o motor de console, confere e gera os WAVs de comparação. Nunca toca som.
# Uso: sh native/engine/tools/ouvir.sh <pasta de saída>
set -e
OUT="$1"; [ -n "$OUT" ] || { echo "diga a pasta de saída"; exit 2; }
cd "$(dirname "$0")/../../.."
W=native/build/motor; T=native/engine/tools; mkdir -p "$W" "$OUT"
clang++ -std=c++17 -O3 -Wall -Wextra -Wno-misleading-indentation -o $W/motor $T/motor.cpp
node $T/genre-json.mjs house > $W/house.json
$W/motor confere $W/house.json public/smp
node $T/atual.mjs $W/atual
rm -rf $W/novo; $W/motor gera $W/house.json $T/roteiros.json public/smp $W/novo > $W/niveis.txt
for j in groove kick clap snare hat ohat tom ride shaker tamb rim; do
  v=.6:-18; [ $j = groove ] && v=1:-12
  $W/motor monta "$OUT/$j - atual, A, B, C, D, E, F.wav" $v $W/atual/$j.wav $W/novo/$j-A.wav $W/novo/$j-B.wav $W/novo/$j-C.wav $W/novo/$j-D.wav $W/novo/$j-E.wav $W/novo/$j-F.wav > /dev/null
done
echo "pronto: $OUT"
