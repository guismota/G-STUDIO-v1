// Motor em C++ dentro do "G-STUDIO Teste" (parte B4). Só existe na versão de teste do app e entrega SEMPRE silêncio à
// placa de som. A página manda os comandos do protocolo (evento gsEngine) e recebe os eventos (gsEngineEvent).
// C2a: loops do usuário (M1 a M4), editor, piano roll com gravação, metrônomo, contagem e audição. C2b: efeitos da barra e
// Remix FX. C2c: One Shots, gravação da saída (WAV), sons importados e audição, microfone e prévias do House. Os arquivos
// passam entre as telas e o motor em base64 (só no app de teste). Som: só se o dono ligar a chave.
#pragma once
#include <juce_audio_devices/juce_audio_devices.h>
#include <juce_gui_extra/juce_gui_extra.h>
#include <juce_audio_formats/juce_audio_formats.h>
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
    ~MotorTeste() override { stopTimer(); dm.removeAudioCallback (this); dm.closeAudioDevice(); recW = nullptr; recWriter.reset(); recThread.stopThread (2000); } // os loops montados (owned) somem depois do áudio parar

    static double wallMs() { return (double) std::chrono::duration_cast<std::chrono::microseconds> (std::chrono::system_clock::now().time_since_epoch()).count() * .001; }

    void setSound (bool on) { sound = on && juce::SystemStats::getEnvironmentVariable ("GS_MOTOR_AUTO", "") != "1"; }
    juce::String start()
    {
        if (on) return {};
        eng.load (gs::Json::parse (dir.getChildFile ("motor/house.json").loadFileAsString().toStdString())); genre = "house";
        for (auto n : { "clap909", "palma", "hat_c", "hat_o", "ride", "crash", "letsgo", "conga_hi", "conga_mid", "conga_lo", "bongo_hi", "bongo_lo", "logdrum" })
        {
            gs::Audio a; if (! gs::readWav (dir.getChildFile ("smp/" + juce::String (n) + ".wav").getFullPathName().toStdString(), a)) continue;
            float pk = 1e-6f; for (float x : a.L) pk = std::max (pk, std::fabs (x)); for (auto* v : { &a.L, &a.R }) for (float& x : *v) x /= pk; eng.smp.m[n] = std::move (a);
        }
        auto err = dm.initialise (0, 2, nullptr, true); auto* d = dm.getCurrentAudioDevice(); if (err.isNotEmpty() || d == nullptr) return "sem placa de som: " + err;
        auto s = dm.getAudioDeviceSetup(); s.bufferSize = juce::SystemStats::getEnvironmentVariable ("GS_MOTOR_BLOCO", "128").getIntValue(); dm.setAudioDeviceSetup (s, true); d = dm.getCurrentAudioDevice();
        eng.prepare (gs::kit (eng.kitId), (float) d->getCurrentSampleRate()); latMs = 1000. * d->getOutputLatencyInSamples() / d->getCurrentSampleRate(); latS = d->getOutputLatencyInSamples(); l.resize (8192); r.resize (8192); on = true;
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
        else if (t == "oneshot.fire") { const int i = c.getProperty ("index", 0); const bool q = c.getProperty ("quantize", false); eng.push ({ C::ShotVol, 0, 0, (float) (double) c.getProperty ("volume", .8) }); eng.push ({ C::Shot, i, q ? 1 : 0 }); auto* o = obj ("oneshot.hit"); o->setProperty ("index", i); o->setProperty ("inMs", q && eng.snap.playing ? std::max (0., (double) (eng.snap.next - eng.snap.now) / sr * 1000) : 0.); send1 (o); }
        else if (t == "oneshot.volume") eng.push ({ C::ShotVol, 0, 0, val });
        else if (t == "rec.start") recCountIn(); else if (t == "rec.stop") recStop (false); else if (t == "rec.cancel") recStop (true); else if (t == "rec.discard") recFile.deleteFile();
        else if (t == "sample.load") { const auto id = c.getProperty ("id", "").toString(); auto* a = buffer (id); auto* o = obj ("sample.loaded"); o->setProperty ("token", c.getProperty ("token", "")); o->setProperty ("id", id); o->setProperty ("ok", a != nullptr); o->setProperty ("duration", a ? (double) a->size() / a->sr : 0.); send1 (o); }
        else if (t == "sample.forget") { const auto id = c.getProperty ("id", "").toString(); if (! (audBuf != nullptr && samples.count (id) && samples[id].get() == audBuf)) samples.erase (id); }
        else if (t == "sample.audition") audition (buffer (c.getProperty ("id", "").toString()), c.getProperty ("kind", "").toString() == "loop", c.getProperty ("token", "").toString());
        else if (t == "sample.stopAudition" || t == "mic.stopPlay") { if (audBuf) { audSkip++; eng.push ({ C::AudStop }); audBuf = nullptr; } }
        else if (t == "mic.start") micStart(); else if (t == "mic.stop") micStop(); else if (t == "mic.clear") micAudio.reset();
        else if (t == "mic.play") { if (micAudio) audition (micAudio.get(), false, "rec"); }
        else if (t == "mic.save") micSave (c.getProperty ("id", "").toString(), c.getProperty ("token", "").toString());
        else if (t == "preview.start") pvStart (c); else if (t == "preview.stop") pvStop (false); else if (t == "preview.volume") { pvVol = val; if (pv.on) eng.push ({ C::Master, 0, 0, pvBase * pvVol }); }
        else if (t == "transport.stop") { const bool keep = (bool) c.getProperty ("keep", false); eng.push ({ keep ? C::Pause : C::Stop }); if (! keep) scene = -1; }
        else if (t == "genre.set") switchGenre (c.getProperty ("genre", "").toString());
        else if (t == "transport.bpm") { bpmNow = (double) c.getProperty ("bpm", 124.0); eng.push ({ C::Bpm, 0, 0, (float) bpmNow }); }
        else if (t == "clip.tap" && ln >= 0) { scene = -1; eng.push ({ C::Tap, ln, (int) c.getProperty ("slot", 0) }); }
        else if (t == "clip.stopAll") { scene = -1; eng.push ({ C::StopAll }); }
        else if (t == "clips.set") each (c.getProperty ("lanes", {}), [this] (int i, int v) { eng.push ({ C::SetClip, i, v }); });
        else if (t == "scene.launch") { scene = c.getProperty ("index", -1); const auto o = c.getProperty ("lanes", {}); for (int i = 0; i < gs::NLANES; ++i) eng.push ({ C::Queue, i, (int) o.getProperty (gs::laneName (i), -1) }); eng.push ({ C::Scene }); sceneWait = true; }
        else if (t == "mixer.volume" && ln >= 0) eng.push ({ C::Volume, ln, 0, val });
        else if (t == "mixer.mute" && ln >= 0) eng.push ({ C::Mute, ln, isOn });
        else if (t == "mixer.solo" && ln >= 0) eng.push ({ C::Solo, ln, isOn });
        else if (t == "master.volume") { master0 = val; if (! pv.on) eng.push ({ C::Master, 0, 0, val }); }
        else if (t == "master.pump") eng.push ({ C::Pump, 0, 0, val });
        else if (t == "settings.set") { const auto g = c.getProperty ("cfg", {}); const auto q = g.getProperty ("launch", "bar").toString(); eng.push ({ C::Launch, 0, q == "beat" ? 2 : q == "2bar" ? 1 : 0 }); eng.push ({ C::Swing, 0, 0, (bool) g.getProperty ("swing", true) ? swing : 0.f }); }
        else if (t == "lanes.sync") { if (auto* a = c.getProperty ("lanes", {}).getArray()) for (auto& x : *a) { const int i = lane (x.getProperty ("key", "").toString()); if (i < 0) continue; rows[(size_t) i].clear(); if (auto* rr = x.getProperty ("rows", {}).getArray()) for (auto& r0 : *rr) rows[(size_t) i].push_back ((float) (double) r0.getProperty ("f", 0.0)); eng.push ({ C::Volume, i, 0, (float) (double) x.getProperty ("vol", .5) }); eng.push ({ C::Mute, i, (bool) x.getProperty ("muted", false) }); eng.push ({ C::Solo, i, (bool) x.getProperty ("solo", false) }); } }
        else if ((t == "drum.play" || t == "note.play" || t == "note.on") && ln >= 0) audition (t, ln, c);
        else if (t == "motor.report") emit (report());
    }

private:
    void want (bool) {}
    // ---- troca de gênero: o motor para um instante, carrega os dados do gênero e volta (só os que já existem no motor novo) ----
    juce::String genre;
    bool switchGenre (const juce::String& g)
    {
        const auto f = dir.getChildFile ("motor/" + g + ".json"); if (g == genre || g.isEmpty() || ! f.existsAsFile()) return false;
        dm.removeAudioCallback (this); eng.load (gs::Json::parse (f.loadFileAsString().toStdString())); eng.prepare (gs::kit (eng.kitId), (float) sr); genre = g;
        eng.push ({ gs::Cmd::Master, 0, 0, master0 }); bpmNow = eng.bpm; dm.addAudioCallback (this); return true;
    }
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
    void send1 (juce::DynamicObject* o) { juce::Array<juce::var> ev; ev.add (juce::var (o)); emit (juce::var (ev)); }
    void notice (const char* code) { auto* o = obj ("notice"); o->setProperty ("code", code); send1 (o); }
    // ---- gravação da saída: contagem de 3 tempos e um WAV de 16 bits; o arquivo vai para as telas em base64 ----
    juce::TimeSliceThread recThread { "gravacao" }; std::unique_ptr<juce::AudioFormatWriter::ThreadedWriter> recWriter; std::atomic<juce::AudioFormatWriter::ThreadedWriter*> recW { nullptr };
    std::atomic<int64_t> recFrom { 0 }, recLen { 0 }; juce::File recFile = juce::File::getSpecialLocation (juce::File::tempDirectory).getChildFile ("gstudio-gravacao.wav"); int recCount = 0; int64_t recBeat = 0; bool recOn = false;
    void recState (bool on, int count, double startInMs) { auto* o = obj ("rec.state"); o->setProperty ("on", on); o->setProperty ("count", count); o->setProperty ("t0In", startInMs); send1 (o); }
    void recCountIn()
    {
        if (recOn || recCount) return; const int64_t now = eng.snap.now.load(), beat = (int64_t) (60 / bpmNow * sr); int64_t t0 = now + (int64_t) (.12 * sr);
        if (eng.snap.playing) { const int64_t b0 = now - (int64_t) eng.snap.pos.load(); t0 = b0 + ((now + (int64_t) (.06 * sr) - b0 + beat - 1) / beat) * beat; }
        const int64_t start = t0 + 3 * beat; for (int i = 0; i < 3; ++i) eng.push ({ gs::Cmd::Click, 0, i == 0 ? 1 : 0, 0, 0, nullptr, t0 + i * beat });
        recFile.deleteFile(); juce::WavAudioFormat wav; std::unique_ptr<juce::OutputStream> os (recFile.createOutputStream());
        if (auto* w = os ? wav.createWriterFor (os, juce::AudioFormatWriterOptions{}.withSampleRate (sr).withNumChannels (2).withBitsPerSample (16)).release() : nullptr)
        { recThread.startThread(); recWriter = std::make_unique<juce::AudioFormatWriter::ThreadedWriter> (w, recThread, 1 << 17); recLen = 0; recFrom = start; recW = recWriter.get(); }
        if (! eng.snap.playing) eng.push ({ gs::Cmd::Play, 0, 0, 0, 0, nullptr, start }); // o relógio já entra no tempo certo depois dos 3 cliques
        recOn = true; recCount = 3; recBeat = t0; recState (true, 3, (double) (start - now) / sr * 1000); notice ("rec.countIn");
    }
    void recTick()
    {
        if (! recCount) return; const int64_t now = eng.snap.now.load(), beat = (int64_t) (60 / bpmNow * sr); const int left = 3 - (int) std::max<int64_t> (0, (now - recBeat) / beat + (now >= recBeat ? 1 : 0)) + 1;
        const int cnt = now >= recBeat + 3 * beat ? 0 : juce::jlimit (1, 3, left); if (cnt != recCount) { recCount = cnt; recState (true, cnt, (double) (recBeat + 3 * beat - now) / sr * 1000); if (! cnt) notice ("rec.started"); }
        if (recOn && recLen > (int64_t) sr * 60 * 20) recStop (false); // no máximo 20 minutos
    }
    void recStop (bool cancel)
    {
        if (! recOn) return; recW = nullptr; juce::Thread::sleep (30); recWriter.reset(); recOn = false; const bool counting = recCount > 0; recCount = 0;
        if (cancel || counting) { recFile.deleteFile(); recState (false, 0, 0); notice ("rec.cancelled"); return; }
        recState (false, 0, 0); juce::MemoryBlock mb; recFile.loadFileAsData (mb); const double secs = (double) recLen.load() / sr;
        auto* f = obj ("motor.arquivo"); f->setProperty ("id", "rec:wav"); f->setProperty ("mime", "audio/wav"); f->setProperty ("data", mb.getSize() > 44 ? juce::Base64::toBase64 (mb.getData(), mb.getSize()) : juce::String()); send1 (f);
        auto* o = obj ("rec.done"); o->setProperty ("seconds", secs); o->setProperty ("mime", "audio/wav"); if (mb.getSize() > 44) { auto* w = new juce::DynamicObject(); w->setProperty ("id", "rec:wav"); w->setProperty ("size", (juce::int64) mb.getSize()); o->setProperty ("wav", juce::var (w)); } else o->setProperty ("wav", juce::var()); o->setProperty ("m4a", juce::var()); send1 (o);
    }
    // ---- sons do usuário: o arquivo chega das telas (gsEngineFile) e é aberto aqui; os do app já estão no motor ----
    std::map<juce::String, std::unique_ptr<gs::Audio>> samples;
public:
    void file (const juce::var& v)
    {
        const auto id = v.getProperty ("id", "").toString(); juce::MemoryOutputStream mo; if (id.isEmpty() || ! juce::Base64::convertFromBase64 (mo, v.getProperty ("data", "").toString())) return;
        juce::AudioFormatManager fm; fm.registerBasicFormats(); std::unique_ptr<juce::AudioFormatReader> rd (fm.createReaderFor (std::make_unique<juce::MemoryInputStream> (mo.getMemoryBlock(), true)));
        if (! rd || rd->lengthInSamples <= 0 || rd->lengthInSamples > (juce::int64) rd->sampleRate * 600) return;
        auto a = std::make_unique<gs::Audio>(); const int n = (int) rd->lengthInSamples; juce::AudioBuffer<float> b ((int) std::max (1u, std::min (2u, rd->numChannels)), n); rd->read (&b, 0, n, 0, true, true);
        a->sr = rd->sampleRate; a->L.assign (b.getReadPointer (0), b.getReadPointer (0) + n); a->R.assign (b.getReadPointer (b.getNumChannels() - 1), b.getReadPointer (b.getNumChannels() - 1) + n); samples[id] = std::move (a);
    }
private:
    const gs::Audio* buffer (const juce::String& id) { if (id.startsWith ("c:")) return eng.smp.get (id.substring (2).toRawUTF8()); auto it = samples.find (id); return it != samples.end() ? it->second.get() : nullptr; }
    const gs::Audio* audBuf = nullptr; juce::String audTok; int audSeen = 0, audSkip = 0;
    void audition (const gs::Audio* a, bool loop, const juce::String& tok)
    {
        if (audBuf) { audSkip++; eng.push ({ gs::Cmd::AudStop }); }
        if (! a || a->size() < 2) { audBuf = nullptr; auto* o = obj ("sample.audition"); o->setProperty ("token", tok); o->setProperty ("ok", false); send1 (o); return; }
        const double d = (double) a->size() / a->sr, lim = loop ? std::min (16., std::max (d * 2, 4.)) : std::min (d + .05, 12.); audBuf = a; audTok = tok; eng.push ({ gs::Cmd::Aud, 0, loop ? 1 : 0, (float) lim, 0, nullptr, 0, a });
    }
    void audTick() { const int e = eng.snap.audEnded.load(); while (audSeen < e) { ++audSeen; if (audSkip > 0) { --audSkip; continue; } if (audBuf) { audBuf = nullptr; auto* o = obj ("sample.auditionEnded"); o->setProperty ("token", audTok); send1 (o); } } }
    // ---- microfone (Explorar > Gravar): até 60 s, cortado e normalizado como no motor antigo ----
    std::vector<float> mic; std::atomic<int64_t> micLen { 0 }; std::atomic<bool> micOn { false }; std::atomic<float> micPk { 0 }; double micT0 = 0, micLast = 0; std::unique_ptr<gs::Audio> micAudio; juce::MemoryBlock micWav;
    void micStart()
    {
        if (micOn) return; mic.assign ((size_t) (sr * 60), 0.f); micLen = 0; micPk = 0;
        auto s = dm.getAudioDeviceSetup(); s.useDefaultInputChannels = true; dm.initialise (1, 2, nullptr, true, {}, &s); auto* d = dm.getCurrentAudioDevice();
        if (! d || d->getActiveInputChannels().countNumberOfSetBits() == 0) { auto* o = obj ("notice"); o->setProperty ("code", "mic.denied"); o->setProperty ("kind", "toast"); send1 (o); dm.initialise (0, 2, nullptr, true, {}, &s); return; }
        micOn = true; micT0 = wallMs(); auto* o = obj ("mic.state"); o->setProperty ("on", true); send1 (o);
    }
    void micTick()
    {
        if (! micOn) return; const double t = wallMs(); if (t - micLast >= 80) { micLast = t; auto* o = obj ("mic.level"); o->setProperty ("value", (double) micPk.load()); o->setProperty ("t0", micT0); send1 (o); }
        if (micLen >= (int64_t) mic.size()) micStop();
    }
    void micStop()
    {
        if (! micOn) return; micOn = false; juce::Thread::sleep (20); auto s = dm.getAudioDeviceSetup(); dm.initialise (0, 2, nullptr, true, {}, &s); // o microfone fecha
        { auto* o = obj ("mic.state"); o->setProperty ("on", false); send1 (o); }
        const int64_t n = micLen; float pk = 0; for (int64_t i = 0; i < n; ++i) pk = std::max (pk, std::fabs (mic[(size_t) i]));
        const float th = std::max (.01f, pk * .06f); int64_t a = 0, b = n - 1; while (a < b && std::fabs (mic[(size_t) a]) < th) ++a; while (b > a && std::fabs (mic[(size_t) b]) < th * .5f) --b;
        a = std::max<int64_t> (0, a - (int64_t) (sr * .01)); b = std::min<int64_t> (n - 1, b + (int64_t) (sr * .12)); const int64_t len = b - a + 1;
        if (n <= 0 || len < (int64_t) (sr * .05) || pk < .003f) { micAudio.reset(); auto* o = obj ("mic.done"); o->setProperty ("ok", false); send1 (o); return; }
        const float g = std::min (4.f, .89f / pk); micAudio = std::make_unique<gs::Audio>(); micAudio->sr = sr; micAudio->L.assign (mic.begin() + a, mic.begin() + b + 1); for (auto& x : micAudio->L) x *= g;
        const int64_t fo = std::min<int64_t> (len >> 2, (int64_t) (sr * .03)); for (int64_t i = 0; i < fo; ++i) micAudio->L[(size_t) (len - 1 - i)] *= (float) i / (float) fo; micAudio->R = micAudio->L;
        juce::MemoryOutputStream mo; { juce::WavAudioFormat wav; std::unique_ptr<juce::OutputStream> os (new juce::MemoryOutputStream (micWav, false)); micWav.reset(); if (auto w = wav.createWriterFor (os, juce::AudioFormatWriterOptions{}.withSampleRate (sr).withNumChannels (1).withBitsPerSample (16))) { const float* ch[1] = { micAudio->L.data() }; w->writeFromFloatArrays (ch, 1, (int) len); } }
        auto* o = obj ("mic.done"); o->setProperty ("ok", true); o->setProperty ("seconds", (double) len / sr); send1 (o);
    }
    void micSave (const juce::String& id, const juce::String& tok)
    {
        if (! micAudio || micWav.getSize() < 44) { auto* o = obj ("mic.saved"); o->setProperty ("token", tok); o->setProperty ("ok", false); send1 (o); return; }
        auto* f = obj ("motor.arquivo"); f->setProperty ("id", id); f->setProperty ("guardar", true); f->setProperty ("token", tok); f->setProperty ("duration", (double) micAudio->size() / sr); f->setProperty ("data", juce::Base64::toBase64 (micWav.getData(), micWav.getSize())); send1 (f);
        samples[id] = std::move (micAudio);
    }
    // ---- prévia do House na tela inicial: o roteiro (o que toca em cada compasso) e um golpe final ----
    struct Pv { bool on = false; juce::String id; juce::var plan; int bars = 8, lastBar = -9; bool end = true; double endAt = 0, fadeFrom = 0; float bpm0 = 124, vol0 = .8f; } pv; float pvVol = 1, pvBase = .6f, master0 = .8f;
    void pvStart (const juce::var& c)
    {
        if (pv.on) pvStop (false); switchGenre (c.getProperty ("genre", "house").toString()); pv = Pv(); pv.on = true; pv.id = c.getProperty ("id", "").toString(); pv.plan = c.getProperty ("plan", {}); pv.bars = c.getProperty ("bars", 8); pv.end = ! c.hasProperty ("end") || (bool) c.getProperty ("end", true); pv.bpm0 = (float) bpmNow;
        pvBase = c.hasProperty ("volume") ? (float) (double) c.getProperty ("volume", .6) : .6f; const float bpm = c.hasProperty ("bpm") ? (float) (double) c.getProperty ("bpm", 124.0) : 124.f;
        eng.push ({ gs::Cmd::Stop }); eng.push ({ gs::Cmd::Bpm, 0, 0, bpm }); eng.push ({ gs::Cmd::Master, 0, 0, pvBase * pvVol }); pvSet (0); eng.push ({ gs::Cmd::Play });
    }
    void pvSet (int b) { const auto sec = pv.plan[b]; for (int i = 0; i < gs::NLANES; ++i) { const auto v = sec.getProperty (gs::laneName (i), -1); eng.push ({ gs::Cmd::SetClip, i, b < pv.bars ? (int) v : -1 }); } }
    void pvTick()
    {
        if (! pv.on) return; const double t = wallMs();
        if (pv.endAt > 0) { const double k = (t - pv.fadeFrom) / (pv.endAt - pv.fadeFrom); eng.push ({ gs::Cmd::Master, 0, 0, (float) (pvBase * pvVol * std::max (0., 1 - k)) }); if (t >= pv.endAt) pvStop (true); return; }
        const int bar = eng.snap.bar, step = eng.snap.step; if (! eng.snap.playing) return;
        if (step >= 12 && bar != pv.lastBar) { pv.lastBar = bar; if (bar + 1 < pv.bars) for (int i = 0; i < gs::NLANES; ++i) { const auto v = pv.plan[bar + 1].getProperty (gs::laneName (i), -1); eng.push ({ gs::Cmd::Queue, i, (int) v }); } }
        if (bar >= pv.bars) { for (int i = 0; i < gs::NLANES; ++i) eng.push ({ gs::Cmd::SetClip, i, -1 }); if (pv.end) { eng.push ({ gs::Cmd::HitNow, gs::KICK, 0, 1 }); eng.push ({ gs::Cmd::HitNow, gs::FX, gs::S_IMPACT, 60, 2 }); } pv.fadeFrom = t + (pv.end ? 500 : 0); pv.endAt = pv.fadeFrom + (pv.end ? 2100 : 500); }
    }
    void pvStop (bool natural)
    {
        if (! pv.on) return; pv.on = false; eng.push ({ gs::Cmd::Stop }); eng.push ({ gs::Cmd::Bpm, 0, 0, pv.bpm0 }); eng.push ({ gs::Cmd::Master, 0, 0, master0 });
        if (natural) { auto* o = obj ("preview.state"); o->setProperty ("id", pv.id); o->setProperty ("playing", false); send1 (o); }
    }
    struct Held { int note; float vel; double pos; };
    std::map<juce::String, Held> held; std::map<int, juce::String> cache; std::map<int, const gs::Pattern*> mine; std::vector<std::unique_ptr<gs::Pattern>> owned; std::array<std::vector<float>, gs::NLANES> rows; double latS = 0;
    static int lane (const juce::String& k) { for (int i = 0; i < gs::NLANES; ++i) if (k == gs::laneName (i)) return i; return -1; }
    template <typename F> void each (const juce::var& o, F f) { if (auto* d = o.getDynamicObject()) for (auto& p : d->getProperties()) { const int i = lane (p.name.toString()); if (i >= 0) f (i, (int) p.value); } }
    static juce::DynamicObject* obj (const char* type) { auto* o = new juce::DynamicObject(); o->setProperty ("type", type); return o; }

    void audioDeviceAboutToStart (juce::AudioIODevice* d) override { sr = d->getCurrentSampleRate(); }
    void audioDeviceStopped() override {}
    void audioDeviceIOCallbackWithContext (const float* const* in, int nin, float* const* out, int ch, int n, const juce::AudioIODeviceCallbackContext&) override
    {
        const double t0 = wallMs(); const int64_t s0 = eng.now; eng.process (l.data(), r.data(), n);
        // gravação da saída: do 1º tempo depois da contagem em diante (o arquivo é escrito por outra linha, sem esperar)
        if (auto* w = recW.load()) { const int64_t a = std::max<int64_t> (s0, recFrom), b = s0 + n; if (b > a) { const float* chs[2] = { l.data() + (a - s0), r.data() + (a - s0) }; w->write (chs, (int) (b - a)); recLen += b - a; } }
        // microfone: só o primeiro canal de entrada, numa memória separada antes
        if (micOn.load() && nin > 0 && in[0] != nullptr) { float pk = micPk.load() * .85f; for (int i = 0; i < n && micLen < (int64_t) mic.size(); ++i) { const float x = in[0][i]; mic[(size_t) micLen++] = x; pk = std::max (pk, std::fabs (x)); } micPk = pk; }
        if (armed && found.load() == 0) for (int i = 0; i < n; ++i) if (std::fabs (l[(size_t) i]) > 3e-4f) { found = t0 + i * 1000. / sr; armed = false; break; }
        // som só com a chave do dono (Som: ligado); nos testes automáticos, sempre silêncio
        if (sound.load()) { for (int c = 0; c < ch; ++c) juce::FloatVectorOperations::copy (out[c], (c & 1 ? r : l).data(), n); }
        else for (int c = 0; c < ch; ++c) juce::FloatVectorOperations::clear (out[c], n);
        const double d = wallMs() - t0, dl = n * 1000. / sr; calls++; total = total.load() + d; if (d > dl) late++; if (d > worst) worst = d; block = n;
    }

    void timerCallback() override
    {
        freeOld(); tailsTick(); recTick(); micTick(); audTick(); pvTick();
        auto& s = eng.snap; juce::Array<juce::var> ev; const bool pl = s.playing && ! this->pv.on; // a prévia da tela inicial não mexe na sessão
        if (pl != lastPlay) { lastPlay = pl; auto* o = obj ("transport.state"); o->setProperty ("playing", pl); ev.add (juce::var (o)); }
        if (pl && s.step != lastStep) { lastStep = s.step; auto* o = obj ("transport.step"); o->setProperty ("step", lastStep); o->setProperty ("bar", (int) s.bar); ev.add (juce::var (o)); if (lastStep % 4 == 0) { auto* p = obj ("pulse"); p->setProperty ("value", .6); ev.add (juce::var (p)); } } else if (! pl) lastStep = -1;
        bool ch = scene != lastScene; lastScene = scene; bool anyQ = false; auto* lanes = new juce::DynamicObject(); auto* pk = new juce::DynamicObject();
        for (int i = 0; i < gs::NLANES; ++i) { const auto u = (size_t) i; const int a = s.active[u], q = s.queued[u]; ch |= a != la[u] || q != lq[u]; la[u] = a; lq[u] = q; anyQ |= q != -2; auto* x = new juce::DynamicObject(); x->setProperty ("active", a); x->setProperty ("queued", q == -2 ? juce::var() : juce::var (q)); lanes->setProperty (gs::laneName (i), juce::var (x)); pk->setProperty (gs::laneName (i), (double) s.peak[u].exchange (0.f)); }
        juce::var lv (lanes), pv (pk);
        if (this->pv.on) ch = false;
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
