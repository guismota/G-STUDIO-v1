// ---------- Entrada de controles: as ações do usuário ----------
// Toques nos pads e nas cenas, botões principais, atalhos de teclado, o Musical Typing do piano roll e o MIDI do app
// nativo (veja input/midi.js) chamam estas ações; elas geram os comandos do protocolo (engine.send) ou abrem telas. Assim, um
// controlador MIDI vai disparar exatamente o mesmo que um toque na tela.
import { $, K, RL, RX, bpm, closeRmx, cols, delSel, doRedo, doUndo, editLane, editMode, engine, flash, getPat, kFiltK, kMstK, kPump, launchScene, openCfg, openKb, openProjList, openProjSave, openRmx, openSceneEditor, padTap, playing, rlNoteOff, rlNoteOn, scenes, setBpm, setView, toggleMixer, tr, updSoloUI } from '../app/all.js';
const ACT={
  // transporte e clipes
  'transport.toggle':()=>{ // botão tocar/parar e barra de espaço
  engine.send({type:'audio.unlock'});
  if(playing){engine.send({type:'transport.stop',keep:true});return}
  if(!cols.length){flash(tr('sess.needInst'),true);return}
  if(cols.some(c=>c.active>=0&&getPat(c,c.active))){engine.send({type:'transport.play'});return} // volta com os loops que estavam tocando
  if(scenes[0]){launchScene(0);return}
  engine.send({type:'clips.set',lanes:{[cols[0].key]:0}});engine.send({type:'transport.play'});
  },
  'clip.pad':(ci,pi)=>padTap(ci,pi), // toque num pad: no modo editar (ou pad vazio) abre o editor; senão solta o loop
  'clip.stopAll':()=>engine.send({type:'clip.stopAll'}),
  // tecla 0: o mesmo comando do botão Parar (o botão reage ao toque, pointerdown, e não a click(); por isso a tecla não fazia nada)
  'clip.stopAllKey':()=>engine.send({type:'clip.stopAll'}),
  'scene.pad':i=>{if(editMode||!scenes[i])openSceneEditor(i);else launchScene(i)}, // toque no botão da cena
  'scene.launch':i=>launchScene(i),
  'bpm.nudge':d=>setBpm(bpm+d),
  // linhas: mute e solo da linha escolhida (os mesmos botões da tela)
  'lane.solo':li=>{const c=cols[li];if(c&&c.padEls&&c.padEls[0]){const sb=c.padEls[0].parentElement.querySelector('.solo');if(sb)sb.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));return true}},
  'lane.mute':li=>{const c=cols[li];if(c&&c.padEls&&c.padEls[0]){const mb=c.padEls[0].parentElement.querySelector('.mute');if(mb)mb.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));return true}},
  // notas ao vivo no piano roll (teclado da tela, Musical Typing e teclado MIDI no app nativo)
  'roll.delNote':()=>delSel(), // Delete ou Backspace no piano roll: apaga a nota marcada
  'note.on':(m,id,v)=>{if(!RL.keys[id]){engine.send({type:'audio.unlock'});rlNoteOn(m,id,v)}},
  'note.off':id=>rlNoteOff(id),
  // volume de uma linha e knobs do master, pelo MIDI (os mesmos comandos dos knobs da tela; o knob acompanha)
  // mudo e solo de uma linha (botões M e S da sessão e do mixer, 1.7.10.2)
  'lane.mute':key=>{const c=cols.find(x=>x.key===key);if(!c)return;c.muted=!c.muted;engine.send({type:'mixer.mute',lane:key,on:c.muted});
    const row=document.querySelector('#session .lane[data-lane="'+key+'"]');if(row){row.classList.toggle('muted',c.muted);const b=row.querySelector('.mute');if(b)b.classList.toggle('on',c.muted)}},
  'lane.solo':key=>{const c=cols.find(x=>x.key===key);if(!c)return;c.solo=!c.solo;engine.send({type:'mixer.solo',lane:key,on:c.solo});updSoloUI()},
  'mixer.toggle':()=>toggleMixer(),
  'view.set':v=>setView(v),
  'lane.edit':ci=>editLane(ci), // layout Edição: abre o editor da linha no painel (1.7.11.7) // layout da sessão: classic, perf ou edit (1.7.11.5)
  'lane.volume':(key,v)=>{const c=cols.find(x=>x.key===key);if(!c)return;c.vol=v;engine.send({type:'mixer.volume',lane:key,value:v});if(c.kvKnob)c.kvKnob.set(v)},
  'master.knob':(k,v)=>{
    if(k==='sc'){K.sc=v;engine.send({type:'master.pump',value:v});kPump.set(v)}
    else if(k==='fv'){K.fv=v;engine.send({type:'master.filter',value:v});kFiltK.set(v)}
    else if(k==='mv'){K.mv=v;engine.send({type:'master.volume',value:v});kMstK.set(v)}
  },
  // botões e telas
  'rec.toggle':()=>$('#recBtn').click(),
  'edit.toggle':()=>$('#editTog').click(),
  'remix.toggle':()=>RX.open?closeRmx():openRmx(),
  'home':()=>$('#homeBtn').click(),
  'home.hero':()=>{const g=$('#hero .hgo');if(g)g.click()},
  'home.preview':()=>{const p=$('#hero .hprev');if(p)p.click()},
  'home.channel':n=>{const t=document.querySelector('.htile[data-ch="CH0'+n+'"]');if(t){t.click();return true}},
  'home.new':()=>$('#hxNew').click(),
  'home.explore':()=>$('#expOpen').click(),
  'app.settings':()=>openCfg(),
  'app.shortcuts':()=>openKb(),
  'projects.open':()=>openProjList(),
  'project.save':()=>openProjSave(),
  'undo':()=>doUndo(),
  'redo':()=>doRedo(),
};
function act(name,...args){const f=ACT[name];if(!f)throw new Error('G-STUDIO: ação desconhecida '+name);return f(...args)}
export { act };
