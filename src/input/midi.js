// ---------- MIDI ----------
// No app nativo (JUCE), o lado nativo ouve todos os aparelhos MIDI e manda cada mensagem para a página (evento
// gsMidi, veja native/Source/Main.cpp). Aqui elas viram as mesmas ações dos toques e dos atalhos (input/actions.js):
//   nota num teclado MIDI          -> act('note.on'/'note.off') no piano roll (toca e grava, com a força da nota)
//   Start/Continue/Stop do aparelho -> act('transport.toggle') na sessão (também os comandos MMC de play e stop)
// Ainda não: grade de pads e knobs (CC). Eles chegam aqui (k: 'cc', e notas fora do piano roll), mas ainda não fazem nada.
// No navegador não há MIDI por enquanto (o Safari não tem Web MIDI).
import { IS_NATIVE, RL, act, playing } from '../app/all.js';
const MIDI={devices:[],on:IS_NATIVE};
function midiIn(m){
  if(!m||!m.k)return;
  const id='midi'+m.n;
  if(m.k==='on'){if(RL.open)act('note.on',m.n,id,(m.v||100)/100);return} // força 100 = 1, como o Musical Typing
  if(m.k==='off'){if(RL.keys[id])act('note.off',id);return}
  if(!document.body.classList.contains('in-session'))return; // na tela inicial, play e stop do aparelho não fazem nada
  if((m.k==='start'||m.k==='cont')&&!playing){act('transport.toggle');return}
  if(m.k==='stop'&&playing)act('transport.toggle');
}
if(IS_NATIVE){
  const b=window.__JUCE__.backend;
  b.addEventListener('gsMidi',midiIn);
  b.addEventListener('gsMidiDevices',e=>{MIDI.devices=(e&&Array.isArray(e.devices))?e.devices:[];document.dispatchEvent(new Event('gs:midi'))});
  b.emitEvent('gsMidiHello',{}); // pede a lista de aparelhos ligados
}
export { MIDI };
