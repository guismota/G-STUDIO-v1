#!/bin/zsh
# Teste automático do app de teste B4 (mudo): anota o segundo de cada relatório e, se nada chegar em 150 s, tira uma amostra do processo
# (native/build-b4/amostra.txt) para ver onde parou. O teste inteiro (até os 60 s finais) leva cerca de 9 min. Uso: tools/autoteste-b4.sh
R=${0:A:h:h}; A="$R/native/build-b4/GStudio_artefacts/Release/G-STUDIO Teste B4.app"; L=~/Library/"Application Support/G-STUDIO Teste B4/autoteste.jsonl"; S="$R/native/build-b4"
pkill -f "G-STUDIO Teste B4"; sleep 2; n0=$(wc -l < "$L"); s=$(date +%s); seen=0; last=$s
GS_MOTOR_AUTO=1 "$A/Contents/MacOS/G-STUDIO Teste B4" >/dev/null 2>&1 & P=$!
for i in $(seq 1 400); do sleep 2; n=$(( $(wc -l < "$L") - n0 )); now=$(date +%s)
  if [ $n -gt $seen ]; then tail -n +$((n0+seen+1)) "$L" | head -n $((n-seen)) | grep -o '"tipo":"[^"]*"\(,"n":[0-9]*\)\?' | sed "s/^/$((now-s))s /"; seen=$n; last=$now; fi
  tail -n +$((n0+1)) "$L" | grep -q '"motor-60s"\|"motor-erro"' && break
  if [ $((now-last)) -gt 150 ]; then echo "PAROU em $((now-s))s: amostra em $S/amostra.txt"; sample $P 5 -file $S/amostra.txt >/dev/null 2>&1; break; fi
done
kill $P 2>/dev/null; N=$(tail -n +$((n0+1)) "$L"); echo "falhas:"; echo "$N" | grep -v ambiente | grep -o '"[A-Za-z0-9]*":false'; echo fim
