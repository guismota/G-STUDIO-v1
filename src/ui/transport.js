import { LATE } from '../app/late.js';
import { $, ED, FX, ICON, K, NV, STYLES, VZ, act, bpm, editMode, engine, makeKnob, playing, refreshPads, screen, tr, updPlugLcd, wakeOff, wakeOn } from '../app/all.js';
function setPlayUI(){$('#playIco').innerHTML=playing?ICON.stop:ICON.play;$('#play').classList.toggle('on',playing)}
// tocando ou parado: botão, tela acesa e prévia do editor (o motor avisa por transport.state)
engine.on('transport.state',e=>{LATE.playing=e.playing;if(!e.playing){LATE.cur=-1;LATE.curBar=0}setPlayUI();if(e.playing)wakeOn();else{wakeOff();if(ED.ci>=0){ED.prev=false;$('#cePrev').classList.remove('on')}}});
function setBpm(v){LATE.bpm=Math.max(70,Math.min(180,Math.round(v)));$('#bpmv').textContent=bpm;engine.send({type:'transport.bpm',bpm,novo:screen==='novo'});if(FX.ech.el)updPlugLcd('ech');if(FX.dly.el)updPlugLcd('dly');if(screen==='novo')NV.bpm=bpm}
function setStyle(k){
  LATE.style=k;engine.send({type:'genre.set',genre:k});setBpm(STYLES[k].bpm);
  document.body.classList.toggle('th-art',!!STYLES[k].artist);document.body.classList.toggle('th-afro',STYLES[k].theme==='afro');document.body.classList.toggle('th-vice',STYLES[k].theme==='vice');document.body.classList.toggle('th-cumbia',STYLES[k].theme==='cumbia');VZ.sg=null;
  K.sc=STYLES[k].snd.sc!=null?STYLES[k].snd.sc:.5;engine.send({type:'master.pump',value:K.sc});if(kPump)kPump.set(K.sc);
  document.querySelectorAll('#styleSeg button').forEach(b=>b.classList.toggle('on',b.dataset.k===k));
  refreshPads();LATE.lastKey='';
}

$('#editIco').innerHTML=ICON.edit;
$('#editTog').onclick=()=>{
  LATE.editMode=!editMode;$('#editTog').classList.toggle('on',editMode);
  document.body.classList.toggle('editing',editMode);
};
$('#play').addEventListener('click',()=>act('transport.toggle'));
$('#bm').onclick=()=>setBpm(bpm-1);
$('#bp').onclick=()=>setBpm(bpm+1);
(()=>{ // arrastar o BPM no display
  const el=$('#lcdBpm');let drag=false,sy=0,sb=0;
  el.addEventListener('pointerdown',e=>{e.preventDefault();drag=true;sy=e.clientY;sb=bpm;try{el.setPointerCapture(e.pointerId)}catch(_){}});
  el.addEventListener('pointermove',e=>{if(drag)setBpm(sb+(sy-e.clientY)/5)});
  const end=()=>{drag=false};el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);
})();
var kPump=makeKnob($('#kPump'),{v:K.sc,label:'Pump',onChange:v=>{K.sc=v;engine.send({type:'master.pump',value:v})}});
var kFiltK=makeKnob($('#kFilt'),{v:K.fv,label:tr('sess.filter'),onChange:v=>{K.fv=v;engine.send({type:'master.filter',value:v})}});
var kMstK=makeKnob($('#kMst'),{v:K.mv,label:'Master',onChange:v=>{K.mv=v;engine.send({type:'master.volume',value:v})}});

export { kFiltK, kMstK, kPump, setBpm, setPlayUI, setStyle };
