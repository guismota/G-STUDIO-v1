// Motor em C++ no "G-STUDIO Teste" (parte B4): só entra nos builds de teste (pelo gancho src/debug.js) e só dentro do app
// nativo de teste. A chave (canto da tela, ou __gs.motor('novo'|'antigo')) fica guardada e recarrega a página:
//   antigo = motor em JavaScript, como sempre;  novo = os comandos do protocolo vão para o motor em C++ e os eventos
//   voltam dele; no House, os pads mostram os loops da Club. O site e o app normal não mudam em nada.
import { IS_NATIVE, STYLES, emit, engine, enterGenre, refreshSlots, setStyle, syncLanes } from './app/all.js';
const KEY='gs_teste_motor',B=()=>window.__JUCE__.backend,M={on:false,out:0,outTypes:{},last:null};
// vai para os dois: a cópia do motor antigo continua certa, mas ele fica sem áudio
const BOTH=new Set(['lanes.sync','lanes.view','lane.remove','mixer.volume','mixer.mute','mixer.solo','master.volume','master.pump','master.filter','transport.bpm','settings.set','genre.set','patterns.set','fx.sync','clip.clear']);
const ONLY=new Set(['transport.play','transport.stop','clip.tap','clip.stopAll','clips.set','scene.launch','drum.play','note.play','note.on']);
const now=()=>performance.timeOrigin+performance.now();
async function ligar(){
  const r=await fetch('motor/club.json');if(!r.ok)throw new Error('sem motor/club.json');const d=await r.json();
  Object.assign(STYLES.house,{p:d.style.p,swing:d.style.swing,scenes:[{kick:0,hat:0,perc:1},{kick:0,clap:0,snare:0,hat:0,ohat:0,perc:0,bass:0,chord:0},{perc:1,bass:3,pad:0,chord:2,arp:1,lead:1,fx:0},{kick:1,clap:1,snare:0,hat:2,ohat:0,tom:0,perc:3,bass:0,chord:0,pad:0,arp:0,lead:0,fx:1}]});
  const send0=engine.send;
  engine.send=c=>{const t=c.type;if(BOTH.has(t))send0(c);if(BOTH.has(t)||ONLY.has(t))B().emitEvent('gsEngine',c);else if(t!=='audio.unlock'){M.out++;M.outTypes[t]=(M.outTypes[t]||0)+1}};
  B().addEventListener('gsEngineEvent',l=>{for(const e of l||[]){if(e.type==='meters'){e.spectrum=new Uint8Array(512);emit(e)}else if(e.type.startsWith('motor.')){M.last=e;if(M.wait){const w=M.wait;M.wait=null;w(e)}}else emit(e)}});
  B().emitEvent('gsEngineStart',{});M.on=true;setStyle('house');syncLanes();refreshSlots();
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
  if(novo)ligar().then(()=>{if(window.GS_MOTOR_AUTO===1)setTimeout(()=>teste().catch(e=>window.gsReport&&window.gsReport({tipo:'motor-erro',msg:String(e&&e.stack||e)})),4000)}).catch(e=>window.gsReport&&window.gsReport({tipo:'motor-erro',msg:String(e)}));
}
