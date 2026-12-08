// Motor em C++ do app de Mac (no app de teste desde a parte B4; no app de verdade desde a C4d). A página manda os comandos
// do protocolo (evento gsEngine) e recebe os eventos (gsEngineEvent), por src/platform/motor-nativo.js. No app de verdade
// o som sai sempre; no app de teste, só com a chave Som (gs_teste_som) e nunca nos testes automáticos.
// C4d: espectro para as luzes e o laser (como o analisador do motor antigo) e a saída segue a do sistema (fone, placa,
// Bluetooth) com a música tocando.
// C2a: loops do usuário (M1 a M4), editor, piano roll com gravação, metrônomo, contagem e audição. C2b: efeitos da barra e
// Remix FX. C2c: One Shots, gravação da saída (WAV), sons importados e audição, microfone e prévias do House. Os arquivos
// passam entre as telas e o motor em base64 (só no app de teste). Som: só se o dono ligar a chave.
// C4b: a tela Livre também toca aqui; cada linha dela ganha uma das 50 linhas livres do motor (as 14 primeiras são as do gênero).
// C4c: o Criar novo e os gêneros do usuário também: linhas trazidas de outros gêneros (com a bateria, os timbres e os volumes
// deles), linhas de som (do app, importado ou gravado no microfone) e de loop gravado, e a prévia dos gêneros do usuário.
#pragma once
#include <juce_audio_devices/juce_audio_devices.h>
#include <juce_gui_extra/juce_gui_extra.h>
#include <juce_audio_formats/juce_audio_formats.h>
#include "../engine/src/engine.h"
#include <chrono>
#include <set>
#include <map>
#include <mutex>
#include <optional>
#include <mach/mach.h>
#if JUCE_MAC
 #include <CoreAudio/CoreAudio.h>
#endif

namespace gstudio
{
class Motor final : private juce::AudioIODeviceCallback, private juce::Timer
{
public:
    using Emit = std::function<void (const juce::var&)>;
    Motor (juce::File web, Emit e) : emit (std::move (e)), dir (std::move (web))
    {
        for (int i = 0; i < gs::MAXL; ++i) { const auto u = (size_t) i; tyOf[u] = i < gs::NLANES ? i : -1; mx[u].view = i < gs::NLANES; if (i < gs::NLANES) { keyOf[u] = gs::laneName (i); slotOf[keyOf[u]] = i; viewKeys.insert (keyOf[u]); } }
        sVol.fill (-1); sMute.fill (-1); sSolo.fill (-1);
    }
    ~Motor() override {
       #if JUCE_MAC
        if (escutando) AudioObjectRemovePropertyListener (kAudioObjectSystemObject, &saidaPadrao, saidaMudou, this);
       #endif
        stopTimer(); dm.removeAudioCallback (this); dm.closeAudioDevice(); recW = nullptr; recWriter.reset(); fxOn = false; eng.stemBuf = nullptr; faixas.clear(); zipJob.stopThread (20000); recThread.stopThread (2000); } // os loops montados (owned) somem depois do áudio parar

    static double wallMs() { return (double) std::chrono::duration_cast<std::chrono::microseconds> (std::chrono::system_clock::now().time_since_epoch()).count() * .001; }

    // app no fundo (iPad: tela bloqueada ou outro app na frente): o som continua, mas a página dorme; os eventos de tela
    // param e, na volta, o estado inteiro é mandado de novo (transporte e clipes)
    void segundoPlano (bool f) { fundo = f; if (! f) { lastPlay = ! eng.snap.playing; lastScene = -99; } }
    long blocos() const { return calls.load(); }
    void setSound (bool on) { sound = on && juce::SystemStats::getEnvironmentVariable ("GS_MOTOR_AUTO", "") != "1"; }
    juce::String start()
    {
        if (on) return {};
        sonsNoDisco(); // a página fica sabendo quais sons do usuário já estão no disco (não precisam vir de novo)
        eng.load (gs::Json::parse (dir.getChildFile ("motor/house.json").loadFileAsString().toStdString())); genre = "house"; swingG = eng.swing;
        for (auto n : { "clap909", "palma", "hat_c", "hat_o", "ride", "crash", "letsgo", "conga_hi", "conga_mid", "conga_lo", "bongo_hi", "bongo_lo", "logdrum" })
        {
            gs::Audio a; if (! gs::readWav (dir.getChildFile ("smp/" + juce::String (n) + ".wav").getFullPathName().toStdString(), a)) continue;
            float pk = 1e-6f; for (float x : a.L) pk = std::max (pk, std::fabs (x)); for (auto* v : { &a.L, &a.R }) for (float& x : *v) x /= pk; eng.smp.m[n] = std::move (a);
        }
        auto err = dm.initialise (0, 2, nullptr, true); auto* d = dm.getCurrentAudioDevice(); if (err.isNotEmpty() || d == nullptr) return "sem placa de som: " + err;
        auto s = dm.getAudioDeviceSetup(); s.bufferSize = bloco; s.sampleRate = 48000; dm.setAudioDeviceSetup (s, true); d = dm.getCurrentAudioDevice(); // 48 kHz quando a placa aceita
        eng.prepare (gs::kit (eng.kitId), (float) d->getCurrentSampleRate()); medeLatencia (d); l.resize (8192); r.resize (8192); on = true;
       #if JUCE_MAC
        escutando = AudioObjectAddPropertyListener (kAudioObjectSystemObject, &saidaPadrao, saidaMudou, this) == noErr; // fone, placa ou Bluetooth trocados
       #endif
        dm.addAudioCallback (this); startTimerHz (60); return {};
    }

    void command (const juce::var& c)
    {
        const auto t = c.getProperty ("type", "").toString(); const double ts = c.getProperty ("ts", 0.0);
        if (ts > 0) { tJs = ts; tRecv = wallMs(); found = 0; wantPlay = t == "transport.play" || t == "clip.tap"; armed = true; } // medição do toque ao som
        const int ln = lane (c.getProperty ("lane", "").toString()); using C = gs::Cmd; const float val = (float) (double) c.getProperty ("value", 0.0); const bool isOn = (bool) c.getProperty ("on", false);
        if (t == "transport.play") { put ({ C::Play, 0, (bool) c.getProperty ("countIn", false) ? 1 : 0 }); want (true); }
        else if (t == "transport.metronome") put ({ C::Met, 0, isOn ? 1 : 0 });
        else if (t == "patterns.set") patterns (c.getProperty ("user", {}));
        else if (t == "clip.preview" && ln >= 0) setPat (ln, 8, c.getProperty ("pattern", {}));
        else if (t == "clip.clear" && ln >= 0) { const int sl = c.getProperty ("slot", -1); if (eng.snap.active[(size_t) ln] == sl) put ({ C::SetClip, ln, -1 }); }
        else if (t == "note.off") noteOff (c);
        else if (t == "fx.sync") { if (auto* d = c.getProperty ("fx", {}).getDynamicObject()) for (auto& p : d->getProperties()) fxState (p.name.toString(), p.value); }
        else if (t == "fx.set") fxState (c.getProperty ("fx", "").toString(), c.getProperty ("state", {}));
        else if (t.startsWith ("remix.")) remix (t.fromFirstOccurrenceOf ("remix.", false, false), c);
        else if (t == "oneshot.fire") { const int i = c.getProperty ("index", 0); const bool q = c.getProperty ("quantize", false); put ({ C::ShotVol, 0, 0, (float) (double) c.getProperty ("volume", .8) }); put ({ C::Shot, i, q ? 1 : 0 }); auto* o = obj ("oneshot.hit"); o->setProperty ("index", i); o->setProperty ("inMs", q && eng.snap.playing ? std::max (0., (double) (eng.snap.next - eng.snap.now) / sr * 1000) : 0.); send1 (o); }
        else if (t == "oneshot.volume") put ({ C::ShotVol, 0, 0, val });
        else if (t == "rec.start") recCountIn (c.getProperty ("names", {})); else if (t == "rec.stop") recStop (false); else if (t == "rec.cancel") recStop (true); else if (t == "rec.discard") { recFile.deleteFile(); faixasLimpar(); }
        else if (t == "sample.load") { const auto id = c.getProperty ("id", "").toString(); auto* a = buffer (id); auto* o = obj ("sample.loaded"); o->setProperty ("token", c.getProperty ("token", "")); o->setProperty ("id", id); o->setProperty ("ok", a != nullptr); o->setProperty ("duration", a ? (double) a->size() / a->sr : 0.); send1 (o); }
        else if (t == "sample.forget") { const auto id = c.getProperty ("id", "").toString(); if (! (audBuf != nullptr && samples.count (id) && samples[id].get() == audBuf) && ! usado (id)) keep (id, nullptr); }
        else if (t == "sample.audition") audition (buffer (c.getProperty ("id", "").toString()), c.getProperty ("kind", "").toString() == "loop", c.getProperty ("token", "").toString());
        else if (t == "sample.stopAudition" || t == "mic.stopPlay") { if (audBuf) { audSkip++; put ({ C::AudStop }); audBuf = nullptr; } }
        else if (t == "mic.start") micStart(); else if (t == "mic.stop") micStop(); else if (t == "mic.clear") micAudio.reset();
        else if (t == "mic.play") { if (micAudio) audition (micAudio.get(), false, "rec"); }
        else if (t == "mic.save") micSave (c.getProperty ("id", "").toString(), c.getProperty ("token", "").toString());
        else if (t == "preview.start") pvStart (c); else if (t == "preview.stop") pvStop (false); else if (t == "preview.volume") { pvVol = val; if (pv.on) put ({ C::Master, 0, 0, pvBase * pvVol }); }
        else if (t == "transport.stop") { const bool keep = (bool) c.getProperty ("keep", false); put ({ keep ? C::Pause : C::Stop }); if (! keep) scene = -1; }
        else if (t == "genre.set") switchGenre (c.getProperty ("genre", "").toString());
        else if (t == "transport.bpm") { bpmNow = (double) c.getProperty ("bpm", 124.0); put ({ C::Bpm, 0, 0, (float) bpmNow }); }
        else if (t == "clip.tap" && ln >= 0) { scene = -1; put ({ C::Tap, ln, (int) c.getProperty ("slot", 0) }); }
        else if (t == "clip.stopAll") { scene = -1; put ({ C::StopAll }); }
        else if (t == "clips.set") each (c.getProperty ("lanes", {}), [this] (int i, int v) { put ({ C::SetClip, i, v }); });
        else if (t == "scene.launch") { scene = c.getProperty ("index", -1); const auto o = c.getProperty ("lanes", {}); for (int i = 0; i < gs::MAXL; ++i) if (keyOf[(size_t) i].isNotEmpty() && mx[(size_t) i].view) put ({ C::Queue, i, (int) o.getProperty (keyOf[(size_t) i], -1) }); put ({ C::Scene }); sceneWait = true; } // só as linhas da tela, como no motor antigo
        else if (t == "mixer.volume" && ln >= 0) { mx[(size_t) ln].vol = val; mix (ln); }
        else if (t == "mixer.mute" && ln >= 0) { mx[(size_t) ln].mute = isOn; mix (ln); }
        else if (t == "mixer.solo" && ln >= 0) { mx[(size_t) ln].solo = isOn; mix (ln); }
        else if (t == "master.volume") { master0 = val; if (! pv.on) put ({ C::Master, 0, 0, val }); }
        else if (t == "master.pump") put ({ C::Pump, 0, 0, val });
        else if (t == "settings.set") { const auto g = c.getProperty ("cfg", {}); const auto q = g.getProperty ("launch", "bar").toString(); put ({ C::Launch, 0, q == "beat" ? 2 : q == "2bar" ? 1 : 0 }); swingOn = g.getProperty ("swing", true); put ({ C::Swing, 0, 0, swingOn ? swingG : 0.f }); }
        else if (t == "lanes.sync") sync (c.getProperty ("lanes", {}));
        else if (t == "lanes.view") view (c);
        else if (t == "lane.remove") { if (ln >= gs::NLANES) drop (ln); }
        else if (t == "lane.stopSource") { if (ln >= gs::NLANES) put ({ C::SmpStop, ln }); }
        else if ((t == "drum.play" || t == "note.play" || t == "note.on") && ln >= 0) audition (t, ln, c);
        else if (t == "motor.report") emit (report());
    }

private:
    void want (bool) {}
    // ---- troca de gênero: o motor para um instante, carrega os dados do gênero e volta (só os que já existem no motor novo) ----
    juce::String genre;
    bool switchGenre (const juce::String& g)
    {
        const auto f = dir.getChildFile ("motor/" + (g == "novo" ? juce::String ("house") : g) + ".json"); if (g == genre || g.isEmpty() || ! f.existsAsFile()) return false;
        dm.removeAudioCallback (this); eng.load (gs::Json::parse (f.loadFileAsString().toStdString())); swingG = g == "novo" ? 0.f : eng.swing; eng.swing = swingOn ? swingG : 0.f; eng.prepare (gs::kit (eng.kitId), (float) sr); genre = g;
        put ({ gs::Cmd::Master, 0, 0, master0 }); bpmNow = eng.bpm; dm.addAudioCallback (this);
        // o load trocou o volume das 14 linhas pelo do gênero: vale o da tela, como no motor antigo
        for (int i = 0; i < gs::NLANES; ++i) if (mx[(size_t) i].known) { sVol[(size_t) i] = -1; mix (i); }
        // os loops já montados foram lidos com o gênero anterior: refeitos com o novo (o timbre padrão de cada linha é o do gênero)
        const auto old = cache; for (const auto& [k, js] : old) { const int sl = k / 16, i = k % 16; if (keyOf[(size_t) sl].isEmpty()) continue; if (js.startsWith ("\x01")) genrePat (sl, i); else if (js.isNotEmpty()) { cache.erase (k); setPat (sl, i, juce::JSON::parse (js)); } }
        return true;
    }
    // ---- loops do usuário e do editor: montados aqui, fora do áudio, e entregues prontos ao motor ----
    static gs::Json toJson (const juce::var& v) { return gs::Json::parse (juce::JSON::toString (v, true).toStdString()); }
    void setPat (int ln, int slot, const juce::var& v)
    {
        const auto key = ln * 16 + slot; const auto js = v.isObject() ? juce::JSON::toString (v, true) : juce::String();
        if (cache[key] == js && cache.count (key)) return; cache[key] = js;
        const int tp = tyOf[(size_t) ln]; if (tp < 0) return;
        const gs::Pattern* p = nullptr; if (js.isNotEmpty()) { owned.push_back (std::make_unique<gs::Pattern> (eng.parseWith (toJson (v), tp, styleOf (ln)))); p = owned.back().get(); }
        mine[key] = p; put ({ gs::Cmd::Pat, ln, slot, 0, 0, p });
    }
    void patterns (const juce::var& u) { for (int ln = 0; ln < gs::MAXL; ++ln) { if (keyOf[(size_t) ln].isEmpty() || keyOf[(size_t) ln].startsWith ("pv:")) continue; const auto a = u.getProperty (keyOf[(size_t) ln], {}); for (int i = 0; i < 4; ++i) setPat (ln, 4 + i, a.isArray() && i < a.size() ? a[i] : juce::var()); } }
    // loop i (1 a 4) de uma linha da Livre que segue o gênero: uma cópia do loop do gênero, montada aqui (a marca \x01 + gênero diz qual)
    void genrePat (int sl, int i)
    {
        const auto key = sl * 16 + i; const auto js = juce::String ("\x01") + genre; if (cache.count (key) && cache[key] == js) return; cache[key] = js;
        const int tp = tyOf[(size_t) sl]; const gs::Pattern* p = nullptr; if (tp < 0) return;
        const auto& a = eng.st["p"][gs::laneName (tp)].a; if (i < (int) a.size()) { owned.push_back (std::make_unique<gs::Pattern> (eng.parse (a[(size_t) i], tp))); p = owned.back().get(); }
        mine[key] = p; put ({ gs::Cmd::Pat, sl, i, 0, 0, p });
    }
    void freeOld() { while (auto* p = eng.takeOld()) for (auto it = owned.begin(); it != owned.end(); ++it) if (it->get() == p) { owned.erase (it); break; } }
    // timbre da linha para a audição: o do loop tocando (do gênero ou do usuário), senão o do 1º loop
    int synFor (int ln)
    {
        const int a = eng.snap.active[(size_t) ln]; const gs::Pattern* p = nullptr;
        if (ln >= gs::NLANES) { auto m = [&] (int k) -> const gs::Pattern* { auto it = mine.find (ln * 16 + k); return it != mine.end() ? it->second : nullptr; }; if (a >= 0 && a < 8) p = m (a); if (! p) p = m (0); return p ? p->syn : eng.defaultSynWith (std::max (0, tyOf[(size_t) ln]), styleOf (ln)); }
        if (a >= 4 && a < 8) { auto it = mine.find (ln * 16 + a); p = it != mine.end() ? it->second : nullptr; } else if (a >= 0 && a < (int) eng.pat[(size_t) ln].size()) p = &eng.pat[(size_t) ln][(size_t) a];
        if (! p && ! eng.pat[(size_t) ln].empty()) p = &eng.pat[(size_t) ln][0];
        return p ? p->syn : eng.defaultSyn (ln);
    }
    void audition (const juce::String& t, int ln, const juce::var& c)
    {
        const float v = (float) (double) c.getProperty ("velocity", 1.0); const int tp = tyOf[(size_t) ln]; if (tp < 0) return;
        if (tp >= gs::NLANES) { if (tp == gs::T_SMP) put ({ gs::Cmd::HitNow, ln, 0, v > 0 ? v : 1.f }); return; }
        if (tp < gs::NDRUM) { const int row = c.getProperty ("row", 0); const float f = tp == gs::TOM && row < (int) rows[(size_t) ln].size() ? eng.tomFreqWith (rows[(size_t) ln][(size_t) row], styleOf (ln)) : 0.f; put ({ gs::Cmd::HitNow, ln, tp == gs::PERC ? synFor (ln) : 0, v > 0 ? v : 1.f, f }); return; }
        static const float dur[7] = { .3f, .3f, .5f, .8f, .25f, .3f, 1.6f }; const int note = c.getProperty ("note", 60);
        put ({ gs::Cmd::HitNow, ln, synFor (ln), (float) note, dur[tp - gs::NDRUM] });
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
        uint32_t mask = 0; uint64_t ext = 0; int nl = 0; fxLinks[(size_t) f].clear(); if (auto* a = v.getProperty ("links", {}).getArray()) for (auto& x : *a) { const int i = lane (x.toString()); if (i >= 0 && i < gs::NLANES) mask |= 1u << i; else if (i >= gs::NLANES) ext |= uint64_t (1) << i; fxLinks[(size_t) f].add (x.toString()); ++nl; }
        for (int sl = gs::NLANES; sl < gs::MAXL; ++sl) { const bool w = (ext >> sl) & 1, h = (linkSent[(size_t) f] >> sl) & 1; if (w != h) put ({ C::Fx, f, gs::FF_LINK, (float) sl, w ? 1.f : 0.f }); } linkSent[(size_t) f] = ext;
        const bool xt = v.getProperty ("xt", false), act = (bool) v.getProperty ("on", false) || xt, master = (bool) v.getProperty ("master", false) || (xt && nl == 0); // X-Pad sem linhas: a música toda
        const auto p = v.getProperty ("p", {}); for (int i = 0; i < gs::NP; ++i) if (p.hasProperty (P[i])) put ({ C::Fx, f, i, (float) (double) p.getProperty (P[i], 0.0) });
        put ({ C::Fx, f, gs::FF_STYLE, (float) (int) v.getProperty ("style", 0) }); put ({ C::Fx, f, gs::FF_MASK, (float) mask }); put ({ C::Fx, f, gs::FF_MASTER, master ? 1.f : 0.f });
        put ({ C::Fx, f, gs::FF_XB, v.getProperty ("xb", {}).isVoid() ? 0.f : (float) (double) v.getProperty ("xb", 0.0) }); put ({ C::Fx, f, gs::FF_ACT, act ? 1.f : 0.f });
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
        if (a == "open") put ({ C::Rx, 1, 6 }); else if (a == "close") put ({ C::Rx, 0, 6 }); else if (a == "reset") put ({ C::Rx, 0, 5 });
        else if (a == "filter") put ({ C::Rx, on, 0, x, y }); else if (a == "gate") put ({ C::Rx, on, 1, val }); else if (a == "pitch") put ({ C::Rx, on, 2, val });
        else if (a == "echo") put ({ C::Rx, on, (bool) c.getProperty ("first", false) ? 7 : 3, x, y });
        else if (a == "tape") { const auto k = c.getProperty ("action", "").toString(); put ({ C::Rx, on, 4, k == "rev" ? 1.f : k == "scr" ? 2.f : 3.f }); }
    }
    void send1 (juce::DynamicObject* o) { juce::Array<juce::var> ev; ev.add (juce::var (o)); emit (juce::var (ev)); }
    void notice (const char* code) { auto* o = obj ("notice"); o->setProperty ("code", code); send1 (o); }
    // ---- gravação da saída: contagem de 3 tempos e um WAV de 16 bits; o arquivo vai para as telas em base64 ----
    juce::TimeSliceThread recThread { "gravacao" }; std::unique_ptr<juce::AudioFormatWriter::ThreadedWriter> recWriter; std::atomic<juce::AudioFormatWriter::ThreadedWriter*> recW { nullptr };
    struct Nota { int64_t at; juce::String key; float dur, note, vel; }; std::vector<Nota> notas; double recBpm = 124; // MIDI da gravação
    void notasLer() { gs::Engine::NoteLog x; while (eng.readNote (x)) if (recOn && x.slot >= 0 && x.slot < gs::MAXL && keyOf[(size_t) x.slot].isNotEmpty()) notas.push_back ({ x.at, keyOf[(size_t) x.slot], x.dur, x.note, x.vel }); }
    std::atomic<int64_t> recFrom { 0 }, recLen { 0 }; juce::File recFile = juce::File::getSpecialLocation (juce::File::tempDirectory).getChildFile ("gstudio-gravacao.wav"); int recCount = 0; int64_t recBeat = 0; bool recOn = false;
    void recState (bool on, int count, double startInMs) { auto* o = obj ("rec.state"); o->setProperty ("on", on); o->setProperty ("count", count); o->setProperty ("t0In", startInMs); send1 (o); }
    void recCountIn (const juce::var& nomes)
    {
        if (recOn || recCount) return; const int64_t now = eng.snap.now.load(), beat = (int64_t) (60 / bpmNow * sr); int64_t t0 = now + (int64_t) (.12 * sr);
        if (eng.snap.playing) { const int64_t b0 = now - (int64_t) eng.snap.pos.load(); t0 = b0 + ((now + (int64_t) (.06 * sr) - b0 + beat - 1) / beat) * beat; }
        const int64_t start = t0 + 3 * beat; for (int i = 0; i < 3; ++i) put ({ gs::Cmd::Click, 0, i == 0 ? 1 : 0, 0, 0, nullptr, t0 + i * beat });
        recFile.deleteFile(); juce::WavAudioFormat wav; std::unique_ptr<juce::OutputStream> os (recFile.createOutputStream());
        if (auto* w = os ? wav.createWriterFor (os, juce::AudioFormatWriterOptions{}.withSampleRate (sr).withNumChannels (2).withBitsPerSample (16)).release() : nullptr)
        { recThread.startThread(); recWriter = std::make_unique<juce::AudioFormatWriter::ThreadedWriter> (w, recThread, 1 << 17); recLen = 0; recFrom = start; recW = recWriter.get(); }
        if (recW.load() != nullptr) faixasComecar (nomes);
        if (! eng.snap.playing) put ({ gs::Cmd::Play, 0, 0, 0, 0, nullptr, start }); // o relógio já entra no tempo certo depois dos 3 cliques
        { gs::Engine::NoteLog x; while (eng.readNote (x)) {} } notas.clear(); recBpm = bpmNow; eng.logOn = true;
        recOn = true; recCount = 3; recBeat = t0; recState (true, 3, (double) (start - now) / sr * 1000); notice ("rec.countIn");
    }
    void recTick()
    {
        if (recOn) notasLer();
        if (! recCount) return; const int64_t now = eng.snap.now.load(), beat = (int64_t) (60 / bpmNow * sr); const int left = 3 - (int) std::max<int64_t> (0, (now - recBeat) / beat + (now >= recBeat ? 1 : 0)) + 1;
        const int cnt = now >= recBeat + 3 * beat ? 0 : juce::jlimit (1, 3, left); if (cnt != recCount) { recCount = cnt; recState (true, cnt, (double) (recBeat + 3 * beat - now) / sr * 1000); if (! cnt) notice ("rec.started"); }
        if (recOn && recLen > (int64_t) sr * 60 * 20) recStop (false); // no máximo 20 minutos
    }
    void recStop (bool cancel)
    {
        if (! recOn) return; recW = nullptr; fxOn = false; juce::Thread::sleep (30); recWriter.reset(); eng.stemBuf = nullptr; eng.logOn = false; notasLer(); recOn = false; const bool counting = recCount > 0; recCount = 0;
        if (cancel || counting) { notas.clear(); faixasLimpar(); recFile.deleteFile(); recState (false, 0, 0); notice ("rec.cancelled"); return; }
        recState (false, 0, 0); juce::MemoryBlock mb; recFile.loadFileAsData (mb); const double secs = (double) recLen.load() / sr;
        auto* f = obj ("motor.arquivo"); f->setProperty ("id", "rec:wav"); f->setProperty ("mime", "audio/wav"); const auto tam = (juce::int64) mb.getSize(); if (tam > 44) f->setProperty ("url", entrega (std::move (mb), "audio/wav")); else f->setProperty ("data", juce::String()); send1 (f);
        // as notas que caíram dentro da gravação, em ms desde o começo; a tela monta o .mid (src/shared/midi.js)
        juce::String js; int nn = 0; js << "{\"bpm\":" << recBpm << ",\"ev\":["; const int64_t fim = recFrom + recLen.load();
        for (const auto& x : notas) { if (x.at < recFrom || x.at >= fim) continue; js << (nn++ ? "," : "") << "[" << juce::JSON::toString (x.key) << "," << juce::String ((double) (x.at - recFrom) / sr * 1000, 2) << "," << juce::String (x.dur / sr * 1000, 2) << "," << juce::roundToInt (x.note) << "," << juce::jlimit (1, 127, juce::roundToInt (x.vel * 100)) << "]"; }
        js << "]}"; notas.clear(); notas.shrink_to_fit();
        if (nn) { auto* m = obj ("motor.arquivo"); m->setProperty ("id", "rec:notas"); m->setProperty ("mime", "application/json"); m->setProperty ("url", entrega (juce::MemoryBlock (js.toRawUTF8(), js.getNumBytesAsUTF8()), "application/json")); send1 (m); }
        auto* o = obj ("rec.done"); o->setProperty ("seconds", secs); o->setProperty ("mime", "audio/wav"); if (tam > 44) { auto* w = new juce::DynamicObject(); w->setProperty ("id", "rec:wav"); w->setProperty ("size", tam); o->setProperty ("wav", juce::var (w)); } else o->setProperty ("wav", juce::var()); o->setProperty ("m4a", juce::var()); { const int nf = faixasFechar(); if (nf > 0) { auto* q = new juce::DynamicObject(); q->setProperty ("count", nf); q->setProperty ("ready", false); o->setProperty ("stems", juce::var (q)); } } if (nn) { auto* q = new juce::DynamicObject(); q->setProperty ("id", "rec:notas"); q->setProperty ("count", nn); o->setProperty ("notes", juce::var (q)); } else o->setProperty ("notes", juce::var()); send1 (o);
    }
    // ---- faixas separadas (1.7.11.2, X2): enquanto grava, o motor entrega cada linha da tela, os efeitos e os One Shots
    // (engine.h, stemBuf) e cada um vai para um WAV de 32 bits (ponto flutuante: nunca clipa) numa pasta temporária. No fim, as
    // faixas em silêncio saem e as outras entram num .zip (sem compactar), montado por outra linha; a tela é avisada (rec.stems)
    struct Faixa { int q = 0; juce::String nome; juce::File f; std::unique_ptr<juce::AudioFormatWriter::ThreadedWriter> w; float pk = 0; };
    std::vector<Faixa> faixas; std::vector<float> stBuf, zeros; std::atomic<bool> fxOn { false }; std::atomic<int> fxPerdidas { 0 }, zipFim { 0 }; int64_t fxLen = 0, fxMax = 0; int zipN = 0;
    juce::File faixasDir() const { return juce::File::getSpecialLocation (juce::File::tempDirectory).getChildFile ("gstudio-faixas"); }
    struct ZipJob : juce::Thread { ZipJob() : juce::Thread ("faixas-zip") {} std::vector<std::pair<juce::File, juce::String>> itens; juce::File out; std::atomic<int>* fim = nullptr;
        void run() override { out.deleteFile(); juce::ZipFile::Builder z; for (auto& [f, nome] : itens) z.addFile (f, 0, nome); bool ok = false; { std::unique_ptr<juce::FileOutputStream> os (out.createOutputStream()); ok = os != nullptr && z.writeToStream (*os, nullptr); if (os) os->flush(); } if (! ok) out.deleteFile(); *fim = ok ? 1 : 2; } } zipJob;
public:
    juce::File faixasZip() const { return juce::File::getSpecialLocation (juce::File::tempDirectory).getChildFile ("gstudio-faixas.zip"); } // salvar copia daqui
private:
    void faixasLimpar() { fxOn = false; eng.stemBuf = nullptr; juce::Thread::sleep (20); faixas.clear(); zipJob.stopThread (20000); zipFim = 0; faixasDir().deleteRecursively(); faixasZip().deleteFile(); }
    void faixasComecar (const juce::var& nomes)
    {
        faixasLimpar(); const auto dir = faixasDir(); if (! dir.createDirectory()) return;
        stBuf.assign ((size_t) gs::Engine::NST * 2 * gs::Engine::MAXB, 0.f); zeros.assign ((size_t) gs::Engine::MAXB, 0.f); fxPerdidas = 0; fxLen = 0;
        std::vector<std::pair<int, juce::String>> lista; // as linhas da tela, na ordem da tela; depois os efeitos e os One Shots
        for (int i = 0; i < gs::MAXL; ++i) { const auto u = (size_t) i; if (keyOf[u].isNotEmpty() && ! keyOf[u].startsWith ("pv:") && mx[u].view) lista.push_back ({ i, nomes.getProperty (keyOf[u], keyOf[u]).toString() }); }
        if (const auto* ord = nomes.getProperty ("#ordem", {}).getArray()) { std::vector<std::pair<int, juce::String>> o2; for (auto& k : *ord) for (auto& x : lista) if (keyOf[(size_t) x.first] == k.toString()) o2.push_back (x); for (auto& x : lista) if (std::find (o2.begin(), o2.end(), x) == o2.end()) o2.push_back (x); lista = o2; }
        lista.push_back ({ gs::Engine::ST_FX, nomes.getProperty ("#fx", "Efeitos").toString() }); lista.push_back ({ gs::Engine::ST_OS, nomes.getProperty ("#os", "One Shots").toString() });
        juce::WavAudioFormat wav; int n = 0;
        for (auto& [q, nome] : lista) {
            Faixa F; F.q = q; F.nome = juce::File::createLegalFileName (nome); F.f = dir.getChildFile (juce::String (++n).paddedLeft ('0', 2) + " " + juce::File::createLegalFileName (nome) + ".wav"); std::unique_ptr<juce::OutputStream> os (F.f.createOutputStream()); if (! os) continue;
            auto* w = wav.createWriterFor (os, juce::AudioFormatWriterOptions{}.withSampleRate (sr).withNumChannels (2).withBitsPerSample (32).withSampleFormat (juce::AudioFormatWriterOptions::SampleFormat::floatingPoint)).release(); if (! w) continue;
            F.w = std::make_unique<juce::AudioFormatWriter::ThreadedWriter> (w, recThread, 1 << 15); faixas.push_back (std::move (F)); }
        // o .zip não passa de 3,5 GB (o formato simples tem limite de 4 GB): com 16 faixas, uns 9 minutos; a gravação inteira continua até 20
        fxMax = faixas.empty() ? 0 : (int64_t) (3.5e9 / ((double) faixas.size() * 8)); if (faixas.empty()) return;
        eng.stemBuf = stBuf.data(); fxOn = true;
    }
    int faixasFechar() // depois de parar: fecha os arquivos, tira as faixas em silêncio e monta o .zip em outra linha
    {
        fxOn = false; eng.stemBuf = nullptr; for (auto& F : faixas) F.w.reset(); std::vector<std::pair<juce::File, juce::String>> itens; const auto pasta = juce::File::createLegalFileName (juce::String ("G-STUDIO faixas"));
        for (auto& F : faixas) { if (F.pk > 1e-5f) itens.push_back ({ F.f, pasta + "/" + juce::String ((int) itens.size() + 1).paddedLeft ('0', 2) + " " + F.nome + ".wav" }); else F.f.deleteFile(); } // numeradas de novo: só as que entram faixas.clear(); stBuf = {}; zeros = {};
        zipN = (int) itens.size(); if (itens.empty()) { faixasDir().deleteRecursively(); return 0; }
        zipJob.itens = itens; zipJob.out = faixasZip(); zipJob.fim = &zipFim; zipFim = 0; zipJob.startThread(); return zipN;
    }
    // ---- sons do usuário: o arquivo chega das telas (gsEngineFile) e é aberto aqui; os do app já estão no motor ----
    std::map<juce::String, std::unique_ptr<gs::Audio>> samples;
public:
    void file (const juce::var& v)
    {
        const auto lim = v.getProperty ("limpar", {}); if (const auto* fora = lim.getArray()) { for (auto& x : *fora) apaga (x.toString()); return; } // sons apagados nas telas
        const auto id = v.getProperty ("id", "").toString(); juce::MemoryOutputStream mo; if (id.isEmpty()) return;
        const auto sig = v.getProperty ("sig", "").toString().retainCharacters ("0123456789abcdefghijklmnopqrstuvwxyz-");
        if ((bool) v.getProperty ("disco", false))
        {
            juce::MemoryBlock mb; if (sig.isEmpty() || ! sonsDir().getChildFile (nomeSom (id, sig)).loadFileAsData (mb) || mb.isEmpty()) { auto* o = obj ("motor.semArquivo"); o->setProperty ("id", id); send1 (o); return; } // a página manda de novo
            mo.write (mb.getData(), mb.getSize());
        }
        else { if (! juce::Base64::convertFromBase64 (mo, v.getProperty ("data", "").toString())) return; if (sig.isNotEmpty()) guarda (id, sig, mo.getMemoryBlock()); }
        juce::AudioFormatManager fm; fm.registerBasicFormats(); std::unique_ptr<juce::AudioFormatReader> rd (fm.createReaderFor (std::make_unique<juce::MemoryInputStream> (mo.getMemoryBlock(), true)));
        if (! rd || rd->lengthInSamples <= 0 || rd->lengthInSamples > (juce::int64) rd->sampleRate * 600) return;
        auto a = std::make_unique<gs::Audio>(); const int n = (int) rd->lengthInSamples; juce::AudioBuffer<float> b ((int) std::max (1u, std::min (2u, rd->numChannels)), n); rd->read (&b, 0, n, 0, true, true);
        a->sr = rd->sampleRate; a->L.assign (b.getReadPointer (0), b.getReadPointer (0) + n); a->R.assign (b.getReadPointer (b.getNumChannels() - 1), b.getReadPointer (b.getNumChannels() - 1) + n); keep (id, std::move (a)); smpSync (id);
    }
    juce::File gravacao() const { return recFile; } // a última gravação (salvar copia daqui)
    // arquivos que o motor entrega às telas (gravação, microfone): a página busca em gsarq/<n> (Main.cpp), sem base64; cada um sai uma vez
    std::optional<std::pair<juce::MemoryBlock, juce::String>> arquivo (const juce::String& path)
    {
        const std::lock_guard<std::mutex> g (arqMx); auto it = arq.find (path.fromFirstOccurrenceOf ("gsarq/", false, false).getIntValue()); if (it == arq.end()) return std::nullopt;
        auto r = std::move (it->second); arq.erase (it); return r;
    }
private:
    std::mutex arqMx; std::map<int, std::pair<juce::MemoryBlock, juce::String>> arq; int arqN = 0;
    juce::String entrega (juce::MemoryBlock mb, const juce::String& mime) { const std::lock_guard<std::mutex> g (arqMx); arq[++arqN] = { std::move (mb), mime }; while (arq.size() > 4) arq.erase (arq.begin()); return "gsarq/" + juce::String (arqN); }
    // sons do usuário guardados no disco (~/Library/Application Support/<app>/sons): cada som passa pela ponte só uma vez.
    // Nome: o id em hexadecimal, a assinatura do conteúdo (tamanho e resumo, feita pelas telas) e .som
    static juce::File sonsDir() { auto d = juce::File::getSpecialLocation (juce::File::userApplicationDataDirectory).getChildFile ("Application Support").getChildFile (JUCE_APPLICATION_NAME_STRING).getChildFile ("sons"); d.createDirectory(); return d; }
    static juce::String hexId (const juce::String& id) { return juce::String::toHexString (id.toRawUTF8(), (int) id.getNumBytesAsUTF8(), 0); }
    static juce::String nomeSom (const juce::String& id, const juce::String& sig) { return hexId (id) + "." + sig + ".som"; }
    static void apaga (const juce::String& id) { for (const auto& f : sonsDir().findChildFiles (juce::File::findFiles, false, hexId (id) + ".*.som")) f.deleteFile(); }
    static void guarda (const juce::String& id, const juce::String& sig, const juce::MemoryBlock& mb) { if (mb.getSize() == 0) return; apaga (id); sonsDir().getChildFile (nomeSom (id, sig)).replaceWithData (mb.getData(), mb.getSize()); }
    void sonsNoDisco()
    {
        auto* m = new juce::DynamicObject();
        for (const auto& f : sonsDir().findChildFiles (juce::File::findFiles, false, "*.som"))
        {
            const auto n = f.getFileNameWithoutExtension(); juce::MemoryBlock h; h.loadFromHexString (n.upToFirstOccurrenceOf (".", false, false));
            const auto id = h.toString(); if (id.isNotEmpty()) m->setProperty (id, n.fromFirstOccurrenceOf (".", false, false));
        }
        auto* o = obj ("motor.sons"); o->setProperty ("sons", juce::var (m)); send1 (o);
    }
    const gs::Audio* buffer (const juce::String& id) { if (id.startsWith ("c:")) return eng.smp.get (id.substring (2).toRawUTF8()); auto it = samples.find (id); return it != samples.end() ? it->second.get() : nullptr; }
    const gs::Audio* audBuf = nullptr; juce::String audTok; int audSeen = 0, audSkip = 0;
    void audition (const gs::Audio* a, bool loop, const juce::String& tok)
    {
        if (audBuf) { audSkip++; put ({ gs::Cmd::AudStop }); }
        if (! a || a->size() < 2) { audBuf = nullptr; auto* o = obj ("sample.audition"); o->setProperty ("token", tok); o->setProperty ("ok", false); send1 (o); return; }
        const double d = (double) a->size() / a->sr, lim = loop ? std::min (16., std::max (d * 2, 4.)) : std::min (d + .05, 12.); audBuf = a; audTok = tok; put ({ gs::Cmd::Aud, 0, loop ? 1 : 0, (float) lim, 0, nullptr, 0, a });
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
        auto* f = obj ("motor.arquivo"); f->setProperty ("id", id); f->setProperty ("guardar", true); f->setProperty ("token", tok); f->setProperty ("duration", (double) micAudio->size() / sr); f->setProperty ("url", entrega (micWav, "audio/wav")); send1 (f);
        keep (id, std::move (micAudio)); smpSync (id);
    }
    // ---- prévia do House na tela inicial: o roteiro (o que toca em cada compasso) e um golpe final ----
    struct Pv { bool on = false; juce::String id; juce::var plan; int bars = 8, lastBar = -9; bool end = true; double endAt = 0, fadeFrom = 0; float bpm0 = 124, vol0 = .8f; } pv; float pvVol = 1, pvBase = .6f, master0 = .8f;
    void pvStart (const juce::var& c)
    {
        if (pv.on) pvStop (false); switchGenre (c.getProperty ("genre", "house").toString()); pv = Pv(); pvLanes (c.getProperty ("lanes", {})); pv.on = true; mixAll(); pv.id = c.getProperty ("id", "").toString(); pv.plan = c.getProperty ("plan", {}); pv.bars = c.getProperty ("bars", 8); pv.end = ! c.hasProperty ("end") || (bool) c.getProperty ("end", true); pv.bpm0 = (float) bpmNow;
        pvBase = c.hasProperty ("volume") ? (float) (double) c.getProperty ("volume", .6) : .6f; const float bpm = c.hasProperty ("bpm") ? (float) (double) c.getProperty ("bpm", 124.0) : 124.f;
        put ({ gs::Cmd::Stop }); put ({ gs::Cmd::Bpm, 0, 0, bpm }); put ({ gs::Cmd::Master, 0, 0, pvBase * pvVol }); pvSet (0); put ({ gs::Cmd::Play });
    }
    void pvSet (int b) { const auto sec = pv.plan[b]; for (auto& [i, k] : pvL) { const auto v = sec.getProperty (k, -1); put ({ gs::Cmd::SetClip, i, b < pv.bars ? (int) v : -1 }); } }
    // gênero do usuário: as linhas dele entram em linhas livres do motor só durante a prévia (chave "pv:" + a da linha)
    std::vector<std::pair<int, juce::String>> pvL;
    void pvLanes (const juce::var& v)
    {
        pvL.clear(); auto* a = v.getArray(); if (! a) { for (int i = 0; i < gs::NLANES; ++i) pvL.push_back ({ i, gs::laneName (i) }); return; }
        for (auto& x : *a) { const auto k = x.getProperty ("key", "").toString(); const int i = novoLane ("pv:" + k, x); if (i < 0) continue; pvL.push_back ({ i, k });
            const auto u = x.getProperty ("user", {}); for (int j = 0; j < 4; ++j) setPat (i, 4 + j, u.isArray() && j < u.size() ? u[j] : juce::var());
            mx[(size_t) i].vol = (float) (double) x.getProperty ("vol", .5); mx[(size_t) i].mute = x.getProperty ("muted", false); mx[(size_t) i].known = true; }
    }
    bool isPv (int sl) const { for (auto& p : pvL) if (p.first == sl) return true; return false; }
    void pvTick()
    {
        if (! pv.on) return; const double t = wallMs();
        if (pv.endAt > 0) { const double k = (t - pv.fadeFrom) / (pv.endAt - pv.fadeFrom); put ({ gs::Cmd::Master, 0, 0, (float) (pvBase * pvVol * std::max (0., 1 - k)) }); if (t >= pv.endAt) pvStop (true); return; }
        const int bar = eng.snap.bar, step = eng.snap.step; if (! eng.snap.playing) return;
        if (step >= 12 && bar != pv.lastBar) { pv.lastBar = bar; if (bar + 1 < pv.bars) for (auto& [i, k] : pvL) { const auto v = pv.plan[bar + 1].getProperty (k, -1); put ({ gs::Cmd::Queue, i, (int) v }); } }
        if (bar >= pv.bars) { for (auto& [i, k] : pvL) put ({ gs::Cmd::SetClip, i, -1 }); if (pv.end) { put ({ gs::Cmd::HitNow, gs::KICK, 0, 1 }); put ({ gs::Cmd::HitNow, gs::FX, gs::S_IMPACT, 60, 2 }); } pv.fadeFrom = t + (pv.end ? 500 : 0); pv.endAt = pv.fadeFrom + (pv.end ? 2100 : 500); }
    }
    void pvStop (bool natural)
    {
        if (! pv.on) return; pv.on = false; for (auto& [i, k] : pvL) if (i >= gs::NLANES) drop (i); pvL.clear(); mixAll(); put ({ gs::Cmd::Stop }); put ({ gs::Cmd::Bpm, 0, 0, pv.bpm0 }); put ({ gs::Cmd::Master, 0, 0, master0 });
        if (natural) { auto* o = obj ("preview.state"); o->setProperty ("id", pv.id); o->setProperty ("playing", false); send1 (o); }
    }
    struct Held { int note; float vel; double pos; };
    std::map<juce::String, Held> held; std::map<int, juce::String> cache; std::map<int, const gs::Pattern*> mine; std::vector<std::unique_ptr<gs::Pattern>> owned; std::array<std::vector<float>, gs::MAXL> rows; double latS = 0;
    // ---- linhas das telas (C4b): a chave de cada linha da tela e a linha do motor que toca por ela ----
    // as 14 do gênero têm o nome do tipo (kick, bass...); as da Livre (f1, f2...) ganham uma das 50 livres, com o seu tipo
    std::array<juce::String, gs::MAXL> keyOf; std::map<juce::String, int> slotOf; std::array<int, gs::MAXL> tyOf {}; std::set<juce::String> viewKeys;
    // o que a tela diz (volume, mudo, solo, se está na tela) e o que já foi mandado ao motor (-1 = ainda não)
    struct Mix { float vol = .5f; bool mute = false, solo = false, view = false, known = false; }; std::array<Mix, gs::MAXL> mx; std::array<float, gs::MAXL> sVol {}; std::array<int, gs::MAXL> sMute {}, sSolo {};
    std::array<uint64_t, 5> linkSent {}; std::array<juce::StringArray, 5> fxLinks;
    int lane (const juce::String& k) const { auto it = slotOf.find (k); return it == slotOf.end() ? -1 : it->second; }
    static int typeIdx (const juce::String& t) { if (t == "smp") return gs::T_SMP; if (t == "loopa") return gs::T_LOOP; for (int i = 0; i < gs::NLANES; ++i) if (t == gs::laneName (i)) return i; return -1; }
    // Criar novo: o gênero de onde cada linha veio (o estilo para ler os loops, a bateria e os volumes dele), lido uma vez do JSON do gênero
    std::array<juce::String, gs::MAXL> srcOf, smpOf; std::array<int, gs::MAXL> barsOf {}; std::array<float, gs::MAXL> lbpmOf {};
    struct Gen { gs::Json st; std::unique_ptr<gs::Snd> snd; }; std::map<juce::String, Gen> gens;
    const Gen* gen (const juce::String& g)
    {
        if (g.isEmpty()) return nullptr; auto it = gens.find (g); if (it != gens.end()) return it->second.snd ? &it->second : nullptr;
        auto& G = gens[g]; const auto f = dir.getChildFile ("motor/" + g + ".json"); if (! f.existsAsFile()) return nullptr;
        const auto j = gs::Json::parse (f.loadFileAsString().toStdString()); G.st = j["style"]; const int kid = std::max (0, std::min (gs::NKITS - 1, (int) j["kit"].num (4))); const auto& K = gs::kit (kid);
        auto s = std::make_unique<gs::Snd>(); s->kit = eng.drums.kitSnd (kid); s->tom = G.st["snd"]["tom"]["smp"].num() != 0 ? 1 : 0; // os pratos da bateria dele são calculados agora, fora do áudio
        for (int t = 0; t < gs::NLANES; ++t) { const float m = gs::db ((float) j["mix"][gs::laneName (t)].num (0)); s->g[(size_t) t] = t < gs::NDRUM ? (t == gs::PERC ? 1 : gs::db (K.trim[(size_t) t])) * m : m; }
        G.snd = std::move (s); return &G;
    }
    const gs::Json& styleOf (int sl) const { const auto& s = srcOf[(size_t) sl]; if (s.isNotEmpty()) { auto it = gens.find (s); if (it != gens.end() && it->second.snd) return it->second.st; } return eng.st; }
    // sons das linhas de som e de loop: os do app (c:) lidos como estão; os do usuário (u:) chegam das telas
    std::vector<std::pair<double, std::unique_ptr<gs::Audio>>> grave; // sons trocados ou esquecidos: apagados alguns segundos depois
    void keep (const juce::String& id, std::unique_ptr<gs::Audio> a) { auto it = samples.find (id); if (it != samples.end() && it->second) { if (it->second.get() == audBuf) put ({ gs::Cmd::AudStop }); grave.push_back ({ wallMs(), std::move (it->second) }); } if (a) samples[id] = std::move (a); else if (it != samples.end()) samples.erase (it); } // a audição do som velho para antes de ele ser apagado
    bool usado (const juce::String& id) const { for (auto& s : smpOf) if (s == id) return true; return false; }
    const gs::Audio* smpBuf (const juce::String& id)
    {
        if (id.isEmpty()) return nullptr; auto it = samples.find (id); if (it != samples.end()) return it->second.get();
        if (! id.startsWith ("c:")) return nullptr; auto a = std::make_unique<gs::Audio>(); if (! gs::readWav (dir.getChildFile ("smp/" + id.substring (2) + ".wav").getFullPathName().toStdString(), *a)) return nullptr;
        auto* p = a.get(); samples[id] = std::move (a); return p;
    }
    void smpSync (const juce::String& id) { for (int i = gs::NLANES; i < gs::MAXL; ++i) if (smpOf[(size_t) i] == id) put ({ gs::Cmd::Smp, i, barsOf[(size_t) i], lbpmOf[(size_t) i], 0, nullptr, 0, samples.count (id) ? samples[id].get() : nullptr }); }
    void put (const gs::Cmd& c) { for (int i = 0; i < 500 && on && eng.cmdRoom() == 0; ++i) juce::Thread::sleep (1); eng.push (c); } // fila cheia: espera o áudio esvaziar um pouco
    // só tocam as linhas da tela (fora dela: mudas), e o solo vale entre elas, como no motor antigo; a prévia da tela inicial usa as 14 do gênero
    void mix (int sl)
    {
        const auto u = (size_t) sl; const auto& m = mx[u]; const bool vis = pv.on ? isPv (sl) : m.view; const int mu = m.mute || ! vis ? 1 : 0, so = m.solo && vis ? 1 : 0; using C = gs::Cmd;
        if (m.known && sVol[u] != m.vol) { sVol[u] = m.vol; put ({ C::Volume, sl, 0, m.vol }); } if (sMute[u] != mu) { sMute[u] = mu; put ({ C::Mute, sl, mu }); } if (sSolo[u] != so) { sSolo[u] = so; put ({ C::Solo, sl, so }); }
    }
    void mixAll() { for (int i = 0; i < gs::MAXL; ++i) if (keyOf[(size_t) i].isNotEmpty()) mix (i); }
    void view (const juce::var& c)
    {
        viewKeys.clear(); if (auto* a = c.getProperty ("lanes", {}).getArray()) for (auto& x : *a) viewKeys.insert (x.toString());
        const bool reset = c.getProperty ("reset", false); if (reset) scene = -1; // trocou de tela: sem solo e sem cena
        for (int i = 0; i < gs::MAXL; ++i) { const auto u = (size_t) i; if (keyOf[u].isEmpty()) continue; mx[u].view = viewKeys.count (keyOf[u]) > 0; if (reset) mx[u].solo = false; mix (i); }
    }
    // a lista inteira das linhas: as da Livre que chegaram ganham uma linha do motor; as que sumiram são desligadas (o Criar novo fica para a C4c)
    void sync (const juce::var& v)
    {
        auto* a = v.getArray(); if (! a) return; std::set<juce::String> seen;
        for (auto& x : *a)
        {
            const auto key = x.getProperty ("key", "").toString(); const int tp = typeIdx (x.getProperty ("type", "").toString()); int i = lane (key);
            if (i < 0 || i >= gs::NLANES)
            {
                const auto grp = x.getProperty ("group", "").toString(); if ((grp != "free" && grp != "novo") || tp < 0) continue; seen.insert (key);
                if (grp == "novo") { if ((i = novoLane (key, x)) < 0) continue; }
                else
                {
                    if (i >= 0 && tyOf[(size_t) i] != tp) { drop (i); i = -1; }
                    if (i < 0 && (i = take (key, tp)) < 0) continue; // as 50 já estão em uso: a linha fica muda
                    const auto b = x.getProperty ("base", {}); for (int k = 0; k < 4; ++k) if (b.isArray()) setPat (i, k, k < b.size() ? b[k] : juce::var()); else genrePat (i, k);
                }
            }
            const auto u = (size_t) i; rows[u].clear(); if (auto* rr = x.getProperty ("rows", {}).getArray()) for (auto& r0 : *rr) rows[u].push_back ((float) (double) r0.getProperty ("f", 0.0));
            mx[u].vol = (float) (double) x.getProperty ("vol", .5); mx[u].mute = x.getProperty ("muted", false); mx[u].solo = x.getProperty ("solo", false); mx[u].known = true; mix (i);
        }
        for (int i = gs::NLANES; i < gs::MAXL; ++i) if (keyOf[(size_t) i].isNotEmpty() && ! keyOf[(size_t) i].startsWith ("pv:") && ! seen.count (keyOf[(size_t) i])) drop (i);
    }
    // uma linha do Criar novo (ou de um gênero do usuário): do gênero de origem (src), de som ou de loop gravado (smp); os loops 1 a 4 vêm prontos da tela
    int novoLane (const juce::String& key, const juce::var& x)
    {
        const int tp = typeIdx (x.getProperty ("type", "").toString()); if (tp < 0) return -1; int i = lane (key);
        const auto src = x.getProperty ("src", {}).isString() ? x.getProperty ("src", "").toString() : juce::String(), id = x.getProperty ("smp", {}).isString() ? x.getProperty ("smp", "").toString() : juce::String();
        if (i >= 0 && (tyOf[(size_t) i] != tp || srcOf[(size_t) i] != src)) { drop (i); i = -1; }
        if (i < 0) { if ((i = take (key, tp)) < 0) return -1; srcOf[(size_t) i] = src; if (const auto* g = gen (src)) put ({ gs::Cmd::Snd, i, 0, 0, 0, nullptr, 0, nullptr, g->snd.get() }); }
        const auto u = (size_t) i; const int bars = std::max (1, (int) x.getProperty ("bars", 1)); const float lbpm = (float) (double) x.getProperty ("lbpm", 120.0);
        if (tp >= gs::NLANES && (smpOf[u] != id || barsOf[u] != bars || lbpmOf[u] != lbpm)) { smpOf[u] = id; barsOf[u] = bars; lbpmOf[u] = lbpm; put ({ gs::Cmd::Smp, i, bars, lbpm, 0, nullptr, 0, smpBuf (id) }); }
        const auto b = x.getProperty ("base", {}); for (int k = 0; k < 4; ++k) setPat (i, k, b.isArray() && k < b.size() ? b[k] : juce::var());
        return i;
    }
    int take (const juce::String& key, int tp)
    {
        for (int i = gs::NLANES; i < gs::MAXL; ++i)
        {
            const auto u = (size_t) i; if (keyOf[u].isNotEmpty()) continue;
            keyOf[u] = key; slotOf[key] = i; tyOf[u] = tp; mx[u] = Mix(); mx[u].view = viewKeys.count (key) > 0; sVol[u] = -1; sMute[u] = sSolo[u] = 0; la[u] = lq[u] = -9; // o motor zera a linha: volume .5, sem mudo e sem solo
            eng.reserveLane (i, tp); put ({ gs::Cmd::Lane, i, tp }); // conjunto e eco reservados antes, fora do áudio
            for (int f = 0; f < 5; ++f) if (fxLinks[(size_t) f].contains (key)) { put ({ gs::Cmd::Fx, f, gs::FF_LINK, (float) i, 1.f }); linkSent[(size_t) f] |= uint64_t (1) << i; }
            return i;
        }
        return -1;
    }
    void drop (int i)
    {
        const auto u = (size_t) i; put ({ gs::Cmd::Lane, i, -1 }); slotOf.erase (keyOf[u]); keyOf[u] = {}; tyOf[u] = -1; mx[u] = Mix(); rows[u].clear(); srcOf[u] = smpOf[u] = {}; barsOf[u] = 0; lbpmOf[u] = 0;
        for (int k = 0; k < 16; ++k) { cache.erase (i * 16 + k); mine.erase (i * 16 + k); } // o motor devolve os loops desta linha (freeOld apaga)
        for (int f = 0; f < 5; ++f) if ((linkSent[(size_t) f] >> i) & 1) { put ({ gs::Cmd::Fx, f, gs::FF_LINK, (float) i, 0.f }); linkSent[(size_t) f] &= ~(uint64_t (1) << i); }
    }
    template <typename F> void each (const juce::var& o, F f) { if (auto* d = o.getDynamicObject()) for (auto& p : d->getProperties()) { const int i = lane (p.name.toString()); if (i >= 0) f (i, (int) p.value); } }
    static juce::DynamicObject* obj (const char* type) { auto* o = new juce::DynamicObject(); o->setProperty ("type", type); return o; }

    // placa aberta (no começo, na troca de saída e quando o microfone abre): chega aqui pela linha das telas, com o áudio parado
    void audioDeviceAboutToStart (juce::AudioIODevice* d) override
    {
        const double n = d->getCurrentSampleRate();
        if (on && std::abs (n - (double) eng.sr) > 1) // outra frequência: o motor recomeça nela (a música para) e as baterias extras são refeitas
        {
            eng.prepare (gs::kit (eng.kitId), (float) n);
            for (auto& e : eng.drums.extra) if (e) e->make (e->k, (float) n);
        }
        sr = n; medeLatencia (d);
    }
    void medeLatencia (juce::AudioIODevice* d) { latMs = 1000. * d->getOutputLatencyInSamples() / d->getCurrentSampleRate(); latS = d->getOutputLatencyInSamples(); }
    // a saída do sistema mudou (fone ligado ou tirado, placa ou Bluetooth): o motor passa para ela, como o Safari faria
    const int bloco = juce::SystemStats::getEnvironmentVariable ("GS_MOTOR_BLOCO", "128").getIntValue();
    std::atomic<bool> trocouSaida { false }; bool escutando = false; int semPlaca = 0;
   #if JUCE_MAC
    static constexpr AudioObjectPropertyAddress saidaPadrao { kAudioHardwarePropertyDefaultOutputDevice, kAudioObjectPropertyScopeGlobal, kAudioObjectPropertyElementMain };
    static OSStatus saidaMudou (AudioObjectID, UInt32, const AudioObjectPropertyAddress*, void* me) { static_cast<Motor*> (me)->trocouSaida = true; return noErr; }
   #endif
    void seguirSaida()
    {
        auto* type = dm.getCurrentDeviceTypeObject(); if (type == nullptr) return;
        type->scanForDevices(); const auto names = type->getDeviceNames (false); const int i = type->getDefaultDeviceIndex (false);
        if (i < 0 || i >= names.size()) return;
        auto s = dm.getAudioDeviceSetup(); if (s.outputDeviceName == names[i] && dm.getCurrentAudioDevice() != nullptr) return;
        s.outputDeviceName = names[i]; s.sampleRate = 48000; s.bufferSize = bloco;
        const auto err = dm.setAudioDeviceSetup (s, true); if (err.isNotEmpty()) DBG ("saída nova: " << err);
    }
    void audioDeviceStopped() override {}
    void audioDeviceIOCallbackWithContext (const float* const* in, int nin, float* const* out, int ch, int n, const juce::AudioIODeviceCallbackContext&) override
    {
        const double t0 = wallMs(); const int64_t s0 = eng.now; eng.process (l.data(), r.data(), n);
        // gravação da saída: do 1º tempo depois da contagem em diante (o arquivo é escrito por outra linha, sem esperar)
        if (auto* w = recW.load()) { const int64_t a = std::max<int64_t> (s0, recFrom), b = s0 + n; if (b > a) { const float* chs[2] = { l.data() + (a - s0), r.data() + (a - s0) }; w->write (chs, (int) (b - a)); recLen += b - a; } }
        // faixas separadas: cada linha da tela, os efeitos e os One Shots, do mesmo ponto da gravação (o arquivo é escrito por outra linha)
        if (fxOn.load (std::memory_order_acquire)) { const int64_t a = std::max<int64_t> (s0, recFrom), b = s0 + n; if (b > a && fxLen < fxMax) { const int o = (int) (a - s0), k = (int) (b - a); fxLen += k;
            for (auto& F : faixas) { const float* chs[2] = { zeros.data(), zeros.data() }; if (eng.stemOn[(size_t) F.q]) { const float* x = stBuf.data() + (size_t) F.q * 2 * gs::Engine::MAXB; chs[0] = x + o; chs[1] = x + gs::Engine::MAXB + o; float pk = F.pk; for (int i = 0; i < k; ++i) pk = std::max (pk, std::max (std::fabs (chs[0][i]), std::fabs (chs[1][i]))); F.pk = pk; } if (! F.w->write (chs, k)) fxPerdidas++; } } }
        // microfone: só o primeiro canal de entrada, numa memória separada antes
        if (micOn.load() && nin > 0 && in[0] != nullptr) { float pk = micPk.load() * .85f; for (int i = 0; i < n && micLen < (int64_t) mic.size(); ++i) { const float x = in[0][i]; mic[(size_t) micLen++] = x; pk = std::max (pk, std::fabs (x)); } micPk = pk; }
        { int w = spW.load (std::memory_order_relaxed); for (int i = 0; i < n; ++i) { spBuf[(size_t) w] = .5f * (l[(size_t) i] + r[(size_t) i]); w = (w + 1) & (SPN - 1); } spW.store (w, std::memory_order_release); } // para o espectro
        if (armed && found.load() == 0) for (int i = 0; i < n; ++i) if (std::fabs (l[(size_t) i]) > 3e-4f) { found = t0 + i * 1000. / sr; armed = false; break; }
        // som só com a chave do dono (Som: ligado); nos testes automáticos, sempre silêncio
        if (sound.load()) { for (int c = 0; c < ch; ++c) juce::FloatVectorOperations::copy (out[c], (c & 1 ? r : l).data(), n); }
        else for (int c = 0; c < ch; ++c) juce::FloatVectorOperations::clear (out[c], n);
        const double d = wallMs() - t0, dl = n * 1000. / sr; calls++; total = total.load() + d; if (d > dl) late++; if (d > worst) worst = d; block = n;
    }

    void timerCallback() override
    {
        if (trocouSaida.exchange (false) || (dm.getCurrentAudioDevice() == nullptr && ++semPlaca % 120 == 0)) seguirSaida(); // sem placa: tenta de novo a cada 2 s
        if (const int z = zipFim.exchange (0)) { auto* o = obj ("rec.stems"); o->setProperty ("ok", z == 1); o->setProperty ("size", (juce::int64) faixasZip().getSize()); o->setProperty ("count", zipN); send1 (o); }
        freeOld(); { const double t = wallMs(); grave.erase (std::remove_if (grave.begin(), grave.end(), [t] (const auto& g) { return t - g.first > 3000; }), grave.end()); } tailsTick(); recTick(); micTick(); audTick(); pvTick();
        if (fundo) return; // no fundo, a página não recebe nada (ela está dormindo)
        auto& s = eng.snap; juce::Array<juce::var> ev; const bool pl = s.playing && ! this->pv.on; // a prévia da tela inicial não mexe na sessão
        if (pl != lastPlay) { lastPlay = pl; auto* o = obj ("transport.state"); o->setProperty ("playing", pl); ev.add (juce::var (o)); }
        if (pl && s.step != lastStep) { lastStep = s.step; auto* o = obj ("transport.step"); o->setProperty ("step", lastStep); o->setProperty ("bar", (int) s.bar); ev.add (juce::var (o)); if (lastStep % 4 == 0) { auto* p = obj ("pulse"); p->setProperty ("value", .6); ev.add (juce::var (p)); } } else if (! pl) lastStep = -1;
        bool ch = scene != lastScene; lastScene = scene; bool anyQ = false; auto* lanes = new juce::DynamicObject(); auto* pk = new juce::DynamicObject();
        for (int i = 0; i < gs::MAXL; ++i) { const auto u = (size_t) i; if (keyOf[u].isEmpty()) continue; const juce::Identifier id (keyOf[u]); const int a = s.active[u], q = s.queued[u]; ch |= a != la[u] || q != lq[u]; la[u] = a; lq[u] = q; anyQ |= q != -2; auto* x = new juce::DynamicObject(); x->setProperty ("active", a); x->setProperty ("queued", q == -2 ? juce::var() : juce::var (q)); lanes->setProperty (id, juce::var (x)); pk->setProperty (id, (double) s.peak[u].exchange (0.f)); }
        juce::var lv (lanes), pv (pk);
        if (this->pv.on) ch = false;
        if (ch) { auto* o = obj ("clips"); o->setProperty ("scene", scene); o->setProperty ("lanes", lv); ev.add (juce::var (o)); }
        if (sceneWait && pl && ! anyQ && ++sceneTicks > 2) { sceneWait = false; sceneTicks = 0; auto* o = obj ("scene.fired"); o->setProperty ("index", scene); ev.add (juce::var (o)); }
        { auto* o = obj ("meters"); o->setProperty ("l", (double) s.l.load()); o->setProperty ("r", (double) s.r.load()); o->setProperty ("lanes", pv); o->setProperty ("sr", sr); o->setProperty ("sp", espectro()); ev.add (juce::var (o)); }
        if (found.load() > 0) { auto* o = obj ("motor.toque"); o->setProperty ("js_nativo", tRecv - tJs); o->setProperty ("nativo_som", found.load() - tRecv); o->setProperty ("placa", latMs); o->setProperty ("total", found.load() - tJs + latMs); found = 0; ev.add (juce::var (o)); }
        emit (juce::var (ev));
    }
    // espectro como o analisador do motor antigo (fftSize 1024, suavização .75, de -100 a -30 dB, 512 faixas de 0 a 255),
    // tirado dos últimos 1024 pontos da saída; vai para as telas em base64
    static constexpr int SPN = 4096, FN = 1024; std::array<float, SPN> spBuf {}; std::atomic<int> spW { 0 }; std::array<float, FN / 2> spSm {}; std::array<double, FN> fre {}, fim {};
    juce::String espectro()
    {
        const int w = spW.load (std::memory_order_acquire); constexpr double PI2 = 6.283185307179586;
        for (int i = 0; i < FN; ++i) { const double a = .16, wnd = .5 * (1 - a) - .5 * std::cos (PI2 * i / FN) + .5 * a * std::cos (2 * PI2 * i / FN); fre[(size_t) i] = spBuf[(size_t) ((w - FN + i) & (SPN - 1))] * wnd; fim[(size_t) i] = 0; } // janela de Blackman
        for (int i = 1, j = 0; i < FN; ++i) { int b = FN >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { std::swap (fre[(size_t) i], fre[(size_t) j]); std::swap (fim[(size_t) i], fim[(size_t) j]); } }
        for (int len = 2; len <= FN; len <<= 1) { const double ang = -PI2 / len; for (int i = 0; i < FN; i += len) for (int k = 0; k < len / 2; ++k) { const double c = std::cos (ang * k), sn = std::sin (ang * k); const size_t u = (size_t) (i + k), v = (size_t) (i + k + len / 2);
            const double xr = fre[v] * c - fim[v] * sn, xi = fre[v] * sn + fim[v] * c; fre[v] = fre[u] - xr; fim[v] = fim[u] - xi; fre[u] += xr; fim[u] += xi; } }
        uint8_t out[FN / 2];
        for (int k = 0; k < FN / 2; ++k) { const auto u = (size_t) k; const float m = (float) (std::sqrt (fre[u] * fre[u] + fim[u] * fim[u]) / FN); spSm[u] = .75f * spSm[u] + .25f * (std::isfinite (m) ? m : 0.f);
            const float db = 20 * std::log10 (std::max (spSm[u], 1e-12f)); out[k] = (uint8_t) juce::jlimit (0.f, 255.f, std::floor (255 * (db + 100) / 70)); }
        return juce::Base64::toBase64 (out, sizeof (out));
    }
    juce::var report()
    {
        auto* o = obj ("motor.relatorio"); o->setProperty ("placa", dm.getCurrentAudioDevice() ? dm.getCurrentAudioDevice()->getName() : juce::String()); o->setProperty ("sr", sr); o->setProperty ("bloco", block); o->setProperty ("latencia_placa_ms", latMs); o->setProperty ("blocos", (juce::int64) calls); o->setProperty ("atrasados", (juce::int64) late);
        o->setProperty ("pior_ms", worst.load()); o->setProperty ("media_pct", 100. * total.load() / std::max (1., (double) calls * block * 1000. / sr)); o->setProperty ("perdidos", (int) eng.dropped.load()); o->setProperty ("xruns", dm.getXRunCount()); o->setProperty ("loops_guardados", (int) owned.size()); o->setProperty ("linhas_livres", (int) std::count_if (keyOf.begin() + gs::NLANES, keyOf.end(), [] (const juce::String& k) { return k.isNotEmpty(); })); o->setProperty ("som", sound.load());
        task_vm_info_data_t i; mach_msg_type_number_t n = TASK_VM_INFO_COUNT; if (task_info (mach_task_self(), TASK_VM_INFO, (task_info_t) &i, &n) == KERN_SUCCESS) o->setProperty ("memoria_MB", (double) i.phys_footprint / 1048576.);
        juce::Array<juce::var> a; a.add (juce::var (o)); return juce::var (a);
    }

    Emit emit; juce::File dir; gs::Engine eng; juce::AudioDeviceManager dm; bool on = false; std::vector<float> l, r; double sr = 48000, latMs = 0; float swingG = .10f; bool swingOn = true; int scene = -1, lastScene = -1, lastStep = -1, block = 0, sceneTicks = 0; bool lastPlay = false, sceneWait = false, wantPlay = false; std::array<int, gs::MAXL> la {}, lq {};
    bool fundo = false;
    std::atomic<bool> armed { false }, sound { ! GS_AUTOTESTE }; std::atomic<double> found { 0 }, total { 0 }, worst { 0 }; std::atomic<long> calls { 0 }, late { 0 }; double tJs = 0, tRecv = 0; // som: no app de verdade, sempre; no de teste, só com a chave
};
}
