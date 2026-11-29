// ---------- Idiomas do app (português e inglês) ----------
// Os textos ficam nos dicionários de cada área (src/i18n/<área>.js), com o português e o inglês lado a lado.
// No código das telas: tr('chave') ou tr('chave', {nome: valor}) para preencher {nome} no texto.
// No index.html: data-i18n="chave" (troca o texto), data-i18n-html="chave" (texto com marcação),
// data-i18n-attr="aria-label:chave,title:chave" (atributos) e data-i18n-text="chave" (troca só o texto de um botão que
// também tem ícone ou outro elemento dentro, sem mexer neles). Em português o HTML fica exatamente como está.
// A escolha fica salva em gstudio_lang: 'auto' (segue o aparelho), 'pt' ou 'en'. Ela não entra no backup.
import { TX_COMMON, TX_DOCS, TX_EXPLORE, TX_HOME, TX_KEYS, TX_NAMES, TX_NOVO, TX_SESSION, TX_SETTINGS, TX_WELCOME } from '../app/all.js';
const LANG_KEY='gstudio_lang';
const I18N_READY=__I18N_READY__; // package.json "i18nReady": ligado desde a 1.7.9 (com false, o build final fica só em português)
const LANG_NAMES={pt:'Português',en:'English'};
const DICT=Object.assign({},TX_COMMON,TX_SETTINGS,TX_WELCOME,TX_DOCS,TX_HOME,TX_EXPLORE,TX_NOVO,TX_SESSION,TX_NAMES,TX_KEYS);
function langChoice(){try{const v=localStorage.getItem(LANG_KEY);return v==='auto'||v==='pt'||v==='en'?v:null}catch(e){return null}}
// aparelho em português (de qualquer país) abre em português; em qualquer outro idioma, em inglês
function deviceLang(){const l=(navigator.languages&&navigator.languages[0])||navigator.language||'';return /^pt\b/i.test(l)?'pt':'en'}
const langOf=c=>c==='auto'?deviceLang():c;
// primeira vez com idiomas: quem já usava o app (tem dados salvos) continua em português; quem chega agora segue o aparelho
function startLang(){
  if(!I18N_READY)return 'pt';
  let c=langChoice();
  if(!c){let old=false;try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&(k.startsWith('gstudio_')||k.startsWith('looppads_'))){old=true;break}}}catch(e){}
    c=old?'pt':'auto';try{localStorage.setItem(LANG_KEY,c)}catch(e){}}
  return langOf(c);
}
const LANG=startLang();
function tr(k,v){const e=DICT[k];let s=e?(e[LANG]!=null?e[LANG]:e.pt):k;if(v)s=s.replace(/\{(\w+)\}/g,(m,n)=>n in v?String(v[n]):m);return s}
// datas: em português do jeito de sempre (dd/mm/aaaa); em inglês, mês abreviado (Nov 25, 2026)
const two2=n=>String(n).padStart(2,'0');
// nomes que vêm dos dados (loops, instrumentos dos gêneros, rótulos dos efeitos): o dado continua com o nome original e a
// tela mostra o nome no idioma do app. ns: 'lp' loops (padrão), 'ln' instrumentos, 'lb' rótulos. "Meu 1" (loop do usuário) vira "My 1".
function nm(s,ns){if(typeof s!=='string')return s;const m=/^Meu (\d+)$/.exec(s);if(m)return tr('sess.my',{n:m[1]});const e=DICT[(ns||'lp')+'.'+s];return e?(e[LANG]!=null?e[LANG]:e.pt):s}
// números com casas decimais: vírgula em português (1,5), ponto em inglês (1.5)
function fmtNum(v,d){const s=v.toFixed(d);return LANG==='en'?s:s.replace('.',',')}
function fmtDay(d){return LANG==='en'?d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):two2(d.getDate())+'/'+two2(d.getMonth()+1)+'/'+d.getFullYear()}
function applyI18n(root){
  if(LANG==='pt')return;
  const r=root||document;
  r.querySelectorAll('[data-i18n]').forEach(el=>{el.textContent=tr(el.dataset.i18n)});
  r.querySelectorAll('[data-i18n-html]').forEach(el=>{el.innerHTML=tr(el.dataset.i18nHtml)});
  r.querySelectorAll('[data-i18n-text]').forEach(el=>{const n=[...el.childNodes].find(c=>c.nodeType===3&&c.textContent.trim());if(n)n.textContent=n.textContent.replace(/\S(?:[\s\S]*\S)?/,()=>tr(el.dataset.i18nText))});
  r.querySelectorAll('[data-i18n-attr]').forEach(el=>{el.dataset.i18nAttr.split(',').forEach(p=>{const [a,k]=p.split(':');if(a&&k)el.setAttribute(a.trim(),tr(k.trim()))})});
}
// troca o idioma: salva a escolha e diz em que idioma o app vai abrir (a troca vale quando o app reabre)
function setLangChoice(c){try{localStorage.setItem(LANG_KEY,c)}catch(e){}return langOf(c)}
if(LANG!=='pt')document.documentElement.lang=LANG;
applyI18n();
export { DICT, I18N_READY, LANG, LANG_NAMES, fmtDay, fmtNum, langChoice, nm, setLangChoice, tr };
