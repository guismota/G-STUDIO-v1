// MIDI da gravação (1.7.11.2, X1): as notas que tocaram durante o Rec viram um arquivo .mid (formato 1, uma faixa por
// linha). Sem áudio e sem tela: o motor em JavaScript usa notesAt() para registrar; a tela usa midiFile() para montar o
// arquivo, com o nome de cada linha. O motor em C++ registra do mesmo jeito (native/engine/src/engine.h, NoteLog).
// Registro: [chave da linha, início em ms (2 casas) desde o começo da gravação, duração em ms, nota MIDI, força 1..127].
// Bateria no padrão MIDI (canal 10): bumbo 36, palma 39, caixa 38, chimbal 42, aberto 46, toms 50/47/43, percussão 37.
const DRUM_NOTE={kick:36,clap:39,snare:38,hat:42,ohat:46,perc:37};
const tomNote=f=>f>=180?50:f>=130?47:43;
const vel127=v=>Math.max(1,Math.min(127,Math.round((typeof v==='number'&&v>0?v:1)*100)));
// as notas de um loop (data) num lugar (pos, em 1/16): [{n, v, d}] com d em 1/16. Efeitos, sons e loops gravados ficam de fora
function notesAt(type,kind,d,pos){
  const o=[];if(!Array.isArray(d)||kind==='fx'||kind==='loop'||type==='smp')return o;
  if(kind==='drum'){
    if(type==='tom'){for(const x of d)if(Array.isArray(x)&&x[0]===pos)o.push({n:tomNote(x[1]),v:vel127(x[2]),d:1});return o}
    const n=DRUM_NOTE[type];if(!n)return o;
    for(const x of d){if(x===pos){o.push({n,v:100,d:1});break}if(Array.isArray(x)&&x[0]===pos){o.push({n,v:vel127(x[1]),d:1});break}}
    return o;
  }
  for(const x of d){
    if(!Array.isArray(x)||x[0]!==pos)continue;
    const many=Array.isArray(x[1]),v=many||type==='chord'||type==='pad'?100:vel127(x[3]);
    (many?x[1]:[x[1]]).forEach(n=>{if(typeof n==='number')o.push({n:Math.round(n),v,d:x[2]||1})});
  }
  return o;
}
// monta o .mid: bpm da gravação (o tempo das notas vem em ms, então o arquivo fica alinhado com o WAV nesse andamento);
// tracks: [{name, drum, ev:[[ms, ms de duração, nota, força], ...]}]. Devolve Uint8Array
function midiFile(bpm,tracks){
  const PPQ=480,tk=ms=>Math.max(0,Math.round(ms/1000*(bpm/60)*PPQ));
  const vlq=(a,x)=>{const b=[x&0x7f];while((x=Math.floor(x/128))>0)b.unshift((x&0x7f)|0x80);for(const y of b)a.push(y)};
  const text=(a,type,s)=>{const u=new TextEncoder().encode(s);a.push(0,0xff,type);vlq(a,u.length);for(const y of u)a.push(y)};
  const u32=n=>[n>>>24&255,n>>>16&255,n>>>8&255,n&255];
  const out=[],put=(id,body)=>{for(let i=0;i<4;i++)out.push(id.charCodeAt(i));for(const y of u32(body.length))out.push(y);for(let i=0;i<body.length;i++)out.push(body[i])};
  const used=tracks.filter(t=>t.ev&&t.ev.length);
  put('MThd',[0,1,(used.length+1)>>8&255,(used.length+1)&255,PPQ>>8,PPQ&255]);
  const us=Math.round(60e6/bpm),t0=[];text(t0,3,'G-STUDIO');t0.push(0,0xff,0x51,3,us>>16&255,us>>8&255,us&255,0,0xff,0x58,4,4,2,24,8,0,0xff,0x2f,0);put('MTrk',t0);
  let chn=0;
  used.forEach(t=>{
    let ch=9;if(!t.drum){const c=chn++%15;ch=c>=9?c+1:c} // canal 10 (9) é só da bateria
    const ev=[];t.ev.forEach(([ms,dur,n,v])=>{const a=tk(ms),b=Math.max(a+1,tk(ms+dur));ev.push([a,1,n,v],[b,0,n,0])});
    ev.sort((x,y)=>x[0]-y[0]||x[1]-y[1]); // no mesmo instante, a nota que acaba sai antes da que começa
    const b=[];text(b,3,t.name||'');let last=0;
    for(const [at,on,n,v] of ev){vlq(b,at-last);last=at;b.push((on?0x90:0x80)|ch,n&127,on?v&127:0)}
    b.push(0,0xff,0x2f,0);put('MTrk',b);
  });
  return new Uint8Array(out);
}
export { DRUM_NOTE, midiFile, notesAt };
