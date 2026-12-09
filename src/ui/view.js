import { $, FXDEF, FXKEYS, LN, TYPES, act, editMode, fxOn, toggleLink, tr } from '../app/all.js';
// ---------- Layouts da sessão: Clássico e Ao vivo ----------
// A troca nasceu na 1.7.11.5 (Clássico, Performance e Edição). Na 1.7.11.8 o dono trocou o Performance e a Edição pelo
// Ao vivo (1.7.11.9): a sessão vira uma mesa, cada linha um canal em pé, com os loops em cima e o fader, o medidor, o
// botão FX e M/S embaixo (versão "A · Mesa" do protótipo, escolhida pelo dono). As linhas são as mesmas do Clássico
// (session.js), só desenhadas de outro jeito pelo CSS 39-layout-ao-vivo.css: toques, MIDI e motor não mudam.
// A escolha fica no corpo da página (body.view-classic, .view-live) e em gstudio_view. Trocar não mexe no som.
// (gstudio_layout é outra coisa: os tamanhos das linhas.) Quem tinha guardado 'perf' ou 'edit' volta ao Clássico.
// O Ao vivo vale só na tela principal (body.sess-sub nas telas Livre e Criar novo, que seguem no Clássico).
const VIEWS=['classic','live'];
let view='classic';
try{const v=localStorage.getItem('gstudio_view');if(VIEWS.includes(v))view=v;else if(v)localStorage.setItem('gstudio_view','classic')}catch(e){}
function setView(v){
  if(!VIEWS.includes(v))return;
  view=v;try{localStorage.setItem('gstudio_view',v)}catch(e){}
  if(v==='live'&&editMode)$('#editTog').click(); // no Ao vivo o modo editar não fica ligado ao trocar
  closeLaneFx();closeLiveMenu();paintView();
}
function paintView(){
  VIEWS.forEach(x=>document.body.classList.toggle('view-'+x,x===view));
  document.querySelectorAll('#viewSel button').forEach(b=>{const on=b.dataset.v===view;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false')});
}
// fader do canal: arrastar para cima ou para baixo (como no Mixer); dois toques voltam ao volume de fábrica
function liveFader(c){
  const el=c.fdEl;let sy=0,sv=0,on=false,last=0;
  el.style.setProperty('--v',String(c.vol));
  el.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();const now=Date.now();
    if(now-last<320){act('lane.volume',c.key,(TYPES[c.type]||{}).vol??.8);last=0;return}
    last=now;on=true;sy=e.clientY;sv=c.vol;try{el.setPointerCapture(e.pointerId)}catch(_){}});
  el.addEventListener('pointermove',e=>{if(!on)return;const h=el.getBoundingClientRect().height||200;
    act('lane.volume',c.key,Math.max(0,Math.min(1,sv+(sy-e.clientY)/h)))});
  const end=()=>{on=false};el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);
}
// botão FX do canal: uma janelinha com os 5 efeitos para ligar e desligar neste canal (o mesmo que o Mixer faz)
let fxPop=null;
function openLaneFx(c,btn){
  if(!fxPop){fxPop=document.createElement('div');fxPop.id='lfxPop';fxPop.setAttribute('role','dialog');document.body.appendChild(fxPop);
    document.addEventListener('pointerdown',e=>{if(fxPop.classList.contains('open')&&!fxPop.contains(e.target)&&!e.target.closest('.lfx'))closeLaneFx()},true);
    window.addEventListener('resize',closeLaneFx)}
  if(fxPop.classList.contains('open')&&fxPop._c===c){closeLaneFx();return}
  closeLiveMenu();
  fxPop._c=c;fxPop.style.setProperty('--c',c.color);
  fxPop.innerHTML='<b></b><div class="lfxl">'+FXKEYS.map(k=>'<button class="hw" data-fx="'+k+'"><i class="fl"></i>'+FXDEF[k].tag+'</button>').join('')+'</div>';
  fxPop.querySelector('b').textContent=LN(c);
  fxPop.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>toggleLink(b.dataset.fx,c)));
  paintLaneFx();fxPop.classList.add('open');btn.classList.add('open');
  const r=btn.getBoundingClientRect(),w=fxPop.offsetWidth,h=fxPop.offsetHeight;
  let top=r.top-h-8;if(top<8)top=r.bottom+8;
  fxPop.style.top=Math.round(top)+'px';fxPop.style.left=Math.round(Math.max(8,Math.min(window.innerWidth-w-8,r.left+r.width/2-w/2)))+'px';
}
function paintLaneFx(){if(!fxPop||!fxPop.classList.contains('open'))return;const c=fxPop._c;fxPop.querySelectorAll('button').forEach(b=>{const on=fxOn(b.dataset.fx,c);b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false')})}
function closeLaneFx(){if(!fxPop||!fxPop.classList.contains('open'))return;fxPop.classList.remove('open');document.querySelectorAll('.lfx.open').forEach(b=>b.classList.remove('open'))}
// menu do Ao vivo (≡): os botões da fileira das abas que saem da tela; cada item aperta o botão de sempre (escondido)
const MENU=[['sess.undo','#undoBtn'],['sess.redo','#redoBtn'],['live.mixer','#mixBtn'],['live.q','#qBtn'],['sess.save','#saveBtn'],['sess.free','.tabs .tab[data-s="free"]']];
let menuPop=null;
function openLiveMenu(){
  const btn=$('#lvMenu');
  if(!menuPop){menuPop=document.createElement('div');menuPop.id='lvPop';menuPop.setAttribute('role','menu');document.body.appendChild(menuPop);
    document.addEventListener('pointerdown',e=>{if(menuPop.classList.contains('open')&&!menuPop.contains(e.target)&&!e.target.closest('#lvMenu'))closeLiveMenu()},true);
    window.addEventListener('resize',closeLiveMenu)}
  if(menuPop.classList.contains('open')){closeLiveMenu();return}
  closeLaneFx();
  menuPop.innerHTML='';
  MENU.forEach(([k,sel])=>{const t=document.querySelector(sel);if(!t)return;const b=document.createElement('button');b.setAttribute('role','menuitem');b.textContent=tr(k);b.disabled=!!t.disabled;
    b.addEventListener('click',e=>{e.stopPropagation();closeLiveMenu();t.click();
      if(sel==='#qBtn'){const p=$('#qPop'),r=btn.getBoundingClientRect();if(p&&p.classList.contains('open')){p.style.top=Math.round(r.bottom+6)+'px';p.style.left=Math.round(Math.max(8,Math.min(window.innerWidth-p.offsetWidth-8,r.left)))+'px'}}});
    menuPop.appendChild(b)});
  menuPop.classList.add('open');btn.classList.add('open');btn.setAttribute('aria-expanded','true');
  const r=btn.getBoundingClientRect();menuPop.style.top=Math.round(r.bottom+6)+'px';menuPop.style.left=Math.round(Math.max(8,Math.min(window.innerWidth-menuPop.offsetWidth-8,r.left)))+'px';
}
function closeLiveMenu(){if(!menuPop||!menuPop.classList.contains('open'))return;menuPop.classList.remove('open');const b=$('#lvMenu');if(b){b.classList.remove('open');b.setAttribute('aria-expanded','false')}}
document.querySelectorAll('#viewSel button').forEach(b=>b.addEventListener('click',()=>act('view.set',b.dataset.v)));
{const b=$('#lvMenu');if(b)b.addEventListener('click',e=>{e.stopPropagation();openLiveMenu()})}
paintView();

export { liveFader, openLaneFx, paintLaneFx, setView };
