import { LATE } from '../app/late.js';
import { $, CC0, GENRES, LANECAT, LIBM, LIMITE_LINHAS, NOVO, NOVO_STY, NV, STYLES, TYPES, XCATN, XS, bkClose, bkSheet, buildSession, engine, fmtNum, guessHit, linhasCheias, nm, novoFill, novoLane, novoLoadDraft, openNovoSession, playing, previewPlay, refreshPads, saveAsGenre, saveNovo, saveUser, screen, sortByKind, stopPreview, syncLanes, tr, undoReset, userPats, xRender, xToast } from '../app/all.js';
// ---------- IndexedDB ----------
var IDBP=null;
function idb(){if(IDBP)return IDBP;IDBP=new Promise((res,rej)=>{try{const r=indexedDB.open('gstudio',1);r.onupgradeneeded=()=>{r.result.createObjectStore('files')};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}catch(e){rej(e)}});return IDBP}
function idbDo(mode,fn){return idb().then(db=>new Promise((res,rej)=>{const tx=db.transaction('files',mode),st=tx.objectStore('files');const r=fn(st);tx.oncomplete=()=>res(r&&'result' in r?r.result:undefined);tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error)}))}
const idbPut=(id,ab)=>idbDo('readwrite',st=>st.put(ab,id));
const idbGet=id=>idbDo('readonly',st=>st.get(id));
engine.useFiles({get:idbGet,put:idbPut}); // o motor lê e guarda os arquivos de som por aqui
const idbDel=id=>idbDo('readwrite',st=>st.delete(id));
function loadLib(){try{const j=JSON.parse(localStorage.getItem('gstudio_lib'));if(j){LIBM.items=Array.isArray(j.items)?j.items:[];LIBM.folders=Array.isArray(j.folders)?j.folders:[];LIBM.favs=Array.isArray(j.favs)?j.favs:[]}}catch(e){}}
function saveLib(){try{localStorage.setItem('gstudio_lib',JSON.stringify(LIBM))}catch(e){xToast(tr('x.noSpace'))}}

// ---------- itens da biblioteca ----------
function genreName(g){return g==='solomun'?'Afterparty':STYLES[g].name}
function libAll(){
  const out=[];
  LIBM.items.slice().sort((a,b)=>(b.added||0)-(a.added||0)).forEach(u=>out.push(Object.assign({src:'u'},u)));
  CC0.forEach(c=>out.push({id:'c:'+c.f,src:'c',name:c.name,cat:c.cat,kind:'oneshot',h:c.h}));
  GENRES.forEach(G=>{const S=STYLES[G.k];Object.keys(LANECAT).forEach(t=>{const pats=S.p[t]||[];if(!pats.some(Boolean))return;
    out.push({id:'n:'+G.k+':'+t,src:'n',g:G.k,t,name:nm((S.names&&S.names[t])||TYPES[t].name,'ln'),cat:LANECAT[t],kind:'inst',bpm:S.bpm,loops:pats.map(p=>p?nm(p.name):'')})})});
  return out;
}
function libFind(id){return libAll().find(x=>x.id===id)}
function libSub(it){
  if(it.kind==='inst')return genreName(it.g)+' · '+it.bpm+' BPM · '+it.loops.filter(Boolean).length+' loops';
  const a=[it.src==='u'?tr(it.rec?'x.recorded':'x.imported'):'G-STUDIO',XCATN[it.cat]||tr('cat.other')];
  if(it.kind==='loop')a.push('Loop · '+tr(it.bars>1?'x.barN':'x.bar1',{n:it.bars||1})+' · '+Math.round(it.bpm||0)+' BPM');else a.push(tr('x.oneshot')+(it.dur?' · '+fmtNum(it.dur,1)+' s':''));
  return a.join(' · ');
}
function libVisible(){
  const q=XS.q.trim().toLowerCase(),fav=new Set(LIBM.favs);
  let L=libAll();
  const v=XS.view;
  if(v==='fav')L=L.filter(x=>fav.has(x.id));
  else if(v==='mine')L=L.filter(x=>x.src==='u');
  else if(v.startsWith('cat:'))L=L.filter(x=>x.cat===v.slice(4));
  else if(v.startsWith('f:')){const f=LIBM.folders.find(f=>f.id===v.slice(2));const ids=f?f.ids:[];L=ids.map(id=>L.find(x=>x.id===id)).filter(Boolean)}
  if(XS.type!=='all')L=L.filter(x=>x.kind===XS.type);
  if(XS.genre!=='all')L=L.filter(x=>x.src==='n'&&x.g===XS.genre);
  if(q)L=L.filter(x=>(x.name+' '+(x.g?genreName(x.g):'')+' '+(XCATN[x.cat]||'')+' '+(x.kind==='loop'?'loop':'')).toLowerCase().includes(q));
  return L;
}

// ---------- classificação de arquivos importados ----------
function classify(name,dur){
  const n=name.toLowerCase();let cat='other';
  const R=[['vocal',/vox|vocal|voice|voz|acapella|chant|shout|hey|yeah/],['fx',/\bfx\b|riser|impact|sweep|noise|whoosh|uplift|downlift|rise|siren|sirene/],
    ['bass',/bass|baixo|\bsub\b|808|reese/],['drums',/kick|bumbo|\bbd\b|snare|caixa|\bsd\b|clap|palma|hat|hh|chimbal|cymbal|crash|ride|prato|drum|bateria|beat|break|top/],
    ['perc',/perc|conga|bongo|\btom\b|shaker|rim|clave|cowbell|tamb|atabaque|surdo|timbal/],['keys',/pad|chord|acorde|keys|piano|rhodes|organ|orgao|órgão|string/],
    ['synth',/lead|synth|arp|pluck|bell|stab|melod|hook/]];
  for(const [c,re] of R)if(re.test(n)){cat=c;break}
  const mb=/(\d{2,3})\s*bpm/.exec(n)||/(?:^|[^\d])(\d{2,3})(?:[^\d]|$)/.exec(n.replace(/\.[a-z0-9]+$/,''));
  let bpm=mb?+mb[1]:0;if(bpm<70||bpm>180)bpm=0;
  const isLoop=/loop/.test(n)||(bpm&&dur>1.2)||dur>3.5;
  let bars=1;
  if(isLoop){
    if(bpm){bars=Math.max(1,Math.round(dur*bpm/240));}
    else{let best=null;[1,2,4,8,16].forEach(b=>{const t=b*240/dur;if(t>=80&&t<=175){const s=Math.abs(t-124);if(!best||s<best.s)best={b,t,s}}});
      if(best){bars=best.b;bpm=Math.round(best.t*10)/10}else{bars=Math.max(1,Math.round(dur*124/240));bpm=Math.round(bars*240/dur*10)/10}}
  }
  if(cat==='other'&&!isLoop&&dur<1.2)cat='drums';
  return {cat,kind:isLoop?'loop':'oneshot',bpm:bpm||124,bars};
}
const uid=()=>'u:'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
async function importFiles(files){
  engine.send({type:'audio.unlock'});let ok=0,bad=0;const added=[];
  for(const f of files){
    if(f.size>60*1024*1024){bad++;continue}
    try{const ab=await f.arrayBuffer(),id=uid();
      await idbPut(id,ab);
      const r=await engine.request({type:'sample.load',id},'sample.loaded'); // o motor abre e prepara o som
      if(!r.ok){idbDel(id).catch(()=>{});throw new Error('decode')}
      const base=f.name.replace(/\.[a-z0-9]+$/i,'').replace(/[_]+/g,' ').trim().slice(0,40)||tr('x.defName');
      const c=classify(f.name,r.duration);
      LIBM.items.push({id,name:base,cat:c.cat,kind:c.kind,bpm:c.bpm,bars:c.bars,dur:+r.duration.toFixed(2),added:Date.now(),size:f.size});added.push(id);ok++;
    }catch(e){bad++}
  }
  saveLib();
  if(ok){XS.view='mine';XS.type='all';XS.genre='all';XS.q='';$('#xq').value='';XS.flash=added}
  xToast(ok?tr(ok===1?'x.imported1':'x.importedN',{n:ok})+(bad?' · '+tr('x.failedN',{n:bad}):''):tr('x.importFail'));
  xRender();
}

// ---------- audição ----------
function xStopAud(){const a=XS.aud;XS.aud=null;if(a&&a.stop)a.stop();document.querySelectorAll('#explore .on-aud').forEach(e=>e.classList.remove('on-aud'))}
function xAudition(it,li,btn){
  const same=XS.aud&&XS.aud.id===it.id&&XS.aud.li===li;xStopAud();if(same)return;
  engine.send({type:'audio.unlock'});stopPreview();if(playing)engine.send({type:'transport.stop'});
  if(btn)btn.classList.add('on-aud');
  if(it.kind==='inst'){
    const idx=li!=null?li:Math.max(0,it.loops.findIndex(Boolean));
    previewPlay({type:'preview.start',id:'aud:'+it.id,genre:it.g,plan:Array.from({length:4},()=>({[it.t]:idx})),bars:4,end:false,volume:.7},()=>{if(XS.aud&&XS.aud.id===it.id)xStopAud()});
    XS.aud={id:it.id,li,stop:()=>engine.send({type:'preview.stop'})};return;
  }
  const token='a'+(++AUDN);XS.aud={id:it.id,li,token,stop:()=>engine.send({type:'sample.stopAudition'})};
  engine.send({type:'sample.audition',id:it.id,kind:it.kind,token});
}
let AUDN=0;
engine.on('sample.audition',e=>{if(!e.ok&&XS.aud&&XS.aud.token===e.token){xToast(tr('x.unavailable'));xStopAud()}});
engine.on('sample.auditionEnded',e=>{if(XS.aud&&XS.aud.token===e.token)xStopAud()});


// ---------- adicionar à página em branco ----------
function novoAdd(it){
  if(linhasCheias()){xToast(tr('free.full',{n:LIMITE_LINHAS}));return}
  NV.n++;const key=(NV.ctx&&NV.ctx!=='draft'?NV.ctx+'_x':'n')+NV.n;
  let o;
  if(it.kind==='inst')o={key,type:it.t,name:it.name+' · '+genreName(it.g).replace(' House','').replace('Acid Techno','Acid T.'),src:it.g};
  else if(it.kind==='loop')o={key,type:'loopa',name:it.name,smp:it.id,cat:it.cat,lbpm:it.bpm,bars:it.bars};
  else o={key,type:'smp',name:it.name,smp:it.id,cat:it.cat,h:it.h||guessHit(it.name,it.cat)};
  const l=novoLane(o);NOVO.push(l);sortByKind(NOVO);userPats[key]=[null,null,null,null];if(NV.ctx!=='draft')l.upats=userPats[key];
  syncLanes();
  saveNovo();saveUser();
  if(screen==='novo')buildSession();
  xToast(tr('x.addedToPage',{name:l.name}));xRender();
}
function enterNovo(){
  if(playing)engine.send({type:'transport.stop'});
  if(NV.ctx!=='draft')novoLoadDraft();
  NOVO_STY.name=tr('home.new');openNovoSession();
}
// "+" da tela inicial: sempre uma página nova e vazia (pedido do dono). Se o rascunho anterior tiver sons, pergunta antes:
// salvar na tela inicial (abre o rascunho com a janela de salvar), descartar ou cancelar. go(fn) faz a passagem de tela e chama fn.
// Abrir um projeto salvo no Criar novo continua por enterNovo (abre o rascunho que o projeto trouxe).
function draftHasSounds(){
  if(NV.ctx==='draft')return NOVO.length>0;
  try{const j=JSON.parse(localStorage.getItem('gstudio_novo'));return !!(j&&Array.isArray(j.lanes)&&j.lanes.length)}catch(e){return false}
}
function novoBlank(){
  if(playing)engine.send({type:'transport.stop'});
  if(NV.ctx!=='draft')saveNovo(); // estava num gênero do usuário: guarda ele antes
  let old=[];if(NV.ctx==='draft')old=NOVO.map(c=>c.key);else{try{const j=JSON.parse(localStorage.getItem('gstudio_novo'));old=((j&&j.lanes)||[]).map(o=>o&&o.key)}catch(e){}}
  novoFill({},'draft');old.forEach(k=>{if(k)delete userPats[k]});saveNovo();saveUser();
  NOVO_STY.name=tr('home.new');openNovoSession();undoReset();
}
function newNovo(go){
  if(!draftHasSounds()){go(novoBlank);return}
  bkSheet(tr('home.new'),'','<div class="bkmsg"><span>'+tr('novo.draft.msg')+'</span></div>',
    [{l:tr('ui.cancel'),f:bkClose},
     {l:tr('novo.draft.discard'),dz:true,f:()=>{bkClose();go(novoBlank)}},
     {l:tr('novo.draft.save'),pri:true,f:()=>{bkClose();go(()=>{enterNovo();saveAsGenre()})}}]);
}
// desfazer: abrir o Criar novo zera o histórico (estava em state/history.js; fica junto da função que modifica)
{const en=enterNovo;enterNovo=function(){const r=en.apply(this,arguments);undoReset();return r}}

// ---------- tom do Criar novo ----------
// nomes das notas e dos modos no idioma do app (em português: Dó, Ré...; em inglês: C, D...)
const NOTE_PT=tr('novo.notes').split(','),MODE_N={minor:tr('novo.mode.minor'),dorian:tr('novo.mode.dorian'),phrygian:tr('novo.mode.phrygian')};
function updNvKey(){const b=$('#nvKey');if(b)b.innerHTML='<small>'+tr('novo.key.lbl')+'</small> '+NOTE_PT[NV.root]+' '+MODE_N[NV.mode]+(NV.auto?'':' <em>'+tr('novo.key.free')+'</em>')}
function openNvKey(){
  const m=$('#nvKeyDlg'),r=m.querySelector('.nkr'),md=m.querySelector('.nkm');r.innerHTML='';md.innerHTML='';
  NOTE_PT.forEach((n,i)=>{const b=document.createElement('button');b.className='hw'+(i===NV.root?' on':'');b.textContent=n;b.onclick=()=>{NV.root=i;nvKeyApply()};r.appendChild(b)});
  Object.keys(MODE_N).forEach(k=>{const b=document.createElement('button');b.className='hw'+(k===NV.mode?' on':'');b.textContent=MODE_N[k];b.onclick=()=>{NV.mode=k;nvKeyApply()};md.appendChild(b)});
  m.querySelector('#nvAuto').checked=NV.auto;m.classList.add('open');
}
function nvKeyApply(){NOVO_STY.key={root:NV.root,mode:NV.mode};NOVO.forEach(c=>{c._tp={}});LATE.userVer++;saveNovo();syncLanes();updNvKey();refreshPads();if($('#nvKeyDlg').classList.contains('open'))openNvKey()}

export { MODE_N, NOTE_PT, classify, enterNovo, genreName, idb, idbDel, idbDo, idbGet, idbPut, importFiles, libAll, libSub, libVisible, loadLib, newNovo, novoAdd, nvKeyApply, openNvKey, saveLib, uid, updNvKey, xAudition, xStopAud };
