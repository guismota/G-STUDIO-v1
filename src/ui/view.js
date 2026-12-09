import { $, act, editMode } from '../app/all.js';
// ---------- Layouts da sessão: Clássico e Ao vivo ----------
// A troca nasceu na 1.7.11.5 (Clássico, Performance e Edição). Na 1.7.11.8 o dono trocou o Performance e a Edição pelo
// Ao vivo (a sessão como uma mesa, com os canais em pé), que chega na etapa V2; até lá o seletor fica escondido (CSS em
// 02-knobs.css) e a sessão fica no Clássico.
// A escolha fica no corpo da página (body.view-classic, .view-live) e em gstudio_view. Trocar não mexe no som.
// (gstudio_layout é outra coisa: os tamanhos das linhas.) Quem tinha guardado 'perf' ou 'edit' volta ao Clássico.
const VIEWS=['classic','live'];
let view='classic';
try{const v=localStorage.getItem('gstudio_view');if(VIEWS.includes(v))view=v;else if(v)localStorage.setItem('gstudio_view','classic')}catch(e){}
function setView(v){
  if(!VIEWS.includes(v))return;
  view=v;try{localStorage.setItem('gstudio_view',v)}catch(e){}
  if(v==='live'&&editMode)$('#editTog').click(); // no Ao vivo o modo editar não fica ligado ao trocar
  paintView();
}
function paintView(){
  VIEWS.forEach(x=>document.body.classList.toggle('view-'+x,x===view));
  document.querySelectorAll('#viewSel button').forEach(b=>{const on=b.dataset.v===view;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false')});
}
document.querySelectorAll('#viewSel button').forEach(b=>b.addEventListener('click',()=>act('view.set',b.dataset.v)));
paintView();

export { setView };
