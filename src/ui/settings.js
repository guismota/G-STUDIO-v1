import { $, APPV, BIP, CFG, DEV, I18N_READY, LANG, LANG_NAMES, MAIN, MIDI, act, bkClose, bkExport, bkPick, bkSheet, closeModal, engine, fmtDate, fmtDay, fmtMB, hasFeature, idbDo, idbEntries, installNow, isStandalone, kbTitles, langChoice, layoutRows, midiClear, midiLearn, openDoc, openKb, playing, plural, saveCfg, setLangChoice, showOnb, startTour, termsAt, tr } from '../app/all.js';
// ---------- Configurações ----------
const WAKE={s:null};
async function wakeOn(){if(!CFG.wake||!playing||WAKE.s||!navigator.wakeLock)return;try{const s=await navigator.wakeLock.request('screen');if(!playing||!CFG.wake){s.release().catch(()=>{});return}WAKE.s=s;s.addEventListener('release',()=>{if(WAKE.s===s)WAKE.s=null})}catch(e){}}
function wakeOff(){if(WAKE.s){const s=WAKE.s;WAKE.s=null;s.release().catch(()=>{})}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')wakeOn()});
function applyCfg(){
  const b=document.body;b.classList.toggle('eco',!!CFG.eco);b.classList.toggle('sz-s',CFG.size==='s');b.classList.toggle('sz-l',CFG.size==='l');b.classList.toggle('noflash',!!CFG.noflash);b.classList.toggle('noanim',!CFG.anim);b.classList.toggle('noshake',!!CFG.noshake);
  engine.send({type:'settings.set',cfg:engineCfg()});if(typeof layoutRows==='function')layoutRows();
  if(CFG.wake)wakeOn();else wakeOff();
}
const CFG_SPEC=[
 {sec:tr('cfg.play'),rows:[
  {k:'launch',t:tr('cfg.launch'),d:tr('cfg.launch.d'),seg:[['beat',tr('cfg.launch.beat')],['bar',tr('cfg.launch.bar')],['2bar',tr('cfg.launch.2bar')]]},
  {k:'swing',t:tr('cfg.swing'),d:tr('cfg.swing.d'),tg:1},
  {k:'wake',t:tr('cfg.wake'),d:tr('cfg.wake.d'),tg:1}]},
 {sec:tr('cfg.sound'),rows:[
  {k:'pvol',t:tr('cfg.pvol'),d:tr('cfg.pvol.d'),rng:1},
  {k:'autoKey',t:tr('cfg.autoKey'),d:tr('cfg.autoKey.d'),tg:1},
  {k:'rec',t:tr('cfg.rec'),d:tr('cfg.rec.d'),seg:[['m4a','M4A'],['wav','WAV']]},
  {k:'limit',t:tr('cfg.limit'),d:tr('cfg.limit.d'),tg:1}]},
 {sec:tr('cfg.visual'),rows:[
  {k:'anim',t:tr('cfg.anim'),d:tr('cfg.anim.d'),tg:1},
  {k:'size',t:tr('cfg.size'),d:tr('cfg.size.d'),seg:[['s',tr('cfg.size.s')],['n',tr('cfg.size.n')],['l',tr('cfg.size.l')]]},
  {k:'eco',t:tr('cfg.eco'),d:tr('cfg.eco.d'),tg:1}]},
 {sec:tr('cfg.a11y'),rows:[
  {k:'noflash',t:tr('cfg.noflash'),d:tr('cfg.noflash.d'),tg:1},
  {k:'noshake',t:tr('cfg.noshake'),d:tr('cfg.noshake.d'),tg:1},
  {k:'mono',t:tr('cfg.mono'),d:tr('cfg.mono.d'),tg:1}]}
];
function cfgRow(t,d){const r=document.createElement('div');r.className='cfgrow';r.innerHTML='<div class="ct"><b></b><small></small></div><div class="cc"></div>';r.querySelector('b').textContent=t;const s=r.querySelector('small');if(d)s.textContent=d;else s.remove();return r}
// ajustes que o motor usa (quantização, swing, limitador, mono, volume das prévias, modo econômico, som de entrada)
const engineCfg=()=>({launch:CFG.launch,swing:CFG.swing,limit:CFG.limit,mono:CFG.mono,pvol:CFG.pvol,eco:CFG.eco,sting:CFG.sting});
engine.send({type:'settings.set',cfg:engineCfg()});
function cfgSet(k,v){CFG[k]=v;saveCfg();applyCfg()}
function armBtn(b,label,fn){let t=null;b.onclick=()=>{if(!t){b.classList.add('armed');b.textContent=label;t=setTimeout(()=>{t=null;b.classList.remove('armed');b.textContent=b.dataset.l},3000);return}clearTimeout(t);t=null;fn()};b.dataset.l=b.textContent}
// Idioma: Automático (segue o aparelho), Português ou English. A troca vale quando o app reabre.
function langSection(){
  const sec=document.createElement('section');sec.className='cfgsec';sec.id='cfgLang';sec.innerHTML='<h3></h3>';sec.querySelector('h3').textContent=tr('lang.sec');
  const r=cfgRow(tr('lang.row'),tr('lang.desc')),g=document.createElement('div');r.classList.add('wide');g.className='seg';
  const cur=langChoice()||'auto';
  [['auto',tr('lang.auto')],['pt',LANG_NAMES.pt],['en',LANG_NAMES.en]].forEach(([v,l])=>{const b=document.createElement('button');b.textContent=l;b.classList.toggle('on',cur===v);
    b.onclick=()=>{const to=setLangChoice(v);g.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));
      if(to!==LANG)bkSheet(tr('lang.sheet'),'','<div class="bkmsg"><span>'+tr('lang.msg',{lang:LANG_NAMES[to]})+'</span></div>',[{l:tr('lang.later'),f:bkClose},{l:tr('lang.now'),f:()=>location.reload()}])};
    g.appendChild(b)});
  r.querySelector('.cc').appendChild(g);sec.appendChild(r);return sec;
}
// aparelhos MIDI conectados (só no app nativo; a lista chega do lado nativo e se atualiza quando um aparelho entra ou sai)
const midiText=()=>(MIDI.devices.length?tr('midi.list',{list:MIDI.devices.join(', ')}):tr('midi.none'))+' '+tr('midi.help');
const midiMapsText=()=>MIDI.map.length?tr(MIDI.map.length===1?'midi.maps.1':'midi.maps.n',{n:MIDI.map.length}):tr('midi.maps.0');
function midiSection(){
  const sec=document.createElement('section');sec.className='cfgsec';sec.id='cfgMidi';sec.innerHTML='<h3></h3>';sec.querySelector('h3').textContent=tr('midi.sec');
  sec.appendChild(cfgRow(tr('midi.row'),midiText()));
  // iPad (app): parear teclado MIDI por Bluetooth na janela do sistema (C5c)
  if(hasFeature('midiBluetooth')){const rb=cfgRow(tr('midi.bt.row'),tr('midi.bt.d'));rb.querySelector('.cc').innerHTML='<button class="hw" id="cfgMidiBt"></button>';
    const bb=rb.querySelector('button');bb.textContent=tr('midi.bt.go');bb.onclick=()=>window.__JUCE__.backend.emitEvent('gsMidiBluetooth',{});sec.appendChild(rb)}
  // MIDI Learn: fecha Configurações, entra no último gênero (se estiver na tela inicial) e liga o modo de ligar controles
  const rl=cfgRow(tr('midi.learn.row'),tr('midi.learn.d'));rl.querySelector('.cc').innerHTML='<button class="hw" id="cfgMidiLearn"></button>';
  const lb=rl.querySelector('button');lb.textContent=tr('midi.learn.go');
  lb.onclick=()=>{$('#cfgClose').click();if(document.body.classList.contains('in-session'))midiLearn(true);else{act('home.hero');setTimeout(()=>midiLearn(true),1200)}};
  sec.appendChild(rl);
  // controles ligados: quantos e apagar (pede confirmação no próprio botão)
  const rm=cfgRow(tr('midi.maps.row'),midiMapsText());rm.id='cfgMidiMaps';rm.querySelector('.cc').innerHTML='<button class="hw" id="cfgMidiClear"></button>';
  const cb=rm.querySelector('button');cb.textContent=tr('x.delete');cb.disabled=!MIDI.map.length;let armed=null;
  cb.onclick=()=>{if(!armed){cb.textContent=tr('proj.sure');armed=setTimeout(()=>{armed=null;cb.textContent=tr('x.delete')},2600);return}
    clearTimeout(armed);armed=null;cb.textContent=tr('x.delete');midiClear()};
  sec.appendChild(rm);return sec;
}
document.addEventListener('gs:midi',()=>{const d=document.querySelector('#cfgMidi small');if(d)d.textContent=midiText();
  const m=document.querySelector('#cfgMidiMaps small');if(m)m.textContent=midiMapsText();const cb=$('#cfgMidiClear');if(cb)cb.disabled=!MIDI.map.length});
function renderCfg(){
  const box=$('#cfgBody');box.innerHTML='';
  if(I18N_READY)box.appendChild(langSection());
  CFG_SPEC.forEach(S=>{
    const sec=document.createElement('section');sec.className='cfgsec';sec.innerHTML='<h3></h3>';sec.querySelector('h3').textContent=S.sec;
    S.rows.forEach(R=>{
      const r=cfgRow(R.t,R.d),cc=r.querySelector('.cc');
      if(R.tg){const b=document.createElement('button');b.className='tg';b.setAttribute('role','switch');b.setAttribute('aria-label',R.t);
        const up=()=>b.setAttribute('aria-checked',CFG[R.k]?'true':'false');up();b.onclick=()=>{cfgSet(R.k,!CFG[R.k]);up()};cc.appendChild(b)}
      else if(R.seg){r.classList.add('wide');const g=document.createElement('div');g.className='seg';
        R.seg.forEach(([v,l])=>{const b=document.createElement('button');b.textContent=l;b.classList.toggle('on',CFG[R.k]===v);b.onclick=()=>{cfgSet(R.k,v);g.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b))};g.appendChild(b)});cc.appendChild(g)}
      else if(R.rng){r.classList.add('wide');const i=document.createElement('input');i.type='range';i.min=0;i.max=100;i.step=5;i.value=Math.round(CFG.pvol*100);i.setAttribute('aria-label',R.t);
        const o=document.createElement('span');o.className='rv';const up=()=>{o.textContent=i.value+'%'};up();i.oninput=()=>{CFG.pvol=i.value/100;up();engine.send({type:'preview.volume',value:CFG.pvol})};i.onchange=()=>saveCfg();cc.appendChild(i);cc.appendChild(o)}
      sec.appendChild(r);
    });
    box.appendChild(sec);
  });
  if(DEV.kind!=='phone'){
    const sk=document.createElement('section');sk.className='cfgsec';sk.innerHTML='<h3></h3>';sk.querySelector('h3').textContent=tr('cfg.kb');
    const rk=cfgRow(tr('cfg.keys'),DEV.kind==='tablet'?tr('cfg.keys.tablet',{device:DEV.label}):tr('cfg.keys.desktop'));
    const tg=document.createElement('button');tg.className='tg';tg.setAttribute('role','switch');tg.setAttribute('aria-label',tr('cfg.keys'));const up=()=>tg.setAttribute('aria-checked',CFG.keys?'true':'false');up();tg.onclick=()=>{cfgSet('keys',!CFG.keys);up();kbTitles()};rk.querySelector('.cc').appendChild(tg);sk.appendChild(rk);
    const rl=cfgRow(tr('cfg.allKeys'),tr('cfg.allKeys.d'));rl.querySelector('.cc').innerHTML='<button class="hw" id="cfgKb"></button>';rl.querySelector('#cfgKb').textContent=tr('cfg.view');sk.appendChild(rl);rl.querySelector('#cfgKb').onclick=openKb;
    box.appendChild(sk);
  }
  if(MIDI.on)box.appendChild(midiSection()); // app nativo: aparelhos MIDI conectados
  // Dados
  const sd=document.createElement('section');sd.className='cfgsec';sd.innerHTML='<h3></h3>';sd.querySelector('h3').textContent=tr('cfg.data');
  const rb=cfgRow(tr('cfg.backup'),'');rb.querySelector('.ct').insertAdjacentHTML('beforeend','<small id="cfgBk"></small>');
  rb.querySelector('.cc').innerHTML='<button class="hw" id="cfgBkE"></button><button class="hw" id="cfgBkR"></button>';rb.querySelector('#cfgBkE').textContent=tr('cfg.export');rb.querySelector('#cfgBkR').textContent=tr('cfg.restore');sd.appendChild(rb);
  const rs=cfgRow(tr('cfg.space'),tr('cfg.calc'));rs.querySelector('small').id='cfgSpace';sd.appendChild(rs);
  const rr=cfgRow(tr('cfg.reset'),tr('cfg.reset.d'));
  rr.querySelector('.cc').innerHTML='<button class="hw" id="cfgReset"></button>';rr.querySelector('#cfgReset').textContent=tr('cfg.reset.btn');sd.appendChild(rr);
  const ra=cfgRow(tr('cfg.wipe'),tr('cfg.wipe.d'));ra.classList.add('dzr');
  ra.querySelector('.cc').innerHTML='<button class="hw danger" id="cfgWipe"></button>';ra.querySelector('#cfgWipe').textContent=tr('cfg.wipe');sd.appendChild(ra);
  box.appendChild(sd);
  // Ajuda e Sobre
  const sa=document.createElement('section');sa.className='cfgsec';sa.innerHTML='<h3></h3>';sa.querySelector('h3').textContent=tr('cfg.help');
  const rt=cfgRow(tr('cfg.tour'),tr('cfg.tour.d'));rt.querySelector('.cc').innerHTML='<button class="hw" id="cfgTour"></button>';rt.querySelector('#cfgTour').textContent=tr('cfg.view');sa.appendChild(rt);
  if(!isStandalone()){const dk=DEV.kind==='desktop',ri=cfgRow(dk?tr('cfg.inst.pc'):tr('cfg.inst.dev',{device:DEV.label}),dk?tr('cfg.inst.pc.d'):tr('cfg.inst.dev.d'));
    ri.querySelector('.cc').innerHTML='<button class="hw" id="cfgInst"></button>';ri.querySelector('#cfgInst').textContent=BIP?tr('cfg.inst.btn'):tr('cfg.inst.how');sa.appendChild(ri);
    ri.querySelector('#cfgInst').onclick=async()=>{if(BIP){await installNow();renderCfg();return}closeModal('cfgModal');showOnb(true)}}
  const rd=cfgRow(tr('cfg.device'),tr('cfg.device.d',{device:DEV.label,browser:DEV.br}));sa.appendChild(rd);
  {const at=termsAt(),r1=cfgRow(tr('cfg.terms'),tr('cfg.terms.d')+(at?tr('cfg.terms.at',{date:fmtDay(at)}):''));r1.querySelector('.cc').innerHTML='<button class="hw"></button>';r1.querySelector('.cc button').textContent=tr('cfg.read');r1.querySelector('.cc button').onclick=()=>openDoc('terms');sa.appendChild(r1);
   const r2=cfgRow(tr('cfg.privacy'),tr('cfg.privacy.d'));r2.querySelector('.cc').innerHTML='<button class="hw"></button>';r2.querySelector('.cc button').textContent=tr('cfg.read');r2.querySelector('.cc button').onclick=()=>openDoc('privacy');sa.appendChild(r2)}
  sa.insertAdjacentHTML('beforeend',`<details class="cfgrow det"><summary><div class="ct"><b>${tr('cfg.priv')}</b><small>${tr('cfg.priv.d')}</small></div><span class="chev"></span></summary><div class="dtx">
<p>${tr('cfg.priv.p1')}</p>
<p>${tr('cfg.priv.p2')}</p>
<p>${tr('cfg.priv.p3')}</p></div></details>`);
  sa.insertAdjacentHTML('beforeend',`<details class="cfgrow det"><summary><div class="ct"><b>${tr('cfg.cred')}</b><small>${tr('cfg.cred.d')}</small></div><span class="chev"></span></summary><div class="dtx">
<p>${tr('cfg.cred.p1')}</p>
<ul><li>${tr('cfg.cred.l1')}</li><li>${tr('cfg.cred.l2')}</li><li>${tr('cfg.cred.l3')}</li><li>${tr('cfg.cred.l4')}</li><li>${tr('cfg.cred.l5')}</li></ul>
<p>${tr('cfg.cred.fonts')}</p><p class="cver">G-STUDIO v${APPV}</p></div></details>`);
  box.appendChild(sa);
  $('#cfgBkE').onclick=bkExport;$('#cfgBkR').onclick=bkPick;
  $('#cfgReset').onclick=()=>bkSheet(tr('cfg.reset.title'),'',
    '<div class="bkmsg warn"><b>'+tr('cfg.warn')+'</b><span>'+tr('cfg.reset.msg')+'</span><span>'+tr('cfg.reset.ask')+'</span></div>',
    [{l:tr('ui.cancel'),f:bkClose},{l:tr('cfg.reset.ok'),dz:true,f:cfgResetMain}]);
  $('#cfgWipe').onclick=()=>bkSheet(tr('cfg.wipe'),'',
    '<div class="bkmsg warn"><b>'+tr('cfg.wipe.head')+'</b><span>'+tr('cfg.wipe.msg')+'</span><span>'+tr('cfg.wipe.undo')+'</span><span>'+tr('cfg.wipe.ask')+'</span></div>',
    [{l:tr('ui.cancel'),f:bkClose},{l:tr('cfg.wipe.bk'),f:bkExport},{l:tr('cfg.wipe'),dz:true,f:cfgWipe}]);
  $('#cfgTour').onclick=()=>{try{localStorage.removeItem('gstudio_tour_home');localStorage.removeItem('gstudio_tour_sess')}catch(e){}closeModal('cfgModal');if(document.body.classList.contains('in-session'))startTour('sess');else setTimeout(()=>startTour('home'),250)};
  updCfgBk();cfgSpace();
}
function updCfgBk(){const e=$('#cfgBk');if(!e)return;const t=+localStorage.getItem('gstudio_bkdate')||0;e.textContent=t?tr('cfg.lastBk',{date:fmtDate(t)}):tr('cfg.noBk')}
async function cfgSpace(){
  const e=$('#cfgSpace');if(!e)return;let snd=0,n=0,ls=0;
  try{(await idbEntries()).forEach(([k,v])=>{const s=v&&(v.byteLength||0);snd+=s;n++})}catch(_){}
  for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&(k.startsWith('gstudio_')||k.startsWith('looppads_')))ls+=(localStorage.getItem(k)||'').length*2}
    e.textContent=tr('cfg.space.snd',{v:n?tr('cfg.space.in',{size:fmtMB(snd),files:plural(n,tr('cfg.file1'),tr('cfg.fileN'))}):tr('cfg.space.none')})+' · '+tr('cfg.space.ls',{size:fmtMB(ls)});
}
function cfgResetMain(){
  if(playing)engine.send({type:'transport.stop'});
  try{const u=JSON.parse(localStorage.getItem('looppads_user'))||{};MAIN.forEach(l=>{delete u[l.key]});localStorage.setItem('looppads_user',JSON.stringify(u))}catch(e){}
  try{const j=JSON.parse(localStorage.getItem('gstudio_scenes'))||{};delete j.main;localStorage.setItem('gstudio_scenes',JSON.stringify(j))}catch(e){}
  ['gstudio_fx','gstudio_layout','looppads_scenes'].forEach(k=>localStorage.removeItem(k));
  location.reload();
}
async function cfgWipe(){
  if(playing)engine.send({type:'transport.stop'});
  try{await idbDo('readwrite',st=>st.clear())}catch(e){}
  const ks=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&(k.startsWith('gstudio_')||k.startsWith('looppads_')))ks.push(k)}
  ks.forEach(k=>localStorage.removeItem(k));location.reload();
}
function openCfg(){renderCfg();$('#cfgModal').classList.add('open')}
$('#cfgOpen').onclick=openCfg;$('#cfgClose').onclick=()=>closeModal('cfgModal');
$('#cfgModal').addEventListener('click',e=>{if(e.target.id==='cfgModal')closeModal('cfgModal')});
applyCfg();


// ---------- Q na sessão (1.7.9.8): atalho para "Quando a cena entra", sem abrir Configurações ----------
const QOPT=[['beat','cfg.launch.beat'],['bar','cfg.launch.bar'],['2bar','cfg.launch.2bar']];
function qSync(){const g=$('#qSeg');
  if(!g.children.length)QOPT.forEach(([v,k])=>{const b=document.createElement('button');b.dataset.v=v;b.textContent=tr(k);b.onclick=()=>{cfgSet('launch',v);qSync()};g.appendChild(b)});
  g.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.v===CFG.launch))}
function qOpen(){const p=$('#qPop'),b=$('#qBtn');if(p.classList.contains('open')){qClose();return}qSync();p.classList.add('open');p.setAttribute('aria-hidden','false');b.classList.add('open');
  const r=b.getBoundingClientRect();p.style.top=(r.bottom+6)+'px';p.style.left=Math.max(8,Math.min(window.innerWidth-p.offsetWidth-8,r.right-p.offsetWidth))+'px'}
function qClose(){const p=$('#qPop');if(!p.classList.contains('open'))return false;p.classList.remove('open');p.setAttribute('aria-hidden','true');$('#qBtn').classList.remove('open');return true}
$('#qBtn').onclick=e=>{e.stopPropagation();qOpen()};
document.addEventListener('pointerdown',e=>{const p=$('#qPop');if(p.classList.contains('open')&&!p.contains(e.target)&&!e.target.closest('#qBtn'))qClose()},true);
window.addEventListener('resize',qClose);
export { openCfg, qClose, wakeOff, wakeOn };
