import { EL, ES, MA, buildFxAudio, buildMaster, ensureGain, setFilter, setMono, setupMeters, smpDecode, voiceInit } from '../app/all.js';
// ---------- Áudio ----------
// o contexto de áudio e a mesa (saída, mix, filtro, compressor, sidechain) são do motor
let ctx,out,mix,filt,dly,fb,wet,noiseBuf,fin,CMP=null;
let duck=null;
function initAudio(){
  if(ctx){ctx.resume&&ctx.resume();return}
  ctx=new (window.AudioContext||window.webkitAudioContext)();voiceInit();
  const comp=CMP=ctx.createDynamicsCompressor();comp.threshold.value=-10;comp.knee.value=6;comp.ratio.value=20;comp.attack.value=.002;comp.release.value=.15;fin=ctx.createGain();fin.gain.value=.9;safeGuard(comp,fin);fin.connect(ctx.destination);setupMeters();
  out=ctx.createGain();out.gain.value=ES.k.mv;out.connect(ES.cfg.limit?comp:fin);setMono();
  filt=ctx.createBiquadFilter();filt.type='lowpass';filt.Q.value=3;setFilter();
  mix=ctx.createGain();MA.sum=ctx.createGain();MA.sum.connect(filt);filt.connect(out);
  duck=ctx.createGain();duck.connect(mix);
  buildFxAudio();buildMaster();
  EL.all.forEach(ensureGain);
  smpDecode();
  noiseBuf=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
  const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  ctx.resume&&ctx.resume();
  const b=ctx.createBuffer(1,1,22050),s=ctx.createBufferSource();s.buffer=b;s.connect(ctx.destination);s.start(0);
}
// trava final da proteção contra clip (1.7.9.2): o compressor acima é lento para os ataques mais fortes e deixava
// picos passarem (Acid House, padrão 3). Esta curva é idêntica ao sinal até o limite (|x| <= 1 antes do ganho final
// de 0,9) e só arredonda o que passaria dele, até no máximo 0,995 na saída. Abaixo do limite o som sai igual, número
// por número: 0,5 e 2 são exatos e a curva é uma reta nesse trecho (8193 pontos, sem sobreamostragem).
function safeGuard(from,to){
  const N=8193,c=new Float32Array(N),a=1,b=.995/.9;
  for(let i=0;i<N;i++){const x=2*(i/(N-1)*2-1),m=Math.abs(x);c[i]=(m<=a?x:Math.sign(x)*(a+(b-a)*Math.tanh((m-a)/(b-a))))/2}
  const pre=ctx.createGain(),sh=ctx.createWaveShaper(),post=ctx.createGain();pre.gain.value=.5;sh.curve=c;sh.oversample='none';post.gain.value=2;
  from.connect(pre);pre.connect(sh);sh.connect(post);post.connect(to);
}
export { CMP, ctx, duck, filt, fin, initAudio, mix, noiseBuf, out };
