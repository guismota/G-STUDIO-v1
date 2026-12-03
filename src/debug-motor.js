// Motor em C++ no "G-STUDIO Teste" (parte B4): só entra nos builds de teste (pelo gancho src/debug.js) e só dentro do app
// nativo de teste. A chave (canto da tela, ou __gs.motor('novo'|'antigo')) fica guardada e recarrega a página:
//   antigo = motor em JavaScript, como sempre;  novo = no House (tela Principal) os comandos do protocolo vão para o motor
//   em C++ e os eventos voltam dele, e os pads mostram os loops da Club; nos outros gêneros e telas, o motor antigo toca.
// Som (C2a): a chave Som liga a saída dos dois motores no app de teste; desligada por padrão e sempre desligada nos testes
// automáticos. O site e o app normal não mudam em nada.
import { FX, IS_NATIVE, STYLES, emit, engine, enterGenre, fxSend, fxSyncAll, refreshSlots, setStyle, syncLanes } from './app/all.js';
const KEY='gs_teste_motor',SOM='gs_teste_som',B=()=>window.__JUCE__.backend,M={on:false,out:0,outTypes:{},last:null};
// vai para os dois: a cópia do motor antigo continua certa, mas ele fica sem áudio
const BOTH=new Set(['lanes.sync','lanes.view','lane.remove','mixer.volume','mixer.mute','mixer.solo','master.volume','master.pump','master.filter','transport.bpm','settings.set','genre.set','patterns.set','clip.clear']);
const ONLY=new Set(['remix.open','remix.close','remix.reset','remix.filter','remix.gate','remix.pitch','remix.echo','remix.tape','fx.sync','fx.set','transport.play','transport.stop','transport.metronome','clip.tap','clip.stopAll','clips.set','clip.preview','scene.launch','drum.play','note.play','note.on','note.off']);
// o motor novo só tem o House na tela Principal; fora dele, tudo vai para o motor antigo
const V={genre:'house',screen:'main'};const nat=()=>V.genre==='house'&&V.screen==='main';
const now=()=>performance.timeOrigin+performance.now();
async function ligar(){
  const r=await fetch('motor/club.json');if(!r.ok)throw new Error('sem motor/club.json');const d=await r.json();
  Object.assign(STYLES.house,{p:d.style.p,swing:d.style.swing,scenes:[{kick:0,hat:0,perc:1},{kick:0,clap:0,snare:0,hat:0,ohat:0,perc:0,bass:0,chord:0},{perc:1,bass:3,pad:0,chord:2,arp:1,lead:1,fx:0},{kick:1,clap:1,snare:0,hat:2,ohat:0,tom:0,perc:3,bass:0,chord:0,pad:0,arp:0,lead:0,fx:1}]});
  const send0=engine.send;
  engine.send=c=>{const t=c.type,was=nat();if(t==='genre.set')V.genre=c.genre;if(t==='lanes.view')V.screen=c.screen;
    if(was&&!nat())B().emitEvent('gsEngine',{type:'transport.stop'}); // saiu do House: o motor novo para
    if(was!==nat())setTimeout(()=>fxSyncAll(null),0); // os efeitos vão só para o motor que toca: o outro recebe o estado inteiro na troca
    if(!nat()&&!BOTH.has(t)){send0(c);return}
    if(BOTH.has(t))send0(c);if(BOTH.has(t)||ONLY.has(t))B().emitEvent('gsEngine',c);else if(t!=='audio.unlock'){M.out++;M.outTypes[t]=(M.outTypes[t]||0)+1}};
  B().addEventListener('gsEngineEvent',l=>{for(const e of l||[]){if(!nat()&&!e.type.startsWith('motor.'))continue;if(e.type==='meters'){e.spectrum=new Uint8Array(512);emit(e)}else if(e.type.startsWith('motor.')){M.last=e;if(M.wait){const w=M.wait;M.wait=null;w(e)}}else emit(e)}});
  B().emitEvent('gsEngineStart',{});B().emitEvent('gsEngineSound',{on:localStorage.getItem(SOM)==='1'&&window.GS_MOTOR_AUTO!==1});M.on=true;fxSyncAll(null);setStyle('house');syncLanes();refreshSlots();
}
const espera=(ms)=>new Promise(r=>setTimeout(r,ms)),resposta=(ms)=>new Promise(r=>{M.wait=r;setTimeout(()=>{if(M.wait===r){M.wait=null;r(null)}},ms)});
const stat=a=>{a=a.filter(x=>x!=null).sort((x,y)=>x-y);const q=p=>a.length?+a[Math.min(a.length-1,Math.floor(a.length*p))].toFixed(1):null;return {n:a.length,mediana:q(.5),p95:q(.95),max:q(1)}};
const cmd=c=>B().emitEvent('gsEngine',Object.assign({ts:now()},c));
async function teste(){
  const g=window.__gs,rep=o=>window.gsReport&&window.gsReport(o),ok={},st=()=>g.state();
  enterGenre('house');await espera(3500);
  const serie=async(n,mk,depois,gap)=>{const a=[];for(let i=0;i<n;i++){const p=resposta(1500);mk();const e=await p;a.push(e);if(depois)depois();await espera(gap+Math.random()*40)}return {total:stat(a.map(e=>e&&e.total)),js_nativo:stat(a.map(e=>e&&e.js_nativo)),nativo_som:stat(a.map(e=>e&&e.nativo_som)),placa:a[0]&&+a[0].placa.toFixed(1),perdidas:a.filter(e=>!e).length}};
  // toque ao som: audição (som na hora) e pad com tudo parado (o som começa no toque)
  ok.audicao=await serie(60,()=>cmd({type:'drum.play',lane:'clap'}),null,1500);
  ok.pad=await serie(40,()=>cmd({type:'clip.tap',lane:'kick',slot:0}),()=>cmd2({type:'transport.stop'}),1600);
  rep({tipo:'motor-toque',...ok});
  // as telas acompanham: cena, fila, pausa, volta, mudo, parar
  const v={};await espera(500);
  engine.send({type:'scene.launch',index:1,lanes:STYLES.house.scenes[1]});await espera(700);v.cenaTocando=st().playing&&st().lanes.filter(l=>l.active>=0).length===Object.keys(STYLES.house.scenes[1]).length;
  engine.send({type:'clip.tap',lane:'pad',slot:0});await espera(120);v.padNaFila=st().lanes.find(l=>l.key==='pad').queued===0;await espera(9000);v.padEntrou=st().lanes.find(l=>l.key==='pad').active===0;
  let passos=new Set();const off=engine.on('transport.step',e=>passos.add(e.step));await espera(2200);off();v.posicaoAnda=passos.size>=14;
  engine.send({type:'transport.stop',keep:true});await espera(300);v.pausou=!st().playing&&st().lanes.find(l=>l.key==='kick').active===0;
  engine.send({type:'transport.play'});await espera(300);v.voltou=st().playing;
  engine.send({type:'clip.stopAll'});await espera(9000);v.parouTudo=st().lanes.every(l=>l.active<0);
  engine.send({type:'transport.stop'});await espera(400);v.parou=!st().playing;
  v.loopsDaClub=STYLES.house.p.bass.map(p=>p.name).join()==='Rola,Puxa,Oitava,Longo';v.padsComLoop=document.querySelectorAll('.pad').length;
  rep({tipo:'motor-telas',...v,syncDiff:g.syncDiff().filter(x=>!/tocando|gênero|cena|^tocando/.test(x))});
  // C2a: loops do usuário, editor, metrônomo, contagem, gravação no piano roll e o motor antigo fora do House
  const c2={},lv={},steps=[];let gravada=null;
  const offM=engine.on('meters',e=>{for(const k in e.lanes)lv[k]=Math.max(lv[k]||0,e.lanes[k]);lv._out=Math.max(lv._out||0,e.l)});
  const offS=engine.on('transport.step',e=>steps.push(e.bar*16+e.step));const offR=engine.on('note.recorded',e=>{gravada=e});
  const zera=()=>{for(const k in lv)delete lv[k];steps.length=0};
  g.setUserPat('kick',0,{len:16,data:[0,4,8,12]});g.setUserPat('bass',1,{len:16,data:[[0,41,2],[8,44,2]],syn:'moog'});syncLanes();await espera(300);
  zera();engine.send({type:'clip.tap',lane:'kick',slot:4});await espera(1500);c2.loopM1Toca=(lv.kick||0)>.01;
  engine.send({type:'clip.tap',lane:'bass',slot:5});await espera(4500);c2.loopM2Baixo=(lv.bass||0)>.01&&st().lanes.find(l=>l.key==='bass').active===5;
  g.setUserPat('kick',0,{len:16,data:[0,2,4,6,8,10,12,14]});syncLanes();await espera(1500);c2.trocaTocando=st().playing;
  for(let i=0;i<150;i++){g.setUserPat('hat',i%4,{len:16,data:[i%16]});if(i%10===0)syncLanes()}syncLanes();await espera(800);
  engine.send({type:'transport.stop'});await espera(500);
  zera();engine.send({type:'clip.preview',lane:'snare',pattern:{len:16,data:[4,12]}});engine.send({type:'transport.play'});await espera(1500);c2.editorToca=(lv.snare||0)>.01&&st().lanes.find(l=>l.key==='snare').active<0;
  engine.send({type:'clip.preview',lane:'snare',pattern:null});await espera(900);zera();await espera(1500);c2.editorPara=!(lv.snare>.01);engine.send({type:'transport.stop'});await espera(500);
  zera();engine.send({type:'transport.metronome',on:true});engine.send({type:'clips.set',lanes:{kick:0}});engine.send({type:'transport.play',countIn:true});
  await new Promise(r=>{const off=engine.on('transport.step',e=>{if(e.bar===0&&e.step===4){off();engine.send({type:'note.on',id:'t1',lane:'lead',note:72,velocity:1});setTimeout(()=>{engine.send({type:'note.off',id:'t1',lane:'lead',record:true,len:16});r()},250)}});setTimeout(r,8000)});
  await espera(600);c2.contagem=steps.length>0&&steps[0]<0;c2.metronomoSoa=(lv._out||0)>.01;c2.gravada=gravada;c2.gravouPerto=!!gravada&&Math.abs(gravada.start-4)<=1&&gravada.length>=1&&gravada.length<=3;
  engine.send({type:'transport.metronome',on:false});engine.send({type:'transport.stop'});await espera(400);
  enterGenre('deep');await espera(2500);c2.foraDoHousePara=!st().playing;g.playSlot(0);await espera(1200);c2.outroGeneroNoAntigo=st().playing&&st().style==='deep';g.stop();enterGenre('house');await espera(2500);c2.voltouAoHouse=STYLES.house.p.bass[0].name==='Rola';
  ['kick','bass','hat'].forEach(l=>{for(let i=0;i<4;i++)g.setUserPat(l,i,null)});syncLanes(); // não deixa loops do teste no app
  offM();offS();offR();rep({tipo:'motor-c2a',...c2});
  // C2b: efeitos da barra (com o rabo avisado à tela) e Remix FX, com a música tocando
  const c3={},tails=[];const offT=engine.on('fx.tail',e=>tails.push([e.fx,e.sec]));let outMax=0;const offO=engine.on('meters',e=>{outMax=Math.max(outMax,e.l,e.r)});
  engine.send({type:'scene.launch',index:3,lanes:STYLES.house.scenes[3]});await espera(1500);
  for(const k of ['rev','dly','ech','dst','flt']){FX[k].on=true;FX[k].links=['clap','chord','pad'];FX[k].master=false;fxSend(k,'power');await espera(1200)}
  FX.rev.master=true;fxSend('rev','route');await espera(800);FX.rev.master=false;fxSend('rev','route');
  for(const k of ['rev','dly','ech','dst','flt']){FX[k].on=false;fxSend(k,'power')}await espera(300);c3.raboAvisado=tails.filter(t=>t[1]>0).map(t=>t[0]).sort().join();
  await espera(11000);c3.raboAcabou=['rev','dly','ech'].every(k=>tails.some(t=>t[0]===k&&t[1]===0));
  engine.send({type:'remix.open'});engine.send({type:'remix.filter',x:.2,y:.6,on:true});engine.send({type:'remix.gate',value:.6,on:true});engine.send({type:'remix.pitch',value:.8,on:true});engine.send({type:'remix.echo',x:.4,y:.8,on:true,first:true});await espera(2500);
  engine.send({type:'remix.filter',x:.2,y:.6,on:false});engine.send({type:'remix.gate',value:.6,on:false});engine.send({type:'remix.pitch',value:.8,on:false});engine.send({type:'remix.echo',x:.4,y:.8,on:false});
  for(const a of ['rev','scr','stop']){engine.send({type:'remix.tape',action:a,on:true});await espera(1500);engine.send({type:'remix.tape',action:a,on:false});await espera(600)}
  engine.send({type:'remix.reset'});engine.send({type:'remix.close'});outMax=0;await espera(1500);c3.somDepoisDoRemix=outMax>.05;engine.send({type:'transport.stop'});await espera(400);
  offT();offO();rep({tipo:'motor-c2b',...c3,rabos:tails});
  // 60 s com as quatro cenas, trocando pads
  for(let i=0;i<30;i++){engine.send({type:'scene.launch',index:i%4,lanes:STYLES.house.scenes[i%4]});await espera(1000);engine.send({type:'clip.tap',lane:['hat','perc','bass','chord','arp','lead'][i%6],slot:i%4});await espera(1000)}
  const p=resposta(2000);B().emitEvent('gsEngine',{type:'motor.report'});const r=await p;engine.send({type:'transport.stop'});
  rep({tipo:'motor-60s',...r,foraDaProva:M.outTypes});
}
const cmd2=c=>B().emitEvent('gsEngine',c);
if(IS_NATIVE){
  const novo=localStorage.getItem(KEY)==='novo'||window.GS_MOTOR_AUTO===1;
  const troca=m=>{localStorage.setItem(KEY,m);location.reload()};
  window.__gs.motor=m=>{if(m)troca(m);return {novo:M.on,fora:M.outTypes}};
  const bt=document.createElement('button');bt.id='gsMotorTeste';bt.textContent='Motor: '+(novo?'novo':'antigo')+' (teste)';bt.style.cssText='position:fixed;left:50%;top:0;transform:translateX(-50%);z-index:99999;font:11px sans-serif;padding:4px 8px;opacity:.75';bt.onclick=()=>troca(novo?'antigo':'novo');document.body.appendChild(bt);
  // chave de som: só o dono liga (recarrega a página para valer nos dois motores)
  const som=localStorage.getItem(SOM)==='1'&&window.GS_MOTOR_AUTO!==1,bs=document.createElement('button');bs.id='gsSomTeste';bs.textContent='Som: '+(som?'ligado':'desligado');
  bs.style.cssText=bt.style.cssText.replace('translateX(-50%)','translateX(60%)');bs.onclick=()=>{localStorage.setItem(SOM,som?'0':'1');location.reload()};document.body.appendChild(bs);
  if(novo)ligar().then(()=>{if(window.GS_MOTOR_AUTO===1)setTimeout(()=>teste().catch(e=>window.gsReport&&window.gsReport({tipo:'motor-erro',msg:String(e&&e.stack||e)})),4000)}).catch(e=>window.gsReport&&window.gsReport({tipo:'motor-erro',msg:String(e)}));
}
