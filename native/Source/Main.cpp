// G-STUDIO nativo (Mac) — etapa 1: uma janela com as telas atuais (o build do site) servidas de dentro do app.
// As telas falam com o motor de áudio só pelo protocolo (src/engine/protocol.ts). Nesta etapa o motor ainda é o de
// JavaScript, rodando dentro da janela (WKWebView, o mesmo do Safari); o motor em C++ entra nas próximas etapas.
#include <juce_gui_extra/juce_gui_extra.h>

using namespace juce;

namespace gstudio
{
// telas dentro do app: Contents/Resources/web (cópia do dist/ feita na montagem, veja native/CMakeLists.txt)
static File webRoot()
{
    return File::getSpecialLocation (File::currentApplicationFile).getChildFile ("Contents/Resources/web");
}

static String mimeFor (const String& ext)
{
    static const std::map<String, String> types {
        { "html", "text/html; charset=utf-8" }, { "js", "text/javascript; charset=utf-8" },
        { "css", "text/css; charset=utf-8" },   { "json", "application/json" },
        { "webmanifest", "application/manifest+json" },
        { "png", "image/png" }, { "svg", "image/svg+xml" }, { "ico", "image/x-icon" },
        { "wav", "audio/wav" }, { "txt", "text/plain; charset=utf-8" }, { "woff2", "font/woff2" }
    };
    const auto it = types.find (ext.toLowerCase());
    return it != types.end() ? it->second : String ("application/octet-stream");
}

// responde aos pedidos da janela com os arquivos das telas; "/" é o index.html
static std::optional<WebBrowserComponent::Resource> provide (const String& url)
{
    auto path = url.upToFirstOccurrenceOf ("?", false, false).upToFirstOccurrenceOf ("#", false, false);
    path = URL::removeEscapeChars (path).trimCharactersAtStart ("/");
    if (path.isEmpty())
        path = "index.html";
    if (path.contains ("..")) // nada fora da pasta das telas
        return std::nullopt;

    const auto file = webRoot().getChildFile (path);
    if (! file.existsAsFile())
        return std::nullopt;

    MemoryBlock block;
    if (! file.loadFileAsData (block))
        return std::nullopt;

    // fontes sem internet: no index.html, o endereço do Google Fonts vira as fontes que vêm dentro do app
    // (native/fonts, copiadas para web/fonts; geradas por tools/fonts-native.mjs). O site continua com o Google Fonts.
    if (path == "index.html")
    {
        auto html = block.toString();
        const auto at = html.indexOf ("href=\"https://fonts.googleapis.com/css2?");
        if (at >= 0)
        {
            const auto end = html.indexOf (at + 6, "\"");
            html = html.substring (0, at) + "href=\"fonts/fonts.css" + html.substring (end);
        }
        block = MemoryBlock (html.toRawUTF8(), html.getNumBytesAsUTF8());
    }

    WebBrowserComponent::Resource r;
    r.data.resize (block.getSize());
    std::memcpy (r.data.data(), block.getData(), block.getSize());
    r.mimeType = mimeFor (file.getFileExtension().trimCharactersAtStart ("."));
    return r;
}

#if GS_AUTOTESTE
// versão de teste (native/build-teste): som mudo, como nos testes do site (a saída final passa por um volume zero
// antes do alto-falante), e um relatório do que funciona dentro do app, gravado em
// ~/Library/Application Support/G-STUDIO Teste/autoteste.jsonl (uma linha por relatório)
static const char* autotesteScript = R"JS(
(function(){
  var AC0 = window.AudioContext;
  if (AC0) { var F = class extends AC0 { constructor(o){ super(Object.assign({ sampleRate: 48000 }, o || {})) } };
             window.AudioContext = F; if (window.webkitAudioContext) window.webkitAudioContext = F; }
  var BAC = window.BaseAudioContext || window.AudioContext, dd = BAC && Object.getOwnPropertyDescriptor(BAC.prototype, 'destination');
  if (dd && dd.get) Object.defineProperty(BAC.prototype, 'destination', { configurable: true, get: function(){
    if (typeof OfflineAudioContext !== 'undefined' && this instanceof OfflineAudioContext) return dd.get.call(this);
    if (!this.__gsMute) { var g = new GainNode(this, { gain: 0 }); g.connect(dd.get.call(this)); this.__gsMute = g; }
    return this.__gsMute; } });
  var send = function(o){ try { window.__JUCE__.backend.emitEvent('gsReport', JSON.stringify(o)); } catch (e) {} };
  window.gsReport = send;
  send({ tipo: 'inicio', juce: !!(window.__JUCE__ && window.__JUCE__.backend) });
  document.addEventListener('DOMContentLoaded', function(){ send({ tipo: 'pagina', titulo: document.title }); });
  window.addEventListener('error', function(e){ send({ tipo: 'erro', msg: String(e.message), arq: String(e.filename), linha: e.lineno }); });
  // ambiente, 4 s depois de abrir
  window.addEventListener('load', function(){ setTimeout(function(){
    var ls = false; try { localStorage.setItem('gs_t', '1'); ls = localStorage.getItem('gs_t') === '1'; localStorage.removeItem('gs_t'); } catch (e) {}
    var rep = { tipo: 'ambiente', ua: navigator.userAgent, seguro: window.isSecureContext, mediaDevices: !!navigator.mediaDevices,
      getUserMedia: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia), localStorage: ls, compat: window.GSC || null,
      fonteRubik: document.fonts ? document.fonts.check('900 20px Rubik') : null, gancho: !!window.__gs,
      pedidosGoogleFonts: performance.getEntriesByType('resource').filter(function(e){ return /fonts\.g/.test(e.name); }).length,
      fontesLocais: performance.getEntriesByType('resource').filter(function(e){ return /\/fonts\//.test(e.name); }).length,
      boasVindas: document.getElementById('onb').classList.contains('show'), termos: document.getElementById('terms').classList.contains('show') };
    try { var rq = indexedDB.open('gs_teste', 1); rq.onsuccess = function(){ rep.indexedDB = true; rq.result.close(); indexedDB.deleteDatabase('gs_teste'); send(rep); };
          rq.onerror = function(){ rep.indexedDB = false; send(rep); }; } catch (e) { rep.indexedDB = 'erro: ' + e; send(rep); }
  }, 4000); });
  // som: quando alguém entra num gênero com um toque de verdade (é o toque que liga o áudio), mede 2 compassos do
  // padrão 1, mudo
  var medido = false;
  setInterval(function(){ if (medido || !document.body.classList.contains('in-session')) return; medido = true; setTimeout(function(){
    if (!window.__gs) { send({ tipo: 'som', erro: 'sem gancho de teste' }); return; }
    window.__gs.measure(0, 2).then(function(r){ var on = Object.keys(r.lanes).filter(function(k){ return r.lanes[k] > -60; });
      send({ tipo: 'som', estado: window.__gs.state().style, saida: r.masterRaw, clip: r.clip, faixasComSom: on.length, faixas: Object.keys(r.lanes).length, segundos: r.seconds }); },
      function(e){ send({ tipo: 'som', erro: String(e) }); });
  }, 3000); }, 500);
})();
)JS";

static void appendReport (const var& v)
{
    // no Mac, userApplicationDataDirectory é ~/Library
    const auto dir = File::getSpecialLocation (File::userApplicationDataDirectory).getChildFile ("Application Support/G-STUDIO Teste");
    dir.createDirectory();
    dir.getChildFile ("autoteste.jsonl").appendText (v.toString() + "\n");
}
#endif

class MainComponent final : public Component
{
public:
    MainComponent()
        : browser (makeOptions())
    {
        addAndMakeVisible (browser);
        browser.goToURL (WebBrowserComponent::getResourceProviderRoot());
        setSize (1440, 900); // o tamanho de Mac em que as telas são conferidas
    }

    void resized() override { browser.setBounds (getLocalBounds()); }

private:
    WebBrowserComponent::Options makeOptions()
    {
        auto o = WebBrowserComponent::Options {}
                     .withBackend (WebBrowserComponent::Options::Backend::defaultBackend)
                     .withNativeIntegrationEnabled()
                     .withKeepPageLoadedWhenBrowserIsHidden()
                     .withResourceProvider ([] (const String& url) { return provide (url); })
                     .withEventListener ("gsSaveFile", [this] (const var& v) { saveFile (v); });
       #if GS_AUTOTESTE
        o = o.withUserScript (autotesteScript).withEventListener ("gsReport", [] (const var& v) { appendReport (v); });
       #endif
        return o;
    }

    // salvar arquivo (backup, gravação): a página manda {id, name, mime, data em base64}; abre a janela "Salvar"
    // do sistema e responde {id, ok} pelo evento gsSaveFileDone (src/platform/native.js)
    void saveFile (const var& v)
    {
        const auto id = v.getProperty ("id", 0);
        auto bytes = std::make_shared<MemoryOutputStream>();
        Base64::convertFromBase64 (*bytes, v.getProperty ("data", "").toString());
        const auto name = File::createLegalFileName (v.getProperty ("name", "G-STUDIO").toString());

        chooser = std::make_unique<FileChooser> ("Salvar", File::getSpecialLocation (File::userHomeDirectory).getChildFile ("Downloads").getChildFile (name));
        chooser->launchAsync (FileBrowserComponent::saveMode | FileBrowserComponent::canSelectFiles | FileBrowserComponent::warnAboutOverwriting,
                              [this, id, bytes] (const FileChooser& fc)
                              {
                                  const auto f = fc.getResult();
                                  const bool ok = f != File() && f.replaceWithData (bytes->getData(), bytes->getDataSize());
                                  auto* done = new DynamicObject();
                                  done->setProperty ("id", id);
                                  done->setProperty ("ok", ok);
                                  browser.emitEventIfBrowserIsVisible ("gsSaveFileDone", var (done));
                              });
    }

    WebBrowserComponent browser;
    std::unique_ptr<FileChooser> chooser;
    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (MainComponent)
};

class MainWindow final : public DocumentWindow
{
public:
    explicit MainWindow (const String& name)
        : DocumentWindow (name, Colours::black, DocumentWindow::allButtons)
    {
        setUsingNativeTitleBar (true);
        setContentOwned (new MainComponent(), true);
        setResizable (true, true);
        setResizeLimits (1024, 700, 10000, 10000);
        centreWithSize (getWidth(), getHeight());
        setVisible (true);
    }

    void closeButtonPressed() override { JUCEApplication::getInstance()->systemRequestedQuit(); }

private:
    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (MainWindow)
};

class Application final : public JUCEApplication
{
public:
    const String getApplicationName() override       { return JUCE_APPLICATION_NAME_STRING; }
    const String getApplicationVersion() override    { return JUCE_APPLICATION_VERSION_STRING; }
    bool moreThanOneInstanceAllowed() override       { return false; }

    void initialise (const String&) override         { window = std::make_unique<MainWindow> (getApplicationName()); }
    void shutdown() override                         { window = nullptr; }
    void systemRequestedQuit() override              { quit(); }

private:
    std::unique_ptr<MainWindow> window;
};
} // namespace gstudio

START_JUCE_APPLICATION (gstudio::Application)
