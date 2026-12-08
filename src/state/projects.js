import { LATE } from '../app/late.js';
import { $, ALL, DEV, FREE, FX, FXKEYS, K, LANG, NOVO, NOVO_STY, NV, OS, SC, STYLES, TYPES, abrirExtras, bkClose, bkSheet, bpm, buildHome, engine, enterGenre, flash, freeN, fxSyncAll, kFiltK, kMstK, kPump, makeLane, nomesExtras, novoFill, novoSer, pickProjectFile, playing, refreshFx, saveAsGenre, saveFree, saveFx, saveNovo, saveOs, saveProjectFile, saveScenes, saveUser, screen, setBpm, setScreen, showXMenu, snapExtras, style, syncLanes, tr, ugenList, updOsUI, userPats } from '../app/all.js';
// ---------- Projetos: guardar e abrir ideias com nome ----------
const PROJ={list:[],cur:null};
(()=>{try{const a=JSON.parse(localStorage.getItem('gstudio_projects'));if(Array.isArray(a))PROJ.list=a.filter(x=>x&&x.id&&x.data)}catch(e){}
  try{const c=localStorage.getItem('gstudio_cur');if(c&&PROJ.list.some(x=>x.id===c))PROJ.cur=c}catch(e){}})();
function saveProjList(){try{localStorage.setItem('gstudio_projects',JSON.stringify(PROJ.list));localStorage.setItem('gstudio_cur',PROJ.cur||'');return true}catch(e){return false}}
const curProj=()=>PROJ.cur?PROJ.list.find(x=>x.id===PROJ.cur)||null:null;
const two=n=>String(n).padStart(2,'0');
// data e hora curtas: em português dd/mm hh:mm (como sempre); em inglês, mês abreviado (Nov 25, 2:05 PM)
const fmtDate=ms=>{const d=new Date(ms);if(LANG==='en')return d.toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});return two(d.getDate())+'/'+two(d.getMonth()+1)+' '+two(d.getHours())+':'+two(d.getMinutes())};
function snapshot(){
  const fx={};FXKEYS.forEach(k=>{const F=FX[k];fx[k]={on:F.on,style:F.style,p:F.p,links:F.links,master:F.master,mode:F.mode}});
  return JSON.parse(JSON.stringify({v:1,style,bpm,user:userPats,scenes:{main:SC.main,free:SC.free,novo:SC.novo},novo:{nv:NV,lanes:NOVO.map(novoSer)},
    free:{n:freeN,lanes:FREE.map(l=>({key:l.key,type:l.type,name:l.name}))},
    mix:ALL().map(l=>({key:l.key,vol:l.vol,muted:l.muted})),fx,K:{sc:K.sc,fv:K.fv,mv:K.mv},os:{vol:OS.vol,q:OS.q},
    ...(LATE.motorNativo?{motor:'cpp'}:{}), // salvo com os sons do motor em C++ (app de Mac, C4d); o site não grava e ignora
    ...snapExtras()})); // partes que só um app tem (S3, src/state/project-extras.js): app e extras, só quando houver
}
function restore(d){
  if(playing)engine.send({type:'transport.stop'});
  Object.keys(userPats).forEach(k=>delete userPats[k]);Object.assign(userPats,d.user||{});saveUser();LATE.userVer++;
  const ok8=a=>Array.isArray(a)&&a.length===8?a:Array(8).fill(null);
  SC.main=ok8(d.scenes&&d.scenes.main);SC.free=ok8(d.scenes&&d.scenes.free);SC.novo=ok8(d.scenes&&d.scenes.novo);saveScenes();
  if(d.novo){novoFill({nv:d.novo.nv,lanes:d.novo.lanes,scenes:SC.novo},'draft');NOVO_STY.name=tr('home.new');saveNovo()}
  FREE.length=0;syncLanes();LATE.freeN=d.free?d.free.n|0:0;((d.free&&d.free.lanes)||[]).forEach(l=>{if(l&&TYPES[l.type])FREE.push(makeLane(l.type,l.key,l.name))});saveFree();
  ALL().forEach(l=>{const T=TYPES[l.type];l.vol=T.vol;l.muted=false});
  (d.mix||[]).forEach(m=>{const l=ALL().find(x=>x.key===m.key);if(l){l.vol=Math.max(0,Math.min(1.5,+m.vol||0));l.muted=!!m.muted}});syncLanes();
  FXKEYS.forEach(k=>{const v=d.fx&&d.fx[k],F=FX[k];if(!v)return;F.on=!!v.on;F.style=[0,1,2].includes(v.style)?v.style:0;Object.assign(F.p,v.p||{});
    F.links=Array.isArray(v.links)?v.links.slice():[];F.master=!!v.master;F.mode=v.mode==='xpad'?'xpad':'knob'});saveFx();
  if(d.os){OS.vol=+d.os.vol||.8;OS.q=!!d.os.q;saveOs()}
  enterGenre(STYLES[d.style]?d.style:'house');
  setBpm(d.bpm||STYLES[style].bpm);
  if(d.K){K.sc=+d.K.sc||0;K.fv=d.K.fv!=null?+d.K.fv:1;K.mv=d.K.mv!=null?+d.K.mv:.8;kPump.set(K.sc);kFiltK.set(K.fv);kMstK.set(K.mv);engine.send({type:'master.pump',value:K.sc});engine.send({type:'master.filter',value:K.fv});engine.send({type:'master.volume',value:K.mv})}
  fxSyncAll('project');
  setScreen(screen);refreshFx();updOsUI();
  const falta=abrirExtras(d),sons=!!(LATE.motorNativo&&!d.motor); // app nativo: projeto salvo antes dos sons novos (opção A do dono)
  if(sons||falta.length)setTimeout(()=>avisoProjeto(sons,falta),400);
  markClean();
}
// avisos ao abrir: sons novos (uma vez a cada abertura, até o projeto ser salvo de novo e ganhar motor:'cpp') e partes
// que só outro app tem (até o projeto ser aberto no app que as tem); os dois numa janela só, se vierem juntos
function avisoProjeto(sons,falta){
  const p=[];if(falta.length)p.push(tr('proj.extrasInfo',{lista:nomesExtras(falta)}));if(sons)p.push(tr('proj.newSoundsInfo'));
  bkSheet(tr(falta.length?'proj.extras':'proj.newSounds'),'',p.map(s=>'<div class="bkmsg"><span>'+s+'</span></div>').join(''),[{l:tr('ui.close'),pri:true,f:bkClose}]);
}
function storeProject(asNew){
  const name=($('#psName').value||'').trim().slice(0,40)||STYLES[style].name;
  let pr=asNew?null:curProj();
  if(!pr){pr={id:'p'+Date.now().toString(36)};PROJ.list.unshift(pr)}
  Object.assign(pr,{name,style,bpm,updated:Date.now(),data:snapshot()});
  PROJ.list.sort((a,b)=>b.updated-a.updated);PROJ.cur=pr.id;
  closeModal('projSave');updProjN();
  {const ok=saveProjList();flash(ok?tr('proj.saved',{name}):tr('proj.noSpace'),!ok);if(ok){markClean();if(afterSave){const f=afterSave;afterSave=null;setTimeout(f,350)}}}
}
function openProjSave(){
  afterSave=null;
  const c=curProj();
  $('#psName').value=c?c.name:STYLES[style].name+' '+fmtDate(Date.now());
  $('#psInfo').textContent=c?tr('proj.editing',{name:c.name}):tr('proj.new');
  $('#psNew').style.display=c?'':'none';$('#psSave').textContent=tr(c?'proj.overwrite':'proj.saveBtn');
  $('#projSave').classList.add('open');setTimeout(()=>{try{$('#psName').select()}catch(e){}},60);
}
function closeModal(id){$('#'+id).classList.remove('open')}
function updProjN(){const n=PROJ.list.length;$('#projN').textContent=n?String(n):''}
function renderProjList(){
  const box=$('#plItems');box.innerHTML='';$('#plCount').textContent=PROJ.list.length?tr(PROJ.list.length>1?'proj.countN':'proj.count1',{n:PROJ.list.length}):'';
  if(!PROJ.list.length){box.innerHTML='<div class="pempty"><b>'+tr('proj.empty.h')+'</b><span>'+tr('proj.empty.d')+'</span></div>';return}
  PROJ.list.forEach(pr=>{
    const r=document.createElement('div');r.className='prow'+(pr.id===PROJ.cur?' cur':'');
    r.innerHTML='<div class="pinfo"><b></b><small></small></div><div class="pacts"><button class="hw pri" data-a="open">'+tr('proj.open')+'</button><button class="hw" data-a="ren">'+tr('x.rename')+'</button><button class="hw danger" data-a="del">'+tr('x.delete')+'</button></div>';
    r.querySelector('b').textContent=pr.name;
    r.querySelector('small').textContent=(STYLES[pr.style]?STYLES[pr.style].name:'')+' · '+pr.bpm+' BPM · '+fmtDate(pr.updated)+(pr.id===PROJ.cur?' · '+tr('proj.isOpen'):'');
    r.querySelector('[data-a=open]').onclick=()=>openProj(pr);
    r.querySelector('[data-a=ren]').onclick=()=>{
      const inf=r.querySelector('.pinfo');inf.innerHTML='<input class="pinput small" maxlength="40">';const i=inf.querySelector('input');i.value=pr.name;i.focus();i.select();
      const done=()=>{const v=i.value.trim().slice(0,40);if(v){pr.name=v;saveProjList();homeProjSync()}renderProjList()};
      i.onkeydown=e=>{if(e.key==='Enter')done();if(e.key==='Escape')renderProjList()};i.onblur=done;
    };
    const del=r.querySelector('[data-a=del]');let armed=null;
    del.onclick=()=>{
      if(!armed){del.textContent=tr('proj.sure');del.classList.add('armed');armed=setTimeout(()=>{armed=null;del.textContent=tr('x.delete');del.classList.remove('armed')},2600);return}
      clearTimeout(armed);PROJ.list=PROJ.list.filter(x=>x.id!==pr.id);if(PROJ.cur===pr.id)PROJ.cur=null;saveProjList();updProjN();renderProjList();homeProjSync();
    };
    box.appendChild(r);
  });
}
// abrir um projeto salvo (pela lista de Projetos ou pelo card na tela inicial)
function openProj(pr){closeModal('projList');closeModal('projSave');PROJ.cur=pr.id;saveProjList();restore(pr.data);flash(tr('proj.opened',{name:pr.name}),false)}
// a fileira "Seus projetos" da tela inicial acompanha a lista quando ela muda com a tela inicial à vista
function homeProjSync(){if(!document.body.classList.contains('in-session'))buildHome()}
// mudanças não salvas (F4, pedido do dono): o retrato da sessão no último ponto salvo ou aberto (ou ao entrar num gênero);
// se o de agora for diferente, algo mudou. O Criar novo fica de fora: a página dele se guarda sozinha e o "+" já pergunta.
let BASE=null,afterSave=null; // afterSave: o que fazer depois de salvar pela pergunta (voltar para a tela inicial ou fechar o app)
function markClean(){try{BASE=JSON.stringify(snapshot())}catch(e){BASE=null}}
function isDirty(){if(BASE===null||style==='novo'||document.body.classList.contains('novo'))return false;try{return JSON.stringify(snapshot())!==BASE}catch(e){return false}}
// pergunta antes de sair (quit: ao fechar o app de Mac; cancel: o que fazer se desistir)
function askSave(go,quit,cancel){
  if(!isDirty()){go();return}
  bkSheet(tr('proj.unsaved.title'),'','<div class="bkmsg"><span>'+tr(quit?'proj.unsaved.quit':'proj.unsaved.home')+'</span></div>',
    [{l:tr('ui.cancel'),f:()=>{bkClose();cancel&&cancel()}},
     {l:tr(quit?'proj.unsaved.quitNo':'proj.unsaved.homeNo'),dz:true,f:()=>{bkClose();go()}},
     {l:tr('proj.unsaved.save'),pri:true,f:()=>{bkClose();openProjSave();afterSave=go}}]);
}
function openProjList(){renderProjList();$('#projList').classList.add('open')}
// Salvar (1.7.10): "Salvar no computador" (no iPad, "Salvar em arquivo"): o arquivo .gstudio, src/state/project-file.js;
// "Salvar na tela inicial": no Criar novo vira um gênero com card na tela inicial; nos gêneros, vai para Projetos
$('#saveBtn').onclick=e=>{const nv=document.body.classList.contains('novo'),ug=nv&&ugenList().some(x=>x.id===NV.ctx);
  showXMenu(e.currentTarget,[{l:tr(DEV.kind==='desktop'?'file.saveComputer':'file.saveFile'),f:saveProjectFile},{l:tr(ug?'novo.saveNewGenre':'file.saveHome'),f:nv?saveAsGenre:openProjSave}])};
$('#plOpenFile').onclick=()=>{closeModal('projList');pickProjectFile()};
$('#psSave').onclick=()=>storeProject(false);$('#psNew').onclick=()=>storeProject(true);
$('#psCancel').onclick=()=>{afterSave=null;closeModal('projSave')};$('#psList').onclick=()=>{closeModal('projSave');openProjList()};
$('#psName').onkeydown=e=>{if(e.key==='Enter')storeProject(false)};
$('#projOpen').onclick=openProjList;$('#plClose').onclick=()=>closeModal('projList');
updProjN();

export { PROJ, askSave, closeModal, curProj, fmtDate, isDirty, markClean, openProj, openProjList, openProjSave, restore, saveProjList, snapshot, two };
