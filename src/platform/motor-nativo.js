// Motor em C++ no app de Mac (C4d; antes só no app de teste, B4 a C4c): no app nativo da edição Mac/PC, os comandos do
// protocolo vão para o motor em C++ (evento gsEngine) e os eventos voltam dele (gsEngineEvent). Tocam no motor novo os 11
// gêneros (telas Principal e Livre), o Criar novo e os gêneros do usuário, a prévia da tela inicial, One Shots, gravação,
// sons importados, microfone e efeitos. O motor antigo (JavaScript) continua recebendo o estado (lanes.sync etc.), mas
// fica calado. O site e o iPad pela web não carregam este arquivo. Os pads mostram os loops novos de cada gênero
// (public/motor/<gênero>.json, montados por native/engine/data/*-novo.mjs). Sons do usuário passam em base64 só na primeira vez:
// o motor guarda cada um no disco (motor.sons diz quais já estão lá) e depois eles vão só pelo id. A gravação e o
// microfone voltam por endereço (gsarq/<n>, buscado com fetch), sem base64.
import { ARQ_NATIVO, ES, STYLES, emit, idbDo, engine, fxSyncAll, refreshSlots, setStyle, syncLanes } from '../app/all.js';
import { LATE } from '../app/late.js';
const TESTE=import.meta.env.MODE!=='production'; // app de teste: chave Som (só o dono liga) e medições
const B=()=>window.__JUCE__.backend;
const MN={on:false,out:0,outTypes:{},last:null,wait:null,mute:null,base64:0,doDisco:0,porEndereco:0};
// vai para os dois: a cópia do motor antigo continua certa, mas ele fica sem áudio
const BOTH=new Set(['lanes.sync','lanes.view','lane.remove','lane.stopSource','mixer.volume','mixer.mute','mixer.solo','master.volume','master.pump','master.filter','transport.bpm','settings.set','genre.set','patterns.set','clip.clear']);
const ONLY=new Set(['oneshot.fire','oneshot.volume','rec.start','rec.stop','rec.cancel','rec.discard','sample.load','sample.forget','sample.audition','sample.stopAudition','mic.start','mic.stop','mic.clear','mic.save','mic.play','mic.stopPlay','remix.open','remix.close','remix.reset','remix.filter','remix.gate','remix.pitch','remix.echo','remix.tape','fx.sync','fx.set','transport.play','transport.stop','transport.metronome','clip.tap','clip.stopAll','clips.set','clip.preview','scene.launch','drum.play','note.play','note.on','note.off']);
// o motor novo toca os gêneros prontos nas telas Principal e Livre, e o Criar novo (com os gêneros do usuário); fora deles, o motor antigo
const NATIVOS=['house','deep','vice','acid','acidtechno','techno','solomun','afro','dnb','funk','cumbia'];
const V={genre:'house',screen:'main'};const nat=()=>V.screen==='novo'||V.genre==='novo'||(NATIVOS.includes(V.genre)&&(V.screen==='main'||V.screen==='free'));
const now=()=>performance.timeOrigin+performance.now();
async function ligar(){
  MN.mute=calarAntigo();
  // gêneros que já existem no motor novo (escolhidos pelo dono): os pads mostram os loops novos
  for(const g of NATIVOS){const r=await fetch('motor/'+g+'.json');if(!r.ok)throw new Error('sem motor/'+g+'.json');const d=await r.json();Object.assign(STYLES[g],{p:d.style.p,swing:d.style.swing,bpm:d.style.bpm});STYLES[g].snd.sc=d.style.snd.sc;if(d.style.scenes)STYLES[g].scenes=d.style.scenes}
  Object.assign(STYLES.house,{scenes:[{kick:0,hat:0,perc:1},{kick:0,clap:0,snare:0,hat:0,ohat:0,perc:0,bass:0,chord:0},{perc:1,bass:3,pad:0,chord:2,arp:1,lead:1,fx:0},{kick:1,clap:1,snare:0,hat:2,ohat:0,tom:0,perc:3,bass:0,chord:0,pad:0,arp:0,lead:0,fx:1}]});
  const send0=engine.send;
  const file0=engine.file,RECF={},SENT=new Set();engine.file=id=>RECF[id]||file0(id); // a gravação feita pelo motor novo
  // o arquivo de um som do usuário vai para o motor novo antes do comando que o usa: se o motor já tem a cópia no disco
  // (mesma assinatura), vai só o id; senão vai em base64 e o motor guarda. Espera a lista do disco (motor.sons) até 2 s
  MN.sent=SENT;const DISCO=MN.disco={};let discoOk;const disco=new Promise(r=>{discoOk=r;setTimeout(r,2000)});
  const manda=(id,ab,go)=>{const sig=assinatura(ab);if(DISCO[id]===sig){B().emitEvent('gsEngineFile',{id,sig,disco:true});SENT.add(id);MN.doDisco++;go();return}
    const r=new FileReader();r.onload=()=>{B().emitEvent('gsEngineFile',{id,sig,data:String(r.result).split(',')[1]||''});DISCO[id]=sig;SENT.add(id);MN.base64++;go()};r.readAsDataURL(new Blob([ab]))};
  const comArquivo=(c,go)=>{const id=c.id||'';if(!id.startsWith('u:')||SENT.has(id)){go();return}
    disco.then(()=>ES.files.get(id)).then(ab=>{if(ab)manda(id,ab,go);else go()},go)};
  // os sons do usuário das linhas de som e de loop (Criar novo, gêneros do usuário) vão para o motor novo; ele liga cada um quando chega
  const comArquivos=(lanes,go)=>{const ids=[...new Set((lanes||[]).map(l=>l&&l.smp).filter(x=>typeof x==='string'&&x.startsWith('u:')&&!SENT.has(x)))];let n=ids.length;if(!n){go();return}ids.forEach(id=>comArquivo({id},()=>{if(--n===0)go()}))};
  engine.send=c=>{const t=c.type,was=nat();
    if(t==='preview.start'&&c.lanes){comArquivos(c.lanes,()=>B().emitEvent('gsEngine',c));return} // prévia de um gênero do usuário
    if(t==='lanes.sync')comArquivos(c.lanes,()=>{});
    if(t==='preview.start'){if(NATIVOS.includes(c.genre)&&!c.lanes){const sc=STYLES[c.genre].scenes,n=c.bars||8;B().emitEvent('gsEngine',Object.assign({},c,{plan:c.plan||[...Array(n).keys()].map(b=>sc[Math.min(sc.length-1,b>>1)])}))}else send0(c);return}
    if(t==='preview.stop'||t==='preview.volume'){send0(c);B().emitEvent('gsEngine',c);return}
    if((t==='sample.load'||t==='sample.audition')&&nat()){comArquivo(c,()=>B().emitEvent('gsEngine',c));return}if(t==='genre.set')V.genre=c.genre;if(t==='lanes.view')V.screen=c.screen;
    if(was&&!nat())B().emitEvent('gsEngine',{type:'transport.stop'}); // saiu do House: o motor novo para
    if(was!==nat())setTimeout(()=>fxSyncAll(null),0); // os efeitos vão só para o motor que toca: o outro recebe o estado inteiro na troca
    if(!nat()&&!BOTH.has(t)){send0(c);return}
    if(BOTH.has(t))send0(c);if(BOTH.has(t)||ONLY.has(t))B().emitEvent('gsEngine',c);else if(t!=='audio.unlock'){MN.out++;MN.outTypes[t]=(MN.outTypes[t]||0)+1}};
  let fila=Promise.resolve(); // arquivos buscados no motor, em ordem
  const DISPUTA=new Set(['transport.state','transport.step','pulse','clips','meters','scene.fired']);
  B().addEventListener('gsEngineEvent',l=>{for(const e of l||[]){if(!nat()&&DISPUTA.has(e.type))continue;
    if(e.type==='rec.state'){e.t0=performance.now()+(e.t0In||0);delete e.t0In}
    if(e.type==='motor.sons'){Object.assign(DISCO,e.sons||{});discoOk(); // cópias no disco de sons que não existem mais nas telas saem
      idbDo('readonly',st=>st.getAllKeys()).then(ks=>{const k=new Set(ks),fora=Object.keys(e.sons||{}).filter(id=>!k.has(id));fora.forEach(id=>delete DISCO[id]);if(fora.length)B().emitEvent('gsEngineFile',{limpar:fora})},()=>{});continue}
    if(e.type==='motor.semArquivo'){delete DISCO[e.id];SENT.delete(e.id);comArquivo({id:e.id},()=>{});continue} // a cópia do disco sumiu: vai de novo
    if(e.type==='motor.arquivo'){const fim=u=>{
        if(e.guardar)ES.files.put(e.id,u.buffer).then(()=>{SENT.add(e.id);emit({type:'mic.saved',token:e.token,ok:true,duration:e.duration,size:u.length})},()=>emit({type:'mic.saved',token:e.token,ok:false}));
        else{RECF[e.id]=u.length?new Blob([u],{type:e.mime}):null;if(RECF[e.id]&&e.url&&e.id==='rec:wav')ARQ_NATIVO.set(RECF[e.id],'rec')}};
      if(e.url){MN.porEndereco++;fila=fila.then(()=>fetch(e.url)).then(r=>r.ok?r.arrayBuffer():new ArrayBuffer(0)).catch(()=>new ArrayBuffer(0)).then(b=>fim(new Uint8Array(b)))}
      else{const bin=atob(e.data||''),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);fim(u)}continue}
    if(e.type==='rec.done'){fila.then(()=>emit(e));continue} // a gravação já chegou (busca acima) quando a tela recebe o fim
    if(e.type==='meters'){e.spectrum=espectro(e.sp);delete e.sp;emit(e)}else if(e.type.startsWith('motor.')){MN.last=e;if(MN.wait){const w=MN.wait;MN.wait=null;w(e)}}else emit(e)}});
  B().emitEvent('gsEngineStart',{});if(TESTE)B().emitEvent('gsEngineSound',{on:localStorage.getItem('gs_teste_som')==='1'&&window.GS_MOTOR_AUTO!==1}); // no app de verdade o som está sempre ligado
  MN.on=true;LATE.motorNativo=true;fxSyncAll(null);setStyle(LATE.style||'house');syncLanes();refreshSlots();
}

// assinatura de um som: tamanho e um resumo (FNV-1a) de até 64 mil bytes espalhados pelo arquivo, em base 36
function assinatura(ab){const u=new Uint8Array(ab),n=u.length,p=Math.max(1,Math.floor(n/65536));let h=2166136261;for(let i=0;i<n;i+=p){h^=u[i];h=Math.imul(h,16777619)}return n.toString(36)+'-'+(h>>>0).toString(36)}
// o motor antigo fica calado: a saída de todo áudio da janela passa por um volume zero (se o motor novo não ligar, volta)
function calarAntigo(){
  const BAC=window.BaseAudioContext||window.AudioContext,dd=BAC&&Object.getOwnPropertyDescriptor(BAC.prototype,'destination'),gs=[];
  if(dd&&dd.get)Object.defineProperty(BAC.prototype,'destination',{configurable:true,get(){
    if(typeof OfflineAudioContext!=='undefined'&&this instanceof OfflineAudioContext)return dd.get.call(this);
    if(!this._mudoNativo){const g=new GainNode(this,{gain:MN.mute&&MN.mute.solto?1:0});g.connect(dd.get.call(this));this._mudoNativo=g;gs.push(g)}
    return this._mudoNativo}});
  return {gs,solto:false,soltar(){this.solto=true;gs.forEach(g=>{g.gain.value=1})}};
}
// espectro das luzes e do laser: 512 faixas de 0 a 255 (como o analisador do motor antigo), em base64
const SP=new Uint8Array(512);
function espectro(s){if(typeof s!=='string')return SP;const b=atob(s);for(let i=0;i<SP.length&&i<b.length;i++)SP[i]=b.charCodeAt(i);return SP}
let pronto=null;
function iniciarMotorNativo(){if(!pronto)pronto=ligar().catch(e=>{if(MN.mute)MN.mute.soltar();MN.on=false;throw e});return pronto}
export { MN, NATIVOS, iniciarMotorNativo };
