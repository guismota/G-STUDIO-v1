import { EL, ES, PQ, REC, ctx, emit, emitClips, inVoice, initAudio, lanePat, metClick, nbOf, playCol, pm2, pmN, recNotes, stopLaneSrc, styleOf } from '../app/all.js';
// ---------- Relógio ----------
function applyQueues(free){
  let ch=false;
  EL.cols.forEach(c=>{
    if(c.queued===null)return;
    const cp=c.active>=0?lanePat(c,c.active):null,np=c.queued>=0?lanePat(c,c.queued):null;
    const nb=Math.max(cp?nbOf(cp):1,np?nbOf(np):1);
    if(!free&&nb>1&&pmN(ES.bar-ES.barOff,nb)!==0)return;
    c.active=c.queued;c.queued=null;ch=true;
  });
  if(ch)emitClips();
}
function qHit(st,mb){const L=ES.cfg.launch;return L==='beat'?true:L==='2bar'?(st===0&&pm2(mb)===0):st===0}
function qSteps(){const L=ES.cfg.launch,s=ES.step;if(L==='beat')return (4-s%4)%4;let n=(16-s)%16;if(L==='2bar'){const mb=ES.bar-ES.barOff+(s>0?1:0);if(pm2(mb)===1)n+=16}return n}
function tick(){
  while(ES.nextTime<ctx.currentTime+.18){
    const sd=60/ES.bpm/4,mb=ES.bar-ES.barOff;
    if((ES.met||mb<0)&&ES.step%4===0)inVoice(metClick,null,[ES.nextTime,ES.step===0]);
    if(mb>=0){
      if(ES.step%4===0&&qHit(ES.step,mb))applyQueues(ES.cfg.launch==='beat');
      if(ES.step===0){if(ES.screen==='novo')EL.all.forEach(c=>{if(c.group==='novo'&&c.lsrc&&c.active<0)stopLaneSrc(c,ES.nextTime)})}
      if(ES.step%4===0&&EL.cols.some(c=>c.active>=0))PQ.push({t:ES.nextTime,v:.4});
      const sw=(ES.step%2===1&&ES.cfg.swing)?(styleOf(ES.genre).swing||0)*sd:0;
      EL.cols.forEach(c=>playCol(c,ES.step,ES.nextTime+sw));
      if(REC.on)EL.cols.forEach(c=>recNotes(c,ES.step,ES.nextTime+sw)); // MIDI da gravação: as notas na grade, sem a variação de execução
    }
    ES.uiQ.push({t:ES.nextTime,s:ES.step,b:mb});
    ES.nextTime+=sd;ES.step++;if(ES.step===16){ES.step=0;ES.bar++}
  }
}
function startTransport(countIn,at){
  ES.step=0;ES.bar=0;ES.barOff=countIn?1:0;ES.nextTime=at&&at>ctx.currentTime+.03?at:ctx.currentTime+.06;ES.tT0=ES.nextTime;ES.playing=true;EL.all.forEach(c=>{c.lastM=null});
  clearInterval(ES.timer);ES.timer=setInterval(tick,25);tick();emit({type:'transport.state',playing:true});
}
// pausa (keep=true): para o relógio mas mantém os loops escolhidos para voltar de onde estava; sem keep, zera tudo
function stopTransport(keep){
  clearInterval(ES.timer);ES.playing=false;EL.all.forEach(c=>{if(c.group==='novo')stopLaneSrc(c)});ES.uiQ.length=0;PQ.length=0;
  if(keep)EL.all.forEach(c=>{if(c.queued!==null){c.active=c.queued;c.queued=null}c.preview=null});
  else{ES.scene=-1;EL.all.forEach(c=>{c.active=-1;c.queued=null;c.preview=null})}
  emitClips();
  emit({type:'transport.state',playing:false});
}
function clipTap(lane,pi){ // solta (ou tira) o loop no tempo certo
  initAudio();ES.scene=-1;
  const c=EL.cols.find(x=>x.key===lane);if(!c)return;
  if(!ES.playing){c.active=pi;c.queued=null;startTransport();emitClips();return}
  const target=c.queued!==null?c.queued:c.active;
  const nt=target===pi?-1:pi;
  c.queued=(nt===c.active)?null:nt;emitClips();
}
function stopAll(){if(!ES.playing){ES.scene=-1;EL.cols.forEach(c=>{c.active=-1;c.queued=null});emitClips();return}EL.cols.forEach(c=>{c.queued=(c.active===-1)?null:-1});emitClips()}
// solta uma cena: a tela manda o slot de cada linha (-1 = desligada); quando a cena entra de fato, avisa (scene.fired)
function sceneLaunch(c){
  initAudio();ES.scene=c.index;
  const slot=l=>{const v=c.lanes[l.key];return Number.isInteger(v)?v:-1};
  if(!ES.playing){EL.cols.forEach(l=>{l.active=slot(l);l.queued=null});startTransport();emitClips();emit({type:'scene.fired',index:c.index});return}
  EL.cols.forEach(l=>{const v=slot(l);l.queued=(v===l.active)?null:v});emitClips();
  const sd=60/ES.bpm/4,tb=ES.nextTime+qSteps()*sd,dl=Math.max(0,(tb-ctx.currentTime+(ctx.outputLatency||0))*1000);
  clearTimeout(sceneLaunch._t);sceneLaunch._t=setTimeout(()=>{if(ES.scene===c.index&&ES.playing)emit({type:'scene.fired',index:c.index})},dl);
}
export { clipTap, sceneLaunch, startTransport, stopAll, stopTransport };
