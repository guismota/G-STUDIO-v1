import { $, act, editMode, layoutRows } from '../app/all.js';
// ---------- Layouts da sessão (1.7.11.5): Clássico, Performance e Edição ----------
// A escolha fica no corpo da página (body.view-classic, .view-perf, .view-edit) e em gstudio_view; o CSS de cada layout
// mostra ou esconde as partes da sessão. Trocar não mexe no som. (gstudio_layout é outra coisa: os tamanhos das linhas.)
const VIEWS=['classic','perf','edit'];
let view='classic';
try{const v=localStorage.getItem('gstudio_view');if(VIEWS.includes(v))view=v}catch(e){}
function setView(v){
  if(!VIEWS.includes(v))return;
  view=v;try{localStorage.setItem('gstudio_view',v)}catch(e){}
  if(v==='perf'&&editMode)$('#editTog').click(); // no Performance o botão Editar some: sai do modo editar
  paintView();layoutRows();
}
function paintView(){
  VIEWS.forEach(x=>document.body.classList.toggle('view-'+x,x===view));
  document.querySelectorAll('#viewSel button').forEach(b=>{const on=b.dataset.v===view;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false')});
}
const getView=()=>view;
document.querySelectorAll('#viewSel button').forEach(b=>b.addEventListener('click',()=>act('view.set',b.dataset.v)));
paintView();

export { getView, setView };
