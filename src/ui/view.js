import { $, ED, RL, act, askEdLeave, closeClipEditor, closeRoll, cols, editMode, layoutRows, openClipEditor } from '../app/all.js';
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
  paintView();layoutRows();requestAnimationFrame(()=>{placeDock();markEdSel()});
}
function paintView(){
  VIEWS.forEach(x=>document.body.classList.toggle('view-'+x,x===view));
  document.querySelectorAll('#viewSel button').forEach(b=>{const on=b.dataset.v===view;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false')});
}
const getView=()=>view;
// ---------- layout Edição: o painel da direita (1.7.11.7) ----------
// medidas do painel: do alto ao pé da sessão, alinhado à direita das cenas
function placeDock(){
  if(view!=='edit')return;
  const s=$('#session'),sc=$('#scenes');if(!s||!sc)return;
  const r=s.getBoundingClientRect(),q=sc.getBoundingClientRect(),b=document.body.style;
  if(!r.height)return;
  b.setProperty('--edT',Math.round(r.top)+'px');b.setProperty('--edB',Math.round(innerHeight-r.bottom)+'px');b.setProperty('--edR',Math.round(innerWidth-q.right)+'px');
}
const edOpen=()=>RL.open||$('#clipEd').classList.contains('open');
// a linha escolhida fica marcada enquanto o editor dela está aberto
function markEdSel(){document.body.classList.toggle('edopen',edOpen());const k=edOpen()&&ED.ci>=0&&cols[ED.ci]?cols[ED.ci].key:null;document.querySelectorAll('#session .lane').forEach(r=>r.classList.toggle('edsel',view==='edit'&&r.dataset.lane===k))}
// tocar no nome de uma linha: abre o loop que está tocando (ou o 1); se outro editor estiver aberto com mudanças, pergunta antes
function editLane(ci){
  const c=cols[ci];if(!c)return;
  if(edOpen()&&ED.ci===ci)return;
  const pi=c.active>=0?c.active:(c.queued!=null&&c.queued>=0?c.queued:0);
  const open=()=>{openClipEditor(ci,pi);placeDock();markEdSel()};
  if(!edOpen()){open();return}
  const close=()=>{if(RL.open)closeRoll();else closeClipEditor()};
  askEdLeave(()=>{close();open()},()=>{(RL.open?$('#rlSave'):$('#ceSave')).click();if(!edOpen())open()});
}
window.addEventListener('resize',()=>placeDock());
if(window.ResizeObserver){const s=document.getElementById('session');if(s)new ResizeObserver(()=>placeDock()).observe(s)}
if(window.MutationObserver)['roll','clipEd'].forEach(id=>{const e=document.getElementById(id);if(e)new window.MutationObserver(markEdSel).observe(e,{attributes:true,attributeFilter:['class']})});
document.querySelectorAll('#viewSel button').forEach(b=>b.addEventListener('click',()=>act('view.set',b.dataset.v)));
paintView();

export { editLane, getView, setView };
