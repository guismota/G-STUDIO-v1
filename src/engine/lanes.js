import { ES, STYLES, ctx, emit, ensureGain, routeAll, stopLaneSrc } from '../app/all.js';
// ---------- linhas do motor (parte A3 do motor em C++, 1.7.10.7) ----------
// A cópia das linhas que é só do motor: o que a tela descreve (lanes.sync: tipo, grupo, som, volume, mudo, solo e os 4
// loops de fábrica das linhas que não seguem o gênero) e o que é do próprio motor (loop tocando e na fila, loop em
// edição, nós de áudio). Nenhum objeto é dividido com a tela: tudo chega copiado, como vai chegar ao motor em C++.
const EL={map:new Map(),all:[],view:null,cols:[]}; // view: chaves das linhas na tela; cols: as linhas da tela, na ordem dela
const copy=x=>x==null?null:JSON.parse(JSON.stringify(x));
const laneOf=k=>EL.map.get(k);
function setCols(){EL.cols=EL.view?EL.view.map(laneOf).filter(Boolean):EL.all.filter(l=>l.group==='main')}
// a lista inteira de linhas: as que continuam mantêm o que estão tocando; as novas entram paradas; as que saíram da
// lista param de receber notas e são desligadas depois que o rabo do som acaba
function lanesSync(defs){
  const old=EL.map;EL.map=new Map();
  EL.all=defs.map(d=>{
    let l=old.get(d.key);if(!l||l.type!==d.type)l={active:-1,queued:null,preview:null,gain:null,lastM:null};
    EL.map.set(d.key,Object.assign(l,{key:d.key,type:d.type,kind:d.kind,group:d.group,src:d.src,smp:d.smp,bars:d.bars,lbpm:d.lbpm,rows:copy(d.rows),base:copy(d.base),vol:d.vol,muted:!!d.muted,solo:!!d.solo}));
    return l;
  });
  old.forEach((l,k)=>{if(EL.map.get(k)!==l&&l.gain)setTimeout(()=>laneCut(l),4000)});
  setCols();
  if(ctx){EL.all.forEach(ensureGain);routeAll()}
}
function lanesView(c){
  ES.screen=c.screen;EL.view=c.lanes.slice();setCols();
  if(c.reset){ES.scene=-1;EL.all.forEach(l=>{l.solo=false});if(ctx)EL.all.forEach(ensureGain)} // trocou de tela: sem solo e sem cena
}
function laneCut(l){if(!l.gain)return;try{l.gain.disconnect()}catch(e){}try{l.post.disconnect()}catch(e){}l.gain=null}
function laneRemove(c){
  const l=laneOf(c.lane);if(!l)return;
  if(c.stopSource)stopLaneSrc(l);
  laneCut(l);EL.map.delete(c.lane);EL.all=EL.all.filter(x=>x!==l);setCols();
}
// gênero em uso pelo motor: o Criar novo não é um gênero (as linhas trazem o seu som e os seus loops); sem outro, vale o House
const BLANK={snd:STYLES.house.snd,swing:0,p:{}};
const styleOf=k=>k==='novo'?BLANK:STYLES[k];
// loops: 0 a 3 de fábrica (do gênero, ou os da própria linha), 4 a 7 do usuário
function lanePat(l,i){
  if(i<0)return null;
  if(i<4)return (l.base||styleOf(ES.genre).p[l.type]||[])[i]||null;
  const u=l.user||ES.user[l.key];return u?u[i-4]||null:null; // l.user: linha da prévia de um gênero do usuário, que traz os seus
}
// apagaram um loop do usuário: se estava tocando ou na fila, sai
function clipClear(c){const l=laneOf(c.lane);if(!l)return;if(l.active===c.slot)l.active=-1;if(l.queued===c.slot)l.queued=null;emitClips()}
// o que está tocando e na fila em cada linha, e a cena ativa
function emitClips(){const o={};EL.all.forEach(c=>{o[c.key]={active:c.active,queued:c.queued}});emit({type:'clips',scene:ES.scene,lanes:o})}
export { EL, clipClear, copy, emitClips, laneOf, lanePat, laneRemove, lanesSync, lanesView, styleOf };
