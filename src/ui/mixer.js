import { $, DEV, FX, FXKEYS, K, LN, STYLES, TYPES, VZ, act, bpm, cols, fxOn, getPat, makeKnob, nm, style, toggleLink, tr, xToast } from '../app/all.js';
// ---------- Mixer (1.7.10.2): todos os canais numa tela só (desenho A2, escolhido pelo dono) ----------
// Cada canal: número, nome, o loop que está tocando, os efeitos ligados a ele (Rev, Dly, Ech, Dist, Flt), um "+" para
// os plugins (em breve), fader de volume com dB, medidor, mudo e solo. Master: Pump, Filtro, volume geral, medidor e
// luz de clip. Tudo passa pelas mesmas ações da sessão (input/actions.js), então mexer aqui muda a sessão e vice-versa.
// Abre pelo botão "Mixer" no alto (Mac/PC), arrastando da borda direita (iPad e tablets) ou pela tecla Tab.
const MX={open:false,raf:0,strips:[],sig:'',mk:null};
const FXT={rev:'REV',dly:'DLY',ech:'ECH',dst:'DIST',flt:'FLT'};
const mxClamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dbTxt=v=>v<=.001?'-∞':(20*Math.log10(v)).toFixed(1).replace('-0.0','0.0')+' dB';
const loopName=c=>{const p=c.active>=0?getPat(c,c.active):null;return p?nm(p.name):'—'};
// fader vertical: arrastar para cima ou para baixo (em qualquer ponto da faixa); dois toques voltam ao volume de fábrica
function fader(host,get,set,reset){
  let sy=0,sv=0,on=false,last=0;
  host.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();const now=Date.now();
    if(now-last<320&&reset){reset();last=0;return}last=now;on=true;sy=e.clientY;sv=get();try{host.setPointerCapture(e.pointerId)}catch(_){}});
  host.addEventListener('pointermove',e=>{if(!on)return;const h=host.getBoundingClientRect().height||200;set(mxClamp(sv+(sy-e.clientY)/h,0,1))});
  const end=()=>{on=false};host.addEventListener('pointerup',end);host.addEventListener('pointercancel',end);
}
const fadHTML='<div class="mxf"><div class="trk"><div class="th"></div></div><div class="met"><i></i></div><div class="met"><i></i></div></div>';
function strip(c,i){
  const el=document.createElement('div');el.className='mxs';el.style.setProperty('--c',c.color);el.dataset.lane=c.key;
  el.innerHTML='<i class="cap"></i><div class="mxh"><span class="num">'+String(i+1).padStart(2,'0')+'</span><b class="nm"></b><span class="lp"></span><div class="fxl">'+
    FXKEYS.map(k=>'<button data-fx="'+k+'">'+FXT[k]+'</button>').join('')+'</div><button class="plus" aria-label="Plugin">+</button></div>'+
    '<div class="mxl">'+fadHTML+'<span class="db"></span><div class="ms"><button class="m">M</button><button class="s">S</button></div></div>';
  el.querySelector('.nm').textContent=LN(c);
  el.querySelectorAll('.fxl button').forEach(b=>b.onclick=()=>{toggleLink(b.dataset.fx,c);upd(true)});
  el.querySelector('.plus').onclick=()=>xToast(tr('mixer.soon'));
  el.querySelector('.m').addEventListener('pointerdown',e=>{e.preventDefault();act('lane.mute',c.key);upd(true)});
  el.querySelector('.s').addEventListener('pointerdown',e=>{e.preventDefault();act('lane.solo',c.key);upd(true)});
  fader(el.querySelector('.mxf'),()=>c.vol,v=>act('lane.volume',c.key,v),()=>act('lane.volume',c.key,(TYPES[c.type]||{}).vol??.8));
  return {c,el,th:el.querySelector('.th'),m:el.querySelectorAll('.met i'),db:el.querySelector('.db'),lp:el.querySelector('.lp'),fx:el.querySelectorAll('.fxl button'),bm:el.querySelector('.m'),bs:el.querySelector('.s'),st:{}};
}
function masterStrip(){
  const el=document.createElement('div');el.className='mxs mxm';
  el.innerHTML='<i class="cap"></i><div class="mxh"><span class="num">OUT</span><b class="nm">MASTER</b><div class="mxk"><div class="kp"></div><div class="kf"></div></div><button class="plus" aria-label="Plugin">+</button></div>'+
    '<div class="mxl">'+fadHTML+'<span class="db"></span><span class="clip">● CLIP</span></div>';
  const kp=makeKnob(el.querySelector('.kp'),{v:K.sc,label:'Pump',small:true,onChange:v=>act('master.knob','sc',v)});
  const kf=makeKnob(el.querySelector('.kf'),{v:K.fv,label:tr('sess.filter'),small:true,onChange:v=>act('master.knob','fv',v)});
  el.querySelector('.plus').onclick=()=>xToast(tr('mixer.soon'));
  fader(el.querySelector('.mxf'),()=>K.mv,v=>act('master.knob','mv',v),()=>act('master.knob','mv',.8));
  return {el,kp,kf,th:el.querySelector('.th'),m:el.querySelectorAll('.met i'),db:el.querySelector('.db'),clip:el.querySelector('.clip'),st:{}};
}
function build(){
  const box=$('#mxCh');box.innerHTML='';MX.strips=[];
  const groups=[['Drums','#ff9a3c',cols.filter(c=>c.kind==='drum')],['Synth','#7d8bff',cols.filter(c=>c.kind!=='drum')]].filter(g=>g[2].length);
  groups.forEach(([n,col,ls])=>{const g=document.createElement('div');g.className='mxg';g.style.setProperty('--gc',col);g.innerHTML='<div class="gh">'+n+'</div><div class="row"></div>';
    ls.forEach(c=>{const s=strip(c,cols.indexOf(c));MX.strips.push(s);g.querySelector('.row').appendChild(s.el)});box.appendChild(g)});
  const mb=$('#mxMaster');mb.innerHTML='<div class="gh">Master</div>';MX.mk=masterStrip();mb.appendChild(MX.mk.el);
  $('#mxSub').textContent=((STYLES[style]||{}).name||'')+' · '+bpm+' BPM';
  MX.sig=cols.map(c=>c.key).join(',');
  upd(true);
}
// atualiza o que mudou (a sessão, o MIDI ou o próprio mixer): medidores a cada quadro, o resto só quando muda
function upd(force){
  const any=cols.some(x=>x.solo);
  for(const s of MX.strips){const c=s.c,st=s.st;
    const lv=c.lv||0;s.m[0].style.height=(lv*100)+'%';s.m[1].style.height=(lv*92)+'%';
    if(force||st.v!==c.vol){st.v=c.vol;s.th.style.bottom='calc('+(c.vol*100)+'% - 7px)';s.db.textContent=dbTxt(c.vol)}
    const ln=loopName(c);if(force||st.lp!==ln){st.lp=ln;s.lp.textContent='▸ '+ln}
    if(force||st.mu!==c.muted||st.so!==c.solo||st.any!==any){st.mu=c.muted;st.so=c.solo;st.any=any;s.bm.classList.toggle('on',!!c.muted);s.bs.classList.toggle('on',!!c.solo);s.el.classList.toggle('off',!!c.muted||(any&&!c.solo))}
    const fx=FXKEYS.map(k=>(fxOn(k,c)?2:FX[k].links.includes(c.key)&&!FX[k].master?1:0)).join('');
    if(force||st.fx!==fx){st.fx=fx;s.fx.forEach((b,i)=>{b.classList.toggle('on',fx[i]==='2');b.classList.toggle('ln',fx[i]==='1')})}
  }
  const m=MX.mk;if(m){m.m[0].style.height=(VZ.lvL*100)+'%';m.m[1].style.height=(VZ.lvR*100)+'%';m.clip.classList.toggle('hot',performance.now()<VZ.clipUntil);
    if(force||m.st.v!==K.mv){m.st.v=K.mv;m.th.style.bottom='calc('+(K.mv*100)+'% - 7px)';m.db.textContent=dbTxt(K.mv)}
    if(force||m.st.sc!==K.sc){m.st.sc=K.sc;m.kp.set(K.sc)}if(force||m.st.fv!==K.fv){m.st.fv=K.fv;m.kf.set(K.fv)}}
}
function loop(){if(!MX.open)return;if(cols.map(c=>c.key).join(',')!==MX.sig)build();else upd(false);MX.raf=requestAnimationFrame(loop)}
function openMixer(){
  if(MX.open||!document.body.classList.contains('in-session'))return;
  build();MX.open=true;const el=$('#mixer');el.classList.add('open');el.setAttribute('aria-hidden','false');$('#mixBtn').classList.add('on');
  cancelAnimationFrame(MX.raf);MX.raf=requestAnimationFrame(loop);
}
function closeMixer(){if(!MX.open)return false;MX.open=false;cancelAnimationFrame(MX.raf);const el=$('#mixer');el.classList.remove('open');el.setAttribute('aria-hidden','true');$('#mixBtn').classList.remove('on');return true}
function toggleMixer(){MX.open?closeMixer():openMixer()}
// gestos no iPad: da borda direita para dentro abre; da borda esquerda do mixer (ou no topo dele) para a direita fecha
function swipe(el,dir,fn){let sx=null,sy=0,pid=null;
  el.addEventListener('pointerdown',e=>{if(el.id==='mixer'&&e.clientX>28&&!e.target.closest('.mxtop'))return;if(e.target.closest('button'))return;sx=e.clientX;sy=e.clientY;pid=e.pointerId;try{el.setPointerCapture(pid)}catch(_){}});
  el.addEventListener('pointermove',e=>{if(sx===null||e.pointerId!==pid)return;const dx=e.clientX-sx,dy=e.clientY-sy;if(Math.abs(dy)>60){sx=null;return}if(dx*dir>50){sx=null;fn()}});
  const end=()=>{sx=null};el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end)}
$('#mixBtn').onclick=toggleMixer;$('#mxBack').onclick=closeMixer;
$('#mixBtn').hidden=DEV.kind!=='desktop'; // no iPad e nos tablets o mixer abre pelo gesto da borda
$('#mixEdge').classList.toggle('touch',DEV.kind!=='desktop');
swipe($('#mixEdge'),-1,openMixer);swipe($('#mixer'),1,closeMixer);
// aviso único (1.7.10.2) para quem já tinha visto o tour da sessão: como abrir o mixer
function mixerTip(){try{if(localStorage.getItem('gstudio_tour_sess')!=='1'||localStorage.getItem('gstudio_tour_mixer')==='1')return;localStorage.setItem('gstudio_tour_mixer','1')}catch(e){return}
  xToast(tr(DEV.kind==='desktop'?'mixer.tipDesk':'mixer.tipTouch'))}
export { closeMixer, mixerTip, toggleMixer };
