// GSFirmeza: mede o motor na placa de som, entregando SEMPRE silêncio. Mac (sem janela): <club.json ou pasta de gêneros> <pasta smp>
// <relatorio.txt> <segundos> <bloco> [tudo]. iPad: roda sozinho uma sequência de fases e mostra o relatório na tela.
// Com uma pasta de gêneros (no iPad, dados/generos, montada por preparar-ipad.sh), cada gênero toca uma parte igual da fase, como alguém
// trocando de gênero no app; cada troca para o motor um instante, carrega o gênero e volta (igual ao app).
// A cada segundo loops trocam por comando, como alguém tocando nos pads. Mede atrasos, silêncios, memória e custo.
#include <juce_gui_basics/juce_gui_basics.h>
#include <juce_audio_devices/juce_audio_devices.h>
#include "../src/engine.h"
#include <mach/mach.h>
#include <sys/sysctl.h>
#include <time.h>
#if JUCE_IOS
 #import <Foundation/Foundation.h>
#endif
using namespace juce;
static double footprintMB() { task_vm_info_data_t i; mach_msg_type_number_t n = TASK_VM_INFO_COUNT; return task_info(mach_task_self(), TASK_VM_INFO, (task_info_t) &i, &n) == KERN_SUCCESS ? double(i.phys_footprint) / 1048576. : -1; }
static double nowS() { return Time::getMillisecondCounterHiRes() * .001; }
static double cpuS() { timespec t; clock_gettime(CLOCK_THREAD_CPUTIME_ID, &t); return double(t.tv_sec) + double(t.tv_nsec) * 1e-9; }
static String thermal()
{
   #if JUCE_IOS
    switch ([[NSProcessInfo processInfo] thermalState]) { case NSProcessInfoThermalStateNominal: return "normal"; case NSProcessInfoThermalStateFair: return "morno"; case NSProcessInfoThermalStateSerious: return "quente"; default: return "critico"; }
   #else
    return "-";
   #endif
}
static String model() { char b[128] {}; size_t n = sizeof(b); sysctlbyname("hw.machine", b, &n, nullptr, 0); return b; }
static void loadAll(gs::Engine& e, const String& json, const String& smp)
{
    e.load(gs::Json::parse(File(json).loadFileAsString().toStdString()));
    for (auto n : { "clap909", "palma", "hat_c", "hat_o", "ride", "crash", "letsgo", "conga_hi", "conga_mid", "conga_lo", "bongo_hi", "bongo_lo", "logdrum" }) { gs::Audio a; if (! gs::readWav(File(smp).getChildFile(String(n) + ".wav").getFullPathName().toStdString(), a)) continue; float pk = 1e-6f; for (float x : a.L) pk = std::max(pk, std::fabs(x)); for (auto* v : { &a.L, &a.R }) for (float& x : *v) x /= pk; e.smp.m[n] = std::move(a); }
}
struct Probe : AudioIODeviceCallback
{
    gs::Engine& e; std::vector<float> l = std::vector<float>(8192), r = l; std::atomic<long> calls { 0 }, late { 0 }, mute { 0 }, over50 { 0 }; std::atomic<double> worst { 0 }, total { 0 }, audio { 0 }, gap { 0 }; double last = 0; std::atomic<int> size { 0 }; double sr = 48000; long quiet = 0;
    Probe(gs::Engine& x) : e(x) {}
    void reset() { calls = late = mute = over50 = 0; worst = total = audio = gap = 0.; quiet = 0; last = 0; }
    void audioDeviceAboutToStart(AudioIODevice* d) override { sr = d->getCurrentSampleRate(); }
    void audioDeviceStopped() override {}
    void audioDeviceIOCallbackWithContext(const float* const*, int, float* const* out, int ch, int n, const AudioIODeviceCallbackContext&) override
    {
        const double t0 = nowS(), dl = n / sr; size = n; if (last > 0 && t0 - last > gap) gap = t0 - last; last = t0; e.process(l.data(), r.data(), n);
        float pk = 0; for (int i = 0; i < n; ++i) pk = std::max(pk, std::fabs(l[(size_t) i]));
        quiet = pk < 1e-5f ? quiet + n : 0; if (quiet > sr * .5) mute++; // meio segundo calado com tudo tocando = falha
        for (int c = 0; c < ch; ++c) FloatVectorOperations::clear(out[c], n); // SEMPRE silêncio
        const double d = nowS() - t0, f = d / dl; calls++; total = total.load() + d; audio = audio.load() + dl; if (f > worst) worst = f; if (f > 1) late++; if (f > .5) over50++;
    }
};
struct Phase { int sec, block; bool tudo = false; }; // tudo: efeitos, Remix FX, One Shots, loops trocados e audição juntos (C2d)
struct View : Component { String t; void parentHierarchyChanged() override { fit(); } void parentSizeChanged() override { fit(); } void fit() { auto b = Desktop::getInstance().getDisplays().getPrimaryDisplay()->totalArea; if (getBounds() != b) setBounds(b); } void paint(Graphics& g) override { g.fillAll(Colours::black); g.setColour(Colours::white); g.setFont(Font(FontOptions(15.f))); AttributedString q; q.append(t, Font(FontOptions(15.f)), Colours::white); q.draw(g, getLocalBounds().toFloat().reduced(30.f, 60.f)); } };
struct App : JUCEApplication, Timer
{
    const String getApplicationName() override { return "GSFirmeza"; }
    const String getApplicationVersion() override { return "1"; }
    gs::Engine e; Probe p { e }; AudioDeviceManager dm; std::vector<Phase> phases; size_t ph = 0; Array<File> gens; int gi = 0, nTrocas = 0; double trocaMax = 0; double t0 = 0; int k = 0, x0 = 0; double m0 = -1; Random rnd { 7 }; File rep; String json, smp, text; std::unique_ptr<View> view;
    void say(const String& s) { text << s << "\n"; rep.appendText(s + "\n"); Logger::writeToLog(s); if (view) { view->fit(); view->t = text; view->repaint(); } }
    void initialise(const String&) override
    {
        auto a = getCommandLineParameterArray();
       #if JUCE_IOS
        const auto d = File::getSpecialLocation(File::currentApplicationFile).getChildFile("dados"); json = d.getChildFile(d.getChildFile("generos").isDirectory() ? "generos" : "club.json").getFullPathName(); smp = d.getFullPathName(); rep = File::getSpecialLocation(File::userDocumentsDirectory).getChildFile("relatorio.txt");
        phases = { { 900, 128, true } }; Desktop::setScreenSaverEnabled(false);
        view = std::make_unique<View>(); view->addToDesktop(0); view->setBounds(Desktop::getInstance().getDisplays().getPrimaryDisplay()->totalArea); view->setVisible(true);
       #else
        if (a.size() < 5) { setApplicationReturnValue(2); quit(); return; }
        json = a[0]; smp = a[1]; rep = File(a[2]); phases = { { a[3].getIntValue(), a[4].getIntValue(), a.size() > 5 && a[5] == "tudo" } };
       #endif
        if (File(json).isDirectory()) { gens = File(json).findChildFiles(File::findFiles, false, "*.json"); gens.sort(); for (int i = 0; i < gens.size(); ++i) if (gens[i].getFileNameWithoutExtension() == "house") gens.move(i, 0); if (gens.isEmpty()) { setApplicationReturnValue(2); quit(); return; } json = gens[0].getFullPathName(); }
        rep.deleteFile(); say("G-STUDIO, medicao do motor em silencio. Deixe esta tela aberta ate aparecer FIM."); say("aparelho " + model() + ", calor " + thermal());
        Timer::callAfterDelay(500, [this] { begin(); });
    }
    void begin()
    {
        double i0 = nowS(); loadAll(e, json, smp); const double tl = nowS() - i0; i0 = nowS(); e.prepare(gs::kit(e.kitId), 48000); say("abrir dados e amostras " + String(tl, 2) + " s, preparar o motor " + String(nowS() - i0, 2) + " s");
        bench();
        i0 = nowS(); auto err = dm.initialise(0, 2, nullptr, true); if (err.isNotEmpty() || ! dm.getCurrentAudioDevice()) { say("sem placa de som: " + err); say("FIM"); finish(); return; }
        say("abrir a placa de som " + String(nowS() - i0, 2) + " s"); start();
    }
    // custo sem a placa, em tempo de processador: as 14 linhas e 64 vozes ao mesmo tempo
    void bench()
    {
        std::vector<float> a(128), b(128); String o = "custo sem a placa (14 linhas, loops 1 a 4):";
        for (int q = 0; q < 4; ++q) { e.prepare(gs::kit(e.kitId), 48000); for (int l = 0; l < gs::NLANES; ++l) e.push({ gs::Cmd::SetClip, l, q }); e.push({ gs::Cmd::Play }); double t = cpuS(); for (int i = 0; i < 3000; ++i) e.process(a.data(), b.data(), 128); o << " " << String(100 * (cpuS() - t) / 8., 1) << "%"; }
        say(o);
        if (gens.size() > 1) { o = "custo sem a placa por genero (14 linhas, loop 1):"; for (auto& g : gens) { e.load(gs::Json::parse(g.loadFileAsString().toStdString())); e.prepare(gs::kit(e.kitId), 48000); for (int l = 0; l < gs::NLANES; ++l) e.push({ gs::Cmd::SetClip, l, 0 }); e.push({ gs::Cmd::Play }); double t = cpuS(); for (int i = 0; i < 3000; ++i) e.process(a.data(), b.data(), 128); o << " " << g.getFileNameWithoutExtension() << " " << String(100 * (cpuS() - t) / 8., 1) << "%"; }
          say(o); e.load(gs::Json::parse(gens[0].loadFileAsString().toStdString())); gi = 0; }
        { // C4a: as 14 linhas do gênero e mais 50 criadas pelas telas (os 14 tipos se repetindo), todas tocando
          for (int sl = gs::NLANES; sl < gs::MAXL; ++sl) { const int t = (sl - gs::NLANES) % gs::NLANES; e.reserveLane(sl, t); e.push({ gs::Cmd::Lane, sl, t }); const auto& L = e.st["p"][gs::laneName(t)].a;
            for (size_t i = 0; i < std::min<size_t>(4, L.size()); ++i) { owned.push_back(std::make_unique<gs::Pattern>(e.parse(L[i], t))); e.push({ gs::Cmd::Pat, sl, int(i), 0, 0, owned.back().get() }); } }
          e.prepare(gs::kit(e.kitId), 48000); for (int l = 0; l < gs::MAXL; ++l) e.push({ gs::Cmd::SetClip, l, (l / gs::NLANES) % 4 }); e.push({ gs::Cmd::Play }); e.process(a.data(), b.data(), 128);
          double t = cpuS(); for (int i = 0; i < 3000; ++i) e.process(a.data(), b.data(), 128); say("64 linhas juntas (14 do genero e 50 novas), sem a placa: " + String(100 * (cpuS() - t) / 8., 1) + "% (perdidos " + String((int) e.dropped.load()) + ")");
          for (int sl = gs::NLANES; sl < gs::MAXL; ++sl) e.push({ gs::Cmd::Lane, sl, -1 }); e.push({ gs::Cmd::Stop }); e.process(a.data(), b.data(), 128); while (auto* p = e.takeOld()) for (auto it = owned.begin(); it != owned.end(); ++it) if (it->get() == p) { owned.erase(it); break; } }
        if (gens.size() > 1) { // C4c: 50 linhas trazidas de outros gêneros (bateria, pratos, timbres e volumes de cada um), com as 14 do gênero, todas tocando
          std::vector<gs::Json> js; for (auto& g : gens) js.push_back(gs::Json::parse(g.loadFileAsString().toStdString()));
          e.load(js[0]); e.prepare(gs::kit(e.kitId), 48000); std::vector<std::unique_ptr<gs::Snd>> snds;
          for (int sl = gs::NLANES; sl < gs::MAXL; ++sl) {
            const int n = sl - gs::NLANES, t = n % gs::NLANES; const auto& j = js[size_t(1 + (n / gs::NLANES + n) % (js.size() - 1))]; const auto& S = j["style"];
            const int kid = std::max(0, std::min(gs::NKITS - 1, int(j["kit"].num(4)))); const auto& K = gs::kit(kid);
            auto sn = std::make_unique<gs::Snd>(); sn->kit = e.drums.kitSnd(kid); sn->tom = S["snd"]["tom"]["smp"].num() != 0 ? 1 : 0;
            for (int q = 0; q < gs::NLANES; ++q) { const float m = gs::db(float(j["mix"][gs::laneName(q)].num(0))); sn->g[size_t(q)] = q < gs::NDRUM ? (q == gs::PERC ? 1 : gs::db(K.trim[size_t(q)])) * m : m; }
            e.reserveLane(sl, t); e.push({ gs::Cmd::Lane, sl, t }); e.push({ gs::Cmd::Snd, sl, 0, 0, 0, nullptr, 0, nullptr, sn.get() }); snds.push_back(std::move(sn));
            const auto& L = S["p"][gs::laneName(t)].a; for (size_t i = 0; i < std::min<size_t>(4, L.size()); ++i) { owned.push_back(std::make_unique<gs::Pattern>(e.parseWith(L[i], t, S))); e.push({ gs::Cmd::Pat, sl, int(i), 0, 0, owned.back().get() }); } }
          for (int l = 0; l < gs::MAXL; ++l) e.push({ gs::Cmd::SetClip, l, (l / gs::NLANES) % 4 }); e.push({ gs::Cmd::Play }); e.process(a.data(), b.data(), 128);
          double t = cpuS(); for (int i = 0; i < 3000; ++i) e.process(a.data(), b.data(), 128); say("64 linhas juntas (14 do genero e 50 de outros generos), sem a placa: " + String(100 * (cpuS() - t) / 8., 1) + "% (perdidos " + String((int) e.dropped.load()) + ")");
          for (int sl = gs::NLANES; sl < gs::MAXL; ++sl) { e.push({ gs::Cmd::Snd, sl, 0, 0, 0, nullptr, 0, nullptr, nullptr }); e.push({ gs::Cmd::Lane, sl, -1 }); } e.push({ gs::Cmd::Stop }); e.process(a.data(), b.data(), 128);
          while (auto* p = e.takeOld()) for (auto it = owned.begin(); it != owned.end(); ++it) if (it->get() == p) { owned.erase(it); break; }
          e.load(js[0]); gi = 0; }
        o = "64 vozes juntas:"; const std::pair<int, const char*> Z[] = { { gs::S_STR, "cordas" }, { gs::S_CHOIR, "coro" }, { gs::S_PIANO, "piano" }, { gs::S_SUPER, "stab" }, { gs::S_JUNO, "pad" } };
        for (auto& z : Z) { e.prepare(gs::kit(e.kitId), 48000); const int ln = z.first == gs::S_STR || z.first == gs::S_CHOIR || z.first == gs::S_JUNO ? gs::PAD : gs::CHORD; for (int i = 0; i < 64; ++i) e.push({ gs::Cmd::HitNow, ln, z.first, 48.f + float(i % 24) }); e.process(a.data(), b.data(), 128); int nv = e.syn.voices(); double t = cpuS(); for (int i = 0; i < 150; ++i) e.process(a.data(), b.data(), 128); o << " " << z.second << " " << String(100 * (cpuS() - t) / .4, 1) << "% (" << nv << ")"; }
        say(o);
    }
    // troca de gênero com a música tocando: o motor para um instante, carrega o próximo e volta (como switchGenre no app de teste)
    void troca()
    {
        gi = (gi + 1) % gens.size(); const auto& g = gens.getReference(gi); const double i0 = nowS();
        dm.removeAudioCallback(&p); e.load(gs::Json::parse(g.loadFileAsString().toStdString())); e.prepare(gs::kit(e.kitId), (float) dm.getCurrentAudioDevice()->getCurrentSampleRate());
        for (int l = 0; l < gs::NLANES; ++l) e.push({ gs::Cmd::SetClip, l, 0 }); e.push({ gs::Cmd::Play }); if (phases[ph].tudo) e.push({ gs::Cmd::Rx, 1, 6 });
        p.last = 0; p.quiet = 0; dm.addAudioCallback(&p); const double ms = 1000 * (nowS() - i0); trocaMax = jmax(trocaMax, ms); ++nTrocas;
        say("genero " + g.getFileNameWithoutExtension() + " (" + String(roundToInt(e.bpm)) + " BPM, bateria " + String::charToString(juce_wchar('A' + e.kitId)) + ") aos " + String(roundToInt(nowS() - t0)) + " s, troca em " + String(roundToInt(ms)) + " ms; ate aqui ATRASADOS " + String((int64) p.late.load()) + ", SILENCIOS " + String((int64) p.mute.load()) + ", pior " + String(roundToInt(100 * p.worst)) + "% do prazo");
    }
    void start()
    {
        dm.removeAudioCallback(&p); auto s = dm.getAudioDeviceSetup(); s.bufferSize = phases[ph].block; dm.setAudioDeviceSetup(s, true);
        e.prepare(gs::kit(e.kitId), (float) dm.getCurrentAudioDevice()->getCurrentSampleRate()); for (int l = 0; l < gs::NLANES; ++l) e.push({ gs::Cmd::SetClip, l, 0 }); e.push({ gs::Cmd::Play });
        if (phases[ph].tudo) e.push({ gs::Cmd::Rx, 1, 6 }); /* painel do Remix FX aberto, como no app */
        p.reset(); dm.addAudioCallback(&p); t0 = nowS(); k = 0; m0 = -1; x0 = dm.getXRunCount(); startTimer(1000);
    }
    std::vector<std::unique_ptr<gs::Pattern>> owned; int64_t minuteAt = 0;
    const bool semFita = SystemStats::getEnvironmentVariable("GS_SEM_FITA", "") == "1";
    const int fitaSo = SystemStats::getEnvironmentVariable("GS_FITA", "0").getIntValue(); /* GS_FITA=1, 2 ou 3: só reverse, só scratch ou só tape stop */
    void tudo()
    {
        using C = gs::Cmd; const int a = rnd.nextInt(100);
        if (a < 20) { const int f = rnd.nextInt(5); e.push({ C::Fx, f, gs::FF_STYLE, (float) rnd.nextInt(3) }); e.push({ C::Fx, f, gs::FF_MASK, (float) (rnd.nextInt(1 << 14)) }); e.push({ C::Fx, f, gs::FF_MASTER, rnd.nextFloat() < .2f ? 1.f : 0.f }); e.push({ C::Fx, f, rnd.nextInt(gs::NP), rnd.nextFloat() }); e.push({ C::Fx, f, gs::FF_ACT, rnd.nextFloat() < .6f ? 1.f : 0.f }); }
        else if (a < 35) { const int w = rnd.nextInt(semFita ? 4 : 5); /* GS_SEM_FITA=1: sem as fitas, para separar o silêncio que elas causam de propósito */ e.push({ C::Rx, rnd.nextFloat() < .5f ? 1 : 0, w == 4 ? 4 : w == 3 ? 7 : w, w == 4 ? (float) (fitaSo ? fitaSo : 1 + rnd.nextInt(3)) : rnd.nextFloat(), rnd.nextFloat() }); }
        else if (a < 45) e.push({ C::Shot, rnd.nextInt(8), rnd.nextInt(2) });
        else if (a < 60) { // loop novo do usuário trocado com a música tocando (montado aqui, fora do áudio)
          const int ln = rnd.nextInt(gs::NLANES); String d = "{\"len\":16,\"data\":["; for (int i = 0; i < 16; ++i) if (rnd.nextFloat() < .3f) d << (d.endsWith("[") ? "" : ",") << (ln < gs::NDRUM ? String(i) : "[" + String(i) + "," + String(36 + rnd.nextInt(36)) + ",1]");
          d << "]}"; owned.push_back(std::make_unique<gs::Pattern>(e.parse(gs::Json::parse(d.toStdString()), ln))); const int sl = 4 + rnd.nextInt(4); e.push({ C::Pat, ln, sl, 0, 0, owned.back().get() }); e.push({ C::SetClip, ln, sl }); }
        else if (a < 65) { static const char* N[] = { "conga_hi", "crash", "letsgo", "ride" }; e.push({ C::Aud, 0, 0, 2, 0, nullptr, 0, e.smp.get(N[rnd.nextInt(4)]) }); }
        while (auto* p = e.takeOld()) for (auto it = owned.begin(); it != owned.end(); ++it) if (it->get() == p) { owned.erase(it); break; }
    }
    void timerCallback() override
    {
        if (phases[ph].tudo) { tudo(); if (k > 0 && k % 60 == 0) say("minuto " + String(k / 60) + ": blocos " + String((int64) p.calls.load()) + ", ATRASADOS " + String((int64) p.late.load()) + ", pior " + String(roundToInt(100 * p.worst)) + "% do prazo, media " + String(100 * p.total / jmax(.001, p.audio.load()), 1) + "%, memoria " + String(footprintMB(), 1) + " MB, loops guardados " + String((int) owned.size()) + ", calor " + thermal()); }
        if (++k == 5) m0 = footprintMB();
        for (int i = 0; i < 2; ++i) e.push({ gs::Cmd::SetClip, rnd.nextInt(gs::NLANES), rnd.nextInt(4) });
        e.push({ gs::Cmd::SetClip, gs::KICK, rnd.nextInt(2) }); if (k % 10 == 0) { e.push({ gs::Cmd::Mute, gs::HAT, (k / 10) % 2 }); e.push({ gs::Cmd::Volume, gs::PAD, 0, .3f + .2f * rnd.nextFloat() }); }
        if (gens.size() > 1 && nTrocas < gens.size() - 1 && nowS() - t0 >= (nTrocas + 1) * double(phases[ph].sec) / gens.size()) troca(); // cada gênero toca uma parte igual da fase
        if (nowS() - t0 < phases[ph].sec) return;
        stopTimer(); dm.removeAudioCallback(&p); auto* d = dm.getCurrentAudioDevice(); String o;
        o << "bloco pedido " << phases[ph].block << ", usado " << p.size.load() << " (" << d->getName() << ", " << String(roundToInt(p.sr)) << " Hz, saida informada " << String(1000. * d->getOutputLatencyInSamples() / p.sr, 1) << " ms), " << String(roundToInt(nowS() - t0)) << " s: som pedido pela placa " << String(p.audio.load(), 1) << " s (tem que ser igual ao tempo), maior intervalo " << String(roundToInt(1000 * p.gap)) << " ms, blocos " << String((int64) p.calls.load()) << ", ATRASADOS " << String((int64) p.late.load()) << ", acima de metade do prazo " << String((int64) p.over50.load()) << ", falhas do sistema " << (dm.getXRunCount() - x0) << ", SILENCIOS " << String((int64) p.mute.load()) << ", perdidos " << String((int) e.dropped.load()) << ", media " << String(100 * p.total / jmax(.001, p.audio.load()), 1) << "%, pior bloco " << String(roundToInt(100 * p.worst)) << "% do prazo, memoria " << String(m0, 1) << " a " << String(footprintMB(), 1) << " MB, calor " << thermal();
        if (nTrocas) o << ", trocas de genero " << nTrocas << " (a mais lenta " << String(roundToInt(trocaMax)) << " ms)";
        say(o); if (++ph < phases.size()) { start(); return; }
        dm.closeAudioDevice(); say("FIM"); finish();
    }
    void finish()
    {
       #if ! JUCE_IOS
        quit();
       #endif
    }
    void suspended() override { say("AVISO: o programa saiu da tela; a medicao pode nao valer"); }
    void resumed() override { say("voltou para a tela"); }
    void shutdown() override { stopTimer(); dm.removeAudioCallback(&p); view = nullptr; }
};
START_JUCE_APPLICATION(App)
