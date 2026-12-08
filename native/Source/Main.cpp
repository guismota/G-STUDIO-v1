// G-STUDIO nativo (Mac e, desde a C5a, iPad): uma janela com as telas (o build da edição Mac/PC ou da edição iPad)
// servidas de dentro do app.
// As telas falam com o motor de áudio só pelo protocolo (src/engine/protocol.ts). Desde a C4d, o som vem do motor em
// C++ (Source/Motor.h, native/engine/src): a página manda os comandos pelo evento gsEngine e recebe os eventos por
// gsEngineEvent (src/platform/motor-nativo.js); o motor de JavaScript da janela fica calado.
#include <juce_gui_extra/juce_gui_extra.h>
#include <juce_audio_devices/juce_audio_devices.h>

#include "Motor.h"

#if JUCE_IOS
 #import <WebKit/WebKit.h>
 #import <AVFoundation/AVFoundation.h>
 #include <objc/runtime.h>
 #import <CoreAudioKit/CoreAudioKit.h>

// C5c: janela de escolher arquivo da página (abrir projeto, restaurar backup, importar som). No iPadOS 18.4 em diante o
// JUCE troca a janela do sistema pela dele, que entrega à página um caminho que ela não consegue ler (nada acontece
// depois de escolher). Aqui volta a ser como no Safari: o arquivo escolhido é copiado para dentro do app e entregue à página.
@interface GSSeletorArquivos : NSObject <UIDocumentPickerDelegate>
@property (nonatomic, copy) void (^fim) (NSArray<NSURL*>*);
@end
@implementation GSSeletorArquivos
- (void) terminar: (NSArray<NSURL*>*) urls { if (auto f = self.fim) { [f retain]; self.fim = nil; f (urls); [f release]; } }
- (void) documentPicker: (UIDocumentPickerViewController*) p didPickDocumentsAtURLs: (NSArray<NSURL*>*) urls { [self terminar: urls]; }
- (void) documentPickerWasCancelled: (UIDocumentPickerViewController*) p { [self terminar: nil]; }
- (void) dealloc { [self terminar: nil]; [_fim release]; [super dealloc]; }
@end
static char gsChaveSeletor;
static void gsEscolherArquivos (id, SEL, WKWebView* w, WKOpenPanelParameters* p, WKFrameInfo*, void (^fim) (NSArray<NSURL*>*))
{
    UIViewController* raiz = w.window.rootViewController, *vc = raiz;
    while (vc.presentedViewController != nil) vc = vc.presentedViewController;
    if (vc == nil) { fim (nil); return; }
    JUCE_BEGIN_IGNORE_DEPRECATION_WARNINGS
    auto* pk = [[UIDocumentPickerViewController alloc] initWithDocumentTypes: @[ @"public.item" ] inMode: UIDocumentPickerModeImport];
    JUCE_END_IGNORE_DEPRECATION_WARNINGS
    auto* d = [[GSSeletorArquivos alloc] init];
    d.fim = ^(NSArray<NSURL*>* urls) { fim (urls); [raiz setNeedsStatusBarAppearanceUpdate]; }; // a barra de status volta a sumir
    pk.delegate = d;
    pk.allowsMultipleSelection = p.allowsMultipleSelection;
    objc_setAssociatedObject (pk, &gsChaveSeletor, d, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    [d release];
    [vc presentViewController: pk animated: YES completion: nil];
    [pk release];
}

// C5c: teclado ou controlador MIDI sem fio. Configurações > MIDI > Conectar abre a janela do sistema que procura e pareia
// aparelhos MIDI por Bluetooth; depois de pareado, o aparelho entra na lista sozinho (MidiDeviceListConnection, openMidi)
@interface GSFecharJanela : NSObject
@property (nonatomic, assign) UIViewController* janela;
- (void) fechar;
@end
@implementation GSFecharJanela
- (void) fechar { [self.janela dismissViewControllerAnimated: YES completion: nil]; }
@end
static char gsChaveBluetooth;
static void gsParearBluetooth (UIView* v)
{
    UIViewController* vc = v.window.rootViewController;
    while (vc.presentedViewController != nil) vc = vc.presentedViewController;
    if (vc == nil) return;
    auto* bt = [[CABTMIDICentralViewController alloc] init];
    auto* nav = [[UINavigationController alloc] initWithRootViewController: bt];
    auto* f = [[GSFecharJanela alloc] init];
    f.janela = nav;
    bt.navigationItem.rightBarButtonItem = [[[UIBarButtonItem alloc] initWithBarButtonSystemItem: UIBarButtonSystemItemDone target: f action: @selector (fechar)] autorelease];
    objc_setAssociatedObject (nav, &gsChaveBluetooth, f, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    [f release];
    nav.modalPresentationStyle = UIModalPresentationFormSheet;
    [vc presentViewController: nav animated: YES completion: nil];
    [bt release];
    [nav release];
}
#endif

using namespace juce;

namespace gstudio
{
#if JUCE_MAC
bool setFileIcon (const File& file, const void* png, size_t size); // Source/MacFileIcon.mm (1.7.10)
#endif

// telas dentro do app: Contents/Resources/web no Mac, web na raiz do app no iPad (cópia do dist feita na montagem,
// veja native/CMakeLists.txt)
static File webRoot()
{
   #if JUCE_IOS
    return File::getSpecialLocation (File::currentApplicationFile).getChildFile ("web");
   #else
    return File::getSpecialLocation (File::currentApplicationFile).getChildFile ("Contents/Resources/web");
   #endif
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
    if (!this.__gsMute) { var som = false; try { som = localStorage.getItem('gs_teste_som') === '1' && window.GS_MOTOR_AUTO !== 1; } catch (e) {} // som só se o dono ligar a chave (C2a)
      var g = new GainNode(this, { gain: som ? 1 : 0 }); g.connect(dd.get.call(this)); this.__gsMute = g; }
    return this.__gsMute; } });
  var send = function(o){ try { window.__JUCE__.backend.emitEvent('gsReport', JSON.stringify(o)); } catch (e) {} };
  window.gsReport = send;
  send({ tipo: 'inicio', juce: !!(window.__JUCE__ && window.__JUCE__.backend) });
  // arquivo .gstudio aberto pelo Finder (1.7.10): o lado nativo manda gsOpenFile; a página mostra a janela "Abrir projeto"
  try { window.__JUCE__.backend.addEventListener('gsOpenFile', function(e){
    send({ tipo: 'arquivo', nome: e && e.name, bytes: e && e.data ? e.data.length : 0 });
    setTimeout(function(){ send({ tipo: 'arquivo-janela', aberta: !!document.querySelector('#bkModal.open .pfopen'), previa: !!document.querySelector('#bkModal.open .pfopen img') }); }, 1500);
  }); } catch (e) {}
  document.addEventListener('DOMContentLoaded', function(){ send({ tipo: 'pagina', titulo: document.title }); });
  window.addEventListener('error', function(e){ send({ tipo: 'erro', msg: String(e.message), arq: String(e.filename), linha: e.lineno }); });
  window.addEventListener('unhandledrejection', function(e){ send({ tipo: 'erro', msg: 'promessa: ' + String(e.reason) }); });
  // arquivo escolhido na janela de arquivos de dentro do app (abrir projeto, restaurar backup, importar som)
  document.addEventListener('change', function(e){ var t = e.target; if (!t || t.type !== 'file') return;
    var f = t.files && t.files[0]; send({ tipo: 'escolha', campo: t.id, quantos: t.files ? t.files.length : -1, nome: f && f.name, bytes: f && f.size, mime: f && f.type }); }, true);
  // ambiente, 4 s depois de abrir
  window.addEventListener('load', function(){ setTimeout(function(){
    var ls = false; try { localStorage.setItem('gs_t', '1'); ls = localStorage.getItem('gs_t') === '1'; localStorage.removeItem('gs_t'); } catch (e) {}
    var rep = { tipo: 'ambiente', ua: navigator.userAgent, seguro: window.isSecureContext, mediaDevices: !!navigator.mediaDevices,
      getUserMedia: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia), localStorage: ls, compat: window.GSC || null,
      fonteRubik: document.fonts ? document.fonts.check('900 20px Rubik') : null, wakeLock: !!navigator.wakeLock, gancho: !!window.__gs,
      pedidosGoogleFonts: performance.getEntriesByType('resource').filter(function(e){ return /fonts\.g/.test(e.name); }).length,
      fontesLocais: performance.getEntriesByType('resource').filter(function(e){ return /\/fonts\//.test(e.name); }).length,
      boasVindas: document.getElementById('onb').classList.contains('show'), termos: document.getElementById('terms').classList.contains('show') };
    try { var rq = indexedDB.open('gs_teste', 1); rq.onsuccess = function(){ rep.indexedDB = true; rq.result.close(); indexedDB.deleteDatabase('gs_teste'); send(rep); };
          rq.onerror = function(){ rep.indexedDB = false; send(rep); }; } catch (e) { rep.indexedDB = 'erro: ' + e; send(rep); }
  }, 4000); });
  // MIDI sem teclado: o app cria um aparelho de mentira e manda uma nota (Dó central) e depois Start e Stop
  var aparelhos = null;
  try { window.__JUCE__.backend.addEventListener('gsMidiDevices', function(e){ aparelhos = e && e.devices; }); } catch (e) {}
  function testeMidi(){
    window.__gs.openClipEditor('bass', 0);
    setTimeout(function(){
      var key = function(){ var k = document.querySelector('#rlKb [data-m="60"]'); return !!(k && k.classList.contains('dn')); };
      var tocando = function(){ return document.getElementById('play').classList.contains('on') || window.__gs.state().playing; };
      var r = { tipo: 'midi', aparelhos: aparelhos, pianoRoll: document.getElementById('roll').classList.contains('open') };
      window.__JUCE__.backend.emitEvent('gsMidiTestSend', {});
      setTimeout(function(){ r.teclaAcesa = key(); }, 200);
      setTimeout(function(){ r.teclaApagou = !key(); }, 700);
      setTimeout(function(){ r.tocouComStart = tocando(); }, 1700);
      setTimeout(function(){ r.parouComStop = !tocando(); send(r); }, 3200);
    }, 1200);
  }
  // som: quando alguém entra num gênero com um toque de verdade (é o toque que liga o áudio), mede 2 compassos do
  // padrão 1, mudo
  var medido = window.GS_MOTOR_AUTO === 1 || window.GS_COPIA_OUVIR === 1; // a medição do motor em C++ (B4) roda sozinha, sem esta
  setInterval(function(){ if (medido || !document.body.classList.contains('in-session')) return; medido = true; setTimeout(function(){
    if (!window.__gs) { send({ tipo: 'som', erro: 'sem gancho de teste' }); return; }
    window.__gs.measure(0, 2).then(function(r){ var on = Object.keys(r.lanes).filter(function(k){ return r.lanes[k] > -60; });
      send({ tipo: 'som', estado: window.__gs.state().style, saida: r.masterRaw, clip: r.clip, faixasComSom: on.length, faixas: Object.keys(r.lanes).length, segundos: r.seconds });
      testeMidi(); },
      function(e){ send({ tipo: 'som', erro: String(e) }); });
  }, 3000); }, 500);
})();
)JS";

static void appendReport (const var& v)
{
   #if JUCE_IOS // no iPad, nos Documentos do app (o Mac copia com xcrun devicectl device copy from, veja tools/app-ipad.sh)
    const auto dir = File::getSpecialLocation (File::userDocumentsDirectory);
   #else // no Mac, userApplicationDataDirectory é ~/Library
    const auto dir = File::getSpecialLocation (File::userApplicationDataDirectory).getChildFile ("Application Support").getChildFile (JUCE_APPLICATION_NAME_STRING);
   #endif
    dir.createDirectory();
    dir.getChildFile ("autoteste.jsonl").appendText (v.toString() + "\n");
}
#endif

#if JUCE_IOS
// iPad: a página do JUCE é um WKWebView; ajustes que o JUCE não oferece. Fundo preto antes de a página desenhar (sem
// clarão branco ao abrir), sem o "elástico" de rolagem da página inteira (as listas com rolagem continuam rolando) e
// sem a prévia de link ao segurar o dedo, como o site instalado na tela inicial.
static void ajustarWebView (UIView* v)
{
    for (UIView* s in v.subviews)
    {
        if ([s isKindOfClass: [WKWebView class]])
        {
            auto* w = (WKWebView*) s;
            w.opaque = NO;
            w.backgroundColor = UIColor.blackColor;
            w.scrollView.backgroundColor = UIColor.blackColor;
            w.scrollView.bounces = NO;
            w.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
            w.allowsLinkPreview = NO;
            // escolher arquivo (veja gsEscolherArquivos no começo do arquivo)
            if (id del = w.UIDelegate)
                if (Method m = class_getInstanceMethod (object_getClass (del), @selector (webView:runOpenPanelWithParameters:initiatedByFrame:completionHandler:)))
                    method_setImplementation (m, (IMP) gsEscolherArquivos);
        }
        ajustarWebView (s);
    }
}
#endif

class MainComponent final : public Component,
                            private MidiInputCallback
{
public:
    MainComponent()
        : browser (makeOptions())
    {
        addAndMakeVisible (browser);
        browser.goToURL (WebBrowserComponent::getResourceProviderRoot());
       #if ! JUCE_IOS
        setSize (1440, 900); // o tamanho de Mac em que as telas são conferidas (no iPad, a tela inteira)
       #endif
       #if GS_AUTOTESTE
        if (! GS_COPIA_OUVIR && SystemStats::getEnvironmentVariable ("GS_MOTOR_AUTO", "") != "1") // na medição do motor, sem aparelho: outra cópia aberta ouviria as notas
            testOut = MidiOutput::createNewDevice ("G-STUDIO Teste MIDI"); // aparelho MIDI de mentira, para testar sem teclado
       #endif
        openMidi();
        midiConn = MidiDeviceListConnection::make ([this] { openMidi(); }); // aparelho ligado ou desligado
    }

    ~MainComponent() override { inputs.clear(); }

    void resized() override { browser.setBounds (getLocalBounds()); }

private:
    WebBrowserComponent::Options makeOptions()
    {
        auto o = WebBrowserComponent::Options {}
                     .withBackend (WebBrowserComponent::Options::Backend::defaultBackend)
                     .withNativeIntegrationEnabled()
                     .withKeepPageLoadedWhenBrowserIsHidden()
                     .withResourceProvider ([this] (const String& url) { return url.contains ("gsarq/") ? doMotor (url) : provide (url); })
                     .withEventListener ("gsSaveFile", [this] (const var& v) { saveFile (v); })
                     .withEventListener ("gsMidiHello", [this] (const var&) { sendMidiDevices(); })
                     .withEventListener ("gsFileHello", [this] (const var&) { pageReady = true; sendPendingFile(); })
                     .withEventListener ("gsQuit", [] (const var&) { JUCEApplication::getInstance()->quit(); })
                     .withEventListener ("gsQuitWait", [this] (const var&) { quitWaiting = true; })
                     .withEventListener ("gsQuitCancel", [this] (const var&) { quitAsked = quitWaiting = false; })
                     // motor em C++ (C4d): a página pede para ligar e manda os comandos e os sons do usuário
                     .withEventListener ("gsEngineStart", [this] (const var&) { startMotor(); })
                     .withEventListener ("gsEngine", [this] (const var& v) { if (motor != nullptr) motor->command (v); })
                     .withEventListener ("gsEngineFile", [this] (const var& v) { if (motor != nullptr) motor->file (v); });
       #if JUCE_IOS
        o = o.withEventListener ("gsMidiBluetooth", [this] (const var&) { if (auto* p = getPeer()) gsParearBluetooth ((UIView*) p->getNativeHandle()); });
       #endif
       #if GS_AUTOTESTE
        o = o.withUserScript (String (SystemStats::getEnvironmentVariable ("GS_MOTOR_AUTO", "") == "1" ? "window.GS_MOTOR_AUTO=1;" : "") + (SystemStats::getEnvironmentVariable ("GS_MOTOR_LONGA", "") == "1" ? "window.GS_MOTOR_LONGA=1;" : "") + (GS_COPIA_OUVIR ? "window.GS_COPIA_OUVIR=1;" : "") + autotesteScript)
              .withEventListener ("gsEngineSound", [this] (const var& v) { if (motor != nullptr) motor->setSound ((bool) v.getProperty ("on", false)); }) // só no app de teste: a chave Som
              .withEventListener ("gsReport", [] (const var& v) { appendReport (v); })
              .withEventListener ("gsMidiTestSend", [this] (const var&) { sendTestMidi(); });
       #endif
        return o;
    }

    // arquivo entregue pelo motor (gravação, microfone): a página busca em gsarq/<n>, sem passar por base64
    std::optional<WebBrowserComponent::Resource> doMotor (const String& url)
    {
        if (motor == nullptr) return std::nullopt;
        auto a = motor->arquivo (url.upToFirstOccurrenceOf ("?", false, false)); if (! a) return std::nullopt;
        WebBrowserComponent::Resource r; r.data.resize (a->first.getSize()); std::memcpy (r.data.data(), a->first.getData(), a->first.getSize()); r.mimeType = a->second; return r;
    }

    // salvar arquivo (backup, gravação): a página manda {id, name, mime, data em base64}; abre a janela "Salvar"
    // do sistema (no iPad, a janela de compartilhar: Salvar em Arquivos, AirDrop, Mensagens...) e responde {id, ok}
    // pelo evento gsSaveFileDone (src/platform/native.js)
    void saveDone (const var& id, bool ok)
    {
        auto* done = new DynamicObject();
        done->setProperty ("id", id);
        done->setProperty ("ok", ok);
        browser.emitEventIfBrowserIsVisible ("gsSaveFileDone", var (done));
    }

    void saveFile (const var& v)
    {
        const auto id = v.getProperty ("id", 0);
        auto bytes = std::make_shared<MemoryOutputStream>(), icon = std::make_shared<MemoryOutputStream>();
        Base64::convertFromBase64 (*bytes, v.getProperty ("data", "").toString());
        Base64::convertFromBase64 (*icon, v.getProperty ("icon", "").toString()); // prévia do projeto .gstudio (1.7.10)
        const auto name = File::createLegalFileName (v.getProperty ("name", "G-STUDIO").toString());
        const auto arq = v.getProperty ("arquivo", "").toString(); const auto src = motor == nullptr ? File() : arq == "rec" ? motor->gravacao() : arq == "faixas" ? motor->faixasZip() : File(); // a gravação e as faixas separadas já estão no disco

       #if JUCE_IOS
        // o arquivo vai para uma pasta temporária com o nome certo e a janela de compartilhar oferece os destinos
        const auto dir = File::getSpecialLocation (File::tempDirectory).getChildFile ("salvar");
        dir.deleteRecursively();
        dir.createDirectory();
        const auto f = dir.getChildFile (name);
        const bool pronto = src != File() ? src.existsAsFile() && src.copyFileTo (f) : f.replaceWithData (bytes->getData(), bytes->getDataSize());
        if (! pronto) { saveDone (id, false); return; }
        shareBox = ContentSharer::shareFilesScoped ({ URL (f) }, [this, id] (bool ok, const String&) { saveDone (id, ok); }, this);
        ignoreUnused (icon);
       #else
        chooser = std::make_unique<FileChooser> ("Salvar", File::getSpecialLocation (File::userHomeDirectory).getChildFile ("Downloads").getChildFile (name));
        chooser->launchAsync (FileBrowserComponent::saveMode | FileBrowserComponent::canSelectFiles | FileBrowserComponent::warnAboutOverwriting,
                              [this, id, bytes, icon, src] (const FileChooser& fc)
                              {
                                  const auto f = fc.getResult();
                                  const bool ok = f != File() && (src != File() ? src.existsAsFile() && src.copyFileTo (f) : f.replaceWithData (bytes->getData(), bytes->getDataSize()));
                                 #if JUCE_MAC
                                  if (ok && icon->getDataSize() > 0)
                                      setFileIcon (f, icon->getData(), icon->getDataSize()); // o ícone do arquivo no Finder vira a prévia
                                 #endif
                                  saveDone (id, ok);
                              });
       #endif
    }

public:
    // iPad: o app foi para o fundo (tela bloqueada, outro app na frente) ou voltou. O som continua (Info.plist, áudio em
    // segundo plano); só os eventos para a página param enquanto ela dorme
    void segundoPlano (bool f)
    {
        if (motor != nullptr) motor->segundoPlano (f);
       #if GS_AUTOTESTE
        String cat;
       #if JUCE_IOS
        cat = String (([[AVAudioSession sharedInstance] category]).UTF8String) + " opcoes " + String ((int) [[AVAudioSession sharedInstance] categoryOptions]);
       #endif
        appendReport (var (String ("{\"tipo\":\"") + (f ? "fundo" : "frente") + "\",\"blocos\":" + String ((int64) (motor != nullptr ? motor->blocos() : -1)) + ",\"t\":" + String (Time::currentTimeMillis()) + ",\"sessao\":\"" + cat + "\"}"));
       #endif
    }

    // projeto .gstudio aberto com dois cliques no Finder (ou arrastado para o ícone do app): manda o arquivo para a página
    // (evento gsOpenFile, src/state/project-file.js), que pergunta se abre. Se a página ainda está carregando, espera o
    // aviso gsFileHello.
    void openDocument (const File& f)
    {
        MemoryBlock mb;
        if (! f.hasFileExtension ("gstudio") || ! f.loadFileAsData (mb))
            return;
        auto* o = new DynamicObject();
        o->setProperty ("name", f.getFileName());
        o->setProperty ("data", Base64::toBase64 (mb.getData(), mb.getSize()));
        pendingFile = var (o);
        sendPendingFile();
    }

private:
    void sendPendingFile()
    {
        if (! pageReady || pendingFile.isVoid())
            return;
        browser.emitEventIfBrowserIsVisible ("gsOpenFile", pendingFile);
        pendingFile = var();
    }

    bool pageReady = false, quitAsked = false, quitWaiting = false;
public:
    // fechar o app de Mac: a página confere se há mudanças não salvas e, se houver, pergunta (F4). Devolve false se a página
    // ainda não está pronta (fecha na hora); se ela não responder em 2,5 s (travada), fecha assim mesmo
    bool askQuit()
    {
        if (! pageReady) return false;
        if (quitAsked) return true;
        quitAsked = true; quitWaiting = false;
        browser.emitEventIfBrowserIsVisible ("gsQuitAsk", var());
        Component::SafePointer<MainComponent> self (this);
        Timer::callAfterDelay (2500, [self] { if (self != nullptr && self->quitAsked && ! self->quitWaiting) JUCEApplication::getInstance()->quit(); });
        return true;
    }
private:
    var pendingFile;

    // ---------- MIDI: o lado nativo ouve todos os aparelhos e manda cada mensagem para a página (evento gsMidi);
    // a página liga as mensagens às ações das telas (src/input/midi.js) ----------
    void openMidi()
    {
        inputs.clear();
        for (const auto& d : MidiInput::getAvailableDevices())
            if (auto in = MidiInput::openDevice (d.identifier, this))
            {
                in->start();
                inputs.push_back (std::move (in));
            }
        sendMidiDevices();
    }

    void sendMidiDevices()
    {
        Array<var> names;
        for (const auto& in : inputs)
            names.add (in->getName());
        auto* o = new DynamicObject();
        o->setProperty ("devices", names);
        browser.emitEventIfBrowserIsVisible ("gsMidiDevices", var (o));
    }

    // chega na linha do MIDI (não na da tela): monta a mensagem e entrega à página pela linha da tela
    void handleIncomingMidiMessage (MidiInput* source, const MidiMessage& m) override
    {
        auto* o = new DynamicObject();
        if (m.isNoteOn())           { o->setProperty ("k", "on");  o->setProperty ("n", m.getNoteNumber()); o->setProperty ("v", (int) m.getVelocity()); }
        else if (m.isNoteOff())     { o->setProperty ("k", "off"); o->setProperty ("n", m.getNoteNumber()); }
        else if (m.isController())  { o->setProperty ("k", "cc");  o->setProperty ("c", m.getControllerNumber()); o->setProperty ("v", m.getControllerValue()); }
        else if (m.isMidiStart())     o->setProperty ("k", "start");
        else if (m.isMidiContinue())  o->setProperty ("k", "cont");
        else if (m.isMidiStop())      o->setProperty ("k", "stop");
        else if (m.isMidiMachineControlMessage())
        {
            const auto c = m.getMidiMachineControlCommand();
            if (c == MidiMessage::mmc_play || c == MidiMessage::mmc_deferredplay) o->setProperty ("k", "start");
            else if (c == MidiMessage::mmc_stop)                                    o->setProperty ("k", "stop");
            else { delete o; return; }
        }
        else { delete o; return; } // relógio MIDI e o resto ficam de fora (o relógio chega 24 vezes por batida)
        o->setProperty ("ch", m.getChannel());
        o->setProperty ("dev", source != nullptr ? source->getName() : String());
        const var payload (o);
        Component::SafePointer<MainComponent> self (this);
        MessageManager::callAsync ([self, payload] { if (self != nullptr) self->browser.emitEventIfBrowserIsVisible ("gsMidi", payload); });
    }

   #if GS_AUTOTESTE
    // teste sem teclado: uma nota (Dó central, força 100) e depois Start e Stop, pelo aparelho de mentira
    void sendTestMidi()
    {
        if (testOut == nullptr) return;
        testOut->sendMessageNow (MidiMessage::noteOn (1, 60, (uint8) 100));
        Timer::callAfterDelay (400,  [this] { testOut->sendMessageNow (MidiMessage::noteOff (1, 60)); });
        Timer::callAfterDelay (900,  [this] { testOut->sendMessageNow (MidiMessage::midiStart()); });
        Timer::callAfterDelay (2400, [this] { testOut->sendMessageNow (MidiMessage::midiStop()); });
    }
    std::unique_ptr<MidiOutput> testOut;

   #endif

    // motor em C++ (B4; no app de verdade desde a C4d): a página pede para ligar; um por vez, e a cada recarga da
    // página começa do zero
    void startMotor()
    {
        motor = nullptr; // o anterior fecha a placa de som antes do novo abrir
        motor = std::make_unique<Motor> (webRoot(), [this] (const var& v) { browser.emitEventIfBrowserIsVisible ("gsEngineEvent", v); });
        const auto err = motor->start();
       #if GS_AUTOTESTE
        appendReport (var (String ("{\"tipo\":\"motor-ligado\",\"erro\":\"") + err + "\"}"));
       #else
        if (err.isNotEmpty()) DBG ("motor em C++: " << err);
       #endif
    }
    std::unique_ptr<Motor> motor;

    WebBrowserComponent browser;
    std::unique_ptr<FileChooser> chooser;
    ScopedMessageBox shareBox; // a janela de compartilhar do iPad (fecha sozinha se o app fechar)
    std::vector<std::unique_ptr<MidiInput>> inputs;
    MidiDeviceListConnection midiConn;
    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (MainComponent)
};

class MainWindow final : public DocumentWindow
{
public:
    explicit MainWindow (const String& name)
        : DocumentWindow (name, Colours::black, DocumentWindow::allButtons)
    {
       #if JUCE_IOS
        setTitleBarHeight (0);
        setContentOwned (content = new MainComponent(), false);
       #else
        setUsingNativeTitleBar (true);
        setContentOwned (content = new MainComponent(), true);
        setResizable (true, true);
        setResizeLimits (1024, 700, 10000, 10000);
        centreWithSize (getWidth(), getHeight());
       #endif
        setVisible (true);
       #if JUCE_IOS
        // a tela inteira do iPad, sem a barra de status (hora, bateria) e com a barrinha de baixo que some sozinha
        Desktop::getInstance().setKioskModeComponent (this, false);
       #if GS_AUTOTESTE
        Desktop::setScreenSaverEnabled (false); // versão de teste: a tela não apaga durante os testes longos
       #endif
        if (auto* peer = getPeer())
            ajustarWebView ((UIView*) peer->getNativeHandle());
       #endif
    }

    void closeButtonPressed() override { JUCEApplication::getInstance()->systemRequestedQuit(); }

    MainComponent* content = nullptr; // a janela é dona dele (setContentOwned)

private:
    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (MainWindow)
};

class Application final : public JUCEApplication
{
public:
    const String getApplicationName() override       { return JUCE_APPLICATION_NAME_STRING; }
    const String getApplicationVersion() override    { return JUCE_APPLICATION_VERSION_STRING; }
    bool moreThanOneInstanceAllowed() override       { return false; }

    void initialise (const String& cl) override
    {
        window = std::make_unique<MainWindow> (getApplicationName());
        openFiles (cl);
        for (auto& f : pending) window->content->openDocument (f);
        pending.clear();
    }
    // arquivo .gstudio aberto pelo Finder: o JUCE entrega o caminho (entre aspas se tiver espaço), às vezes antes de a janela existir
    void anotherInstanceStarted (const String& cl) override { openFiles (cl); if (window != nullptr) { for (auto& f : pending) window->content->openDocument (f); pending.clear(); } }
    void shutdown() override                         { window = nullptr; }
    void suspended() override                        { if (window != nullptr) window->content->segundoPlano (true); }
    void resumed() override                          { if (window != nullptr) window->content->segundoPlano (false); }
   #if JUCE_MAC
    void systemRequestedQuit() override              { if (window != nullptr && window->content != nullptr && window->content->askQuit()) return; quit(); }
   #else
    void systemRequestedQuit() override              { quit(); }
   #endif
    // arquivo entregue pelo sistema fora da linha de comando (no iPad, "abrir no G-STUDIO" pelo app Arquivos ou AirDrop)
    void abrir (const File& f) { if (window != nullptr) window->content->openDocument (f); else pending.add (f); }

private:
    void openFiles (const String& cl)
    {
        for (auto t : StringArray::fromTokens (cl, " ", "\""))
        {
            const File f (t.unquoted());
            if (t.isNotEmpty() && File::isAbsolutePath (t.unquoted()) && f.hasFileExtension ("gstudio") && f.existsAsFile())
                pending.add (f);
        }
    }

    std::unique_ptr<MainWindow> window;
    Array<File> pending;
};
} // namespace gstudio

#if JUCE_IOS
// C5c: .gstudio aberto pelo app Arquivos, AirDrop ou "abrir em" no iPad. O JUCE usa cenas (UIScene) e a cena dele não trata
// arquivos: aqui ela ganha esse pedaço (scene:openURLContexts: com o app aberto; com o app fechado o arquivo vem no
// willConnectToSession). O arquivo é copiado para a pasta temporária do app e segue pelo mesmo caminho dos dois cliques no Finder.
static void gsAbrirURLs (NSSet* contextos)
{
    for (UIOpenURLContext* c in contextos)
    {
        NSURL* url = c.URL; if (url == nil || ! url.isFileURL) continue;
        const bool acesso = [url startAccessingSecurityScopedResource];
        const File origem (String::fromUTF8 (url.path.UTF8String));
        const auto copia = File::getSpecialLocation (File::tempDirectory).getChildFile ("abrir").getChildFile (origem.getFileName());
        copia.getParentDirectory().createDirectory(); copia.deleteFile();
        const bool ok = origem.copyFileTo (copia);
        if (acesso) [url stopAccessingSecurityScopedResource];
        if (ok) if (auto* app = dynamic_cast<gstudio::Application*> (JUCEApplication::getInstance())) app->abrir (copia);
    }
}
static IMP gsConectarOriginal = nullptr;
static void gsConectar (id self, SEL sel, UIScene* cena, UISceneSession* sessao, UISceneConnectionOptions* opcoes)
{
    if (gsConectarOriginal != nullptr) ((void (*) (id, SEL, UIScene*, UISceneSession*, UISceneConnectionOptions*)) gsConectarOriginal) (self, sel, cena, sessao, opcoes);
    gsAbrirURLs (opcoes.URLContexts);
}
static void gsAbrirContextos (id, SEL, UIScene*, NSSet* contextos) { gsAbrirURLs (contextos); }
static const bool gsArquivosInstalados = []
{
    Class c = NSClassFromString (@"JuceAppSceneDelegate"); if (c == nil) return false;
    if (Method m = class_getInstanceMethod (c, @selector (scene:willConnectToSession:options:))) gsConectarOriginal = method_setImplementation (m, (IMP) gsConectar);
    class_addMethod (c, @selector (scene:openURLContexts:), (IMP) gsAbrirContextos, "v@:@@");
    return true;
}();
#endif

START_JUCE_APPLICATION (gstudio::Application)
