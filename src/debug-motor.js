// Testes do motor em C++ no "G-STUDIO Teste" (partes B4 a C4d): só entram nos builds de teste (pelo gancho src/debug.js) e
// só dentro do app nativo de teste. Desde a C4d, a ligação das telas com o motor em C++ é a do próprio app
// (src/platform/motor-nativo.js) e o motor novo é o padrão. A chave no alto (ou __gs.motor('novo'|'antigo')) volta ao
// motor antigo só aqui, para comparar; fica guardada e recarrega a página.
// Som (C2a): a chave Som liga a saída do motor novo no app de teste; desligada por padrão e sempre desligada nos testes
// automáticos (o motor antigo fica calado sempre que o novo está ligado).
import { ARQ_NATIVO, ES, FREE, FX, IS_NATIVE, LIMITE_LINHAS, linhasCheias, bkClose, restore, snapshot, tr, MAIN, NOVO, STYLES, TYPES, emit, engine, enterGenre, enterUgen, fxSend, fxSyncAll, novoLoadDraft, openPicker, refreshSlots, removeLane, setScreen, setStyle, syncLanes, ugenList, ugenPreview } from './app/all.js';
import { LATE } from './app/late.js';
import { MN as M, iniciarMotorNativo } from './platform/motor-nativo.js'; // a ligação com o motor em C++ é a do app (C4d)
const KEY='gs_teste_motor',SOM='gs_teste_som',B=()=>window.__JUCE__.backend;
const now=()=>performance.timeOrigin+performance.now();
const espera=(ms)=>new Promise(r=>setTimeout(r,ms)),resposta=(ms)=>new Promise(r=>{M.wait=r;setTimeout(()=>{if(M.wait===r){M.wait=null;r(null)}},ms)});
const stat=a=>{a=a.filter(x=>x!=null).sort((x,y)=>x-y);const q=p=>a.length?+a[Math.min(a.length-1,Math.floor(a.length*p))].toFixed(1):null;return {n:a.length,mediana:q(.5),p95:q(.95),max:q(1)}};
const cmd=c=>B().emitEvent('gsEngine',Object.assign({ts:now()},c));
async function teste(){
  const g=window.__gs,rep=o=>window.gsReport&&window.gsReport(o),ok={},st=()=>g.state();
  enterGenre('house');await espera(3500);
  rep({tipo:'motor-comeca'}); // marcas de progresso: se o teste parar, o relatório mostra onde
  const serie=async(n,mk,depois,gap)=>{const a=[];for(let i=0;i<n;i++){if(i%20===0)rep({tipo:'motor-progresso',n:i,de:n});const p=resposta(1500);mk();const e=await p;a.push(e);if(depois)depois();await espera(gap+Math.random()*40)}return {total:stat(a.map(e=>e&&e.total)),js_nativo:stat(a.map(e=>e&&e.js_nativo)),nativo_som:stat(a.map(e=>e&&e.nativo_som)),placa:a[0]&&+a[0].placa.toFixed(1),perdidas:a.filter(e=>!e).length}};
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
  // C2a: loops do usuário, editor, metrônomo, contagem, gravação no piano roll e a troca de gênero (desde a Cumbia, todos os gêneros prontos tocam no motor novo)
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
  enterGenre('cumbia');await espera(2500);c2.foraDoHousePara=!st().playing;g.playSlot(0);await espera(1200);c2.outroGeneroToca=st().playing&&st().style==='cumbia';g.stop();enterGenre('house');await espera(2500);c2.voltouAoHouse=STYLES.house.p.bass[0].name==='Rola';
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
  // C2c: One Shots, gravação da saída, sons do usuário, audição e prévia do House (o microfone pede licença: fica de fora)
  const c4={};let om=0;const offO2=engine.on('meters',e=>{om=Math.max(om,e.l,e.r)});
  const hits=[];const offH=engine.on('oneshot.hit',e=>hits.push(e.index));for(let i=0;i<8;i++){om=0;engine.send({type:'oneshot.fire',index:i,quantize:false,volume:.8});await espera(900);c4['oneShot'+i]=om>.01}c4.oneShotsAvisados=hits.length===8;
  const rs=[];let done=null;const offR1=engine.on('rec.state',e=>rs.push(e.count)),offR2=engine.on('rec.done',e=>{done=e});
  let stz=null;const offR3=engine.on('rec.stems',e=>{stz=e});
  engine.send({type:'clips.set',lanes:{kick:0,hat:0}});engine.send({type:'rec.start',names:{kick:'Kick',hat:'Hi-hat','#fx':'Efeitos','#os':'One Shots'}});await espera(5200);engine.send({type:'rec.stop'});await espera(2500);engine.send({type:'transport.stop'});
  for(let i=0;i<40&&!stz;i++)await espera(250);offR3(); // faixas separadas (1.7.11.2): bumbo, chimbal e a sala da bateria (efeitos); os One Shots entram se o rabo do último tocado antes cair na gravação
  c4.faixas=!!(done&&done.stems&&done.stems.count>=3&&stz&&stz.ok&&stz.count===done.stems.count&&stz.size>48000*8*3*stz.count);c4.faixasTamanho=stz?stz.size:0;
  const wav=engine.file('rec:wav');c4.contagem=rs.join(',');c4.gravou=!!(done&&done.wav&&wav&&wav.size>48000);c4.segundos=done&&+done.seconds.toFixed(2);
  // MIDI da gravação (1.7.11.2): as notas chegam por endereço (rec:notas); bumbo 36 e chimbal 42, dentro da gravação, bumbos nos tempos
  {const nb=done&&done.notes?engine.file(done.notes.id):null;let nj=null;try{nj=nb?JSON.parse(await nb.text()):null}catch(e){}
   const kk=nj?nj.ev.filter(x=>x[0]==='kick'):[],q=nj?60000/nj.bpm:1,hh=nj?nj.ev.filter(x=>x[0]==='hat'):[];
   c4.midiNotas=!!(nj&&kk.length>=2&&hh.length>=2&&kk.every(x=>x[3]===36)&&hh.every(x=>x[3]===42)&&nj.ev.every(x=>x[1]>=0&&x[1]<=done.seconds*1000+1));
   c4.midiNosTempos=kk.filter(x=>Math.abs(x[1]/q-Math.round(x[1]/q))<.002).length>=2;c4.midiQuantas=nj?nj.ev.length:0}
  if(wav){await ES.files.put('u:teste-motor',await wav.arrayBuffer());const tk='t'+Date.now();const ld=await new Promise(r=>{const off=engine.on('sample.loaded',e=>{if(e.token===tk){off();r(e)}});engine.send({type:'sample.load',id:'u:teste-motor',token:tk});setTimeout(()=>r(null),5000)});c4.somImportado=!!(ld&&ld.ok&&Math.abs(ld.duration-done.seconds)<.2)}
  // sons do usuário por arquivo: a gravação veio por endereço (sem base64); o som foi em base64 uma vez e, esquecido, volta da cópia do disco
  c4.gravouPorEndereco=M.porEndereco>0&&ARQ_NATIVO.get(wav)==='rec';c4.somEmBase64=M.base64>0;
  if(wav){engine.send({type:'sample.forget',id:'u:teste-motor'});M.sent.delete('u:teste-motor');await espera(200);const d0=M.doDisco,tk2='t2'+Date.now();
    const ld2=await new Promise(r=>{const off=engine.on('sample.loaded',e=>{if(e.token===tk2){off();r(e)}});engine.send({type:'sample.load',id:'u:teste-motor',token:tk2});setTimeout(()=>r(null),5000)});
    c4.somDoDisco=M.doDisco===d0+1&&!!(ld2&&ld2.ok&&Math.abs(ld2.duration-done.seconds)<.2)}
  const fim=await new Promise(r=>{const off=engine.on('sample.auditionEnded',e=>{if(e.token==='a1'){off();r(true)}});engine.send({type:'sample.audition',id:'c:conga_hi',kind:'one',token:'a1'});setTimeout(()=>r(false),3000)});c4.audicaoTermina=fim;
  om=0;engine.send({type:'sample.audition',id:'u:teste-motor',kind:'loop',token:'a2'});await espera(800);c4.audicaoUsuario=om>.01;engine.send({type:'sample.stopAudition'});await espera(300);om=0;await espera(500);c4.audicaoPara=om<.01;
  engine.send({type:'sample.forget',id:'u:teste-motor'});await ES.files.put('u:teste-motor',new ArrayBuffer(0));
  const pv=await new Promise(r=>{const off=engine.on('preview.state',e=>{if(e.id==='pv1'){off();r(true)}});engine.send({type:'preview.start',id:'pv1',genre:'house',bars:2});setTimeout(()=>r(false),12000)});c4.previaTermina=pv;await espera(400);c4.previaParou=!st().playing;
  offO2();offH();offR1();offR2();rep({tipo:'motor-c2c',...c4});
  // C3: Deep House (Noite), Ocean Drive (Neon), Acid House (87), Acid Techno (Hipnose), Techno (Túnel) e Afterparty (Pista) no motor novo, e a volta ao House
  const c5={};let m5=0;const off5=engine.on('meters',e=>{m5=Math.max(m5,e.l,e.r)});
  for(const [k,kick] of [['deep','Fundo'],['vice','Reto'],['acid','4x4'],['acidtechno','4x4'],['techno','4x4'],['solomun','4x4'],['afro','4x4'],['dnb','Rola'],['funk','Tamborzão'],['cumbia','Reto']]){c5[k+'Andamento']=STYLES[k].bpm;enterGenre(k);await espera(3000);c5[k+'Loops']=STYLES[k].p.kick[0].name===kick;m5=0;engine.send({type:'scene.launch',index:1,lanes:STYLES[k].scenes[1]});await espera(3000);c5[k+'Toca']=st().playing&&m5>.05;engine.send({type:'transport.stop'});await espera(500)}
  const pv2=await new Promise(r=>{const off=engine.on('preview.state',e=>{if(e.id==='pv2'){off();r(true)}});engine.send({type:'preview.start',id:'pv2',genre:'vice',bars:2});setTimeout(()=>r(false),12000)});c5.previaOcean=pv2;
  enterGenre('house');await espera(3000);m5=0;engine.send({type:'scene.launch',index:1,lanes:STYLES.house.scenes[1]});await espera(3000);c5.houseVolta=st().playing&&m5>.05;engine.send({type:'transport.stop'});await espera(500);
  off5();rep({tipo:'motor-c3',...c5});
  // C4b: tela Livre no motor novo; as linhas criadas pelo teste saem no fim (as do dono ficam como estavam)
  const c6={},pk={};const offP=engine.on('meters',e=>{for(const k in e.lanes)pk[k]=Math.max(pk[k]||0,e.lanes[k]);pk._out=Math.max(pk._out||0,e.l,e.r)});const zp=()=>{for(const k in pk)delete pk[k]};
  const rel=async()=>{const p=resposta(2000);B().emitEvent('gsEngine',{type:'motor.report'});return await p};const ant=new Set(FREE.map(l=>l.key)),r0=await rel();
  const PRIN=MAIN.map(l=>l.key),cala=ks=>ks.every(k=>(pk[k]||0)<.001),soa=ks=>ks.every(k=>(pk[k]||0)>.01),act=k=>{const l=st().lanes.find(x=>x.key===k);return l?l.active:null};
  enterGenre('house');await espera(2500);setScreen('free');await espera(500);c6.telaLivre=st().screen==='free';
  const tipos=Object.keys(TYPES).filter(t=>!TYPES[t].hidden);openPicker();for(const t of ['kick','hat','bass','chord','pad','lead'])document.querySelectorAll('#pkGrid button')[tipos.indexOf(t)].click();document.querySelector('#pkDone').click();await espera(600);
  const nov=FREE.filter(l=>!ant.has(l.key)),K=t=>nov.find(l=>l.type===t).key,NK=nov.map(l=>l.key);let rr=await rel();c6.linhasCriadas=nov.length;c6.linhasNoMotor=rr.linhas_livres-r0.linhas_livres;
  zp();engine.send({type:'clips.set',lanes:Object.fromEntries(NK.map(k=>[k,0]))});engine.send({type:'transport.play'});await espera(3500);
  c6.livresTocam=soa(NK);c6.picos=NK.map(k=>(pk[k]||0).toFixed(3)).join();c6.principalCalada=cala(PRIN);c6.telaMostra=NK.every(k=>act(k)===0);
  engine.send({type:'mixer.mute',lane:K('hat'),on:true});await espera(400);zp();await espera(1500);c6.mudoCala=cala([K('hat')])&&soa([K('kick')]);engine.send({type:'mixer.mute',lane:K('hat'),on:false});
  engine.send({type:'mixer.solo',lane:K('bass'),on:true});await espera(400);zp();await espera(2000);c6.soloSo=soa([K('bass')])&&cala(NK.filter(k=>k!==K('bass')));engine.send({type:'mixer.solo',lane:K('bass'),on:false});
  FX.dst.on=true;FX.dst.links=[K('lead'),K('chord')];FX.dst.master=false;fxSend('dst','power');FX.rev.on=true;FX.rev.links=[K('pad')];FX.rev.master=false;fxSend('rev','power');await espera(400);zp();await espera(1500);
  c6.efeitosNaLivre=soa([K('lead'),K('chord'),K('pad')])&&pk._out<1;FX.dst.on=false;FX.rev.on=false;fxSend('dst','power');fxSend('rev','power');
  engine.send({type:'transport.stop'});await espera(500);zp();engine.send({type:'scene.launch',index:0,lanes:{[K('kick')]:1,[K('bass')]:2}});await espera(2000);
  c6.cenaLivre=st().playing&&act(K('kick'))===1&&act(K('bass'))===2&&act(K('hat'))===-1&&soa([K('kick'),K('bass')])&&cala([K('hat')])&&cala(PRIN);
  g.setUserPat(K('kick'),0,{len:16,data:[0,4,8,12]});g.setUserPat(K('lead'),1,{len:16,data:[[0,72,2],[8,75,2]]});syncLanes();await espera(300);
  engine.send({type:'clip.tap',lane:K('kick'),slot:4});engine.send({type:'clip.tap',lane:K('lead'),slot:5});{const t0=Date.now();while(Date.now()-t0<10000&&!(act(K('kick'))===4&&act(K('lead'))===5))await espera(100);c6.loopDoUsuarioMs=Date.now()-t0} // a troca espera o fim do ciclo do loop que está tocando
  zp();await espera(2000);c6.loopDoUsuario=act(K('kick'))===4&&act(K('lead'))===5&&soa([K('kick'),K('lead')]);if(!c6.loopDoUsuario)c6.loopDoUsuarioVeja=[act(K('kick')),act(K('lead')),soa([K('kick')]),soa([K('lead')])].join();
  engine.send({type:'transport.stop'});await espera(800);zp();engine.send({type:'drum.play',lane:K('hat')});engine.send({type:'note.play',lane:K('chord'),note:60});await espera(700);c6.audicaoLivre=soa([K('hat'),K('chord')]);
  enterGenre('techno');await espera(3000);c6.generoMantemLivre=st().screen==='free'&&NK.every(k=>st().lanes.some(l=>l.key===k));
  zp();engine.send({type:'clips.set',lanes:Object.fromEntries(NK.map(k=>[k,0]))});engine.send({type:'transport.play'});await espera(3000);c6.livresNoTechno=soa(NK)&&cala(PRIN);
  const padL=nov.find(l=>l.type==='pad');removeLane(padL);await espera(600);rr=await rel();zp();await espera(1500);
  c6.tirouTocando=rr.linhas_livres-r0.linhas_livres===nov.length-1&&cala([padL.key])&&soa(NK.filter(k=>k!==padL.key))&&st().playing;
  engine.send({type:'transport.stop'});await espera(500);enterGenre('house');await espera(2500);setScreen('main');await espera(500);
  zp();engine.send({type:'clips.set',lanes:{kick:0,bass:0}});engine.send({type:'transport.play'});await espera(2500);c6.principalVolta=st().screen==='main'&&soa(['kick','bass'])&&cala(NK);
  engine.send({type:'transport.stop'});await espera(400);
  // limite: a Livre e o Criar novo juntos ficam em 50 linhas; a 51ª não entra e todas as 50 estão no motor
  openPicker();const bk=document.querySelectorAll('#pkGrid button')[tipos.indexOf('kick')];let gir=0;while(!linhasCheias()&&gir++<60)bk.click();const n50=FREE.length+NOVO.length;bk.click();bk.click();
  document.querySelector('#pkDone').click();await espera(800);rr=await rel();c6.limite50=n50===LIMITE_LINHAS&&FREE.length+NOVO.length===LIMITE_LINHAS&&rr.linhas_livres===LIMITE_LINHAS;c6.limiteConta=[n50,FREE.length+NOVO.length,rr.linhas_livres].join('/');
  FREE.filter(l=>!ant.has(l.key)).forEach(l=>removeLane(l));syncLanes();await espera(800);rr=await rel();c6.limpou=rr.linhas_livres===r0.linhas_livres&&FREE.every(l=>ant.has(l.key));c6.loopsGuardados=[r0.loops_guardados,rr.loops_guardados].join('>');
  offP();rep({tipo:'motor-c4b',...c6});
  // C4c: Criar novo e gênero do usuário no motor novo, com um gênero do usuário de teste (o rascunho e os gêneros do dono não mudam)
  const c7={},p7={};let mk={},spMax=0;const offP7=engine.on('meters',e=>{mk=e.lanes||{};if(e.spectrum){let m=0;for(let i=0;i<e.spectrum.length;i++)if(e.spectrum[i]>m)m=e.spectrum[i];spMax=Math.max(spMax,m)}for(const k in e.lanes)p7[k]=Math.max(p7[k]||0,e.lanes[k]);p7._out=Math.max(p7._out||0,e.l,e.r)});const z7=()=>{for(const k in p7)delete p7[k]};
  const sil=ks=>ks.every(k=>(p7[k]||0)<.001),soa7=ks=>ks.every(k=>(p7[k]||0)>.01);
  // loop gravado de teste: 1 compasso a 120 BPM, um toque em cada tempo (WAV feito aqui)
  const wavLoop=()=>{const sr=44100,n=sr*2,b=new ArrayBuffer(44+n*2),d=new DataView(b),w=(o,x)=>{for(let i=0;i<x.length;i++)d.setUint8(o+i,x.charCodeAt(i))};
    w(0,'RIFF');d.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,sr,true);d.setUint32(28,sr*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);w(36,'data');d.setUint32(40,n*2,true);
    for(let i=0;i<n;i++){const k=i%(n/4);d.setInt16(44+i*2,k<3000?Math.round(Math.sin(i*2*Math.PI*660/sr)*(1-k/3000)*.7*32767):0,true)}return b};
  await ES.files.put('u:teste-loop',wavLoop());
  const gid='gteste'+Date.now().toString(36),K7=[gid+'_1',gid+'_2',gid+'_3',gid+'_4',gid+'_5'],UG=ugenList();LATE.UGEN=UG;
  UG.push({id:gid,name:'Teste',desc:'',created:Date.now(),nv:{root:9,mode:'minor',auto:true,bpm:124,n:5},scenes:Array(8).fill(null),mix:[],pats:{},
    lanes:[{key:K7[0],type:'kick',name:'Kick',src:'techno'},{key:K7[1],type:'bass',name:'Bass',src:'dnb'},{key:K7[2],type:'chord',name:'Chords',src:'deep'},{key:K7[3],type:'smp',name:'Conga',smp:'c:conga_hi',cat:'perc',h:'perc'},{key:K7[4],type:'loopa',name:'Loop',smp:'u:teste-loop',cat:'loop',lbpm:120,bars:1}]});
  engine.send({type:'transport.stop'});await espera(400);enterUgen(gid);await espera(3000);c7.telaNovo=st().screen==='novo'&&K7.every(k=>st().lanes.some(l=>l.key===k));c7.linhasNoMotor=K7.every(k=>k in mk);
  z7();engine.send({type:'clips.set',lanes:Object.fromEntries(K7.map(k=>[k,0]))});engine.send({type:'transport.play'});await espera(4500);
  c7.tocam=soa7(K7);c7.espectro=spMax;c7.espectroVivo=spMax>60; // luzes e laser (C4d): o motor novo manda o espectro
  const pk7=K7.map(k=>p7[k]||0);c7.picos=pk7.map(x=>x.toFixed(3)).join();c7.outrasCaladas=sil(PRIN);
  engine.send({type:'transport.bpm',bpm:150});z7();await espera(3500);c7.loopNoAndamento=soa7([K7[4]])&&p7._out<1;engine.send({type:'transport.bpm',bpm:124});
  engine.send({type:'clip.tap',lane:K7[4],slot:0});await espera(4500);z7();await espera(1500);c7.loopDesliga=sil([K7[4]])&&soa7([K7[0],K7[1]]);
  // parar: as linhas de som e de loop (que acabou de voltar) se calam na hora; as outras só deixam a cauda do som e do eco, que some em poucos segundos
  engine.send({type:'clip.tap',lane:K7[4],slot:0});await espera(2600);z7();await espera(700);c7.loopVolta=soa7([K7[4]]);
  engine.send({type:'transport.stop'});await espera(300);z7();await espera(900);c7.depoisDoStop=K7.map(k=>(p7[k]||0).toFixed(4)).join();const smpCalam=sil([K7[3],K7[4]]);
  await espera(800);z7();await espera(1000);c7.de2a3s=K7.map(k=>(p7[k]||0).toFixed(4)).join();c7.paraTudo=smpCalam&&K7.every((k,i)=>(p7[k]||0)<pk7[i]*.03); // o bumbo do Techno tem cauda longa, como no próprio gênero
  z7();engine.send({type:'drum.play',lane:K7[3]});await espera(600);c7.audicaoSom=soa7([K7[3]]);
  enterGenre('house');await espera(2500);c7.voltouPrincipal=st().screen==='main';
  z7();const pvOk=await new Promise(r=>{ugenPreview(gid,()=>r(true));setTimeout(()=>r(false),20000)});c7.previaDoGenero=pvOk&&p7._out>.05;c7.previaLinhas=soa7(K7.map(k=>'pv:'+k).slice(0,4));await espera(600);
  const ix=UG.findIndex(g=>g.id===gid);if(ix>=0)UG.splice(ix,1);try{localStorage.setItem('gstudio_ugen',JSON.stringify(UG))}catch(e){}novoLoadDraft();await ES.files.put('u:teste-loop',new ArrayBuffer(0));await espera(600);
  c7.limpou=!ugenList().some(g=>g.id===gid)&&!(localStorage.getItem('gstudio_ugen')||'').includes(gid)&&!NOVO.some(l=>K7.includes(l.key));
  // C4d: projeto salvo antes dos sons novos (sem motor:'cpp') abre com o aviso; o salvo agora, sem
  const snap=snapshot();c7.salvaComMotor=snap.motor==='cpp';delete snap.motor;restore(snap);await espera(1000);
  const aviso=()=>document.querySelector('#bkModal.open')&&document.querySelector('#bkTitle').textContent===tr('proj.newSounds');c7.avisoAntigo=!!aviso();bkClose();await espera(300);
  restore(snapshot());await espera(1000);c7.semAvisoNovo=!aviso();bkClose();engine.send({type:'transport.stop'});await espera(300);
  offP7();rep({tipo:'motor-c4c',...c7});
  // 60 s com as quatro cenas, trocando pads
  for(let i=0;i<30;i++){engine.send({type:'scene.launch',index:i%4,lanes:STYLES.house.scenes[i%4]});await espera(1000);engine.send({type:'clip.tap',lane:['hat','perc','bass','chord','arp','lead'][i%6],slot:i%4});await espera(1000)}
  const p=resposta(2000);B().emitEvent('gsEngine',{type:'motor.report'});const r=await p;engine.send({type:'transport.stop'});
  rep({tipo:'motor-60s',...r,foraDaProva:M.outTypes});
}
const cmd2=c=>B().emitEvent('gsEngine',c);
// sessão longa (C2d, GS_MOTOR_LONGA=1): 15 min mexendo em tudo, como alguém tocando; a cada minuto, o relatório do motor
async function longa(){
  const g=window.__gs,rep=o=>window.gsReport&&window.gsReport(o),R=()=>Math.random(),pick=a=>a[Math.floor(R()*a.length)];
  const L=['kick','clap','snare','hat','ohat','tom','perc','bass','sub','chord','pad','arp','lead','fx'],FXK=['rev','dly','ech','dst','flt'];
  enterGenre('house');await espera(3000);const fim=Date.now()+15*60000;let min=0,acoes=0,prox=Date.now()+60000;
  engine.send({type:'scene.launch',index:3,lanes:STYLES.house.scenes[3]});
  while(Date.now()<fim){
    const a=R();acoes++;
    if(a<.25)engine.send({type:'clip.tap',lane:pick(L),slot:Math.floor(R()*4)});
    else if(a<.35){const i=Math.floor(R()*4);engine.send({type:'scene.launch',index:i,lanes:STYLES.house.scenes[i]})}
    else if(a<.5){const k=pick(FXK);FX[k].on=!FX[k].on;FX[k].links=[pick(L),pick(L)];FX[k].master=R()<.2;FX[k].style=Math.floor(R()*3);fxSend(k,'power')}
    else if(a<.55){const k=pick(FXK);FX[k].p[Object.keys(FX[k].p)[Math.floor(R()*3)]]=R();fxSend(k,'param')}
    else if(a<.65){const w=Math.floor(R()*4);if(w===0)engine.send({type:'remix.filter',x:R(),y:R(),on:R()<.6});else if(w===1)engine.send({type:'remix.gate',value:R(),on:R()<.5});else if(w===2)engine.send({type:'remix.pitch',value:R(),on:R()<.5});else engine.send({type:'remix.echo',x:R(),y:R(),on:R()<.4,first:true})}
    else if(a<.68){const t=pick(['rev','scr','stop']);engine.send({type:'remix.tape',action:t,on:true});await espera(700);engine.send({type:'remix.tape',action:t,on:false})}
    else if(a<.75)engine.send({type:'oneshot.fire',index:Math.floor(R()*8),quantize:R()<.5,volume:.8});
    else if(a<.82){const l=pick(['kick','hat','bass','chord','lead']),n=[...Array(16).keys()].filter(()=>R()<.3);g.setUserPat(l,Math.floor(R()*4),{len:16,data:l==='kick'||l==='hat'?n:n.map(i=>[i,48+Math.floor(R()*24),1])});syncLanes()}
    else if(a<.86)engine.send({type:'mixer.volume',lane:pick(L),value:.3+R()*.6});
    else if(a<.88)engine.send({type:'mixer.mute',lane:pick(L),on:R()<.3});
    else if(a<.9)engine.send({type:'sample.audition',id:'c:'+pick(['conga_hi','crash','letsgo','ride']),kind:'one',token:'l'+acoes});
    else if(a<.92){engine.send({type:'transport.stop',keep:true});await espera(400);engine.send({type:'transport.play'})}
    else if(a<.93){engine.send({type:'rec.start'});await espera(4000);engine.send({type:'rec.stop'})}
    else engine.send({type:'transport.bpm',bpm:118+Math.floor(R()*12)});
    if(!st().playing)engine.send({type:'scene.launch',index:3,lanes:STYLES.house.scenes[3]});
    if(Date.now()>=prox){prox+=60000;min++;const p=resposta(2000);B().emitEvent('gsEngine',{type:'motor.report'});const r=await p;rep({tipo:'motor-longa',minuto:min,acoes,elementos:g.dom(),...r})}
    await espera(600+R()*800);
  }
  for(const k of FXK){FX[k].on=false;fxSend(k,'power')}engine.send({type:'remix.reset'});engine.send({type:'transport.stop'});['kick','hat','bass','chord','lead'].forEach(l=>{for(let i=0;i<4;i++)g.setUserPat(l,i,null)});syncLanes();
  rep({tipo:'motor-longa-fim',acoes});
}
const st=()=>window.__gs.state();
if(IS_NATIVE){
  const novo=localStorage.getItem(KEY)!=='antigo'||window.GS_MOTOR_AUTO===1; // desde a C4d o novo é o padrão (o app de Mac só tem ele); antigo só aqui, para comparar
  const troca=m=>{localStorage.setItem(KEY,m);location.reload()};
  window.__gs.motor=m=>{if(m)troca(m);return {novo:M.on,fora:M.outTypes}};
  const bt=document.createElement('button');bt.id='gsMotorTeste';bt.textContent='Motor: '+(novo?'novo':'antigo')+' (teste)';bt.style.cssText='position:fixed;left:50%;top:0;transform:translateX(-50%);z-index:99999;font:11px sans-serif;padding:4px 8px;opacity:.75';bt.onclick=()=>troca(novo?'antigo':'novo');document.body.appendChild(bt);
  // chave de som: só o dono liga (recarrega a página para valer nos dois motores)
  const som=localStorage.getItem(SOM)==='1'&&window.GS_MOTOR_AUTO!==1,bs=document.createElement('button');bs.id='gsSomTeste';bs.textContent='Som: '+(som?'ligado':'desligado');
  bs.style.cssText=bt.style.cssText.replace('translateX(-50%)','translateX(60%)');bs.onclick=()=>{localStorage.setItem(SOM,som?'0':'1');location.reload()};document.body.appendChild(bs);
  if(novo)iniciarMotorNativo().then(()=>{if(window.GS_MOTOR_LONGA===1)setTimeout(()=>longa().catch(e=>window.gsReport&&window.gsReport({tipo:'motor-erro',msg:String(e&&e.stack||e)})),4000);else if(window.GS_MOTOR_AUTO===1)setTimeout(()=>teste().catch(e=>window.gsReport&&window.gsReport({tipo:'motor-erro',msg:String(e&&e.stack||e)})),4000)}).catch(e=>window.gsReport&&window.gsReport({tipo:'motor-erro',msg:String(e)}));
}
