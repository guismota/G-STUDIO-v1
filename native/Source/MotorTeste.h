// Motor em C++ dentro do "G-STUDIO Teste" (parte B4). Só existe na versão de teste do app e entrega SEMPRE silêncio à
// placa de som. A página manda os comandos do protocolo (evento gsEngine) e recebe os eventos (gsEngineEvent).
// Fora da prova: efeitos da barra, Remix FX, One Shots, gravação, sons importados, loops do usuário (slots 4 a 7).
#pragma once
#include <juce_audio_devices/juce_audio_devices.h>
#include <juce_gui_extra/juce_gui_extra.h>
#include "../engine/src/engine.h"
#include <chrono>
#include <mach/mach.h>

namespace gstudio
{
class MotorTeste final : private juce::AudioIODeviceCallback, private juce::Timer
{
public:
    using Emit = std::function<void (const juce::var&)>;
    MotorTeste (juce::File web, Emit e) : emit (std::move (e)), dir (std::move (web)) {}
    ~MotorTeste() override { stopTimer(); dm.removeAudioCallback (this); dm.closeAudioDevice(); }

    static double wallMs() { return (double) std::chrono::duration_cast<std::chrono::microseconds> (std::chrono::system_clock::now().time_since_epoch()).count() * .001; }

    juce::String start()
    {
        if (on) return {};
        eng.load (gs::Json::parse (dir.getChildFile ("motor/club.json").loadFileAsString().toStdString()));
        for (auto n : { "clap909", "palma", "hat_c", "hat_o", "ride", "crash", "letsgo", "conga_hi", "conga_mid", "conga_lo", "bongo_hi", "bongo_lo" })
        {
            gs::Audio a; if (! gs::readWav (dir.getChildFile ("smp/" + juce::String (n) + ".wav").getFullPathName().toStdString(), a)) continue;
            float pk = 1e-6f; for (float x : a.L) pk = std::max (pk, std::fabs (x)); for (auto* v : { &a.L, &a.R }) for (float& x : *v) x /= pk; eng.smp.m[n] = std::move (a);
        }
        auto err = dm.initialise (0, 2, nullptr, true); auto* d = dm.getCurrentAudioDevice(); if (err.isNotEmpty() || d == nullptr) return "sem placa de som: " + err;
        auto s = dm.getAudioDeviceSetup(); s.bufferSize = juce::SystemStats::getEnvironmentVariable ("GS_MOTOR_BLOCO", "128").getIntValue(); dm.setAudioDeviceSetup (s, true); d = dm.getCurrentAudioDevice();
        eng.prepare (gs::kit (4), (float) d->getCurrentSampleRate()); latMs = 1000. * d->getOutputLatencyInSamples() / d->getCurrentSampleRate(); l.resize (8192); r.resize (8192); on = true;
        dm.addAudioCallback (this); startTimerHz (60); return {};
    }

    void command (const juce::var& c)
    {
        const auto t = c.getProperty ("type", "").toString(); const double ts = c.getProperty ("ts", 0.0);
        if (ts > 0) { tJs = ts; tRecv = wallMs(); found = 0; wantPlay = t == "transport.play" || t == "clip.tap"; armed = true; } // medição do toque ao som
        const int ln = lane (c.getProperty ("lane", "").toString()); using C = gs::Cmd; const float val = (float) (double) c.getProperty ("value", 0.0); const bool isOn = (bool) c.getProperty ("on", false);
        if (t == "transport.play") { eng.push ({ C::Play }); want (true); }
        else if (t == "transport.stop") { const bool keep = (bool) c.getProperty ("keep", false); eng.push ({ keep ? C::Pause : C::Stop }); if (! keep) scene = -1; }
        else if (t == "transport.bpm") eng.push ({ C::Bpm, 0, 0, (float) (double) c.getProperty ("bpm", 124.0) });
        else if (t == "clip.tap" && ln >= 0) { scene = -1; eng.push ({ C::Tap, ln, (int) c.getProperty ("slot", 0) }); }
        else if (t == "clip.stopAll") { scene = -1; eng.push ({ C::StopAll }); }
        else if (t == "clips.set") each (c.getProperty ("lanes", {}), [this] (int i, int v) { eng.push ({ C::SetClip, i, v }); });
        else if (t == "scene.launch") { scene = c.getProperty ("index", -1); const auto o = c.getProperty ("lanes", {}); for (int i = 0; i < gs::NLANES; ++i) eng.push ({ C::Queue, i, (int) o.getProperty (gs::laneName (i), -1) }); eng.push ({ C::Scene }); sceneWait = true; }
        else if (t == "mixer.volume" && ln >= 0) eng.push ({ C::Volume, ln, 0, val });
        else if (t == "mixer.mute" && ln >= 0) eng.push ({ C::Mute, ln, isOn });
        else if (t == "mixer.solo" && ln >= 0) eng.push ({ C::Solo, ln, isOn });
        else if (t == "master.volume") eng.push ({ C::Master, 0, 0, val });
        else if (t == "master.pump") eng.push ({ C::Pump, 0, 0, val });
        else if (t == "settings.set") { const auto g = c.getProperty ("cfg", {}); const auto q = g.getProperty ("launch", "bar").toString(); eng.push ({ C::Launch, 0, q == "beat" ? 2 : q == "2bar" ? 1 : 0 }); eng.push ({ C::Swing, 0, 0, (bool) g.getProperty ("swing", true) ? swing : 0.f }); }
        else if (t == "lanes.sync") { if (auto* a = c.getProperty ("lanes", {}).getArray()) for (auto& x : *a) { const int i = lane (x.getProperty ("key", "").toString()); if (i < 0) continue; eng.push ({ C::Volume, i, 0, (float) (double) x.getProperty ("vol", .5) }); eng.push ({ C::Mute, i, (bool) x.getProperty ("muted", false) }); eng.push ({ C::Solo, i, (bool) x.getProperty ("solo", false) }); } }
        else if ((t == "drum.play" || t == "note.play" || t == "note.on") && ln >= 0) { const bool dr = ln < gs::NDRUM; static const int def[7] = { gs::S_DONK, gs::S_SUB, gs::S_SUPER, gs::S_JUNO, gs::S_PLUCK, gs::S_SOUL, gs::S_RISER }; eng.push ({ C::HitNow, ln, dr ? (ln == gs::PERC ? gs::SHAKER : 0) : def[ln - gs::NDRUM], dr ? 1.f : (float) (int) c.getProperty ("note", 60) }); }
        else if (t == "motor.report") emit (report());
    }

private:
    void want (bool) {}
    static int lane (const juce::String& k) { for (int i = 0; i < gs::NLANES; ++i) if (k == gs::laneName (i)) return i; return -1; }
    template <typename F> void each (const juce::var& o, F f) { if (auto* d = o.getDynamicObject()) for (auto& p : d->getProperties()) { const int i = lane (p.name.toString()); if (i >= 0) f (i, (int) p.value); } }
    static juce::DynamicObject* obj (const char* type) { auto* o = new juce::DynamicObject(); o->setProperty ("type", type); return o; }

    void audioDeviceAboutToStart (juce::AudioIODevice* d) override { sr = d->getCurrentSampleRate(); }
    void audioDeviceStopped() override {}
    void audioDeviceIOCallbackWithContext (const float* const*, int, float* const* out, int ch, int n, const juce::AudioIODeviceCallbackContext&) override
    {
        const double t0 = wallMs(); eng.process (l.data(), r.data(), n);
        if (armed && found.load() == 0) for (int i = 0; i < n; ++i) if (std::fabs (l[(size_t) i]) > 3e-4f) { found = t0 + i * 1000. / sr; armed = false; break; }
        for (int c = 0; c < ch; ++c) juce::FloatVectorOperations::clear (out[c], n); // SEMPRE silêncio
        const double d = wallMs() - t0, dl = n * 1000. / sr; calls++; total = total.load() + d; if (d > dl) late++; if (d > worst) worst = d; block = n;
    }

    void timerCallback() override
    {
        auto& s = eng.snap; juce::Array<juce::var> ev; const bool pl = s.playing;
        if (pl != lastPlay) { lastPlay = pl; auto* o = obj ("transport.state"); o->setProperty ("playing", pl); ev.add (juce::var (o)); }
        if (pl && s.step != lastStep) { lastStep = s.step; auto* o = obj ("transport.step"); o->setProperty ("step", lastStep); o->setProperty ("bar", (int) s.bar); ev.add (juce::var (o)); if (lastStep % 4 == 0) { auto* p = obj ("pulse"); p->setProperty ("value", .6); ev.add (juce::var (p)); } } else if (! pl) lastStep = -1;
        bool ch = scene != lastScene; lastScene = scene; bool anyQ = false; auto* lanes = new juce::DynamicObject(); auto* pk = new juce::DynamicObject();
        for (int i = 0; i < gs::NLANES; ++i) { const auto u = (size_t) i; const int a = s.active[u], q = s.queued[u]; ch |= a != la[u] || q != lq[u]; la[u] = a; lq[u] = q; anyQ |= q != -2; auto* x = new juce::DynamicObject(); x->setProperty ("active", a); x->setProperty ("queued", q == -2 ? juce::var() : juce::var (q)); lanes->setProperty (gs::laneName (i), juce::var (x)); pk->setProperty (gs::laneName (i), (double) s.peak[u]); }
        juce::var lv (lanes), pv (pk);
        if (ch) { auto* o = obj ("clips"); o->setProperty ("scene", scene); o->setProperty ("lanes", lv); ev.add (juce::var (o)); }
        if (sceneWait && pl && ! anyQ && ++sceneTicks > 2) { sceneWait = false; sceneTicks = 0; auto* o = obj ("scene.fired"); o->setProperty ("index", scene); ev.add (juce::var (o)); }
        { auto* o = obj ("meters"); o->setProperty ("l", (double) s.l.load()); o->setProperty ("r", (double) s.r.load()); o->setProperty ("lanes", pv); o->setProperty ("sr", sr); ev.add (juce::var (o)); }
        if (found.load() > 0) { auto* o = obj ("motor.toque"); o->setProperty ("js_nativo", tRecv - tJs); o->setProperty ("nativo_som", found.load() - tRecv); o->setProperty ("placa", latMs); o->setProperty ("total", found.load() - tJs + latMs); found = 0; ev.add (juce::var (o)); }
        emit (juce::var (ev));
    }
    juce::var report()
    {
        auto* o = obj ("motor.relatorio"); o->setProperty ("placa", dm.getCurrentAudioDevice() ? dm.getCurrentAudioDevice()->getName() : juce::String()); o->setProperty ("sr", sr); o->setProperty ("bloco", block); o->setProperty ("latencia_placa_ms", latMs); o->setProperty ("blocos", (juce::int64) calls); o->setProperty ("atrasados", (juce::int64) late);
        o->setProperty ("pior_ms", worst.load()); o->setProperty ("media_pct", 100. * total.load() / std::max (1., (double) calls * block * 1000. / sr)); o->setProperty ("perdidos", (int) eng.dropped.load()); o->setProperty ("xruns", dm.getXRunCount());
        task_vm_info_data_t i; mach_msg_type_number_t n = TASK_VM_INFO_COUNT; if (task_info (mach_task_self(), TASK_VM_INFO, (task_info_t) &i, &n) == KERN_SUCCESS) o->setProperty ("memoria_MB", (double) i.phys_footprint / 1048576.);
        juce::Array<juce::var> a; a.add (juce::var (o)); return juce::var (a);
    }

    Emit emit; juce::File dir; gs::Engine eng; juce::AudioDeviceManager dm; bool on = false; std::vector<float> l, r; double sr = 48000, latMs = 0; float swing = .10f; int scene = -1, lastScene = -1, lastStep = -1, block = 0, sceneTicks = 0; bool lastPlay = false, sceneWait = false, wantPlay = false; std::array<int, gs::NLANES> la {}, lq {};
    std::atomic<bool> armed { false }; std::atomic<double> found { 0 }, total { 0 }, worst { 0 }; std::atomic<long> calls { 0 }, late { 0 }; double tJs = 0, tRecv = 0;
};
}
