import { late } from '../app/late.js';
import { CFG, tr } from '../app/all.js';
late({get UGEN(){return UGEN},set UGEN(v){UGEN=v}});
// ===================== EXPLORAR + CRIAR NOVO =====================
// Biblioteca: instrumentos dos gêneros (4 loops cada), amostras gravadas do G-STUDIO e sons do usuário (importados ou gravados)
var NOVO=[],NV={n:0,root:9,mode:'minor',auto:CFG.autoKey!==false,bpm:124,ctx:'draft'},UGEN=null;
var LIBM={items:[],folders:[],favs:[]};
var XS={open:false,pick:false,view:'all',type:'all',genre:'all',q:'',aud:null,menuId:null};
const XCAT=[['drums','#FFA63D'],['perc','#FF6A3D'],['bass','#6C8BFF'],['keys','#FF3DAE'],['synth','#5CFF8A'],['fx','#C8FF3D'],['vocal','#FFE600'],['other','#BDBDBD']].map(([k,c])=>[k,tr('cat.'+k),c]); // nomes no dicionário (cat.*)
const XCATN=Object.fromEntries(XCAT.map(c=>[c[0],c[1]])),XCATC=Object.fromEntries(XCAT.map(c=>[c[0],c[2]]));
const LANECAT={kick:'drums',clap:'drums',snare:'drums',hat:'drums',ohat:'drums',tom:'perc',perc:'perc',bass:'bass',sub:'bass',chord:'keys',pad:'keys',arp:'synth',lead:'synth',fx:'fx'};
// amostras CC0 que vêm com o app (os nomes ficam no dicionário: cc0.<arquivo>)
const CC0=[
 {f:'bongo_hi',cat:'perc',h:'perc'},{f:'bongo_lo',cat:'perc',h:'perc'},{f:'logdrum',cat:'perc',h:'perc'},
 {f:'conga_hi',cat:'perc',h:'perc'},{f:'conga_mid',cat:'perc',h:'perc'},{f:'conga_lo',cat:'perc',h:'perc'},
 {f:'clap909',cat:'drums',h:'clap'},{f:'palma',cat:'drums',h:'clap'},
 {f:'hat_c',cat:'drums',h:'hat'},{f:'hat_o',cat:'drums',h:'ohat'},
 {f:'ride',cat:'drums',h:'ohat'},{f:'crash',cat:'drums',h:'once'},
 {f:'letsgo',cat:'vocal',h:'once'}].map(c=>({f:c.f,name:tr('cc0.'+c.f),cat:c.cat,h:c.h}));

export { CC0, LANECAT, LIBM, NOVO, NV, UGEN, XCAT, XCATC, XCATN, XS };
