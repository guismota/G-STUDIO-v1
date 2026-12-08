import { $, APPV, DEV, IS_NATIVE, LIBM, PROJ, STYLES, ab2b64, askSave, b642ab, bkClose, bkSheet, curProj, drawProjectThumb, engine, flash, fmtDate, fmtMB, idbGet, idbPut, isDirty, markClean, nativeSave, playing, projectIcon, restore, saveLib, saveProjList, snapshot, style, tr, two } from '../app/all.js';
// ---------- Arquivo .gstudio (1.7.10): salvar o projeto num arquivo e abrir de novo, em qualquer aparelho ----------
// Um arquivo só (texto JSON por dentro), que abre no G-STUDIO e pode ser mandado para outra pessoa (AirDrop, WhatsApp,
// e-mail). Leva:
//   project  o projeto no mesmo formato de Projetos (snapshot de src/state/projects.js)
//   lib      os sons do usuário (importados ou gravados) que o projeto usa, com os dados da biblioteca
//   files    o áudio desses sons (base64), com a mesma chave do banco IndexedDB "gstudio" (loja files)
//   thumb    a prévia da sessão (PNG), desenhada por src/ui/project-thumb.js
// Abrir: os sons que faltam entram na biblioteca (os que já existem ficam como estão) e o projeto abre como se viesse
// de Projetos. Nada dos dados salvos muda de formato: é só um jeito novo de levar um projeto.
const PF={busy:false};
const fileStamp=()=>{const d=new Date();return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate())+' '+two(d.getHours())+'h'+two(d.getMinutes())};
const safeName=s=>String(s).replace(/[\\/:*?"<>|]+/g,' ').replace(/\s+/g,' ').trim().slice(0,60)||'G-STUDIO';
async function buildProjectFile(){
  const snap=snapshot(),cp=curProj(),name=cp?cp.name:(STYLES[style]?STYLES[style].name:'G-STUDIO');
  const ids=[...new Set(((snap.novo&&snap.novo.lanes)||[]).map(l=>l&&l.smp).filter(Boolean))];
  const lib=LIBM.items.filter(it=>ids.includes(it.id)).map(it=>JSON.parse(JSON.stringify(it))),files={};
  for(const it of lib){const ab=await idbGet(it.id);if(ab instanceof ArrayBuffer||ArrayBuffer.isView(ab))files[it.id]=await ab2b64(ab instanceof ArrayBuffer?ab:ab.buffer)}
  const thumb=drawProjectThumb(name),icon=projectIcon(thumb);
  const json=JSON.stringify({app:'G-STUDIO',kind:'project',v:1,appVersion:APPV,date:new Date().toISOString(),name,genre:snap.style,bpm:snap.bpm,
    thumb:thumb.toDataURL('image/png'),project:snap,lib,files});
  const file=new File([json],safeName(cp?cp.name:name+' '+fileStamp())+'.gstudio',{type:'application/octet-stream'});
  return {file,name,icon:icon.toDataURL('image/png').split(',')[1]||''};
}
function dlFile(f){const u=URL.createObjectURL(f),a=document.createElement('a');a.href=u;a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
// Salvar no computador (Mac/PC) ou Salvar em arquivo (iPad): no app nativo, a janela "Salvar" do sistema (e o ícone do
// arquivo vira a prévia); no iPad, o menu de compartilhar; no computador pelo navegador, a pasta de downloads
async function saveProjectFile(){
  if(PF.busy)return;PF.busy=true;
  try{
    const {file,name,icon}=await buildProjectFile();PF.busy=false;
    if(IS_NATIVE){const ok=await nativeSave(file,file.name,{icon});if(ok){markClean();flash(tr('file.saved',{name:file.name}),false)}return}
    const canSh=DEV.kind!=='desktop'&&!!(navigator.canShare&&navigator.canShare({files:[file]}));
    bkSheet(tr('file.ready'),fmtMB(file.size),'<div class="bkmsg"><b></b><span>'+tr(canSh?'file.share':'file.downloads')+'</span></div>',
      [{l:tr('ui.close'),f:bkClose},{l:tr('proj.saveBtn'),pri:true,f:async()=>{
        if(canSh){try{await navigator.share({files:[file],title:file.name});markClean();bkClose();flash(tr('file.saved',{name:file.name}),false)}catch(e){if(e&&e.name==='AbortError')return;dlFile(file);bkClose()}}
        else{dlFile(file);markClean();bkClose();flash(tr('file.saved',{name:file.name}),false)}}}]);
    const b=$('#bkBody b');if(b)b.textContent=name;
  }catch(e){PF.busy=false;flash(tr('file.fail'),true)}
}
// Abrir arquivo: escolhe o arquivo (sem filtro de tipo: no iPad, um filtro por extensão nova deixa o arquivo cinza)
function pickProjectFile(){
  let i=$('#pfFile');
  if(!i){i=document.createElement('input');i.type='file';i.id='pfFile';i.hidden=true;i.onchange=()=>{const f=i.files&&i.files[0];if(f)readProjectFile(f)};document.body.appendChild(i)}
  i.value='';i.click();
}
async function readProjectFile(f){
  let d=null;try{d=JSON.parse(await f.text())}catch(e){}
  if(!d||d.app!=='G-STUDIO'||d.kind!=='project'||!d.project||typeof d.project!=='object'){
    bkSheet(tr('file.openTitle'),'','<div class="bkmsg"><b>'+tr('file.notFile.h')+'</b><span>'+tr('file.notFile.d')+'</span></div>',[{l:tr('bk.pickOther'),f:pickProjectFile},{l:tr('ui.close'),pri:true,f:bkClose}]);return false}
  if(+d.v>1){bkSheet(tr('file.openTitle'),'','<div class="bkmsg"><b>'+tr('file.newer')+'</b></div>',[{l:tr('ui.close'),pri:true,f:bkClose}]);return false}
  const gname=STYLES[d.genre]?STYLES[d.genre].name:'',n=Array.isArray(d.lib)?d.lib.length:0;
  const box=document.createElement('div');box.className='pfopen';
  box.innerHTML='<img alt=""><div class="bkmsg"><b></b><span class="pfmeta"></span><span class="pfsnd"></span><span>'+tr('file.openWarn')+'</span></div>';
  const img=box.querySelector('img');if(typeof d.thumb==='string'&&d.thumb.startsWith('data:image/png;base64,'))img.src=d.thumb;else img.remove();
  box.querySelector('b').textContent=d.name||f.name.replace(/\.gstudio$/i,'');
  box.querySelector('.pfmeta').textContent=[gname,d.bpm?d.bpm+' BPM':'',d.date?fmtDate(Date.parse(d.date)):''].filter(Boolean).join(' · ');
  const ps=box.querySelector('.pfsnd');if(n)ps.textContent=tr(n===1?'file.sounds1':'file.soundsN',{n});else ps.remove();
  bkSheet(tr('file.openTitle'),'',box,[{l:tr('ui.cancel'),f:bkClose},{l:tr('proj.open'),pri:true,id:'pfOpen',f:()=>openProjectData(d,f.name)}]);
  return true;
}
async function openProjectData(d,fname){
  try{
    // sons do usuário que o projeto usa: entram na biblioteca se ainda não existirem neste aparelho
    for(const it of (Array.isArray(d.lib)?d.lib:[])){
      if(!it||typeof it.id!=='string'||LIBM.items.some(x=>x.id===it.id))continue;
      const b=d.files&&d.files[it.id];if(typeof b!=='string')continue;
      if(!(await idbGet(it.id)))await idbPut(it.id,await b642ab(b));
      LIBM.items.push(it);
    }
    saveLib();
    if(playing)engine.send({type:'transport.stop'});
    PROJ.cur=null;saveProjList();
    restore(d.project);
    bkClose();
    flash(tr('proj.opened',{name:d.name||fname}),false);
  }catch(e){bkClose();flash(tr('file.fail'),true)}
}
// fechar o app de Mac: tell(nome) responde ao lado nativo (gsQuit fecha, gsQuitWait pede para esperar, gsQuitCancel desiste)
function quitAsk(tell){if(!isDirty()){tell('gsQuit');return}tell('gsQuitWait');askSave(()=>tell('gsQuit'),true,()=>tell('gsQuitCancel'))}
// no app nativo: arquivo aberto com dois cliques no Finder (o lado nativo manda gsOpenFile; a página avisa que está pronta)
if(IS_NATIVE){
  const b=window.__JUCE__.backend;
  b.addEventListener('gsOpenFile',e=>{if(!e||typeof e.data!=='string')return;b642ab(e.data).then(ab=>readProjectFile(new File([ab],e.name||'projeto.gstudio')))});
  // fechar o app de Mac (botão vermelho ou Cmd+Q): o lado nativo pergunta; com mudanças não salvas, a página pede para esperar e mostra a pergunta (F4)
  b.addEventListener('gsQuitAsk',()=>quitAsk(n=>b.emitEvent(n,{})));
  b.emitEvent('gsFileHello',{});
}
export { pickProjectFile, quitAsk, saveProjectFile };
