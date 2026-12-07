import { EDITION, tr } from '../app/all.js';
// ---------- Projeto entre apps (caminho B, parte S3): partes que só um app tem ----------
// Um projeto feito num app abre no outro (decisão do dono). Quando um app ganhar algo que o outro não tem (por exemplo,
// plugins só no Mac), o que o projeto guarda disso fica em "extras", uma parte por recurso:
//   snapshot: { ...o de sempre..., app:'mac', extras:{ plugins:{...} } }
// app e extras só aparecem quando há alguma parte; sem isso o projeto sai exatamente como antes (mesmo formato v:1).
// Ao abrir num app que não tem o recurso: aparece um aviso, o resto abre normalmente e a parte fica guardada sem mudar
// (gstudio_extras, junto com o resto da sessão); ao salvar de novo (Projetos ou .gstudio), ela volta para o projeto, e
// funciona outra vez quando o projeto for aberto no app que a tem. Versões antigas do app (até a 1.7.10.9) abrem o
// projeto ignorando as partes, mas, se salvarem por cima, elas se perdem.
//
// RECURSOS: a lista de todos os recursos que um projeto pode ter, comum a todos os apps (o formato do projeto é base
// comum). apps = edições que têm o recurso; nome = chave do dicionário com o nome que aparece no aviso.
// O módulo do recurso, no app que o tem, liga o salvar e o abrir com registrarRecurso(nome, {salvar, abrir}):
//   salvar() devolve os dados do recurso para o projeto (ou null se não usa); abrir(dados) recebe os dados (undefined
//   se o projeto não usa) e põe a sessão no estado deles.
const RECURSOS={
  // plugins:{apps:['desktop'],nome:'recurso.plugins'},  (exemplo: quando os plugins chegarem ao app de Mac)
};
const APP_DO_PROJETO={web:'site',ipad:'ipad',desktop:'mac'}[EDITION]||'site';
const PX={ligados:{},guardadas:{}}; // ligados: salvar/abrir deste app; guardadas: partes de outro app, sem mudar
try{const g=JSON.parse(localStorage.getItem('gstudio_extras'));if(g&&typeof g==='object'&&!Array.isArray(g))PX.guardadas=g}catch(e){}
const temRecurso=n=>!!(RECURSOS[n]&&RECURSOS[n].apps.includes(EDITION));
function registrarRecurso(nome,f){if(!temRecurso(nome))return false;PX.ligados[nome]=f;return true}
function guardarExtras(){try{Object.keys(PX.guardadas).length?localStorage.setItem('gstudio_extras',JSON.stringify(PX.guardadas)):localStorage.removeItem('gstudio_extras')}catch(e){}}
// o que entra no snapshot: as partes deste app e as guardadas de outro
function snapExtras(){
  const ex=JSON.parse(JSON.stringify(PX.guardadas));
  for(const [n,f] of Object.entries(PX.ligados)){let v=null;try{v=f.salvar()}catch(e){}if(v!=null)ex[n]=JSON.parse(JSON.stringify(v))}
  return Object.keys(ex).length?{app:APP_DO_PROJETO,extras:ex}:{};
}
// ao abrir um projeto: entrega a cada recurso deste app a sua parte, guarda as outras e devolve os nomes que faltam
function abrirExtras(d){
  const ex=d&&d.extras&&typeof d.extras==='object'&&!Array.isArray(d.extras)?d.extras:{};
  PX.guardadas={};
  for(const [n,v] of Object.entries(ex))if(!PX.ligados[n])PX.guardadas[n]=JSON.parse(JSON.stringify(v));
  guardarExtras();
  for(const [n,f] of Object.entries(PX.ligados)){try{f.abrir(ex[n]===undefined?undefined:JSON.parse(JSON.stringify(ex[n])))}catch(e){console.error('recurso '+n+' não abriu',e)}}
  return Object.keys(PX.guardadas);
}
// nomes das partes que faltam, para o aviso: "Plugins e Outra coisa"; recurso que esta versão não conhece = versão mais nova
function nomesExtras(lista){
  const ns=[...new Set(lista.map(n=>RECURSOS[n]?tr(RECURSOS[n].nome):tr('recurso.novo')))];
  return ns.length<2?ns.join(''):ns.slice(0,-1).join(', ')+tr('ui.and')+ns[ns.length-1];
}
// gancho de teste: um recurso de mentira, para provar o caminho sem um recurso de verdade
function recursoDeTeste(apps,nome){RECURSOS.teste={apps,nome};delete PX.ligados.teste}
export { PX, abrirExtras, nomesExtras, recursoDeTeste, registrarRecurso, snapExtras };
