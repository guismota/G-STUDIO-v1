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

    WebBrowserComponent::Resource r;
    r.data.resize (block.getSize());
    std::memcpy (r.data.data(), block.getData(), block.getSize());
    r.mimeType = mimeFor (file.getFileExtension().trimCharactersAtStart ("."));
    return r;
}

class MainComponent final : public Component
{
public:
    MainComponent()
        : browser (WebBrowserComponent::Options {}
                       .withBackend (WebBrowserComponent::Options::Backend::defaultBackend)
                       .withNativeIntegrationEnabled()
                       .withKeepPageLoadedWhenBrowserIsHidden()
                       .withResourceProvider ([] (const String& url) { return provide (url); }))
    {
        addAndMakeVisible (browser);
        browser.goToURL (WebBrowserComponent::getResourceProviderRoot());
        setSize (1440, 900); // o tamanho de Mac em que as telas são conferidas
    }

    void resized() override { browser.setBounds (getLocalBounds()); }

private:
    WebBrowserComponent browser;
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
