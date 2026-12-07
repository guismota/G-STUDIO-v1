import { LATE, late } from '../app/late.js';
import { DEF_SCENES, LANE_T, NOVO, NV, STYLES, engine, nm, novoPat, saveNovo } from '../app/all.js';
late({get HW(){return HW},set HW(v){HW=v},get SW(){return SW},set SW(v){SW=v},get cols(){return cols},set cols(v){cols=v},get draft(){return draft},set draft(v){draft=v},get editMode(){return editMode},set editMode(v){editMode=v},get editing(){return editing},set editing(v){editing=v},get freeN(){return freeN},set freeN(v){freeN=v},get saveFree(){return saveFree},set saveFree(v){saveFree=v},get saveScenes(){return saveScenes},set saveScenes(v){saveScenes=v},get saveUser(){return saveUser},set saveUser(v){saveUser=v},get sceneOn(){return sceneOn},set sceneOn(v){sceneOn=v},get scenes(){return scenes},set scenes(v){scenes=v},get screen(){return screen},set screen(v){screen=v},get style(){return style},set style(v){style=v},get userVer(){return userVer},set userVer(v){userVer=v}});
let style='house';

// Instrumentos disponíveis (paleta de quente a frio)
// nome, cor e alturas são da tela; o volume de fábrica e o tipo vêm da tabela comum (shared/lane-types.js)
const TYPES={
 kick:{name:'Kick',color:'#FFA63D'},
 clap:{name:'Clap',color:'#FF6A3D'},
 snare:{name:'Snare',color:'#FF3DAE'},
 hat:{name:'Hi-hat',color:'#C8FF3D'},
 ohat:{name:'Open Hat',color:'#5CFF8A'},
 tom:{name:'Toms',color:'#FFA63D',rows:[{l:'High',f:200},{l:'Mid',f:150},{l:'Low',f:110}]},
 perc:{name:'Perc',color:'#FF6A3D'},
 bass:{name:'Bass',color:'#6C8BFF',range:[28,57]},
 sub:{name:'Sub',color:'#6C8BFF',range:[24,48]},
 chord:{name:'Keys',color:'#FF3DAE',range:[48,76]},
 pad:{name:'Pad',color:'#C8FF3D',range:[45,79]},
 arp:{name:'Arp',color:'#FFA63D',range:[55,88]},
 lead:{name:'Lead',color:'#5CFF8A',range:[64,93]},
 fx:{name:'FX',color:'#FF3DAE',rows:[{l:'Riser',f:1},{l:'Down',f:2},{l:'Impact',f:3},{l:'Reverse',f:4}]},
 smp:{name:nm('Som','ln'),color:'#FFE600',hidden:true},
 loopa:{name:'Loop',color:'#FFE600',hidden:true}
};
for(const t in TYPES)Object.assign(TYPES[t],LANE_T[t]);
function makeLane(type,key,name){
  const T=TYPES[type];
  return {key,type,name:name||T.name,color:T.color,vol:T.vol,kind:T.kind||'drum',rows:T.rows||[{l:T.name}],range:T.range,h:null,
    active:-1,queued:null,muted:false,preview:null,gain:null,padEls:[],padNm:[],padPg:[],pgIdx:-1,cells:[],shown:''};
}
const MAIN=Object.keys(TYPES).filter(t=>!TYPES[t].hidden).map(t=>makeLane(t,t));
// Tela livre: começa vazia e recebe só o que o usuário adicionar
let freeN=0;
const FREE=loadFree();
function loadFree(){
  try{const j=JSON.parse(localStorage.getItem('gstudio_free'));
    if(j&&Array.isArray(j.lanes)){freeN=j.n|0;return j.lanes.filter(l=>l&&TYPES[l.type]&&typeof l.key==='string').map(l=>Object.assign(makeLane(l.type,l.key,String(l.name||'').slice(0,24).replace(/^Baixo/,'Bass').replace(/^Acordes/,'Chords')||null),{h:+l.h||null}))}}catch(e){}
  return [];
}
function saveFree(){try{localStorage.setItem('gstudio_free',JSON.stringify({n:freeN,lanes:FREE.map(l=>({key:l.key,type:l.type,name:l.name,h:l.h}))}))}catch(e){}}
// linhas descritas para o motor (o que ele precisa para montar o áudio de cada uma)
const laneDef=(l,group)=>({key:l.key,type:l.type,kind:l.kind,group,name:l.name,src:l.src||null,smp:l.smp||null,
  bars:l.bars||null,lbpm:l.lbpm||null,rows:l.rows.map(r=>({f:r.f==null?null:r.f})),base:l.src||l.bpats?[0,1,2,3].map(i=>getPat(l,i)):null,vol:l.vol,muted:!!l.muted,solo:!!l.solo});
const laneDefs=()=>ALL().map(l=>laneDef(l,MAIN.includes(l)?'main':FREE.includes(l)?'free':'novo'));
// loops do usuário como eles soam em cada linha (as de um gênero do usuário guardam os seus)
function patDefs(){const u=Object.assign({},userPats);ALL().forEach(l=>{if(l.upats)u[l.key]=l.upats});return u}
// avisa o motor de tudo sobre as linhas: quem muda a lista, o tom, o volume de várias de uma vez etc. chama isto no fim
function syncLanes(){engine.send({type:'lanes.sync',lanes:laneDefs()});engine.send({type:'patterns.set',user:patDefs()});engine.send({type:'lanes.view',screen,lanes:cols.map(c=>c.key)})}
const ALL=()=>MAIN.concat(FREE,(typeof NOVO!=='undefined'&&NOVO)||[]);
// no app de Mac (motor em C++), a Livre e o Criar novo dividem 50 linhas do motor: a 51ª não entra (ficaria muda)
const LIMITE_LINHAS=50;
const linhasCheias=()=>!!LATE.motorNativo&&FREE.length+((typeof NOVO!=='undefined'&&NOVO)||[]).length>=LIMITE_LINHAS;
let screen='main',cols=MAIN;
function sortByKind(a){const d=a.filter(l=>l.kind==='drum'),n=a.filter(l=>l.kind!=='drum');a.length=0;a.push(...d,...n)}

// Loops do usuário (4 por linha)
let userVer=0;
let userPats=loadUser();
function loadUser(){
  const u={};
  try{const j=JSON.parse(localStorage.getItem('looppads_user'));
    if(j&&typeof j==='object')Object.keys(j).forEach(k=>{if(Array.isArray(j[k]))u[k]=[0,1,2,3].map(i=>{const p=j[k][i];return p&&Array.isArray(p.data)&&[16,32,64].includes(p.len)?p:null})})}catch(e){}
  ALL().forEach(l=>{if(!u[l.key])u[l.key]=[null,null,null,null]});
  return u;
}
function saveUser(){try{localStorage.setItem('looppads_user',JSON.stringify(userPats))}catch(e){}engine.send({type:'patterns.set',user:patDefs()});if(typeof NV!=='undefined'&&NV&&NV.ctx&&NV.ctx!=='draft'&&screen==='novo')saveNovo()}
function getPat(c,i){
  if(i<0)return null;
  if(i<4){if(c.src)return novoPat(c,i);if(c.bpats)return c.bpats[i]||null;return (STYLES[style].p[c.type]||[])[i]||null}
  const u=c.upats||userPats[c.key];return u?u[i-4]||null:null;
}

// Tamanhos: largura das colunas e altura das linhas
let LAY=loadLay();
// gw (1.7.9.9): peso das linhas de Drums em relação às de Synth na tela principal, ajustado na linha entre os grupos (null = igual)
function loadLay(){const d={hw:null,sw:null,h:{},rh:null,cw:null,gw:null};try{const j=JSON.parse(localStorage.getItem('gstudio_layout'));if(j){d.hw=+j.hw||null;d.sw=+j.sw||null;d.rh=+j.rh||null;d.cw=+j.cw||null;d.gw=+j.gw||null;if(j.h&&typeof j.h==='object')d.h=j.h}}catch(e){}return d}
function saveLay(){LAY.h={};MAIN.forEach(l=>{if(l.h)LAY.h[l.key]=l.h});try{localStorage.setItem('gstudio_layout',JSON.stringify(LAY))}catch(e){}saveFree()}
MAIN.forEach(l=>{const v=+LAY.h[l.key];if(v)l.h=v});
let HW=LAY.hw||(window.innerWidth<1100?112:190),SW=LAY.sw||176;

// Cenas: 8 por tela; cada uma guarda {linha: slot}
const SC={main:null,free:null};
const OLDK=['kick','clap','snare','hat','ohat','tom','perc','bass','chord','lead'];
function loadScenes(){
  let j=null;try{j=JSON.parse(localStorage.getItem('gstudio_scenes'))}catch(e){}
  const ok=a=>Array.isArray(a)&&a.length===8&&a.every(s=>s===null||(s&&typeof s==='object'&&!Array.isArray(s)));
  SC.main=j&&ok(j.main)?j.main:null;SC.free=j&&ok(j.free)?j.free:Array(8).fill(null);
  if(!SC.main){ // migra o formato antigo (lista por linha)
    let old=null;try{old=JSON.parse(localStorage.getItem('looppads_scenes'))}catch(e){}
    const valid=Array.isArray(old)&&old.length===8;
    SC.main=[...Array(8)].map((_,i)=>{
      if(!valid)return i<4?Object.assign({},DEF_SCENES[i]):null;
      const a=Array.isArray(old[i])&&old[i].length===OLDK.length?old[i]:null;
      if(!a)return null;const o={};OLDK.forEach((key,k)=>{const v=a[k];if(Number.isInteger(v)&&v>=-1&&v<8)o[key]=v});return o;
    });
  }
  // cenas padrão antigas (todas as linhas no mesmo loop) viram as novas
  SC.main=SC.main.map((sc,i)=>{
    if(i<4&&sc&&OLDK.every(k=>sc[k]===i)&&Object.keys(sc).length===OLDK.length)return Object.assign({},DEF_SCENES[i]);
    return sc;
  });
}
loadScenes();
let scenes=SC.main,sceneOn=-1,editMode=false,editing=-1,draft={};
function saveScenes(){try{localStorage.setItem('gstudio_scenes',JSON.stringify(SC))}catch(e){}if(typeof NV!=='undefined'&&NV&&screen==='novo')saveNovo()}

export { ALL, FREE, HW, LAY, LIMITE_LINHAS, MAIN, SC, SW, TYPES, cols, draft, editMode, editing, freeN, getPat, laneDef, laneDefs, linhasCheias, makeLane, patDefs, saveFree, saveLay, saveScenes, saveUser, sceneOn, scenes, screen, sortByKind, style, syncLanes, userPats, userVer };
