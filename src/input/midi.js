// ---------- MIDI ----------
// No app nativo (JUCE), o lado nativo ouve todos os aparelhos MIDI e manda cada mensagem para a página (evento
// gsMidi, veja native/Source/Main.cpp). Aqui elas viram as mesmas ações dos toques e dos atalhos (input/actions.js):
//   nota num teclado MIDI          -> act('note.on'/'note.off') no piano roll (toca e grava, com a força da nota)
//   Start/Continue/Stop do aparelho -> act('transport.toggle') na sessão (também os comandos MMC de play e stop)
//   pads, botões e knobs            -> o que a pessoa ligou no MIDI Learn (pads, cenas, Parar tudo, Play, Gravar,
//                                     volume de uma linha, knobs Pump, Filtro e Master)
// As ligações ficam em gstudio_midi ({v:1, map:[{s:'note:1:36', tg:{t:'scene', i:2}}...]}) e entram no backup.
// No navegador não há MIDI por enquanto (o Safari não tem Web MIDI); a lógica funciona igual e é testada por lá.
import { $, IS_NATIVE, LN, RL, act, cols, playing, scenes, tr, xToast } from '../app/all.js';
const MKEY='gstudio_midi';
const MIDI={devices:[],on:IS_NATIVE,learn:false,target:null,map:loadMap()};
function loadMap(){try{const j=JSON.parse(localStorage.getItem(MKEY)||'null');return j&&Array.isArray(j.map)?j.map.filter(x=>x&&x.s&&x.tg):[]}catch(e){return []}}
function saveMap(){try{localStorage.setItem(MKEY,JSON.stringify({v:1,map:MIDI.map}))}catch(e){}document.dispatchEvent(new Event('gs:midi'))}
// a "assinatura" de uma mensagem: tipo, canal e número (a nota ou o controle)
const sig=m=>m.k==='cc'?'cc:'+(m.ch||1)+':'+m.c:'note:'+(m.ch||1)+':'+m.n;
const sameTg=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const NOTE_N=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const msgLabel=m=>m.k==='cc'?tr('midi.cc',{n:m.c}):tr('midi.note',{n:NOTE_N[m.n%12]+(Math.floor(m.n/12)-1)});
function tgLabel(tg){
  if(tg.t==='scene')return tr('scene.n',{n:tg.i+1});
  if(tg.t==='stopall')return tr('scene.stop');
  if(tg.t==='play')return 'Play';
  if(tg.t==='rec')return tr('x.rec');
  if(tg.t==='master')return tg.k==='sc'?'Pump':tg.k==='fv'?tr('sess.filter'):'Master';
  const c=cols.find(x=>x.key===tg.lane),ln=c?LN(c):tg.lane;
  if(tg.t==='vol')return tr('midi.vol',{lane:ln});
  return ln+' · '+(tg.slot<4?String(tg.slot+1):tr('sess.my',{n:tg.slot-3}));
}
// executar uma ligação: botões e pads agem quando a nota chega (ou o controle passa da metade); knobs seguem o valor
const lastCC={};
function run(tg,m,s){
  if(tg.t==='vol'||tg.t==='master'){
    const v=m.k==='cc'?m.v/127:(m.v||127)/127;
    if(tg.t==='vol')act('lane.volume',tg.lane,v);else act('master.knob',tg.k,v);return;
  }
  if(m.k==='cc'){const was=lastCC[s]||0;lastCC[s]=m.v;if(!(m.v>=64&&was<64))return}
  if(tg.t==='scene'){if(scenes[tg.i])act('scene.launch',tg.i);return} // cena vazia não abre o editor pelo aparelho
  if(tg.t==='stopall'){act('clip.stopAll');return}
  if(tg.t==='play'){act('transport.toggle');return}
  if(tg.t==='rec'){act('rec.toggle');return}
  if(tg.t==='pad'){const ci=cols.findIndex(c=>c.key===tg.lane);if(ci>=0)act('clip.pad',ci,tg.slot)}
}
function bind(m){
  if(!MIDI.target)return;
  const tg=Object.assign({},MIDI.target),s=sig(m);delete tg.el; // guarda só a descrição do controle, não o botão da tela
  MIDI.map=MIDI.map.filter(x=>x.s!==s&&!sameTg(x.tg,tg));MIDI.map.push({s,tg});saveMap();
  xToast(tr('midi.learn.bound',{target:tgLabel(tg),msg:msgLabel(m)}));
  if(MIDI.target.el)MIDI.target.el.classList.remove('mlearn-sel');MIDI.target=null;midiBar();
}
function midiIn(m){
  if(!m||!m.k)return;
  if(MIDI.learn&&MIDI.target&&(m.k==='on'||m.k==='cc')){bind(m);return}
  if(m.k==='on'||m.k==='off'){
    const id='midi'+m.n;
    if(m.k==='off'){if(RL.keys[id])act('note.off',id);return}
    if(RL.open){act('note.on',m.n,id,(m.v||100)/100);return} // força 100 = 1, como o Musical Typing
  }
  const hit=(m.k==='on'||m.k==='cc')&&MIDI.map.find(x=>x.s===sig(m));
  if(hit){if(document.body.classList.contains('in-session'))run(hit.tg,m,hit.s);return}
  if(!document.body.classList.contains('in-session'))return; // na tela inicial, play e stop do aparelho não fazem nada
  if((m.k==='start'||m.k==='cont')&&!playing){act('transport.toggle');return}
  if(m.k==='stop'&&playing)act('transport.toggle');
}
// ---------- MIDI Learn: toque num controle do app e depois mexa no botão do aparelho ----------
function targetOf(el){
  if(!el||!el.closest)return null;
  if(el.closest('#midiLearn'))return null;
  const sc=el.closest('#scenes .sc');
  if(sc){if(sc.id==='stopall')return {t:'stopall'};const i=[...document.querySelectorAll('#scenes .sc:not(#stopall)')].indexOf(sc);return i>=0?{t:'scene',i}:null}
  if(el.closest('#play'))return {t:'play'};
  if(el.closest('#recBtn'))return {t:'rec'};
  if(el.closest('#kPump'))return {t:'master',k:'sc'};
  if(el.closest('#kFilt'))return {t:'master',k:'fv'};
  if(el.closest('#kMst'))return {t:'master',k:'mv'};
  const row=el.closest('#session .lane');if(!row||!row.dataset.lane)return null;
  if(el.closest('[data-kv]'))return {t:'vol',lane:row.dataset.lane};
  const pad=el.closest('.clip');if(pad&&pad.dataset.slot!=null)return {t:'pad',lane:row.dataset.lane,slot:+pad.dataset.slot};
  return null;
}
function learnPointer(e){
  if(!MIDI.learn)return;
  const tg=targetOf(e.target);if(!tg)return;
  e.preventDefault();e.stopPropagation();
  if(e.type!=='pointerdown')return; // o clique que vem depois do toque também não chega ao botão
  if(MIDI.target&&MIDI.target.el)MIDI.target.el.classList.remove('mlearn-sel');
  const el=e.target.closest('.sc,#play,#recBtn,#kPump,#kFilt,#kMst,[data-kv],.clip');if(el)el.classList.add('mlearn-sel');
  MIDI.target=Object.assign(tg,{el});midiBar();
}
['pointerdown','click'].forEach(t=>document.addEventListener(t,learnPointer,true));
// a faixa no alto da tela, durante o MIDI Learn
function midiBar(){
  let b=$('#midiLearn');
  if(!MIDI.learn){if(b)b.remove();return}
  if(!b){b=document.createElement('div');b.id='midiLearn';b.innerHTML='<span></span><button class="hw pri"></button>';
    b.querySelector('button').textContent=tr('midi.learn.done');b.querySelector('button').onclick=()=>midiLearn(false);document.body.appendChild(b)}
  const tg=MIDI.target&&Object.assign({},MIDI.target,{el:undefined});
  b.querySelector('span').textContent=tg?tr('midi.learn.pick',{target:tgLabel(tg)}):tr('midi.learn.bar');
}
function midiLearn(on){
  MIDI.learn=!!on;if(!on&&MIDI.target&&MIDI.target.el)MIDI.target.el.classList.remove('mlearn-sel');MIDI.target=null;
  document.body.classList.toggle('midi-learn',MIDI.learn);midiBar();
}
function midiClear(){MIDI.map=[];saveMap()}
if(IS_NATIVE){
  const b=window.__JUCE__.backend;
  b.addEventListener('gsMidi',midiIn);
  b.addEventListener('gsMidiDevices',e=>{MIDI.devices=(e&&Array.isArray(e.devices))?e.devices:[];document.dispatchEvent(new Event('gs:midi'))});
  b.emitEvent('gsMidiHello',{}); // pede a lista de aparelhos ligados
}
export { MIDI, midiClear, midiIn, midiLearn };
