// Gancho de teste window.__gs: só existe em desenvolvimento e teste, nunca no build final (veja tests/README.md).
import { LATE } from './app/late.js';
import { ALL, APPV, CFG, COVER, DICT, EDITION, EL, ES, FX, GENRES, GSYM, HPAL, K, LANG, LIBM, MIDI, PROJ, PX, STYLES, VBS, VZ, act, bkKeys, refreshPads, bpm, cols, ctx, dbv, emit, engine, enterGenre, enterNovo, enterUgen, fin, flickLoop, flickT, getPat, goHome, idbEntries, initAudio, isDirty, laneDefs, midiIn, midiLearn, nm, novoAdd, openClipEditor, patDefs, playing, quitAsk, recursoDeTeste, refreshFx, refreshSlots, registrarRecurso, saveFx, saveScenes, saveUser, sceneOn, scenes, screen, setBpm, snapshot, startTransport, stopTransport, style, ugenList, userPats } from './app/all.js';
// escolhe o loop i em todas as linhas da tela (o transporte está parado); devolve as que têm esse loop
function setSlot(i){ES.scene=-1;EL.cols.forEach(l=>{l.queued=null});const on=[],lanes={};cols.forEach(c=>{const p=getPat(c,i);lanes[c.key]=p?i:-1;if(p)on.push(c.key)});engine.send({type:'clips.set',lanes});return on}
window.__gs={
  version:APPV,
  act:(k,...a)=>act(k,...a), // as mesmas ações dos toques, do teclado e do MIDI (src/input/actions.js)
  edition:EDITION,
  genres:()=>Object.keys(STYLES),
  genreName:k=>STYLES[k]&&STYLES[k].name,
  state:()=>({screen,style,playing,bpm,bar:ES.bar,step:ES.step,lanes:cols.map(c=>({key:c.key,type:c.type,name:c.name,active:c.active,queued:c.queued,muted:c.muted,vol:c.vol}))}),
  hasPat:(lane,i)=>{const c=cols.find(x=>x.key===lane);return !!(c&&getPat(c,i))},
  // vigia da fronteira (A3): o que a cópia do motor tem de diferente do que a tela mostra (lista vazia = iguais)
  syncDiff:()=>{const d=[],J=x=>JSON.stringify(x===undefined?null:x),eq=(n,a,b)=>{if(J(a)!==J(b))d.push(n+': tela '+J(a).slice(0,90)+' / motor '+J(b).slice(0,90))};
    const defs=laneDefs(),ui=ALL();eq('linhas',defs.map(x=>x.key),EL.all.map(x=>x.key));
    defs.forEach((x,i)=>{const e=EL.map.get(x.key);if(!e){d.push('falta '+x.key);return}['type','kind','group','src','smp','bars','lbpm','rows','base','vol','muted','solo'].forEach(f=>eq(x.key+'.'+f,x[f],e[f]));eq(x.key+'.tocando',[ui[i].active,ui[i].queued],[e.active,e.queued])});
    eq('tela',[screen,cols.map(c=>c.key)],[ES.screen,EL.cols.map(c=>c.key)]);eq('genero',style,ES.genre);eq('cena',sceneOn,ES.scene);eq('andamento',bpm,ES.bpm);eq('tocando',playing,ES.playing);
    const up=patDefs();ui.forEach(l=>eq('loops '+l.key,(up[l.key]||[]).map(x=>x||null),(ES.user[l.key]||[]).map(x=>x||null)));
    eq('knobs',[K.mv,K.fv,K.sc],[ES.k.mv,ES.k.fv,ES.k.sc]);Object.keys(ES.cfg).forEach(k=>eq('ajuste '+k,CFG[k],ES.cfg[k]));return d},
  levels:()=>{const o={};cols.forEach(c=>{o[c.key]=c.lv||0});return {master:[VZ.lvL,VZ.lvR],clip:performance.now()<VZ.clipUntil,lanes:o}},
  playSlot:i=>{initAudio();if(playing)stopTransport();const on=setSlot(i);startTransport();return on},
  stop:()=>{if(playing)stopTransport()},
  // Medição de níveis: toca todas as linhas no padrão i durante N compassos, medidos pelo relógio do áudio.
  // Lê o sinal no mesmo ponto dos medidores do app (saída de cada linha e saída final) e converte para a mesma
  // escala do medidor (0 a 1, -48 dB a 0 dB), mas sem pular trechos: o medidor da tela só olha 5 ms por quadro.
  // Também guarda o maior valor que o medidor da tela mostrou (lv) e se a luz de clipagem acendeu.
  // o "piscar" das faixas da tela inicial sorteia um número a cada 5 a 10 s (mesmo na sessão) e desalinha os
  // sorteios dos ruídos; durante a medição ele fica pausado e volta no fim
  measure:(i,bars)=>new Promise(res0=>{initAudio();if(playing)stopTransport();clearTimeout(flickT);const res=v=>{flickLoop();res0(v)};
    const N=8192,taps=[],mk=(key,node)=>{const a=ctx.createAnalyser();a.fftSize=N;node.connect(a);taps.push({key,node,a,buf:new Float32Array(N),pk:0})};
    EL.cols.forEach(c=>{if(c.post)mk(c.key,c.post)});mk('_master',fin);
    const hp=ctx.createBiquadFilter();hp.type='highpass';hp.frequency.value=4000;fin.connect(hp);mk('_hf',hp); // só os agudos da saída
    const on=setSlot(i);
    startTransport();const end=ES.tT0+bars*4*60/bpm-.06,lv={};let clip=false;
    let rs=0,rn=0,hs=0;const poll=()=>{for(const t of taps){t.a.getFloatTimeDomainData(t.buf);let m=t.pk,q=0;for(let k=0;k<N;k++){const v=t.buf[k]<0?-t.buf[k]:t.buf[k];if(v>m)m=v;q+=v*v}t.pk=m;if(t.key==='_master'){rs+=Math.sqrt(q/N);rn++}if(t.key==='_hf')hs+=Math.sqrt(q/N)}
      cols.forEach(c=>{lv[c.key]=Math.max(lv[c.key]||0,c.lv||0)});if(performance.now()<VZ.clipUntil)clip=true};
    const iv=setInterval(()=>{if(ctx.currentTime<ES.tT0)return;if(ctx.currentTime>=end){clearInterval(iv);stopTransport();
      const lanes={},raw={};try{fin.disconnect(hp)}catch(e){}taps.forEach(t=>{try{t.node.disconnect(t.a)}catch(e){}if(t.key[0]!=='_'){lanes[t.key]=dbv(t.pk);raw[t.key]=t.pk}});
      const ms=taps.find(t=>t.key==='_master');res({on,lanes,raw,lv,master:dbv(ms.pk),masterRaw:ms.pk,masterRms:rn?rs/rn:0,hfRms:rn?hs/rn:0,clip,seconds:end-ES.tT0});return}poll()},10)}),
  // mede só a saída final por alguns segundos, sem mexer no transporte (prévias e audições)
  measureIdle:sec=>new Promise(res=>{initAudio();const N=8192,a=ctx.createAnalyser();a.fftSize=N;fin.connect(a);const buf=new Float32Array(N);let pk=0,rs=0,rn=0;const t0=ctx.currentTime;
    const iv=setInterval(()=>{a.getFloatTimeDomainData(buf);let q=0;for(let k=0;k<N;k++){const v=buf[k]<0?-buf[k]:buf[k];if(v>pk)pk=v;q+=v*v}rs+=Math.sqrt(q/N);rn++;
      if(ctx.currentTime-t0>=sec){clearInterval(iv);try{fin.disconnect(a)}catch(e){}res({master:dbv(pk),masterRaw:pk,masterRms:rn?rs/rn:0})}},10)}),
  enterGenre:k=>enterGenre(k),
  goHome:()=>goHome(),
  openClipEditor:(lane,i)=>{const ci=cols.findIndex(x=>x.key===lane);openClipEditor(ci,i)},
  // para o teste de dados salvos: mexe no estado como o usuário mexeria
  setBpm:v=>setBpm(v),
  setLane:(lane,o)=>{const c=cols.find(x=>x.key===lane);if(!c)return;if(o.vol!=null){c.vol=o.vol;engine.send({type:'mixer.volume',lane,value:o.vol})}if(o.muted!=null){c.muted=o.muted;engine.send({type:'mixer.mute',lane,on:o.muted})}},
  setUserPat:(lane,idx,pat)=>{if(!userPats[lane])userPats[lane]=[null,null,null,null];userPats[lane][idx]=pat;saveUser();LATE.userVer++;if(document.querySelector('#session .lane'))refreshPads()},
  setScene:(i,o)=>{scenes[i]=o;saveScenes();refreshSlots()},
  setFx:(k,on,p)=>{FX[k].on=on;Object.assign(FX[k].p,p||{});saveFx();refreshFx()},
  novoEnter:()=>enterNovo(),
  novoAddInst:(t,name,g)=>novoAdd({kind:'inst',t,name,g}),
  novoAddLib:id=>{const it=LIBM.items.find(x=>x.id===id);novoAdd({kind:it.kind==='loop'?'loop':'smp',id:it.id,name:it.name,cat:it.cat,bpm:it.bpm,bars:it.bars})},
  enterUgen:id=>enterUgen(id),
  lib:()=>JSON.parse(JSON.stringify(LIBM)),
  idbKeys:()=>idbEntries().then(e=>e.map(x=>[x[0],x[1]&&x[1].byteLength||0]).sort()),
  snapshot:()=>snapshot(),
  // projeto entre apps (S3): recurso de mentira (apps = edições que o têm), ligado ou não ao salvar/abrir deste app
  recursoTeste:(apps,ligar)=>{recursoDeTeste(apps,'Teste');window.__gsRecurso=undefined;return ligar?registrarRecurso('teste',{salvar:()=>window.__gsRecurso??null,abrir:v=>{window.__gsRecurso=v}}):false},
  extrasGuardadas:()=>JSON.parse(JSON.stringify(PX.guardadas)),
  // dados de todos os gêneros (padrões, sons, card, paleta, capa e símbolo), para conferir que nada mudou
  genreData:()=>JSON.parse(JSON.stringify({styles:Object.fromEntries(Object.entries(STYLES).filter(([k])=>k!=='novo')),styleOrder:Object.keys(STYLES),genres:GENRES,hpal:HPAL,cover:COVER,gsym:GSYM})),
  projects:()=>JSON.parse(JSON.stringify(PROJ.list)),
  dirty:()=>isDirty(),
  evento:e=>emit(e), // um evento como se viesse do motor (ex.: rec.stems, que só o motor em C++ manda)
  quitAsk:()=>{window.__gsQuit=[];quitAsk(n=>window.__gsQuit.push(n))}, // fechar o app de Mac, sem o lado nativo
  ugen:()=>JSON.parse(JSON.stringify(ugenList())),
  voices:()=>Object.assign({},VBS),
  // sessão longa: folga do agendador (quanto ele está adiantado em relação ao relógio do áudio; abaixo de 0 = nota
  // atrasada), estado do áudio e quantos elementos a página tem (para ver se algo vai se acumulando)
  sched:()=>({ahead:ctx&&playing?ES.nextTime-ctx.currentTime:null,playing,state:ctx?ctx.state:'none',now:ctx?ctx.currentTime:0}),
  dom:()=>document.getElementsByTagName('*').length,
  audioTime:()=>ctx?ctx.currentTime:0,
  // idiomas (só na versão nova): idioma em uso, dicionário inteiro e as chaves que entram no backup
  lang:()=>LANG,
  nm:(s,ns)=>nm(s,ns),
  // MIDI (lógica do MIDI Learn, sem aparelho): mensagem simulada, ligar/desligar o modo de ligar e as ligações salvas
  midiIn:m=>midiIn(m),
  midiLearn:on=>midiLearn(on),
  midiMap:()=>JSON.parse(JSON.stringify(MIDI.map)),
  dict:()=>JSON.parse(JSON.stringify(DICT)),
  bkKeys:()=>bkKeys()
};
import('./debug-motor.js'); // motor em C++ no app de teste (B4): fora do app nativo, não faz nada
