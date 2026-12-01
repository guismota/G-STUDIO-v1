// GSFirmeza <pasta dados (house.json)> <pasta smp> <relatorio.txt> <segundos> <tamanho do bloco>
// O motor roda dentro da chamada da placa de som e calcula tudo, mas a saída entregue é sempre zero. A cada segundo um
// loop troca por comando, como alguém tocando nos pads. Mede atrasos, silêncios, memória e custo.
#include <juce_gui_basics/juce_gui_basics.h>
#include <juce_audio_devices/juce_audio_devices.h>
#include "../src/engine.h"
#include <mach/mach.h>
using namespace juce;
static double footprintMB() { task_vm_info_data_t i; mach_msg_type_number_t n = TASK_VM_INFO_COUNT; return task_info(mach_task_self(), TASK_VM_INFO, (task_info_t) &i, &n) == KERN_SUCCESS ? double(i.phys_footprint) / 1048576. : -1; }
static double nowS() { return Time::getMillisecondCounterHiRes() * .001; }
static void loadAll(gs::Engine& e, const String& json, const String& smp)
{
    e.load(gs::Json::parse(File(json).loadFileAsString().toStdString()));
    for (auto n : { "clap909", "palma", "hat_c", "hat_o", "ride", "crash", "letsgo", "conga_hi", "conga_mid", "conga_lo", "bongo_hi", "bongo_lo" }) { gs::Audio a; if (gs::readWav(File(smp).getChildFile(String(n) + ".wav").getFullPathName().toStdString(), a)) { float pk = 1e-6f; for (float x : a.L) pk = std::max(pk, std::fabs(x)); for (auto* v : { &a.L, &a.R }) for (float& x : *v) x /= pk; e.smp.m[n] = std::move(a); } }
}
struct Probe : AudioIODeviceCallback
{
    gs::Engine& e; std::vector<float> l = std::vector<float>(8192), r = l; std::atomic<long> calls { 0 }, late { 0 }, gaps { 0 }, mute { 0 }, over50 { 0 }; std::atomic<double> worst { 0 }, total { 0 }, worstGap { 0 }; double sr = 48000, last = 0; long quiet = 0; int size = 0;
    Probe(gs::Engine& x) : e(x) {}
    void audioDeviceAboutToStart(AudioIODevice* d) override { sr = d->getCurrentSampleRate(); last = 0; }
    void audioDeviceStopped() override {}
    void audioDeviceIOCallbackWithContext(const float* const*, int, float* const* out, int ch, int n, const AudioIODeviceCallbackContext&) override
    {
        const double t0 = nowS(), dl = n / sr; size = n;
        if (last > 0) { const double g = t0 - last; if (g > dl * 2) gaps++; if (g > worstGap) worstGap = g; } last = t0;
        e.process(l.data(), r.data(), n);
        float pk = 0; for (int i = 0; i < n; ++i) pk = std::max(pk, std::fabs(l[(size_t) i]));
        quiet = pk < 1e-5f ? quiet + n : 0; if (quiet > sr * .5) mute++; // meio segundo calado com tudo tocando = falha
        for (int c = 0; c < ch; ++c) FloatVectorOperations::clear(out[c], n); // SEMPRE silêncio
        const double d = nowS() - t0; calls++; total = total + d; if (d > worst) worst = d; if (d > dl) late++; if (d > dl * .5) over50++;
    }
};
struct App : JUCEApplication, Timer
{
    const String getApplicationName() override { return "GSFirmeza"; }
    const String getApplicationVersion() override { return "1"; }
    gs::Engine e; Probe p { e }; AudioDeviceManager dm; StringArray a; double end = 0, t0 = 0; int k = 0; Array<double> mem; int x0 = 0; Random rnd { 7 }; File rep; bool ios = false;
    void initialise(const String&) override
    {
        a = getCommandLineParameterArray();
       #if JUCE_IOS
        const auto res = File::getSpecialLocation(File::currentApplicationFile); a = { res.getChildFile("dados/club.json").getFullPathName(), res.getChildFile("dados").getFullPathName(), File::getSpecialLocation(File::userDocumentsDirectory).getChildFile("relatorio.txt").getFullPathName(), "20", "256" };
       #endif
        if (a.size() < 5) { setApplicationReturnValue(2); quit(); return; }
        rep = File(a[2]); rep.deleteFile(); const double i0 = nowS(); loadAll(e, a[0], a[1]);
        auto err = dm.initialise(0, 2, nullptr, true); if (err.isNotEmpty() || ! dm.getCurrentAudioDevice()) { rep.replaceWithText("sem placa de som: " + err); quit(); return; }
        auto s = dm.getAudioDeviceSetup(); s.bufferSize = a[4].getIntValue(); err = dm.setAudioDeviceSetup(s, true);
        e.prepare(gs::kit(4), (float) dm.getCurrentAudioDevice()->getCurrentSampleRate());
        for (int l = 0; l < gs::NLANES; ++l) e.push({ gs::Cmd::SetClip, l, 0 }); e.push({ gs::Cmd::Play });
        rep.appendText("preparo do motor: " + String(nowS() - i0, 2) + " s\n"); dm.addAudioCallback(&p); t0 = nowS(); end = t0 + a[3].getDoubleValue(); x0 = dm.getXRunCount(); startTimer(1000);
    }
    void timerCallback() override
    {
        ++k; if (k > 5) mem.add(footprintMB());
        e.push({ gs::Cmd::SetClip, rnd.nextInt(gs::NLANES), rnd.nextInt(4) }); e.push({ gs::Cmd::SetClip, rnd.nextInt(gs::NLANES), rnd.nextInt(4) }); e.push({ gs::Cmd::SetClip, gs::KICK, rnd.nextInt(2) }); if (k % 10 == 0) { e.push({ gs::Cmd::Mute, gs::HAT, (k / 10) % 2 }); e.push({ gs::Cmd::Volume, gs::PAD, 0, .3f + .2f * rnd.nextFloat() }); }
        if (nowS() < end) return;
        stopTimer(); auto* d = dm.getCurrentAudioDevice(); const double sec = nowS() - t0, dl = p.size / p.sr; String o;
        o << "placa " << d->getName() << ", " << String(p.sr, 0) << " Hz, bloco " << p.size << " (" << String(dl * 1000, 2) << " ms), latencia de saida informada " << String(1000. * d->getOutputLatencyInSamples() / p.sr, 1) << " ms, " << String(sec, 0) << " s\n"
          << "blocos " << String((int64) p.calls.load()) << ", atrasados " << String((int64) p.late.load()) << ", acima de metade do prazo " << String((int64) p.over50.load()) << ", chamadas com mais de 2 prazos de intervalo " << String((int64) p.gaps.load()) << " (maior " << String(p.worstGap * 1000, 1) << " ms), falhas contadas pelo sistema " << (dm.getXRunCount() - x0) << "\n"
          << "silencios " << String((int64) p.mute.load()) << ", eventos perdidos " << String((int) e.dropped.load()) << "\n"
          << "media " << String(100 * p.total / sec, 2) << "% do tempo, pior bloco " << String(100 * p.worst / dl, 1) << "% do prazo\n"
          << "memoria MB: inicio " << String(mem.isEmpty() ? -1. : mem.getFirst(), 2) << ", fim " << String(mem.isEmpty() ? -1. : mem.getLast(), 2) << "\n";
        dm.removeAudioCallback(&p); dm.closeAudioDevice(); rep.appendText(o); quit();
    }
    void shutdown() override {}
};
START_JUCE_APPLICATION(App)
