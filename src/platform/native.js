// ---------- dentro do app nativo (JUCE) ou no site ----------
// No app nativo a página ganha window.__JUCE__ (injetado pelo JUCE antes de tudo). O que o WebView não faz sozinho,
// o lado nativo faz: hoje, salvar arquivos (backup e gravação) com a janela "Salvar" do sistema.
// No site nada disto roda: IS_NATIVE é falso e as telas usam os caminhos de sempre.
const IS_NATIVE=!!(window.__JUCE__&&window.__JUCE__.backend);
let saveN=0;
// arquivos que já estão no disco do lado nativo (a gravação feita pelo motor em C++): salvar copia o arquivo de lá,
// sem mandar o conteúdo pela ponte (uma gravação longa teria centenas de MB em base64)
const ARQ_NATIVO=new WeakMap();
// manda o arquivo para o lado nativo, que abre a janela "Salvar"; responde se foi salvo (false se cancelou ou falhou)
// opts.icon: PNG em base64 que o app de Mac põe como ícone do arquivo no Finder (a prévia do projeto .gstudio)
// opts.arquivo: o arquivo já está no lado nativo (ARQ_NATIVO); vai só o nome dele
function nativeSave(blob,name,opts){
  return new Promise(res=>{
    if(!IS_NATIVE){res(false);return}
    const b=window.__JUCE__.backend,id=++saveN,r=new FileReader();
    const pede=data=>{const tk=b.addEventListener('gsSaveFileDone',e=>{if(e&&e.id===id){b.removeEventListener(tk);res(!!e.ok)}});
      b.emitEvent('gsSaveFile',{id,name,mime:blob.type||'',data,icon:(opts&&opts.icon)||'',arquivo:(opts&&opts.arquivo)||''})};
    if(opts&&opts.arquivo){pede('');return}
    r.onerror=()=>res(false);
    r.onload=()=>pede(String(r.result).split(',')[1]||'');
    r.readAsDataURL(blob);
  });
}
export { ARQ_NATIVO, IS_NATIVE, nativeSave };
