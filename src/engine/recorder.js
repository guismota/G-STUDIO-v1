import { ES, ctx, emit, fin, initAudio, lanePat, metClick, notesAt, pmN, startTransport } from '../app/all.js';
// ---------- Gravação: grava o que sai na master e exporta ----------
const REC={on:false,t0:0,L:[],R:[],len:0,sr:48000,sp:null,z:null,mr:null,mrc:[],mime:'',dst:null,wav:null,m4a:null};
const f2i=a=>{const o=new Int16Array(a.length);for(let i=0;i<a.length;i++){const v=a[i]<-1?-1:a[i]>1?1:a[i];o[i]=v<0?v*32768:v*32767}return o};
function recStart(from){
  initAudio();REC.L=[];REC.R=[];REC.len=0;REC.sr=ctx.sampleRate;REC.wav=null;REC.m4a=null;REC.from=from||0;REC.notes=[];REC.mid=null;REC.bpm=ES.bpm;
  const sp=ctx.createScriptProcessor(4096,2,2);
  sp.onaudioprocess=e=>{if(!REC.on)return;const b=e.inputBuffer;let L=b.getChannelData(0),R=b.numberOfChannels>1?b.getChannelData(1):L;
    const pt=typeof e.playbackTime==='number'?e.playbackTime:ctx.currentTime; // corta o que veio antes da contagem
    if(pt+L.length/REC.sr<=REC.from)return;if(pt<REC.from){const k=Math.floor((REC.from-pt)*REC.sr);L=L.subarray(k);R=R.subarray(k)}
    REC.L.push(f2i(L));REC.R.push(f2i(R));REC.len+=L.length;if(REC.len>REC.sr*60*20)setTimeout(recStop,0)};
  REC.z=ctx.createGain();REC.z.gain.value=0;fin.connect(sp);sp.connect(REC.z);REC.z.connect(ctx.destination);REC.sp=sp;
  REC.mr=null;REC.mrc=[];
  try{if(window.MediaRecorder&&ctx.createMediaStreamDestination){
    const dst=ctx.createMediaStreamDestination();fin.connect(dst);REC.dst=dst;
    const mt=['audio/mp4','audio/aac','audio/webm;codecs=opus','audio/webm'].find(t=>MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(t));
    REC.mr=new MediaRecorder(dst.stream,mt?{mimeType:mt,audioBitsPerSecond:256000}:undefined);REC.mime=REC.mr.mimeType||mt||'audio/mp4';
    REC.mr.ondataavailable=e=>{if(e.data&&e.data.size)REC.mrc.push(e.data)};const go=()=>{try{if(REC.on&&REC.mr.state==='inactive')REC.mr.start(1000)}catch(e){}};const w=(REC.from-ctx.currentTime)*1000;if(w>5)setTimeout(go,w);else go()}}catch(e){REC.mr=null}
  REC.on=true;REC.t0=performance.now()+Math.max(0,(REC.from-ctx.currentTime)*1000);emitRec();
}
function encodeWav(){
  const n=REC.len,sr=REC.sr,buf=new ArrayBuffer(44+n*4),dv=new DataView(buf),w=(o,str)=>{for(let i=0;i<str.length;i++)dv.setUint8(o+i,str.charCodeAt(i))};
  w(0,'RIFF');dv.setUint32(4,36+n*4,true);w(8,'WAVE');w(12,'fmt ');dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,2,true);
  dv.setUint32(24,sr,true);dv.setUint32(28,sr*4,true);dv.setUint16(32,4,true);dv.setUint16(34,16,true);w(36,'data');dv.setUint32(40,n*4,true);
  const out=new Int16Array(buf,44);let k=0;
  for(let c=0;c<REC.L.length;c++){const L=REC.L[c],R=REC.R[c];for(let i=0;i<L.length;i++){out[k++]=L[i];out[k++]=R[i]}}
  return new Blob([buf],{type:'audio/wav'});
}
function recStop(){
  if(REC.cnt){recCancel();return}
  if(!REC.on)return;REC.on=false;
  try{fin.disconnect(REC.sp)}catch(e){}try{REC.sp.disconnect()}catch(e){}try{REC.z.disconnect()}catch(e){}
  const fin2=()=>{REC.wav=REC.len?encodeWav():null;REC.L=[];REC.R=[];recNotesFile();emitRecDone()};
  if(REC.mr&&REC.mr.state!=='inactive'){REC.mr.onstop=()=>{REC.m4a=REC.mrc.length?new Blob(REC.mrc,{type:REC.mime}):null;try{fin.disconnect(REC.dst)}catch(e){}fin2()};REC.mr.stop()}
  else fin2();
  emitRec();
}
// MIDI da gravação (X1): o relógio (tick) chama recNotes a cada 1/16 de cada linha tocando; só conta o que cai depois da
// contagem e antes do fim. No fim, a lista vai para a tela como um arquivo JSON (rec:notas), e a tela monta o .mid
function recNotes(c,s,t){
  if(t<REC.from-1e-4)return;const pat=c.preview||(c.active>=0?lanePat(c,c.active):null);if(!pat||!Array.isArray(pat.data))return;
  const L=pat.len||16,pos=pmN(ES.bar-ES.barOff,Math.max(1,L/16))*16+s;if(pos>=L)return;const sd=60/ES.bpm/4,ms=x=>Math.round(x*1e5)/100,t0=ms(t-REC.from); // ms com 2 casas: as notas caem certinho na grade do .mid
  for(const x of notesAt(c.type,c.kind,pat.data,pos))REC.notes.push([c.key,t0,ms(x.d*sd),x.n,x.v]);
}
function recNotesFile(){const end=REC.len/REC.sr*1000,ev=REC.notes.filter(x=>x[1]<end);REC.notes=[];
  REC.mid=ev.length?new Blob([JSON.stringify({bpm:REC.bpm,ev})],{type:'application/json'}):null;REC.midN=ev.length}
// contagem: 3 cliques no tempo e a gravação entra no próximo tempo
REC.cnt=0;REC.tms=[];
function recCountIn(){
  initAudio();const beat=60/ES.bpm,now=ctx.currentTime;
  let t0=now+.12;if(ES.playing){const n=Math.ceil((now+.06-ES.tT0)/beat);t0=ES.tT0+n*beat}
  const start=t0+3*beat;REC.tms.forEach(clearTimeout);REC.tms=[];
  for(let i=0;i<3;i++){const t=t0+i*beat;metClick(t,i===0);REC.tms.push(setTimeout(()=>{REC.cnt=3-i;emitRec()},Math.max(0,(t-now)*1000)))}
  REC.cnt=3;emitRec();notice('rec.countIn');
  recStart(start);
  if(!ES.playing)startTransport(false,start); // o relógio já entra no tempo certo depois dos 3 cliques
  REC.tms.push(setTimeout(()=>{REC.cnt=0;emitRec();notice('rec.started')},Math.max(0,(start-now)*1000)));
}
function recCancel(){REC.tms.forEach(clearTimeout);REC.tms=[];REC.cnt=0;REC.on=false;
  try{fin.disconnect(REC.sp)}catch(e){}try{REC.sp.disconnect()}catch(e){}try{if(REC.mr&&REC.mr.state!=='inactive')REC.mr.stop()}catch(e){}try{fin.disconnect(REC.dst)}catch(e){}
  emitRec();notice('rec.cancelled')}
// avisos para a tela: estado do botão REC (gravando, contagem) e gravação pronta (os arquivos vão por código: engine.file)
const notice=code=>emit({type:'notice',code});
function emitRec(){emit({type:'rec.state',on:REC.on,count:REC.cnt||0,t0:REC.t0})}
function emitRecDone(){emit({type:'rec.done',seconds:REC.len/REC.sr,mime:REC.mime,wav:REC.wav?{id:'rec:wav',size:REC.wav.size}:null,m4a:REC.m4a?{id:'rec:m4a',size:REC.m4a.size}:null,notes:REC.mid?{id:'rec:notas',count:REC.midN}:null})}
function recFileById(id){return id==='rec:wav'?REC.wav:id==='rec:m4a'?REC.m4a:id==='rec:notas'?REC.mid:null}
export { REC, recCancel, recCountIn, recFileById, recNotes, recStop };
