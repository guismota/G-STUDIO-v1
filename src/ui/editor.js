import { LATE } from '../app/late.js';
import { $, MAIN, STYLES, bkClose, bkSheet, cols, engine, flash, getPat, nm, openRoll, playing, refreshPads, saveUser, style, tr, userPats } from '../app/all.js';
// ---------- Editor de loops ----------
const ED={ci:-1,kind:'drum',len:16,grid:[],notes:[],rows:[],bar:0,chrom:false,target:0,prev:false,cells:[],pat:null,lastPos:-1};
let painting=null;
const NN=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const MODES={minor:[0,2,3,5,7,8,10],dorian:[0,2,3,5,7,9,10],phrygian:[0,1,3,5,7,8,10]};
const MODE_PT={minor:tr('novo.mode.minor'),dorian:tr('novo.mode.dorian'),phrygian:tr('novo.mode.phrygian')};
const keyOf=()=>STYLES[style].key||{root:9,mode:'minor'};
const keyName=()=>{const K=keyOf();return NN[K.root]+' '+MODE_PT[K.mode]};
const inScale=m=>{const K=keyOf();return MODES[K.mode].includes(((m-K.root)%12+12)%12)};
const isRoot=m=>((m-keyOf().root)%12+12)%12===0;
const nName=m=>NN[m%12]+(Math.floor(m/12)-1);
function firstEmpty(c){const u=userPats[c.key];const i=u.findIndex(p=>!p);return i<0?0:i}

// drums: grade de uma nota (toms com 3 alturas)
function patToGrid(c,pat,len){
  const g=c.rows.map(()=>Array(len).fill(0)),multi=c.rows.length>1;
  if(pat&&Array.isArray(pat.data))pat.data.forEach(n=>{
    const st=Array.isArray(n)?n[0]:n;if(st>=len)return;
    let r=0,v=1;
    if(Array.isArray(n)&&multi){let best=1e9;c.rows.forEach((row,ri)=>{const dd=Math.abs((row.f||0)-n[1]);if(dd<best){best=dd;r=ri}});v=+n[2]||1}
    else if(Array.isArray(n))v=+n[1]||1;
    g[r][st]=Math.max(.1,Math.min(VMAX,v));
  });
  return g;
}
const VMAX=1.3;
function gridToData(c){
  const d=[],multi=c.rows.length>1;
  for(let i=0;i<ED.len;i++)c.rows.forEach((row,r)=>{const v=ED.grid[r][i];if(!v)return;const vv=Math.round(v*100)/100;
    if(multi)d.push(Math.abs(vv-1)<.01?[i,row.f]:[i,row.f,vv]);else d.push(Math.abs(vv-1)<.01?i:[i,vv])});
  return d;
}

// notas: piano roll
function patToNotes(c,pat,len){
  const n=[];
  if(pat&&Array.isArray(pat.data))pat.data.forEach(x=>{
    if(!Array.isArray(x))return;const s=x[0];if(s>=len)return;
    const l=Math.max(1,Math.min(len-s,Math.round(x[2]||1))),v=typeof x[3]==='number'&&x[3]>0?x[3]:undefined;
    (Array.isArray(x[1])?x[1]:[x[1]]).forEach(m=>n.push(v?{m,s,l,v}:{m,s,l}));
  });
  return n;
}
function notesToData(c){
  const ns=ED.notes.slice().sort((a,b)=>a.s-b.s||a.m-b.m);
  if(isChordT(c.type)){
    const g={};ns.forEach(n=>{const k=n.s+':'+n.l;(g[k]=g[k]||{s:n.s,l:n.l,m:[]}).m.push(n.m)});
    return Object.values(g).sort((a,b)=>a.s-b.s).map(x=>[x.s,x.m,x.l,x.l>=8]);
  }
  return ns.map(n=>n.v&&Math.abs(n.v-1)>.01?[n.s,n.m,n.l,Math.round(n.v*100)/100]:[n.s,n.m,n.l]);
}
function buildRows(c){
  let [lo,hi]=c.range;
  ED.notes.forEach(n=>{lo=Math.min(lo,n.m);hi=Math.max(hi,n.m)});
  const need=new Set(ED.notes.map(n=>n.m));ED.rows=[];
  for(let m=hi;m>=lo;m--)if(ED.chrom||inScale(m)||need.has(m))ED.rows.push(m);
}
const LN=c=>nm((MAIN.includes(c)&&STYLES[style].names&&STYLES[style].names[c.type])||c.name,'ln'); // nome da linha no idioma do app
const isChordT=t=>t==='chord'||t==='pad';
const isMono=()=>!isChordT(cols[ED.ci].type);
function noteAt(m,i){return ED.notes.find(n=>n.m===m&&i>=n.s&&i<n.s+n.l)}

function curData(){const c=cols[ED.ci];return ED.kind==='note'?notesToData(c):gridToData(c)}
// sair sem perder o trabalho (1.7.11.4): o retrato do loop ao abrir; ao sair com mudanças, pergunta
const edSig=()=>JSON.stringify([ED.len,curData()]);
function edMark(){ED.orig=edSig()}
function edDirty(){return ED.ci>=0&&curData().length>0&&edSig()!==ED.orig}
function askEdLeave(close,save){
  if(!edDirty()){close();return}
  bkSheet(tr('ed.unsaved.title'),'','<div class="bkmsg"><span>'+tr('ed.unsaved.msg',{n:ED.target+1})+'</span></div>',
    [{l:tr('ui.cancel'),f:bkClose},
     {l:tr('proj.unsaved.homeNo'),dz:true,f:()=>{bkClose();close()}},
     {l:tr('ed.unsaved.save',{n:ED.target+1}),pri:true,f:()=>{bkClose();save()}}]);
}
function syncPreview(){
  const c=cols[ED.ci];ED.pat={len:ED.len,data:curData(),syn:ED.syn};
  if(ED.prev)engine.send({type:'clip.preview',lane:c.key,pattern:ED.pat});
}
function loadInto(c,pat){
  ED.syn=pat&&pat.syn?pat.syn:undefined;
  if(ED.kind==='note'){ED.notes=patToNotes(c,pat,ED.len);ED.chrom=ED.notes.some(n=>!inScale(n.m))}
  else ED.grid=patToGrid(c,pat,ED.len);
  syncPreview();
}
function openClipEditor(ci,pi){
  if(cols[ci].kind==='note'){openRoll(ci,pi);return}
  engine.send({type:'audio.unlock'});
  const c=cols[ci],src=getPat(c,pi);
  ED.ci=ci;ED.kind=c.kind;ED.target=pi>=4?pi-4:firstEmpty(c);
  ED.len=src?(src.len||16):16;ED.bar=0;ED.page=0;ED.prev=false;ED.lastPos=-1;
  loadInto(c,src);
  $('#cePrev').classList.remove('on');
  $('#ceTitle').textContent=LN(c)+' · loop';$('#clipEd').style.setProperty('--c',c.color);
  $('#ceNoteCtl').style.display=ED.kind==='note'?'flex':'none';
  $('#ceScale button[data-c="0"]').textContent=tr('ed.scaleOf',{key:keyName()});
  buildEdChips();buildEd();edMark();
  $('#clipEd').classList.add('open');
}
function buildEdChips(){
  const c=cols[ED.ci],t=$('#ceTarget');t.innerHTML='';
  for(let i=0;i<4;i++){
    const b=document.createElement('button');b.className='hw chip';b.textContent=tr('sess.my',{n:i+1});
    if(userPats[c.key][i])b.classList.add('filled');
    if(ED.target===i)b.classList.add('sel');
    b.onclick=()=>{ED.target=i;buildEdChips()};
    t.appendChild(b);
  }
  const f=$('#ceFrom');f.innerHTML='';
  const add=(label,pat)=>{const b=document.createElement('button');b.className='hw chip';b.textContent=label;b.onclick=()=>{ED.len=pat?(pat.len||16):ED.len;ED.bar=0;loadInto(c,pat);buildEd()};f.appendChild(b)};
  add(tr('ed.empty'),null);
  for(let i=0;i<8;i++){const p=getPat(c,i);if(p&&Array.isArray(p.data))add(i<4?String(i+1):'M'+(i-3),p)}
}
function buildEd(){
  $('#edGrid').style.setProperty('--cc',cols[ED.ci].color);
  if(ED.kind==='note')buildNoteGrid();else buildEdGrid();
  refreshEdCtl();
}
function refreshEdCtl(){
  $('#ceLen').querySelectorAll('button').forEach(b=>b.classList.toggle('on',+b.dataset.l===ED.len));
  $('#ceBar').querySelectorAll('button').forEach(b=>{b.classList.toggle('on',+b.dataset.b===ED.bar);b.disabled=+b.dataset.b>=ED.len/16});
  $('#ceScale').querySelectorAll('button').forEach(b=>b.classList.toggle('on',(+b.dataset.c===1)===ED.chrom));
}
function buildEdGrid(){
  const c=cols[ED.ci],g=$('#edGrid');g.innerHTML='';ED.cells=c.rows.map(()=>[]);
  const pages=ED.len/16;if(ED.page==null||ED.page>=pages)ED.page=0;
  g.classList.add('stepseq');
  const bar=document.createElement('div');bar.className='sqbar';
  bar.innerHTML='<div class="sqmode"><button data-m="on">'+tr('ed.on')+'</button><button data-m="vel">'+tr('ed.vel')+'</button></div><div class="sqpages"></div><button class="sqfollow">'+tr('ed.follow')+'</button>';
  bar.querySelectorAll('.sqmode button').forEach(b=>{b.classList.toggle('sel',b.dataset.m===(ED.mode||'on'));b.onclick=()=>{ED.mode=b.dataset.m;buildEdGrid()}});
  const pg=bar.querySelector('.sqpages');
  for(let p=0;p<4;p++){const b=document.createElement('button');b.className='sqpg'+(p===ED.page?' sel':'')+(p>=pages?' off':'');b.textContent=p+1;
    const has=p<pages&&ED.grid.some(row=>row.slice(p*16,p*16+16).some(v=>v>0));if(has)b.classList.add('has');
    b.onclick=()=>{if(p>=pages)return;ED.page=p;buildEdGrid()};pg.appendChild(b)}
  const fo=bar.querySelector('.sqfollow');fo.classList.toggle('sel',ED.follow!==false);fo.style.display=pages>1?'':'none';fo.onclick=()=>{ED.follow=ED.follow===false;buildEdGrid()};
  g.appendChild(bar);
  const wrap=document.createElement('div');wrap.className='sqgrid'+(ED.mode==='vel'?' vel':'');
  c.rows.forEach((row,r)=>{
    const line=document.createElement('div');line.className='sqrow';
    const lb=document.createElement('span');lb.className='sqname';lb.textContent=c.rows.length>1?row.l:LN(c);line.appendChild(lb);
    for(let k=0;k<16;k++){
      const i=ED.page*16+k,v=ED.grid[r][i]||0,e=document.createElement('button');
      e.className='cell sqs'+(k%4===0?' beat':'')+(v?' on':'');e.style.setProperty('--v',(v/VMAX).toFixed(3));
      e.dataset.r=r;e.dataset.i=i;e.innerHTML='<i></i>';
      line.appendChild(e);ED.cells[r][i]=e;
    }
    wrap.appendChild(line);
  });
  const ru=document.createElement('div');ru.className='sqrow sqrule';ru.innerHTML='<span></span>'+Array.from({length:16},(_,k)=>'<b>'+(k%4===0?(ED.page*4+k/4+1):'')+'</b>').join('');
  wrap.appendChild(ru);
  g.appendChild(wrap);ED.lastPos=-1;
}
function buildNoteGrid(){
  const c=cols[ED.ci],g=$('#edGrid');g.innerHTML='';g.classList.remove('stepseq');buildRows(c);
  ED.cells=ED.rows.map(()=>[]);ED.lastPos=-1;
  const wrap=document.createElement('div');wrap.className='nroll';
  ED.rows.forEach((m,r)=>{
    const line=document.createElement('div');line.className='nrow'+(isRoot(m)?' root':'');
    const lb=document.createElement('span');lb.textContent=nName(m);line.appendChild(lb);
    for(let k=0;k<16;k++){
      const i=ED.bar*16+k,e=document.createElement('button');
      e.className='ncell'+(k%4===0?' beat':'');e.dataset.r=r;e.dataset.i=i;
      line.appendChild(e);ED.cells[r][i]=e;
    }
    wrap.appendChild(line);
  });
  g.appendChild(wrap);paintNotes();
}
function paintNotes(){
  const sel=ED.sel&&ED.notes.includes(ED.sel)?ED.sel:null;if(!sel)ED.sel=null;
  ED.cells.forEach((row,r)=>{const m=ED.rows[r];row.forEach((e,i)=>{
    const n=noteAt(m,i);
    e.classList.toggle('on',!!n);e.classList.toggle('st',!!n&&i===n.s);e.classList.toggle('end',!!n&&i===n.s+n.l-1);
    e.classList.toggle('sel',!!n&&n===sel);
  })});
  const d=document.querySelectorAll('.rldel');d.forEach(b=>b.disabled=!sel);
}
// ---------- notas como numa DAW (piano roll e editor de notas) ----------
// toque no vazio cria a nota (com o último tamanho usado); toque na nota marca; dois toques apagam;
// arrastar pelo meio move no tempo e na altura; pelas pontas estica o começo ou o fim.
// No toque, dois dedos rolam a grade; um dedo nos nomes das notas também rola (o navegador cuida).
ED.sel=null;ED.lastLen=1;
const TAP=7,DBL=350;
function playNote(m){if(ED.ci>=0)engine.send({type:'note.play',lane:cols[ED.ci].key,note:m})}
function cellBox(r,i){const e=ED.cells[r]&&ED.cells[r][i];return e?e.getBoundingClientRect():null}
// zona da nota tocada: 'l' (começo), 'r' (fim) ou 'm' (meio)
function zoneOf(n,r,x){
  const a=cellBox(r,n.s),b=cellBox(r,n.s+n.l-1);if(!a||!b)return 'm';
  const w=b.right-a.left,z=Math.min(14,w/3);
  if(x-a.left<z)return 'l';
  if(b.right-x<z)return 'r';
  return 'm';
}
// ao soltar: a nota mexida tira o que ficou embaixo dela (uma nota por vez no baixo e no lead)
function settle(n){
  if(!n||!ED.notes.includes(n))return;
  const same=o=>o!==n&&(isMono()||o.m===n.m),e=n.s+n.l;
  ED.notes=ED.notes.filter(o=>!(same(o)&&o.s>=n.s&&o.s<e));
  ED.notes.forEach(o=>{if(same(o)&&o.s<n.s&&o.s+o.l>n.s)o.l=n.s-o.s});
}
function delSel(){
  const n=ED.sel;if(!n||!ED.notes.includes(n))return false;
  ED.notes.splice(ED.notes.indexOf(n),1);ED.sel=null;paintNotes();syncPreview();return true;
}
function noteGrid(g){
  const pts=new Map();let G=null,last={n:null,t:0};
  const hit=(x,y)=>{const e=document.elementFromPoint(x,y),c=e&&e.closest?e.closest('.ncell'):null;return c&&g.contains(c)?c:null};
  const rowAtY=y=>{let best=-1,bd=1e9;ED.cells.forEach((row,r)=>{const e=row.find(Boolean);if(!e)return;const b=e.getBoundingClientRect(),d=y<b.top?b.top-y:y>b.bottom?y-b.bottom:0;if(d<bd){bd=d;best=r}});return best};
  const colAtX=(r,x)=>{const row=ED.cells[r];if(!row)return -1;let best=-1,bd=1e9;row.forEach((e,i)=>{if(!e)return;const b=e.getBoundingClientRect(),d=x<b.left?b.left-x:x>b.right?x-b.right:0;if(d<bd){bd=d;best=i}});return best};
  const cancel=()=>{if(G&&G.snap){ED.notes=G.snap;ED.sel=G.sel0;paintNotes();syncPreview()}G=null};
  g.addEventListener('pointerdown',e=>{
    if(ED.kind!=='note')return;
    pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(e.pointerType==='touch'&&pts.size>=2){ // dois dedos: desfaz o que o primeiro começou e rola
      cancel();const ys=[...pts.values()].map(p=>p.y);G={scroll:true,y0:ys.reduce((a,b)=>a+b,0)/ys.length,top0:g.scrollTop};e.preventDefault();return}
    if(e.button>0)return;
    const el=hit(e.clientX,e.clientY);if(!el)return;
    e.preventDefault();try{g.setPointerCapture(e.pointerId)}catch(_){}
    const r=+el.dataset.r,i=+el.dataset.i,m=ED.rows[r];
    // cópia das notas para desfazer se um segundo dedo encostar (a nota marcada aponta para a cópia)
    G={id:e.pointerId,x0:e.clientX,y0:e.clientY,r0:r,i0:i,moved:false,snap:ED.notes.map(n=>({...n})),sel0:null};
    G.snap.forEach((c,k)=>{if(ED.notes[k]===ED.sel)G.sel0=c});
    let n=noteAt(m,i);
    // perto da ponta direita da nota marcada (no vazio logo depois dela) também estica
    if(!n&&ED.sel&&ED.sel.m===m&&i===ED.sel.s+ED.sel.l){const b=cellBox(r,ED.sel.s+ED.sel.l-1);if(b&&e.clientX-b.right<12){n=ED.sel;G.zone='r'}}
    if(n){
      G.n=n;G.zone=G.zone||zoneOf(n,r,e.clientX);G.s0=n.s;G.l0=n.l;G.m0=n.m;G.wasSel=ED.sel===n;
      ED.sel=n;if(G.zone==='m')playNote(n.m);
    }else{
      const l=Math.max(1,Math.min(ED.lastLen||1,ED.len-i));
      n={m,s:i,l};ED.notes.push(n);ED.sel=n;G.n=n;G.zone='r';G.s0=i;G.l0=l;G.m0=m;G.made=true;playNote(m);
    }
    paintNotes();syncPreview();
  });
  g.addEventListener('pointermove',e=>{
    if(pts.has(e.pointerId))pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(!G){ // mouse sem botão: o cursor mostra o que o arrasto vai fazer
      if(e.pointerType==='mouse'&&ED.kind==='note'){const el=hit(e.clientX,e.clientY);let c='';
        if(el){const r=+el.dataset.r,n=noteAt(ED.rows[r],+el.dataset.i);if(n){const z=zoneOf(n,r,e.clientX);c=z==='m'?'grab':'ew-resize'}}
        if(g.style.cursor!==c)g.style.cursor=c}
      return}
    if(G.scroll){const ys=[...pts.values()].map(p=>p.y),y=ys.reduce((a,b)=>a+b,0)/ys.length;g.scrollTop=G.top0-(y-G.y0);return}
    if(e.pointerId!==G.id)return;
    if(!G.moved&&Math.hypot(e.clientX-G.x0,e.clientY-G.y0)<TAP)return;
    G.moved=true;
    const n=G.n,r=G.zone==='m'?rowAtY(e.clientY):G.r0,i=colAtX(r<0?G.r0:r,e.clientX);if(i<0)return;
    let ch=false;
    if(G.zone==='m'){
      const s=Math.max(0,Math.min(ED.len-n.l,G.s0+(i-G.i0))),m=r>=0?ED.rows[r]:n.m;
      if(m!==n.m){n.m=m;playNote(m);ch=true}
      if(s!==n.s){n.s=s;ch=true}
    }else if(G.zone==='r'){
      const l=Math.max(1,Math.min(ED.len-n.s,i-n.s+1));if(l!==n.l){n.l=l;ch=true}
    }else{
      const end=G.s0+G.l0,s=Math.max(0,Math.min(end-1,i));if(s!==n.s){n.s=s;n.l=end-s;ch=true}
    }
    if(ch){paintNotes();syncPreview()}
  });
  const up=e=>{
    pts.delete(e.pointerId);
    if(!G)return;
    if(G.scroll){if(!pts.size)G=null;return}
    if(e.pointerId!==G.id)return;
    if(e.type==='pointercancel'){cancel();return}
    const n=G.n,now=performance.now();
    if(!G.moved&&!G.made){ // toque sem arrastar numa nota: marca; dois toques seguidos apagam
      if(last.n===n&&now-last.t<DBL&&G.wasSel){delSel();last={n:null,t:0};G=null;return}
      last={n,t:now};
    }else last={n:G.made?n:null,t:G.made?now:0};
    if(G.moved&&G.zone!=='m')ED.lastLen=n.l;
    if(G.made&&!G.moved)ED.lastLen=n.l;
    settle(n);G=null;paintNotes();syncPreview();
  };
  ['pointerup','pointercancel'].forEach(ev=>g.addEventListener(ev,up));
  g.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')g.style.cursor=''});
}
function setCell(el,v){
  const r=+el.dataset.r,i=+el.dataset.i;if(ED.grid[r][i]===v)return;
  const was=ED.grid[r][i];ED.grid[r][i]=v;el.classList.toggle('on',!!v);el.style.setProperty('--v',(v/VMAX).toFixed(3));if(v&&!was)engine.send({type:'drum.play',lane:cols[ED.ci].key,row:r,velocity:v});syncPreview();
}
function velAt(el,y){const b=el.getBoundingClientRect();return Math.max(.1,Math.min(VMAX,(1-(y-b.top)/b.height)*VMAX))}
function cellAt(x,y){const e=document.elementFromPoint(x,y);const c=e&&e.closest?e.closest('.cell,.ncell'):null;return c&&c.closest('#edGrid')?c:null}
const edg=$('#edGrid');
edg.addEventListener('pointerdown',e=>{
  const el=cellAt(e.clientX,e.clientY);if(!el)return;e.preventDefault();
  if(ED.kind==='note')return; // notas: noteGrid
  const cur=ED.grid[+el.dataset.r][+el.dataset.i];
  if(ED.mode==='vel'){painting={vel:true};setCell(el,Math.round(velAt(el,e.clientY)*20)/20);return}
  painting=cur?0:1;setCell(el,painting);
});
edg.addEventListener('pointermove',e=>{
  if(painting===null)return;const el=cellAt(e.clientX,e.clientY);if(!el)return;
  if(ED.kind==='note')return;if(painting&&painting.vel){setCell(el,Math.round(velAt(el,e.clientY)*20)/20)}else setCell(el,painting);
});
['pointerup','pointercancel'].forEach(ev=>window.addEventListener(ev,()=>{painting=null}));
noteGrid(edg);
$('#ceLen').querySelectorAll('button').forEach(b=>b.onclick=()=>{
  const c=cols[ED.ci],nl=+b.dataset.l;if(nl===ED.len)return;
  if(ED.kind==='note'){
    ED.notes=ED.notes.filter(n=>n.s<nl);ED.notes.forEach(n=>n.l=Math.min(n.l,nl-n.s));
    if(ED.bar>=nl/16)ED.bar=0;
  }else{ED.grid=c.rows.map((_,r)=>Array.from({length:nl},(_,i)=>ED.grid[r][i]||0));if(nl>ED.len){for(let r=0;r<ED.grid.length;r++)for(let i=ED.len;i<nl;i++)ED.grid[r][i]=ED.grid[r][i%ED.len]||0}if(ED.page>=nl/16)ED.page=0}
  ED.len=nl;syncPreview();buildEd();
});
$('#ceBar').querySelectorAll('button').forEach(b=>b.onclick=()=>{const v=+b.dataset.b;if(v>=ED.len/16)return;ED.bar=v;buildEd()});
$('#ceScale').querySelectorAll('button').forEach(b=>b.onclick=()=>{ED.chrom=+b.dataset.c===1;buildEd()});
$('#cePrev').onclick=()=>{
  engine.send({type:'audio.unlock'});ED.prev=!ED.prev;$('#cePrev').classList.toggle('on',ED.prev);
  const c=cols[ED.ci];
  if(ED.prev){syncPreview();engine.send({type:'clip.preview',lane:c.key,pattern:ED.pat});if(!playing)engine.send({type:'transport.play'})}else engine.send({type:'clip.preview',lane:c.key,pattern:null});
};
$('#ceClear').onclick=()=>{
  const c=cols[ED.ci];
  if(ED.kind==='note')ED.notes=[];else ED.grid=c.rows.map(()=>Array(ED.len).fill(0));
  syncPreview();buildEd();
};
function closeClipEditor(){
  if(ED.ci>=0)engine.send({type:'clip.preview',lane:cols[ED.ci].key,pattern:null});
  ED.ci=-1;ED.prev=false;$('#clipEd').classList.remove('open');
}
$('#ceCancel').onclick=()=>askEdLeave(closeClipEditor,()=>$('#ceSave').click());
$('#ceDel').onclick=()=>{
  const c=cols[ED.ci];userPats[c.key][ED.target]=null;
  engine.send({type:'clip.clear',lane:c.key,slot:4+ED.target}); // se estava tocando ou na fila, sai
  saveUser();LATE.userVer++;refreshPads();closeClipEditor();flash(tr('ed.deleted'),false);
};
$('#ceSave').onclick=()=>{
  const c=cols[ED.ci],data=curData();
  if(!data.length){flash(tr('ed.emptyLoop'),false);return}
  userPats[c.key][ED.target]={name:'Meu '+(ED.target+1),len:ED.len,data,syn:ED.syn};
  saveUser();LATE.userVer++;refreshPads();flash(tr('ed.saved',{n:ED.target+1}),false);closeClipEditor();
};


export { ED, LN, askEdLeave, buildEdGrid, buildRows, closeClipEditor, curData, delSel, edMark, firstEmpty, inScale, isChordT, isMono, isRoot, keyName, loadInto, nName, noteGrid, openClipEditor, paintNotes, syncPreview };
