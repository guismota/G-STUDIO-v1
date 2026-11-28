import { $, fmtDay, tr } from '../app/all.js';
// ---------- Termos de Uso e Política de Privacidade ----------
const TERMS={v:'1.0',date:'25/11/2026',key:'gstudio_terms'};
// os textos ficam no dicionário src/i18n/docs.js, uma seção por item
const DOC_KEYS={terms:['sum',1,2,3,4,5,6,7,8,9,10,11,12,13].map(n=>'doc.t.'+n),privacy:['sum',1,2,3,4,5,6,7,8,9,10].map(n=>'doc.p.'+n)};
function docHtml(k){const [d,m,y]=TERMS.date.split('/').map(Number);
  return ['<p class="dvm">'+tr('doc.meta',{v:TERMS.v,date:fmtDay(new Date(y,m-1,d))})+'</p>'].concat(DOC_KEYS[k].map(x=>tr(x))).join('\n')}
function termsOk(){try{const j=JSON.parse(localStorage.getItem(TERMS.key)||'null');return !!(j&&j.v===TERMS.v)}catch(e){return false}}
function termsAt(){try{const j=JSON.parse(localStorage.getItem(TERMS.key)||'null');return j&&j.at?new Date(j.at):null}catch(e){return null}}
function openDoc(k){const d=$('#docv');k=k==='privacy'?'privacy':'terms';$('#dvT').textContent=tr(k==='privacy'?'cfg.privacy':'cfg.terms');$('#dvB').innerHTML=docHtml(k);$('#dvB').scrollTop=0;d.classList.add('show');d.setAttribute('aria-hidden','false');setTimeout(()=>{try{$('#dvX').focus()}catch(e){}},50)}
function closeDoc(){const d=$('#docv');d.classList.remove('show');d.setAttribute('aria-hidden','true')}
$('#dvX').onclick=closeDoc;
document.querySelectorAll('#terms [data-doc]').forEach(b=>b.onclick=()=>openDoc(b.dataset.doc));
let termsNext=null;
function gateTerms(next){if(termsOk()){next&&next();return}termsNext=next;const t=$('#terms');$('#tgOk').checked=false;$('#tgGo').disabled=true;t.classList.add('show');t.setAttribute('aria-hidden','false');t.scrollTop=0}
$('#tgOk').onchange=e=>{$('#tgGo').disabled=!e.target.checked};
$('#tgGo').onclick=()=>{if(!$('#tgOk').checked)return;try{localStorage.setItem(TERMS.key,JSON.stringify({v:TERMS.v,at:Date.now()}))}catch(e){}
  const t=$('#terms');t.classList.remove('show');t.setAttribute('aria-hidden','true');const n=termsNext;termsNext=null;n&&n()};

export { closeDoc, gateTerms, openDoc, termsAt };
