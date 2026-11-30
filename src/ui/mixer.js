import { $, DEV, FX, FXKEYS, K, LN, STYLES, TYPES, VZ, act, bpm, cols, fxOn, getPat, makeKnob, nm, reduceMotion, style, toggleLink, tr, xToast } from '../app/all.js';
// ---------- Mixer (1.7.10.2): todos os canais numa tela só (desenho A2, escolhido pelo dono) ----------
// Cada canal: número, nome, o loop que está tocando, os efeitos ligados a ele (Rev, Dly, Ech, Dist, Flt), um "+" para
// os plugins (em breve), fader de volume com dB, medidor, mudo e solo. Master: Pump, Filtro, volume geral, medidor e
// luz de clip. Tudo passa pelas mesmas ações da sessão (input/actions.js), então mexer aqui muda a sessão e vice-versa.
// Abre pelo botão "Mixer" no alto (em todos os aparelhos desde a 1.7.10.3), arrastando da borda direita (iPad e tablets)
// ou pela tecla Tab. Desde a 1.7.10.4, abrir e fechar arrastando acompanha o dedo, e soltar termina o movimento.
const MX={open:false,raf:0,strips:[],sig:'',full:'',mk:null,drag:null};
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
// medidor: um por canal (o motor mede um valor por linha); o Master tem os dois lados da saída
const fadHTML=n=>'<div class="mxf"><div class="trk"><div class="th"></div></div><div class="mets">'+'<div class="met"><i></i></div>'.repeat(n)+'</div></div>';
function strip(c,i){
  const el=document.createElement('div');el.className='mxs';el.style.setProperty('--c',c.color);el.dataset.lane=c.key;
  el.innerHTML='<i class="cap"></i><div class="mxh"><span class="num">'+String(i+1).padStart(2,'0')+'</span><b class="nm"></b><span class="lp"></span><div class="fxl">'+
    FXKEYS.map(k=>'<button data-fx="'+k+'">'+FXT[k]+'</button>').join('')+'</div><button class="plus" aria-label="Plugin">+</button></div>'+
    '<div class="mxl">'+fadHTML(1)+'<span class="db"></span><div class="ms"><button class="m">M</button><button class="s">S</button></div></div>';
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
    '<div class="mxl">'+fadHTML(2)+'<span class="db"></span><span class="mxclip">CLIP</span></div>';
  const kp=makeKnob(el.querySelector('.kp'),{v:K.sc,label:'Pump',small:true,onChange:v=>act('master.knob','sc',v)});
  const kf=makeKnob(el.querySelector('.kf'),{v:K.fv,label:tr('sess.filter'),small:true,onChange:v=>act('master.knob','fv',v)});
  el.querySelector('.plus').onclick=()=>xToast(tr('mixer.soon'));
  fader(el.querySelector('.mxf'),()=>K.mv,v=>act('master.knob','mv',v),()=>act('master.knob','mv',.8));
  return {el,kp,kf,th:el.querySelector('.th'),m:el.querySelectorAll('.met i'),db:el.querySelector('.db'),clip:el.querySelector('.mxclip'),st:{}};
}
function build(){
  const box=$('#mxCh');box.innerHTML='';MX.strips=[];
  const groups=[['Drums','#ff9a3c',cols.filter(c=>c.kind==='drum')],['Synth','#7d8bff',cols.filter(c=>c.kind!=='drum')]].filter(g=>g[2].length);
  groups.forEach(([n,col,ls])=>{const g=document.createElement('div');g.className='mxg';g.style.setProperty('--gc',col);
    g.style.flex=ls.length+' 0 '+(ls.length-1)*6+'px';g.style.minWidth=(ls.length*56+(ls.length-1)*6)+'px'; // todos os canais com a mesma largura, nos dois grupos (6 = vão entre canais)
    g.innerHTML='<div class="gh">'+n+'</div><div class="row"></div>';
    ls.forEach(c=>{const s=strip(c,cols.indexOf(c));MX.strips.push(s);g.querySelector('.row').appendChild(s.el)});box.appendChild(g)});
  const mb=$('#mxMaster');mb.innerHTML='<div class="gh">Master</div>';MX.mk=masterStrip();mb.appendChild(MX.mk.el);
  MX.sig=mxSig();MX.full=mxFull();
  mxFit();upd(true);
}
const mxSig=()=>cols.map(c=>c.key).join(',');
const mxFull=()=>cols.map(c=>[c.key,c.kind,c.color,LN(c)].join('|')).join(','); // o que exige montar os canais de novo
// nomes: o maior tamanho (até 12 px) em que a maior palavra cabe sem partir; uma palavra enorme (som do usuário) não
// encolhe os outros, só ela quebra
let mxCtx=null;
function mxFit(){
  if(!MX.strips.length)return;
  const w=MX.strips[0].el.clientWidth;if(!w)return;
  const nar=w<64,av=w-(nar?8:12)-1;$('#mixer').classList.toggle('nar',nar);
  mxCtx=mxCtx||document.createElement('canvas').getContext('2d');mxCtx.font='800 12px "Archivo",sans-serif';
  let size=12;
  MX.strips.forEach(s=>LN(s.c).toUpperCase().split(/\s+/).forEach(p=>{const at=12*av/(mxCtx.measureText(p).width+.48*p.length);if(at>=9.5)size=Math.min(size,at)}));
  $('#mxCh').style.setProperty('--nf',(Math.floor(size*4)/4)+'px');
  mxMore();
}
// mais canais que cabem (Criar novo, Livre): sombra e seta no lado em que há canais escondidos
function mxMore(){const b=$('#mxCh'),B=b.parentElement,max=b.scrollWidth-b.clientWidth;
  B.classList.toggle('ml',b.scrollLeft>4);B.classList.toggle('mr',max-b.scrollLeft>4)}
$('#mxCh').addEventListener('scroll',mxMore,{passive:true});
window.addEventListener('resize',()=>{if(MX.open)mxFit()});
// deixa o mixer pronto para aparecer: monta os canais só se mudaram desde a última vez
function ready(){
  $('#mxSub').textContent=((STYLES[style]||{}).name||'')+' · '+bpm+' BPM';
  if(mxFull()!==MX.full||!MX.strips.length||MX.strips.some(s=>!cols.includes(s.c)))build();else{mxFit();upd(true)}
}
// atualiza o que mudou (a sessão, o MIDI ou o próprio mixer): medidores a cada quadro, o resto só quando muda
function upd(force){
  const any=cols.some(x=>x.solo);
  for(const s of MX.strips){const c=s.c,st=s.st;
    const lv=c.lv||0;s.m[0].style.height=(lv*100)+'%';
    if(force||st.v!==c.vol){st.v=c.vol;s.th.style.bottom='calc('+(c.vol*100)+'% - 7px)';s.db.textContent=dbTxt(c.vol)}
    const ln=loopName(c);if(force||st.lp!==ln){st.lp=ln;s.lp.textContent=ln}
    if(force||st.mu!==c.muted||st.so!==c.solo||st.any!==any){st.mu=c.muted;st.so=c.solo;st.any=any;s.bm.classList.toggle('on',!!c.muted);s.bs.classList.toggle('on',!!c.solo);s.el.classList.toggle('off',!!c.muted||(any&&!c.solo))}
    const fx=FXKEYS.map(k=>(fxOn(k,c)?2:FX[k].links.includes(c.key)&&!FX[k].master?1:0)).join('');
    if(force||st.fx!==fx){st.fx=fx;s.fx.forEach((b,i)=>{b.classList.toggle('on',fx[i]==='2');b.classList.toggle('ln',fx[i]==='1')})}
  }
  const m=MX.mk;if(m){m.m[0].style.height=(VZ.lvL*100)+'%';m.m[1].style.height=(VZ.lvR*100)+'%';m.clip.classList.toggle('hot',performance.now()<VZ.clipUntil);
    if(force||m.st.v!==K.mv){m.st.v=K.mv;m.th.style.bottom='calc('+(K.mv*100)+'% - 7px)';m.db.textContent=dbTxt(K.mv)}
    if(force||m.st.sc!==K.sc){m.st.sc=K.sc;m.kp.set(K.sc)}if(force||m.st.fv!==K.fv){m.st.fv=K.fv;m.kf.set(K.fv)}}
}
function loop(){if(!MX.open)return;if(mxSig()!==MX.sig)ready();else upd(false);MX.raf=requestAnimationFrame(loop)}
// ---------- abrir e fechar ----------
// o movimento é do CSS (transform), com o tempo em --mxd; ao fechar, a tela só some depois de terminar de sair
const mxEl=$('#mixer'),MXT=340;
function mxSet(open,ms){
  mxEl.classList.remove('drag');mxEl.style.transform='';
  mxEl.style.setProperty('--mxd',(reduceMotion()?0:Math.round(ms))+'ms');
  mxEl.classList.toggle('open',open);mxEl.setAttribute('aria-hidden',String(!open));$('#mixBtn').classList.toggle('on',open);document.body.classList.toggle('mx-open',open);
  MX.open=open;MX.drag=null;cancelAnimationFrame(MX.raf);if(open)MX.raf=requestAnimationFrame(loop);
}
function openMixer(){
  if(MX.open||!document.body.classList.contains('in-session'))return;
  ready();mxSet(true,MXT);
}
function closeMixer(now){if(!MX.open&&!MX.drag)return false;const was=MX.open;mxSet(false,now===true?0:MXT);return was}
function toggleMixer(){MX.open?closeMixer():openMixer()}
// arrastar (iPad e tablets; no Mac, o topo do mixer): da borda direita para dentro abre; do topo do mixer, ou da borda
// esquerda dele, para a direita fecha. A tela acompanha o dedo; ao soltar, um empurrão rápido ou passar de 22% da
// largura termina o movimento, e menos que isso volta para onde estava.
const mxX=()=>{const t=getComputedStyle(mxEl).transform;return t&&t!=='none'?new window.DOMMatrixReadOnly(t).m41:0};
function swipe(el,opening){
  let d=null;
  el.addEventListener('pointerdown',e=>{
    if(d||e.target.closest('button')||(e.pointerType==='mouse'&&e.button!==0))return;
    if(!opening&&(!MX.open||(e.clientX>40&&!e.target.closest('.mxtop'))))return;
    if(opening){if(MX.open||!document.body.classList.contains('in-session'))return;ready()}
    const W=innerWidth;d={id:e.pointerId,sx:e.clientX,sy:e.clientY,W,x0:opening?Math.min(W,mxX()):Math.max(0,mxX()),x:0,on:false,h:[[e.timeStamp,e.clientX]],raf:0};
    try{el.setPointerCapture(e.pointerId)}catch(_){}
  });
  el.addEventListener('pointermove',e=>{
    if(!d||e.pointerId!==d.id)return;const dx=e.clientX-d.sx,dy=e.clientY-d.sy;
    if(!d.on){ // decide se é um gesto de lado ou para cima/baixo
      if(Math.abs(dx)<8&&Math.abs(dy)<8)return;
      if(Math.abs(dy)>Math.abs(dx)||(opening?dx>0:dx<0)){if(opening&&d.x0<d.W)mxSet(false,MXT);d=null;return}
      d.on=true;MX.drag=d;mxEl.classList.add('drag');
    }
    d.x=mxClamp(d.x0+dx,0,d.W);d.h.push([e.timeStamp,e.clientX]);while(d.h.length>2&&e.timeStamp-d.h[0][0]>90)d.h.shift();
    if(!d.raf)d.raf=requestAnimationFrame(()=>{if(!d||MX.drag!==d)return;d.raf=0;mxEl.style.transform='translate3d('+d.x+'px,0,0)'});
  });
  const end=(e,cancel)=>{
    if(!d||e.pointerId!==d.id)return;const g=d;d=null;cancelAnimationFrame(g.raf);if(!g.on||MX.drag!==g)return;
    const a=g.h[0],v=cancel?0:(e.clientX-a[1])/Math.max(1,e.timeStamp-a[0]); // px por ms, no fim do gesto (para a direita é positivo)
    const went=opening?g.W-g.x:g.x,push=opening?-v:v,ok=!cancel&&push>-.2&&(push>.35||went>g.W*.22),open=opening?ok:!ok;
    mxEl.style.transform='translate3d('+g.x+'px,0,0)';void mxEl.offsetWidth;
    const left=open?g.x:g.W-g.x;mxSet(open,mxClamp(Math.abs(v)>.35?left*2.2/Math.abs(v):left/g.W*MXT+120,130,MXT));
  };
  el.addEventListener('pointerup',e=>end(e,false));el.addEventListener('pointercancel',e=>end(e,true));
}
$('#mixBtn').onclick=toggleMixer;$('#mxBack').onclick=()=>closeMixer();
$('#mixEdge').classList.toggle('touch',DEV.kind!=='desktop');
swipe($('#mixEdge'),true);swipe(mxEl,false);
// aviso único (1.7.10.2) para quem já tinha visto o tour da sessão: como abrir o mixer
function mixerTip(){try{if(localStorage.getItem('gstudio_tour_sess')!=='1'||localStorage.getItem('gstudio_tour_mixer')==='1')return;localStorage.setItem('gstudio_tour_mixer','1')}catch(e){return}
  xToast(tr(DEV.kind==='desktop'?'mixer.tipDesk':'mixer.tipTouch'))}
// monta os canais logo depois de entrar na sessão (uns 25 ms), para o primeiro gesto já começar liso
function mixerWarm(){if(!MX.open&&!MX.drag&&document.body.classList.contains('in-session'))ready()}
export { closeMixer, mixerTip, mixerWarm, toggleMixer };
