import { LATE } from '../app/late.js';
import { $, ALL, CFG, HW, ICON, LAY, LN, STYLES, SW, act, cols, editMode, engine, flash, getPat, liveFader, makeKnob, nm, openClipEditor, openExplore, openLaneFx, openPicker, refreshFx, removeLane, saveLay, screen, style, tr } from '../app/all.js';
// ---------- Interface ----------
function refreshPads(){
  cols.forEach(c=>c.padEls.forEach((el,pi)=>{
    const pat=getPat(c,pi);
    el.classList.toggle('empty',!pat);
    el.classList.toggle('user',pi>=4&&!!pat);
    c.padNm[pi].textContent=pat?nm(pat.name):'+';
  }));
  // marca quais colunas M1 a M4 têm algum loop do usuário (#session.pm4 a .pm7 e --pc); usado pelos layouts (1.7.11.6)
  const s=$('#session');if(s){let n=4;for(let pi=4;pi<8;pi++){const on=cols.some(c=>!!getPat(c,pi));s.classList.toggle('pm'+pi,on);if(on)n++}s.style.setProperty('--pc',String(n))}
}
// solo: as outras linhas ficam apagadas
function updSoloUI(){const any=cols.some(x=>x.solo);cols.forEach(c=>{if(c.padEls&&c.padEls[0]){const row=c.padEls[0].parentElement;row.classList.toggle('soloff',any&&!c.solo);const sb=row.querySelector('.solo');if(sb)sb.classList.toggle('on',!!c.solo)}})}
// tocar num pad: no modo editar (ou pad vazio) abre o editor; senão, o motor solta o loop no tempo certo
function padTap(ci,pi){
  const pat=getPat(cols[ci],pi);
  if(cols[ci].kind==='loop'&&(editMode||!pat)){flash(tr(pat?'sess.audioLoopFull':'sess.audioLoopPad'),false);return}
  if(editMode||!pat){openClipEditor(ci,pi);return}
  engine.send({type:'clip.tap',lane:cols[ci].key,slot:pi});
}
// o motor avisa o que está tocando e na fila (e a cena ativa); a tela guarda o mesmo estado para desenhar os pads
engine.on('clips',e=>{LATE.sceneOn=e.scene;ALL().forEach(c=>{const s=e.lanes[c.key];if(s){c.active=s.active;c.queued=s.queued}})});
// pads e cenas (1.7.11.3): o que toca dispara ao encostar (sem atraso ao vivo); o que abriria um editor (pad ou
// cena vazia, modo Editar) só abre ao soltar, e só se o dedo não andou: rolar ou escorregar não abre nada.
function pressPad(el,opens,run){
  let p=null;
  el.addEventListener('pointerdown',e=>{e.preventDefault();if(!opens()){p=null;run();return}p={id:e.pointerId,x:e.clientX,y:e.clientY}});
  el.addEventListener('pointermove',e=>{if(p&&e.pointerId===p.id&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>10)p=null});
  el.addEventListener('pointerup',e=>{if(p&&e.pointerId===p.id){p=null;if(opens())run()}});
  el.addEventListener('pointercancel',()=>{p=null});
}
// arrastar alças: altura de linha e largura de coluna
function dragger(el,{down,move,up}){
  let on=false,sx=0,sy=0;
  el.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();on=true;sx=e.clientX;sy=e.clientY;el.classList.add('act');try{el.setPointerCapture(e.pointerId)}catch(_){}down&&down(e)});
  el.addEventListener('pointermove',e=>{if(on)move(e.clientX-sx,e.clientY-sy)});
  const end=()=>{if(!on)return;on=false;el.classList.remove('act');up&&up()};
  el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function applyCols(){
  const s=$('#session');s.style.setProperty('--hw',HW+'px');s.style.setProperty('--sw',SW+'px');
  s.classList.toggle('cwset',!!LAY.cw);if(LAY.cw)s.style.setProperty('--cw',LAY.cw+'px');else s.style.removeProperty('--cw');
  const g=$('#grid'),ru=s.querySelector('.ruler');if(g&&ru){if(!g._rsync){g._rsync=1;g.addEventListener('scroll',()=>{const r=s.querySelector('.ruler');if(r)r.scrollLeft=g.scrollLeft},{passive:true})}ru.scrollLeft=LAY.cw?g.scrollLeft:0;if(!LAY.cw)g.scrollLeft=0}
  s.classList.toggle('compact',HW<132);
}
const MINI={fx:1,lead:1,tom:1};
function isMini(t){return !!MINI[t]&&!(((STYLES[style]||{}).big)||[]).includes(t)}
// a grade da sessão só rola quando as linhas não cabem; sobra de 1 ou 2 px (borda de um knob) não vira rolagem (1.7.11.3)
function fitGrid(g){if(g&&g.isConnected)g.classList.toggle('fit',g.scrollHeight-g.clientHeight<=2)}
function layoutRows(){
  const g=$('#grid');if(!g||!g._spec)return;
  const mn=CFG.size==='l'?46:CFG.size==='s'?24:30,auto=screen!=='main'?'minmax('+(mn+14)+'px,'+(mn*3)+'px)':'minmax('+mn+'px,1fr)';
  const sm=Math.round(mn*.8),mini=screen!=='main'?'minmax('+(sm+8)+'px,'+(mn*2)+'px)':'minmax('+sm+'px,.55fr)';
  const rh=LAY.rh,fix=rh?(t=>(isMini(t)?Math.round(rh*.78):rh)+'px'):null;
  // linha entre Drums e Synth (1.7.9.9): na tela principal, com altura automática, as linhas de Drums ganham o peso gw. O
  // mínimo de cada linha cai para 22 px (16 nas pequenas), para dar espaço de crescer também nos iPads menores, onde as
  // linhas já ficam no mínimo. Sem gw (o padrão), tudo fica como sempre foi.
  const gwOn=screen==='main'&&!!LAY.gw&&!fix,fr=x=>{const w=x.kind==='drum'?LAY.gw:1;return isMini(x.type)?'minmax(16px,'+(.55*w).toFixed(3)+'fr)':'minmax(22px,'+w.toFixed(3)+'fr)'};
  requestAnimationFrame(()=>fitGrid(g));
  g.style.gridTemplateRows=g._spec.map(x=>typeof x==='string'?x:(x.h?x.h+'px':fix?fix(x.type):gwOn?fr(x):isMini(x.type)?mini:auto)).join(' ');
}
// a linha entre os grupos: arrastar muda o tamanho de todas as linhas de Drums e de Synth juntas; dois toques voltam ao automático
function groupResizer(el){
  let last=0,st=null;
  const rows=()=>[...$('#grid').querySelectorAll('.lane')].map(r=>({r,c:cols.find(x=>x.key===r.dataset.lane)})).filter(o=>o.c&&!o.c.h);
  dragger(el,{
    down:()=>{
      const now=Date.now();
      if(now-last<320){setGroupWeight(null);last=0;st=null;flash(tr('sess.autoHeight'),false);return}
      last=now;st={d:0,s:0,ud:0,us:0,nd:0,ns:0};
      rows().forEach(({r,c})=>{const h=r.getBoundingClientRect().height,u=isMini(c.type)?.55:1;if(c.kind==='drum'){st.d+=h;st.ud+=u;st.nd++}else{st.s+=h;st.us+=u;st.ns++}});
      if(!st.ud||!st.us)st=null;
    },
    move:(dx,dy)=>{if(!st)return;const tot=st.d+st.s,d=clamp(st.d+dy,st.nd*22,tot-st.ns*22);
      LAY.gw=clamp((d/st.ud)/((tot-d)/st.us),.3,3.5);layoutRows()},
    up:()=>{if(st)saveLay()}
  });
}
function setGroupWeight(v){LAY.gw=v;layoutRows();saveLay()}
function rowResizer(el,c,row){
  let sh=0,last=0;
  dragger(el,{
    down:()=>{
      const now=Date.now();
      if(now-last<320){c.h=null;layoutRows();saveLay();flash(tr('sess.autoHeight'),false);last=0;sh=-1;return}
      last=now;sh=row.getBoundingClientRect().height;
    },
    move:(dx,dy)=>{if(sh<0)return;c.h=Math.round(clamp(sh+dy,32,260));layoutRows()},
    up:()=>{if(sh>=0)saveLay()}
  });
}
function colResizer(el,which){
  let s0=0;
  dragger(el,{
    down:()=>{s0=which==='hw'?HW:SW},
    move:dx=>{if(which==='hw')LATE.HW=Math.round(clamp(s0+dx,80,280));else LATE.SW=Math.round(clamp(s0-dx,90,360));applyCols()},
    up:()=>{LAY.hw=HW;LAY.sw=SW;saveLay()}
  });
}
function buildLane(c,ci){
  const row=document.createElement('div');row.className='lane'+(c.kind!=='drum'?' syn':'')+(c.muted?' muted':'')+(isMini(c.type)?' lmini':'');row.style.setProperty('--c',c.color);row.style.setProperty('--i',ci);row.dataset.lane=c.key; // data-lane: o MIDI Learn sabe de que linha é cada controle
  const lh=document.createElement('div');lh.className='lh';
  lh.innerHTML='<span class="tab"></span><span class="ix">'+String(ci+1).padStart(2,'0')+'</span><div class="nmw"><b></b><span class="fxt"></span></div>'+(screen!=='main'?'<button class="rm" aria-label="'+tr('sess.remove')+'">'+ICON.x+'</button>':'')+'<span class="ms"><button class="mute'+(c.muted?' on':'')+'" aria-label="'+tr('sess.mute')+'">M</button><button class="solo'+(c.solo?' on':'')+'" aria-label="Solo">S</button></span><div class="kv"></div>';
  lh.querySelector('b').textContent=LN(c);c.fxEl=lh.querySelector('.fxt');
  const lm=document.createElement('span');lm.className='lm';lm.innerHTML='<span></span>';lh.appendChild(lm);c.lmEl=lm.firstChild;c.lvS=null;
  const kvEl=lh.querySelector('.kv');kvEl.dataset.kv='1'; // o knob troca a classe; data-kv marca o volume da linha para o MIDI Learn
  c.kvKnob=makeKnob(kvEl,{v:c.vol,small:true,onChange:v=>{c.vol=v;engine.send({type:'mixer.volume',lane:c.key,value:v});if(c.fdEl)c.fdEl.style.setProperty('--v',String(v))}}); // o MIDI também move este knob
  const mb=lh.querySelector('.mute');
  mb.addEventListener('pointerdown',e=>{e.preventDefault();act('lane.mute',c.key)});
  lh.querySelector('.solo').addEventListener('pointerdown',e=>{e.preventDefault();act('lane.solo',c.key)});
  if(cols.some(x=>x.solo)&&!c.solo)row.classList.add('soloff');
  const rm=lh.querySelector('.rm');if(rm)rm.addEventListener('click',()=>removeLane(c));
  row.appendChild(lh);
  c.padEls=[];c.padNm=[];c.padPg=[];c.pgIdx=-1;c.cells=[];c.shown='';
  for(let pi=0;pi<8;pi++){
    const b=document.createElement('button');b.className='clip';b.dataset.slot=pi;
    b.innerHTML='<span class="nm"></span><span class="pg"></span>';
    pressPad(b,()=>editMode||!getPat(cols[ci],pi),()=>act('clip.pad',ci,pi));
    c.padEls.push(b);c.padNm.push(b.querySelector('.nm'));c.padPg.push(b.querySelector('.pg'));
    row.appendChild(b);
  }
  // layout Ao vivo (1.7.11.9): fader com medidor e botão FX do canal; no Clássico ficam escondidos (CSS 39-layout-ao-vivo.css)
  const fw=document.createElement('div');fw.className='lfw';
  fw.innerHTML='<div class="lfd" role="slider" aria-valuemin="0" aria-valuemax="100"><i class="th"></i></div><span class="lm2"><span></span></span>';
  fw.firstChild.setAttribute('aria-label',tr('live.vol')+' '+LN(c));c.fdEl=fw.firstChild;c.lm2El=fw.querySelector('.lm2 span');liveFader(c);row.appendChild(fw);
  const fb=document.createElement('button');fb.className='lfx';fb.textContent='FX';fb.setAttribute('aria-label',tr('live.fx')+' '+LN(c));
  fb.addEventListener('click',e=>{e.stopPropagation();openLaneFx(c,fb)});c.fxBtn=fb;row.appendChild(fb);
  const st=document.createElement('div');st.className='strip';
  for(let i=0;i<16;i++){const e=document.createElement('i');st.appendChild(e);c.cells.push(e)}
  row.appendChild(st);
  const rz=document.createElement('div');rz.className='rz-h';rowResizer(rz,c,row);row.appendChild(rz);
  return row;
}
function buildSession(){
  const root=$('#session');root.innerHTML='';
  root.classList.toggle('free',screen!=='main');document.body.classList.toggle('sess-sub',screen!=='main'); // o Ao vivo vale só na tela principal
  const ru=document.createElement('div');ru.className='ruler';
  ru.innerHTML='<div></div><div class="rl"><span class="c0">'+tr('sess.instrument')+'<i class="rz-w"></i></span>'+['1','2','3','4','M1','M2','M3','M4'].map(t=>'<span>'+t+'</span>').join('')+'<span class="cs"><i class="rz-s"></i>'+tr('sess.steps')+'</span></div>';
  root.appendChild(ru);
  colResizer(ru.querySelector('.rz-w'),'hw');colResizer(ru.querySelector('.rz-s'),'sw');
  const g=document.createElement('div');g.className='grid';g.id='grid';root.appendChild(g);
  if(window.ResizeObserver)new ResizeObserver(()=>fitGrid(g)).observe(g);
  const spec=[];let r=1;
  [['Drums',cols.filter(c=>c.kind==='drum')],[screen==='novo'?tr('novo.sounds'):'Synth',cols.filter(c=>c.kind!=='drum')]].filter(x=>x[1].length).forEach(([label,ls],gi)=>{
    if(gi>0){spec.push('6px');
      if(screen==='main'){const dv=document.createElement('div');dv.className='gdiv';dv.style.gridRow=String(r);dv.style.gridColumn='1 / 3';
        dv.setAttribute('role','separator');dv.setAttribute('aria-label',tr('sess.groupResize'));dv.title=tr('sess.groupResize');g.appendChild(dv);groupResizer(dv)}
      r++}
    const gl=document.createElement('div');gl.className='gl';gl.textContent=label;gl.style.setProperty('--gc',label==='Drums'?'#ff9a3c':'#7d8bff');gl.style.gridRow=r+' / span '+ls.length;gl.style.gridColumn='1';g.appendChild(gl);
    ls.forEach(c=>{const ln=buildLane(c,cols.indexOf(c));ln.style.gridRow=String(r);ln.style.gridColumn='2';g.appendChild(ln);spec.push(c);r++});
  });
  if(screen!=='main'){
    const nv=screen==='novo',op=nv?()=>openExplore(true):openPicker;
    if(!cols.length){
      const e=document.createElement('div');e.className='empty-state';e.style.gridColumn='1 / 3';
      e.innerHTML=nv?'<b>'+tr('novo.empty.h')+'</b><span>'+tr('novo.empty.d')+'</span><button class="hw pri">'+tr('novo.addSound')+'</button>':'<b>'+tr('free.empty.h')+'</b><span>'+tr('free.empty.d')+'</span><button class="hw pri">'+tr('free.addInst')+'</button>';
      e.querySelector('button').onclick=op;g.appendChild(e);spec.push('1fr');
    }else{
      const a=document.createElement('button');a.className='addrow';a.textContent=tr(nv?'novo.addRow':'free.addRow');a.style.gridColumn='2';a.style.gridRow=String(r);a.onclick=op;g.appendChild(a);spec.push('40px');
    }
  }
  g._spec=spec;layoutRows();applyCols();refreshPads();refreshFx();
}
export { applyCols, buildSession, layoutRows, padTap, pressPad, refreshPads, updSoloUI };
