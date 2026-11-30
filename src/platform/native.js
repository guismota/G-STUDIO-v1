// ---------- dentro do app nativo (JUCE) ou no site ----------
// No app nativo a página ganha window.__JUCE__ (injetado pelo JUCE antes de tudo). O que o WebView não faz sozinho,
// o lado nativo faz: hoje, salvar arquivos (backup e gravação) com a janela "Salvar" do sistema.
// No site nada disto roda: IS_NATIVE é falso e as telas usam os caminhos de sempre.
const IS_NATIVE=!!(window.__JUCE__&&window.__JUCE__.backend);
let saveN=0;
// manda o arquivo para o lado nativo, que abre a janela "Salvar"; responde se foi salvo (false se cancelou ou falhou)
// opts.icon: PNG em base64 que o app de Mac põe como ícone do arquivo no Finder (a prévia do projeto .gstudio)
function nativeSave(blob,name,opts){
  return new Promise(res=>{
    if(!IS_NATIVE){res(false);return}
    const b=window.__JUCE__.backend,id=++saveN,r=new FileReader();
    r.onerror=()=>res(false);
    r.onload=()=>{
      const tk=b.addEventListener('gsSaveFileDone',e=>{if(e&&e.id===id){b.removeEventListener(tk);res(!!e.ok)}});
      b.emitEvent('gsSaveFile',{id,name,mime:blob.type||'',data:String(r.result).split(',')[1]||'',icon:(opts&&opts.icon)||''});
    };
    r.readAsDataURL(blob);
  });
}
export { IS_NATIVE, nativeSave };
