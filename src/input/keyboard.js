import { $, CFG, DEV, FX, FXKEYS, LANG, MIDI, OS, RL, RX, TOUR, XS, act, bkClose, bkSheet, closeDoc, closeExplore, closeFx, closeMixer, closeOnb, closeOs, closeRmx, closeXMenu, cols, editMode, midiLearn, qClose, tr } from '../app/all.js';
// ---------- Aparelho, instalação e atalhos de teclado ----------
const MODK=DEV.apple?'⌘':'Ctrl',SHK=DEV.apple?'⇧':'Shift';
let BIP=null; // pedido de instalação do Chrome/Edge/Android
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();BIP=e;onbAdapt()});
window.addEventListener('appinstalled',()=>{BIP=null});
async function installNow(){if(!BIP)return false;const e=BIP;BIP=null;try{e.prompt();await e.userChoice}catch(_){}return true}
const ICO_SH='<svg viewBox="0 0 20 20" class="obi"><path d="M10 2v11M6 6l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 9H3v9h14V9h-2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
function installSteps(){
  const o=DEV.os,b=DEV.br;
  if(o==='ipados'||o==='ios')return {t:tr(b==='Safari'?'onb.ios.tSafari':'onb.ios.t'),s:[tr(o==='ipados'?'onb.ios.s1pad':'onb.ios.s1phone',{icon:ICO_SH}),tr('onb.ios.s2'),tr('onb.ios.s3')]};
  if(o==='android')return {t:tr('onb.and.t'),s:[tr('onb.and.s1'),tr('onb.and.s2')]};
  if(b==='Firefox')return {t:tr('onb.ff.t'),s:[tr('onb.ff.s1'),tr(o==='mac'?'onb.ff.s2mac':'onb.ff.s2')]};
  if(o==='mac'&&b==='Safari')return {t:tr('onb.mac.t'),s:[tr('onb.mac.s1'),tr('onb.mac.s2')]};
  return {t:tr('onb.pc.t',{browser:b}),s:[tr('onb.pc.s1',{menu:b==='Edge'?'…':'⋮'}),tr('onb.pc.s2')]};
}
function onbAdapt(){
  const st=installSteps(),ol=document.querySelector('#onb .obos');if(!ol)return;
  $('#obTitle').textContent=st.t;ol.innerHTML=st.s.map((x,i)=>'<li><b>'+(i+1)+'</b><span>'+x+'</span></li>').join('');
  if(BIP)ol.insertAdjacentHTML('beforeend','<li class="obinst"><button class="oblite obinstb">'+tr('onb.installNow')+'</button></li>'),ol.querySelector('.obinstb').onclick=async()=>{await installNow();onbAdapt()};
  $('#obNote').textContent=tr('onb.device',{device:DEV.label,browser:DEV.br});
  if(window.gsCompatUI)gsCompatUI();
}
onbAdapt();
// dicas de atalho nos botões
function kbTitles(){
  // sem atalhos (celular ou atalhos desligados): só as dicas fixas do index.html, no idioma do app
  if(DEV.kind==='phone'||!CFG.keys){if(LANG!=='pt')[['#expOpen','home.exploreAria'],['#cfgOpen','cfg.title'],['#hxNew','home.new']].forEach(([s,k])=>{const e=$(s);if(e&&e.title)e.title=tr(k)});return}
  const v={mod:MODK,shift:SHK};
  const T={'#play':'kb.t.play','#recBtn':'kb.t.rec','#editTog':'kb.t.edit','#osBtn':'kb.t.os','#homeBtn':'kb.t.home','#saveBtn':'kb.t.save','#undoBtn':'kb.t.undo','#redoBtn':'kb.t.redo','#rmxBtn':'kb.t.rmx','#sizeBtn':'sess.sizeTitle','#cfgOpen':'kb.t.cfg','#projOpen':'kb.t.proj','#expOpen':'kb.t.exp','#hxNew':'kb.t.new','#bp':'kb.t.bp','#bm':'kb.t.bm'};
  Object.entries(T).forEach(([s,k])=>{const e=$(s);if(e)e.title=tr(k,v)});
}
kbTitles();
const KB={li:0,pi:0,show:false};
function kbMark(){
  document.querySelectorAll('.clip.kfocus').forEach(e=>e.classList.remove('kfocus'));
  if(!KB.show||!cols.length)return;KB.li=Math.max(0,Math.min(cols.length-1,KB.li));KB.pi=Math.max(0,Math.min(7,KB.pi));
  const el=cols[KB.li].padEls&&cols[KB.li].padEls[KB.pi];if(el){el.classList.add('kfocus');el.scrollIntoView({block:'nearest',inline:'nearest'})}
}
document.addEventListener('pointerdown',()=>{if(KB.show){KB.show=false;kbMark()}},true);
// textos no dicionário (src/i18n/keyboard.js); as teclas que são letras e símbolos ficam como estão
const KB_LIST=()=>{const SP=tr('kb.k.space');return [
 [tr('kb.g.general'),[['?',tr('kb.d.help')],[MODK+' ,',tr('cfg.title')],[MODK+' O',tr('home.projects')],['Esc',tr('kb.d.esc')]]],
 [tr('kb.g.home'),[['Enter',tr('kb.d.hero')],[SP,tr('kb.d.preview')],['1 – 9',tr('kb.d.channel')],['N',tr('home.new')],['E',tr('home.explore')]]],
 [tr('kb.g.roll'),[[tr('kb.k.white'),tr('kb.d.white')],['W E T Y U O P',tr('kb.d.black')],['Z  X',tr('kb.d.oct')],['C  V',tr('kb.d.vel')],[SP,tr('kb.d.play')],['R',tr('x.rec')]]],
 [tr('kb.g.session'),[[SP,tr('kb.d.play')],['1 – 8',tr('kb.d.scene')],['0',tr('kb.d.stopAll')],['↑ ↓ ← →',tr('kb.d.pick')],['Enter',tr('kb.d.launch')],['M',tr('kb.d.mute')],['S',tr('kb.d.solo')],['+  −',tr('kb.d.bpm')],['R',tr('x.rec')],['E',tr('sess.edit')],[MODK+' S',tr('proj.save')],[MODK+' Z',tr('sess.undo')],[SHK+' '+MODK+' Z',tr('sess.redo')],['X','Remix FX'],['H',tr('sess.home')]]]]};
function openKb(){
  const box=document.createElement('div');box.className='kbl';
  KB_LIST().forEach(([g,L])=>{const s=document.createElement('section');s.innerHTML='<h3></h3>';s.querySelector('h3').textContent=g;
    L.forEach(([k,d])=>{const r=document.createElement('div');r.className='kbr';r.innerHTML='<span></span><kbd></kbd>';r.querySelector('span').textContent=d;r.querySelector('kbd').textContent=k;s.appendChild(r)});box.appendChild(s)});
  bkSheet(tr('kb.title'),DEV.label,box,[{l:tr('ui.close'),pri:true,f:bkClose}]);$('#bkModal').classList.add('kbm');
}
const typing=e=>{const t=e.target;return !!t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))&&t.offsetParent!==null&&t.type!=='range'&&t.type!=='checkbox'};
function kbEsc(){
  if(MIDI.learn){midiLearn(false);return true} // sai do MIDI Learn
  if(typeof TOUR!=='undefined'&&TOUR.on){const s=$('#tour .tskip');if(s)s.click();return true}
  const dlg=[...document.querySelectorAll('.xdlg.open')].pop();if(dlg){const n=dlg.querySelector('.no,#ugNo,#nvKeyOk');if(n)n.click();else dlg.classList.remove('open');return true}
  if($('#xMenu').classList.contains('open')){closeXMenu();return true}
  if(qClose())return true; // janelinha do Q
  if(closeMixer())return true; // mixer (1.7.10.2)
  const mods=[...document.querySelectorAll('.modal.open')];
  if(mods.length){const m=mods[mods.length-1];if(m.id==='bkModal'){bkClose();return true}
    const map={clipEd:'#ceCancel',sceneEd:'#mcancel',picker:'#pkDone',projSave:'#psCancel',projList:'#plClose',recDone:'#rdClose',cfgModal:'#cfgClose'};const b=map[m.id]&&$(map[m.id]);if(b)b.click();else m.classList.remove('open');return true}
  if(RL.open){$('#rlClose').click();return true}
  if(typeof RX!=='undefined'&&RX.open){closeRmx();return true}
  if(XS.open){closeExplore();return true}
  const fx=FXKEYS.filter(k=>FX[k].win.open);if(fx.length){fx.forEach(closeFx);return true}
  if(OS.win.open){closeOs();return true}
  if($('#docv').classList.contains('show')){closeDoc();return true}
  if($('#terms').classList.contains('show'))return true;
  if($('#onb').classList.contains('show')){closeOnb();return true}
  if(editMode&&document.body.classList.contains('in-session')){act('edit.toggle');return true} // sai do modo Editar da sessão (1.7.9.8)
  return false;
}
// Tab abre e fecha o mixer; para andar pelos botões com o teclado, Shift+Tab começa e Tab continua (até o próximo toque ou clique)
let tabNav=false;
document.addEventListener('pointerdown',()=>{tabNav=false},true);
// atalhos de teclado: cada tecla chama uma ação (input/actions.js)
document.addEventListener('keydown',e=>{
  if(!CFG.keys)return;
  if(typing(e)){if(e.key==='Escape'&&kbEsc()){e.preventDefault();e.target.blur()}return}
  const mod=DEV.apple?e.metaKey:e.ctrlKey,k=e.key,inS=document.body.classList.contains('in-session');
  const blocked=!!document.querySelector('.modal.open,.xdlg.open')||RL.open||XS.open||(typeof TOUR!=='undefined'&&TOUR.on)||$('#onb').classList.contains('show')||$('#terms').classList.contains('show')||$('#docv').classList.contains('show');
  if(k==='Escape'){if(kbEsc()){e.preventDefault();const ae=document.activeElement;if(ae&&ae!==document.body&&ae.blur)ae.blur()}return}
  if(k==='Tab'&&e.shiftKey)tabNav=true;
  if(k==='Tab'&&!tabNav&&inS&&!blocked&&!e.altKey&&!e.metaKey&&!e.ctrlKey){e.preventDefault();act('mixer.toggle');return} // mixer (1.7.10.2)
  if(mod&&!e.altKey){
    if(k===','){e.preventDefault();if(!blocked)act('app.settings');return}
    if(k==='o'||k==='O'){e.preventDefault();if(!blocked)act('projects.open');return}
    if((k==='s'||k==='S')&&inS){e.preventDefault();if(!blocked)act('project.save');return}
    if((k==='z'||k==='Z')&&inS&&!blocked){e.preventDefault();if(e.shiftKey)act('redo');else act('undo');return}
    if((k==='y'||k==='Y')&&inS&&!blocked&&!DEV.apple){e.preventDefault();act('redo');return}
    return;
  }
  if(e.ctrlKey||e.metaKey||e.altKey||blocked)return;
  if(k==='?'){e.preventDefault();act('app.shortcuts');return}
  if(!inS){ // tela inicial
    if(k==='Enter'&&(e.target===document.body||e.target.id==='hero')){e.preventDefault();act('home.hero');return}
    if(k===' '&&(e.target===document.body||e.target.id==='hero')){e.preventDefault();act('home.preview');return}
    if(/^[1-9]$/.test(k)){if(document.querySelector('.htile[data-ch="CH0'+k+'"]')){e.preventDefault();act('home.channel',k)}return}
    if(k==='n'||k==='N'){e.preventDefault();act('home.new');return}
    if(k==='e'||k==='E'){e.preventDefault();act('home.explore');return}
    return;
  }
  // sessão
  if(k===' '){e.preventDefault();if(!e.repeat)act('transport.toggle');return}
  if(/^[1-8]$/.test(k)){e.preventDefault();if(!e.repeat)act('scene.launch',+k-1);return}
  if(k==='0'){e.preventDefault();act('clip.stopAllKey');return}
  if(k==='ArrowUp'||k==='ArrowDown'||k==='ArrowLeft'||k==='ArrowRight'){e.preventDefault();
    if(KB.show){if(k==='ArrowUp')KB.li--;if(k==='ArrowDown')KB.li++;if(k==='ArrowLeft')KB.pi--;if(k==='ArrowRight')KB.pi++}
    KB.show=true;kbMark();return}
  if(k==='Enter'){if(KB.show&&cols[KB.li]){e.preventDefault();act('clip.pad',KB.li,KB.pi)}return}
  if(k==='s'||k==='S'){const c=cols[KB.li];if(c&&c.padEls&&c.padEls[0]){e.preventDefault();act('lane.solo',KB.li)}return}
  if(k==='m'||k==='M'){const c=cols[KB.li];if(c&&c.padEls&&c.padEls[0]){e.preventDefault();act('lane.mute',KB.li)}return}
  if(k==='+'||k==='='){e.preventDefault();act('bpm.nudge',1);return}
  if(k==='-'||k==='_'||k==='−'){e.preventDefault();act('bpm.nudge',-1);return}
  if(k==='r'||k==='R'){e.preventDefault();if(!e.repeat)act('rec.toggle');return}
  if(k==='e'||k==='E'){e.preventDefault();act('edit.toggle');return}
  if(k==='x'||k==='X'){e.preventDefault();act('remix.toggle');return}
  if(k==='h'||k==='H'){e.preventDefault();act('home');return}
});

export { BIP, installNow, kbTitles, openKb, typing };
