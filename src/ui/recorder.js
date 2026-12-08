// ---------- Gravação: botão REC e janela para salvar (a captura do som fica no motor: engine/recorder.js) ----------
import { $, ALL, ARQ_NATIVO, CFG, DRUM_NOTE, IS_NATIVE, STYLES, closeModal, cols, curProj, engine, flash, fmtDate, midiFile, nativeSave, style, tr, two, xToast } from '../app/all.js';
const RECU={on:false,cnt:0,t0:0,uiT:null,done:null}; // espelho do que o motor avisa
const recWav=()=>RECU.done&&RECU.done.wav?engine.file(RECU.done.wav.id):null;
const recM4a=()=>RECU.done&&RECU.done.m4a?engine.file(RECU.done.m4a.id):null;
const recNotas=()=>RECU.done&&RECU.done.notes?engine.file(RECU.done.notes.id):null;
// MIDI da gravação (1.7.11.2): o motor entrega as notas (JSON) e aqui vira o .mid, uma faixa por linha, na ordem da sessão
async function recMidi(){
  const b=recNotas();if(!b)return null;let j;try{j=JSON.parse(await b.text())}catch(e){return null}
  const by=new Map();(j.ev||[]).forEach(x=>{if(!by.has(x[0]))by.set(x[0],[]);by.get(x[0]).push(x.slice(1))});
  const lanes=ALL(),ix=k=>{const i=lanes.findIndex(l=>l.key===k);return i<0?1e4:i};
  const tracks=[...by.keys()].sort((a,b)=>ix(a)-ix(b)).map(k=>{const l=lanes.find(x=>x.key===k);
    return {name:l?l.name:k,drum:l?l.kind==='drum':(k in DRUM_NOTE||k==='tom'),ev:by.get(k)}});
  return tracks.length?new Blob([midiFile(+j.bpm||124,tracks)],{type:'audio/midi'}):null;
}
engine.on('rec.state',e=>{const was=RECU.on;RECU.on=e.on;RECU.cnt=e.count;RECU.t0=e.t0;updRecUI();
  if(e.on&&!was){clearInterval(RECU.uiT);RECU.uiT=setInterval(updRecUI,250)}else if(!e.on)clearInterval(RECU.uiT)});
engine.on('rec.done',e=>{RECU.done=e;openRecDone()});
engine.on('rec.stems',e=>{if(RECU.done&&RECU.done.stems){RECU.done.stems={count:e.count,ready:!!e.ok,size:e.size};updStems()}});
// avisos do motor: balão da biblioteca (kind toast) ou o aviso normal do app
engine.on('notice',e=>{const m=tr('notice.'+e.code);if(e.kind==='toast')xToast(m);else flash(m,false)});
const fmtT=s=>Math.floor(s/60)+':'+two(Math.floor(s%60));
function updRecUI(){
  const b=$('#recBtn');b.classList.toggle('rec',RECU.on&&!RECU.cnt);b.classList.toggle('cnt',!!RECU.cnt);
  b.querySelector('.rtime').textContent=RECU.cnt?String(RECU.cnt):RECU.on?fmtT(Math.max(0,performance.now()-RECU.t0)/1000):'Rec';
}
const recPref=()=>CFG.rec==='wav'?(recWav()||recM4a()):(recM4a()||recWav());
const recExt=()=>(RECU.done&&RECU.done.mime||'').includes('webm')?'webm':'m4a';
const recFile=(blob,ext)=>new File([blob],(($('#rdName').value||'G-STUDIO').trim().replace(/[\\/:*?"<>|]+/g,'-')||'G-STUDIO')+'.'+ext,{type:blob.type});
function dl(blob,ext){const f=recFile(blob,ext);if(IS_NATIVE){nativeSave(f,f.name,{arquivo:ARQ_NATIVO.get(blob)});return} // no app nativo, a janela "Salvar" do sistema
  const u=URL.createObjectURL(f),a=document.createElement('a');a.href=u;a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
function updStems(){const st=RECU.done&&RECU.done.stems,b=$('#rdStems');b.style.display=st?'':'none';if(!st)return;
  b.disabled=!st.ready;b.textContent=st.ready?tr('rec.dlStems',{n:st.count}):tr('rec.stemsWait')}
function openRecDone(){
  const REC={wav:recWav(),m4a:recM4a()};
  if(!REC.wav&&!REC.m4a){flash(tr('rec.nothing'),false);return}
  const secs=RECU.done.seconds,mb=x=>(x.size/1048576).toFixed(1)+' MB';
  $('#rdName').value='G-STUDIO '+(curProj()?curProj().name:STYLES[style].name)+' '+fmtDate(Date.now()).replace(/[/:]/g,'-');
  $('#rdInfo').textContent=fmtT(secs)+(REC.wav?' · WAV '+mb(REC.wav):'')+(REC.m4a?' · '+recExt().toUpperCase()+' '+mb(REC.m4a):'');
  $('#rdM4a').style.display=REC.m4a?'':'none';$('#rdM4a').textContent=tr('rec.dl',{ext:recExt().toUpperCase()});
  $('#rdWav').style.display=REC.wav?'':'none';
  $('#rdMid').style.display=RECU.done.notes?'':'none';
  updStems();
  const sh=recPref(),canSh=!IS_NATIVE&&!!(navigator.canShare&&sh&&navigator.canShare({files:[recFile(sh,sh===REC.m4a?recExt():'wav')]}));
  $('#rdShare').style.display=canSh?'':'none';
  $('#recDone').classList.add('open');
}
// faixas separadas (1.7.11.2): o motor em C++ grava cada linha da tela com o nome dela, na ordem da tela
function stemNames(){const o={'#fx':tr('rec.stemFx'),'#os':'One Shots','#ordem':cols.map(c=>c.key)};ALL().forEach(l=>{o[l.key]=l.name});return o}
$('#recBtn').onclick=()=>engine.send(RECU.cnt?{type:'rec.cancel'}:RECU.on?{type:'rec.stop'}:{type:'rec.start',names:stemNames()});
$('#rdWav').onclick=()=>{if(recWav())dl(recWav(),'wav')};
$('#rdStems').onclick=()=>{const st=RECU.done&&RECU.done.stems;if(!st||!st.ready)return;const f=recFile(new Blob([],{type:'application/zip'}),'zip');nativeSave(f,f.name.replace(/\.zip$/,' '+tr('rec.stemsName')+'.zip'),{arquivo:'faixas'})};
$('#rdMid').onclick=async()=>{const m=await recMidi();if(m)dl(m,'mid');else flash(tr('rec.noMidi'),false)};
$('#rdM4a').onclick=()=>{if(recM4a())dl(recM4a(),recExt())};
$('#rdShare').onclick=async()=>{const b=recPref(),f=recFile(b,b===recM4a()?recExt():'wav');try{await navigator.share({files:[f],title:f.name})}catch(e){}};
$('#rdClose').onclick=()=>closeModal('recDone');
$('#rdDiscard').onclick=()=>{engine.send({type:'rec.discard'});RECU.done=null;closeModal('recDone');flash(tr('rec.discarded'),false)};

export { RECU };
