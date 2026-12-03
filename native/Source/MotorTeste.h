// Motor em C++ dentro do "G-STUDIO Teste" (parte B4). Só existe na versão de teste do app e entrega SEMPRE silêncio à
// placa de som. A página manda os comandos do protocolo (evento gsEngine) e recebe os eventos (gsEngineEvent).
// C2a: loops do usuário (M1 a M4), editor, piano roll com gravação, metrônomo, contagem e audição. C2b: efeitos da barra e
// Remix FX. Ainda fora: One Shots, gravação da saída, sons importados, microfone e prévias. Som: só se o dono ligar a chave.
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
    ~MotorTeste() override { stopTimer(); dm.removeAudioCallback (this); dm.closeAudioDevice(); } // os loops montados (owned) somem depois do áudio parar

    static double wallMs() { return (double) std::chrono::duration_cast<std::chrono::microseconds> (std::chrono::system_clock::now().time_since_epoch()).count() * .001; }

    void setSound (bool on) { sound = on && juce::SystemStats::getEnvironmentVariable ("GS_MOTOR_AUTO", "") != "1"; }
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
        eng.prepare (gs::kit (4), (float) d->getCurrentSampleRate()); latMs = 1000. * d->getOutputLatencyInSamples() / d->getCurrentSampleRate(); latS = d->getOutputLatencyInSamples(); l.resize (8192); r.resize (8192); on = true;
        dm.addAudioCallback (this); startTimerHz (60); return {};
    }

    void command (const juce::var& c)
    {
        const auto t = c.getProperty ("type", "").toString(); const double ts = c.getProperty ("ts", 0.0);
        if (ts > 0) { tJs = ts; tRecv = wallMs(); found = 0; wantPlay = t == "transport.play" || t == "clip.tap"; armed = true; } // medição do toque ao som
        const int ln = lane (c.getProperty ("lane", "").toString()); using C = gs::Cmd; const float val = (float) (double) c.getProperty ("value", 0.0); const bool isOn = (bool) c.getProperty ("on", false);
        if (t == "transport.play") { eng.push ({ C::Play, 0, (bool) c.getProperty ("countIn", false) ? 1 : 0 }); want (true); }
        else if (t == "transport.metronome") eng.push ({ C::Met, 0, isOn ? 1 : 0 });
        else if (t == "patterns.set") patterns (c.getProperty ("user", {}));
        else if (t == "clip.preview" && ln >= 0) setPat (ln, 8, c.getProperty ("pattern", {}));
        else if (t == "clip.clear" && ln >= 0) { const int sl = c.getProperty ("slot", -1); if (eng.snap.active[(size_t) ln] == sl) eng.push ({ C::SetClip, ln, -1 }); }
        else if (t == "note.off") noteOff (c);
        else if (t == "fx.sync") { if (auto* d = c.getProperty ("fx", {}).getDynamicObject()) for (auto& p : d->getProperties()) fxState (p.name.toString(), p.value); }
        else if (t == "fx.set") fxState (c.getProperty ("fx", "").toString(), c.getProperty ("state", {}));
        else if (t.startsWith ("remix.")) remix (t.fromFirstOccurrenceOf ("remix.", false, false), c);
        else if (t == "transport.stop") { const bool keep = (bool) c.getProperty ("keep", false); eng.push ({ keep ? C::Pause : C::Stop }); if (! keep) scene = -1; }
        else if (t == "transport.bpm") { bpmNow = (double) c.getProperty ("bpm", 124.0); eng.push ({ C::Bpm, 0, 0, (float) bpmNow }); }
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
        else if (t == "lanes.sync") { if (auto* a = c.getProperty ("lanes", {}).getArray()) for (auto& x : *a) { const int i = lane (x.getProperty ("key", "").toString()); if (i < 0) continue; rows[(size_t) i].clear(); if (auto* rr = x.getProperty ("rows", {}).getArray()) for (auto& r0 : *rr) rows[(size_t) i].push_back ((float) (double) r0.getProperty ("f", 0.0)); eng.push ({ C::Volume, i, 0, (float) (double) x.getProperty ("vol", .5) }); eng.push ({ C::Mute, i, (bool) x.getProperty ("muted", false) }); eng.push ({ C::Solo, i, (bool) x.getProperty ("solo", false) }); } }
        else if ((t == "drum.play" || t == "note.play" || t == "note.on") && ln >= 0) audition (t, ln, c);
        else if (t == "motor.report") emit (report());
    }

private:
    void want (bool) {}
    // ---- loops do usuário e do editor: montados aqui, fora do áudio, e entregues prontos ao motor ----
    static gs::Json toJson (const juce::var& v) { return gs::Json::parse (juce::JSON::toString (v, true).toStdString()); }
    void setPat (int ln, int slot, const juce::var& v)
    {
        const auto key = ln * 16 + slot; const auto js = v.isObject() ? juce::JSON::toString (v, true) : juce::String();
        if (cache[key] == js && cache.count (key)) return; cache[key] = js;
        const gs::Pattern* p = nullptr; if (js.isNotEmpty()) { owned.push_back (std::make_unique<gs::Pattern> (eng.parse (toJson (v), ln))); p = owned.back().get(); }
        mine[key] = p; eng.push ({ gs::Cmd::Pat, ln, slot, 0, 0, p });
    }
    void patterns (const juce::var& u) { for (int ln = 0; ln < gs::NLANES; ++ln) { const auto a = u.getProperty (gs::laneName (ln), {}); for (int i = 0; i < 4; ++i) setPat (ln, 4 + i, a.isArray() && i < a.size() ? a[i] : juce::var()); } }
    void freeOld() { while (auto* p = eng.takeOld()) for (auto it = owned.begin(); it != owned.end(); ++it) if (it->get() == p) { owned.erase (it); break; } }
    // timbre da linha para a audição: o do loop tocando (do gênero ou do usuário), senão o do 1º loop
    int synFor (int ln)
    {
        const int a = eng.snap.active[(size_t) ln]; const gs::Pattern* p = nullptr;
        if (a >= 4 && a < 8) { auto it = mine.find (ln * 16 + a); p = it != mine.end() ? it->second : nullptr; } else if (a >= 0 && a < (int) eng.pat[(size_t) ln].size()) p = &eng.pat[(size_t) ln][(size_t) a];
        if (! p && ! eng.pat[(size_t) ln].empty()) p = &eng.pat[(size_t) ln][0];
        return p ? p->syn : eng.defaultSyn (ln);
    }
    void audition (const juce::String& t, int ln, const juce::var& c)
    {
        const float v = (float) (double) c.getProperty ("velocity", 1.0);
        if (ln < gs::NDRUM) { const int row = c.getProperty ("row", 0); const float f = ln == gs::TOM && row < (int) rows[(size_t) ln].size() ? eng.tomFreq (rows[(size_t) ln][(size_t) row]) : 0.f; eng.push ({ gs::Cmd::HitNow, ln, ln == gs::PERC ? synFor (ln) : 0, v > 0 ? v : 1.f, f }); return; }
        static const float dur[7] = { .3f, .3f, .5f, .8f, .25f, .3f, 1.6f }; const int note = c.getProperty ("note", 60);
        eng.push ({ gs::Cmd::HitNow, ln, synFor (ln), (float) note, dur[ln - gs::NDRUM] });
        if (t == "note.on") held[c.getProperty ("id", "").toString()] = { note, v > 0 ? v : 1.f, eng.snap.pos.load() - latS };
    }
    // piano roll: soltou a nota gravando; encaixa na grade (1/16) como o motor antigo e avisa a tela
    void noteOff (const juce::var& c)
    {
        const auto id = c.getProperty ("id", "").toString(); auto it = held.find (id); if (it == held.end()) return; const auto k = it->second; held.erase (it);
        if (! (bool) c.getProperty ("record", false) || ! eng.snap.playing) return;
        const double sd = eng.snap.sd, a = k.pos, b = eng.snap.pos.load() - latS; const int len = std::max (1, (int) c.getProperty ("len", 16));
        if (sd <= 0 || a < -sd / 2) return;
        int s = (int) std::lround (a / sd), l = std::max (1, (int) std::lround ((b - a) / sd)); s = ((s % len) + len) % len; l = std::min (l, len - s);
        auto* o = obj ("note.recorded"); o->setProperty ("lane", c.getProperty ("lane", "")); o->setProperty ("note", k.note); o->setProperty ("start", s); o->setProperty ("length", l); o->setProperty ("velocity", k.vel);
        juce::Array<juce::var> ev; ev.add (juce::var (o)); emit (juce::var (ev));
    }
    // ---- efeitos da barra: o estado de cada um vem inteiro da tela; o motor recebe campo por campo ----
    void fxState (const juce::String& key, const juce::var& v)
    {
        static const char* K[5] = { "rev", "dly", "ech", "dst", "flt" }; static const char* P[gs::NP] = { "mix", "decay", "tone", "fb", "beat", "drive", "cut", "res", "lfo" };
        int f = -1; for (int i = 0; i < 5; ++i) if (key == K[i]) f = i; if (f < 0 || ! v.isObject()) return; using C = gs::Cmd;
        uint32_t mask = 0; int nl = 0; if (auto* a = v.getProperty ("links", {}).getArray()) for (auto& x : *a) { const int i = lane (x.toString()); if (i >= 0) mask |= 1u << i; ++nl; }
        const bool xt = v.getProperty ("xt", false), act = (bool) v.getProperty ("on", false) || xt, master = (bool) v.getProperty ("master", false) || (xt && nl == 0); // X-Pad sem linhas: a música toda
        const auto p = v.getProperty ("p", {}); for (int i = 0; i < gs::NP; ++i) if (p.hasProperty (P[i])) eng.push ({ C::Fx, f, i, (float) (double) p.getProperty (P[i], 0.0) });
        eng.push ({ C::Fx, f, gs::FF_STYLE, (float) (int) v.getProperty ("style", 0) }); eng.push ({ C::Fx, f, gs::FF_MASK, (float) mask }); eng.push ({ C::Fx, f, gs::FF_MASTER, master ? 1.f : 0.f });
        eng.push ({ C::Fx, f, gs::FF_XB, v.getProperty ("xb", {}).isVoid() ? 0.f : (float) (double) v.getProperty ("xb", 0.0) }); eng.push ({ C::Fx, f, gs::FF_ACT, act ? 1.f : 0.f });
        // rabo de reverb, delay e echo: a tela mostra quanto falta (fx.tail), como no motor antigo
        if (f <= 2) { auto& T = tails[(size_t) f]; if (T.act && ! act && T.until <= 0) { const double sec = tailSec (f, v); T.until = juce::Time::getMillisecondCounterHiRes() + sec * 1000; tailEvent (key, sec); } else if (act && T.until > 0) { T.until = 0; tailEvent (key, 0); } T.act = act; T.key = key; }
    }
    double tailSec (int f, const juce::var& v) const
    {
        static const double RT[3] = { 1, 2.6, 1.8 }, PRE[3] = { .006, .022, .001 }, DB[3] = { .75, .5, 1 }, EB[6] = { .125, .25, .5, .75, 1, 2 }; const auto p = v.getProperty ("p", {}); const int st = juce::jlimit (0, 2, (int) v.getProperty ("style", 0)); const double bpm = bpmNow;
        if (f == 0) return RT[st] * (.35 + (double) p.getProperty ("decay", .5) * 1.3) + PRE[st] + .2;
        const double g = f == 1 ? std::min (.88, (double) p.getProperty ("fb", .4) * .9) : std::min (.93, (double) p.getProperty ("fb", .55) * .97);
        const double d = f == 1 ? std::min (1.9, ((v.getProperty ("xb", {}).isVoid() ? DB[st] : (double) v.getProperty ("xb", .75))) * 60 / bpm) : std::min (3.9, EB[(int) std::lround ((double) p.getProperty ("beat", .6) * 5)] * 60 / bpm);
        const double n = g > .01 ? std::log (.001) / std::log (g) : 1; return std::min (10., std::max (1., n * d + .3));
    }
    void tailEvent (const juce::String& key, double sec) { auto* o = obj ("fx.tail"); o->setProperty ("fx", key); o->setProperty ("sec", std::round (sec * 100) / 100); juce::Array<juce::var> ev; ev.add (juce::var (o)); emit (juce::var (ev)); }
    void tailsTick() { const double t = juce::Time::getMillisecondCounterHiRes(); for (auto& T : tails) if (T.until > 0 && t >= T.until) { T.until = 0; tailEvent (T.key, 0); } }
    struct Tail { bool act = false; double until = 0; juce::String key; }; std::array<Tail, 3> tails; double bpmNow = 124;
    // ---- Remix FX ----
    void remix (const juce::String& a, const juce::var& c)
    {
        using C = gs::Cmd; const int on = (bool) c.getProperty ("on", false) ? 1 : 0; const float x = (float) (double) c.getProperty ("x", .5), y = (float) (double) c.getProperty ("y", 0.0), val = (float) (double) c.getProperty ("value", .5);
        if (a == "open") eng.push ({ C::Rx, 1, 6 }); else if (a == "close") eng.push ({ C::Rx, 0, 6 }); else if (a == "reset") eng.push ({ C::Rx, 0, 5 });
        else if (a == "filter") eng.push ({ C::Rx, on, 0, x, y }); else if (a == "gate") eng.push ({ C::Rx, on, 1, val }); else if (a == "pitch") eng.push ({ C::Rx, on, 2, val });
        else if (a == "echo") eng.push ({ C::Rx, on, (bool) c.getProperty ("first", false) ? 7 : 3, x, y });
        else if (a == "tape") { const auto k = c.getProperty ("action", "").toString(); eng.push ({ C::Rx, on, 4, k == "rev" ? 1.f : k == "scr" ? 2.f : 3.f }); }
    }
    struct Held { int note; float vel; double pos; };
    std::map<juce::String, Held> held; std::map<int, juce::String> cache; std::map<int, const gs::Pattern*> mine; std::vector<std::unique_ptr<gs::Pattern>> owned; std::array<std::vector<float>, gs::NLANES> rows; double latS = 0;
    static int lane (const juce::String& k) { for (int i = 0; i < gs::NLANES; ++i) if (k == gs::laneName (i)) return i; return -1; }
    template <typename F> void each (const juce::var& o, F f) { if (auto* d = o.getDynamicObject()) for (auto& p : d->getProperties()) { const int i = lane (p.name.toString()); if (i >= 0) f (i, (int) p.value); } }
    static juce::DynamicObject* obj (const char* type) { auto* o = new juce::DynamicObject(); o->setProperty ("type", type); return o; }

    void audioDeviceAboutToStart (juce::AudioIODevice* d) override { sr = d->getCurrentSampleRate(); }
    void audioDeviceStopped() override {}
    void audioDeviceIOCallbackWithContext (const float* const*, int, float* const* out, int ch, int n, const juce::AudioIODeviceCallbackContext&) override
    {
        const double t0 = wallMs(); eng.process (l.data(), r.data(), n);
        if (armed && found.load() == 0) for (int i = 0; i < n; ++i) if (std::fabs (l[(size_t) i]) > 3e-4f) { found = t0 + i * 1000. / sr; armed = false; break; }
        // som só com a chave do dono (Som: ligado); nos testes automáticos, sempre silêncio
        if (sound.load()) { for (int c = 0; c < ch; ++c) juce::FloatVectorOperations::copy (out[c], (c & 1 ? r : l).data(), n); }
        else for (int c = 0; c < ch; ++c) juce::FloatVectorOperations::clear (out[c], n);
        const double d = wallMs() - t0, dl = n * 1000. / sr; calls++; total = total.load() + d; if (d > dl) late++; if (d > worst) worst = d; block = n;
    }

    void timerCallback() override
    {
        freeOld(); tailsTick();
        auto& s = eng.snap; juce::Array<juce::var> ev; const bool pl = s.playing;
        if (pl != lastPlay) { lastPlay = pl; auto* o = obj ("transport.state"); o->setProperty ("playing", pl); ev.add (juce::var (o)); }
        if (pl && s.step != lastStep) { lastStep = s.step; auto* o = obj ("transport.step"); o->setProperty ("step", lastStep); o->setProperty ("bar", (int) s.bar); ev.add (juce::var (o)); if (lastStep % 4 == 0) { auto* p = obj ("pulse"); p->setProperty ("value", .6); ev.add (juce::var (p)); } } else if (! pl) lastStep = -1;
        bool ch = scene != lastScene; lastScene = scene; bool anyQ = false; auto* lanes = new juce::DynamicObject(); auto* pk = new juce::DynamicObject();
        for (int i = 0; i < gs::NLANES; ++i) { const auto u = (size_t) i; const int a = s.active[u], q = s.queued[u]; ch |= a != la[u] || q != lq[u]; la[u] = a; lq[u] = q; anyQ |= q != -2; auto* x = new juce::DynamicObject(); x->setProperty ("active", a); x->setProperty ("queued", q == -2 ? juce::var() : juce::var (q)); lanes->setProperty (gs::laneName (i), juce::var (x)); pk->setProperty (gs::laneName (i), (double) s.peak[u].exchange (0.f)); }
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
        o->setProperty ("pior_ms", worst.load()); o->setProperty ("media_pct", 100. * total.load() / std::max (1., (double) calls * block * 1000. / sr)); o->setProperty ("perdidos", (int) eng.dropped.load()); o->setProperty ("xruns", dm.getXRunCount()); o->setProperty ("loops_guardados", (int) owned.size()); o->setProperty ("som", sound.load());
        task_vm_info_data_t i; mach_msg_type_number_t n = TASK_VM_INFO_COUNT; if (task_info (mach_task_self(), TASK_VM_INFO, (task_info_t) &i, &n) == KERN_SUCCESS) o->setProperty ("memoria_MB", (double) i.phys_footprint / 1048576.);
        juce::Array<juce::var> a; a.add (juce::var (o)); return juce::var (a);
    }

    Emit emit; juce::File dir; gs::Engine eng; juce::AudioDeviceManager dm; bool on = false; std::vector<float> l, r; double sr = 48000, latMs = 0; float swing = .10f; int scene = -1, lastScene = -1, lastStep = -1, block = 0, sceneTicks = 0; bool lastPlay = false, sceneWait = false, wantPlay = false; std::array<int, gs::NLANES> la {}, lq {};
    std::atomic<bool> armed { false }, sound { false }; std::atomic<double> found { 0 }, total { 0 }, worst { 0 }; std::atomic<long> calls { 0 }, late { 0 }; double tJs = 0, tRecv = 0;
};
}
