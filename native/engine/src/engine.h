// Motor do G-STUDIO em C++ (parte B, prova): relógio, linhas, mesa, Pump e saída. C++ puro, sem JUCE e sem placa de som:
// quem chama process() decide o destino (um arquivo WAV agora; a placa de som e as telas, depois).
// Regra: process() nunca reserva memória, nunca espera e nunca lê arquivo. Comandos chegam por push() (fila sem trava).
#pragma once
#include "synths.h"
#include "fx.h"
#include "json.h"
#include <atomic>
#include <memory>
namespace gs {
struct Note { float pos, dur, vel, freq; int idx = 0, count = 1, slide = 0; }; // início e duração em 1/16: já serve para uma linha do tempo
struct Pattern { int len = 0, syn = -1; std::vector<Note> n; std::string name; bool loop = false; }; // loop: o loop gravado de uma linha T_LOOP (toca o som inteiro)
struct Cmd { enum T { Play, Stop, Clip, SetClip, StopAll, Volume, Mute, Solo, Master, Pump, Bpm, Launch, Swing, HitNow, Tap, Queue, Pause, Scene, Pat, Met, Fx, Rx, Shot, ShotVol, Click, Aud, AudStop, Lane, Snd, Smp, SmpStop } t; int a = 0, b = 0; float f = 0, g = 0; const struct Pattern* p = nullptr; int64_t at = 0; const struct Audio* q = nullptr; const struct Snd* s = nullptr; };
// o jeito de soar de um gênero para uma linha que o Criar novo trouxe dele: a bateria (com os pratos) e o volume de cada tipo
struct Snd { const KitSnd* kit = nullptr; std::array<float, NLANES> g {}; int tom = -1; };
struct Pattern;
struct Options { bool human = true, bus = true; float master = .8f; };

class Engine {
public:
  static constexpr int MAXB = 2048, QN = 256;
  struct LaneState { int active = -1, queued = -2; bool mute = false, solo = false; float vol = .5f; Smooth g; float peak = 0; };
  Kit k; Drums drums; Synths syn; Samples smp; Effects fx; Remix rx; Options opt; float sr = 48000; std::array<LaneState, MAXL> lane; std::array<std::vector<Pattern>, NLANES> pat; float swing = 0; std::atomic<uint32_t> dropped { 0 };
  std::array<float, NLANES> mixDb {}, strim {}; // acerto de volume do gênero, em dB
  int kitId = 4; // bateria do gênero (kits.h; o House usa a E)
  Json st; std::array<std::array<const Pattern*, 4>, MAXL> user {}, xbase {}; std::array<const Pattern*, MAXL> preview {}; bool met = false; // xbase: os loops 1 a 4 das linhas criadas pelas telas
  // linhas criadas pelas telas (Livre, Criar novo): a partir da NLANES, cada uma de um tipo (-1 = livre). As 14 primeiras são as do gênero.
  std::array<int, MAXL> ty = [] { std::array<int, MAXL> t {}; for (int i = 0; i < MAXL; ++i) t[size_t(i)] = i < NLANES ? i : -1; return t; }();
  int typeOf(int slot) const { return slot >= 0 && slot < MAXL ? ty[size_t(slot)] : -1; }
  std::array<const Snd*, MAXL> snd {}; // Criar novo: linha trazida de outro gênero (nullptr = soa como o gênero carregado)
  // MIDI da gravação (1.7.11.2): com logOn, cada nota marcada na grade (antes da variação de execução) entra nesta fila sem
  // trava; quem grava lê fora do áudio (readNote). Bateria já no padrão MIDI (como src/shared/midi.js); efeitos e sons ficam de fora
  struct NoteLog { int64_t at = 0; int slot = 0; float dur = 0, note = 0, vel = 1; };
  static constexpr uint32_t LOGN = 8192; std::array<NoteLog, LOGN> nlog {}; std::atomic<uint32_t> nlW { 0 }, nlR { 0 }; std::atomic<bool> logOn { false };
  void logNote(double at, int s, double dur, float note, float vel) { if (!logOn.load(std::memory_order_relaxed)) return; const uint32_t w = nlW.load(std::memory_order_relaxed), n = (w + 1) % LOGN; if (n == nlR.load(std::memory_order_acquire)) return; nlog[w] = { int64_t(std::llround(at)), s, float(dur), note, vel }; nlW.store(n, std::memory_order_release); }
  bool readNote(NoteLog& o) { const uint32_t r = nlR.load(std::memory_order_relaxed); if (r == nlW.load(std::memory_order_acquire)) return false; o = nlog[r]; nlR.store((r + 1) % LOGN, std::memory_order_release); return true; }
  static float drumNote(int i, float f) { static const float DN[NDRUM] = { 36, 39, 38, 42, 46, 0, 37 }; return i == TOM ? (f >= 180 ? 50.f : f >= 130 ? 47.f : 43.f) : DN[i]; }
  // linhas de som (T_SMP) e de loop gravado (T_LOOP) do Criar novo: o som de cada uma (dono fora do áudio) e até 2 vozes tocando.
  // O loop toca no andamento de agora (mais rápido ou mais lento, e o tom acompanha, como no motor antigo); mrem: quanto falta do loop, em amostras do som
  struct SVoice { const Audio* a = nullptr; double p = 0, stop = 0; float g = 0, dec = 1; int64_t left = -1; bool loop = false; };
  struct SLane { const Audio* a = nullptr; float lbpm = 120; int bars = 1; double mrem = 0; std::array<SVoice, 2> v; };
  std::array<SLane, MAXL> smpl;
  // conjunto (Keys, Pad, Arp) e eco (Keys, Arp, Lead) de uma linha nova: reservados fora do áudio, ANTES do Cmd::Lane, e nunca apagados com o motor rodando
  struct XFx { Chorus cho; Echo ech; }; std::array<std::unique_ptr<XFx>, MAXL> xfx;
  static bool usaEco(int t) { return t == CHORD || t == ARP || t == LEAD; }
  void reserveLane(int slot, int t) {
    if (slot < NLANES || slot >= MAXL || (t != PAD && !usaEco(t))) return; auto& x = xfx[size_t(slot)];
    if (!x) { auto n = std::make_unique<XFx>(); n->cho.init(); x = std::move(n); }
    if (usaEco(t) && x->ech.l.empty()) { x->ech.init(sr); x->ech.len = float(60 / bpm * .75 * sr); } // o áudio só mexe no eco de uma linha que já é de Keys, Arp ou Lead
  }
  bool playing = false; int step = 0, bar = 0; double bpm = 124, next = 0; int64_t now = 0; int launch = 0; // 0 compasso, 1 dois compassos, 2 tempo

  void load(const Json& j) {
    st = j["style"]; kitId = std::max(0, std::min(NKITS - 1, int(j["kit"].num(4)))); drums.tomSmp = st["snd"]["tom"]["smp"].num() != 0; bpm = st["bpm"].num(124); swing = float(st["swing"].num()); pump = float(st["snd"]["sc"].num(.5));
    for (int l = 0; l < NLANES; ++l) { auto u = size_t(l); mixDb[u] = float(j["mix"][laneName(l)].num(0)); lane[u].vol = float(j["lanes"][laneName(l)]["vol"].num(.5)); pat[u].clear(); for (const auto& p : st["p"][laneName(l)].a) pat[u].push_back(parse(p, l)); }
  }
  // um loop no formato das telas (os do gênero e os do usuário, M1 a M4): fora da hora de tocar
  Pattern parse(const Json& p, int l) const { return parseWith(p, l, st); }
  // o mesmo, com o estilo de outro gênero (S: o "style" do JSON dele), para as linhas que o Criar novo traz de outros gêneros
  Pattern parseWith(const Json& p, int l, const Json& S) const {
    static const std::map<std::string, int> SD { { "ride909", RIDE }, { "shaker", SHAKER }, { "rattle", TAMB }, { "rim909", RIM } };
    static const std::map<std::string, int> SY[7] = { { { "organ", S_ORGB }, { "saw", S_SAWB }, { "pluck", S_PLKB }, { "moog", S_MOOG }, { "donk", S_DONK }, { "acid", S_ACID }, { "acidt", S_ACIDT }, { "rolo", S_ROLO }, { "808", S_808 } }, {}, { { "m1", S_M1 }, { "piano", S_PIANO }, { "dub", S_DUB }, { "keys", S_KEYS }, { "super", S_SUPER }, { "orgl", S_ORGL } }, { { "strings", S_STR }, { "warm", S_WARM }, { "choir", S_CHOIR }, { "swell", S_SWELL }, { "juno", S_JUNO } }, { { "pluck", S_PLUCK }, { "bell", S_BELL }, { "acid", S_ACID }, { "acidt", S_ACIDT }, { "balafon", S_BALAFON }, { "marimba", S_MARIMBA }, { "tuim", S_TUIM } }, { { "vchop", S_VCHOP }, { "pluck", S_LPLUCK }, { "fm", S_FM }, { "go", S_GO }, { "soul", S_SOUL }, { "orgl", S_ORGL }, { "acid", S_ACID }, { "super", S_SUPER }, { "balafon", S_BALAFON }, { "marimba", S_MARIMBA }, { "coro", S_CHOIR }, { "tuim", S_TUIM }, { "cumbia", S_CUMBIA } }, {} };
    static const int DEF[7] = { S_ORGB, S_SUB, S_M1, S_STR, S_PLUCK, S_VCHOP, S_RISER };
    Pattern q; q.len = std::max(1, std::min(64, int(p["len"].num(16)))); q.name = p["name"].s;
    if (l == T_LOOP) { q.loop = p["data"].t == Json::Str && p["data"].s == "loop"; return q; }
    if (l < NDRUM || l == T_SMP) {
      if (p["syn"].t == Json::Str) { auto s = SD.find(p["syn"].s); q.syn = s == SD.end() ? RIM : s->second; } else if (l == PERC) q.syn = defaultSynWith(PERC, S);
      for (const auto& d : p["data"].a) {
        Note n { float(d.t == Json::Num ? d.n : d[0].num()), 1, 1, 0 };
        if (l == TOM) { n.freq = tomFreqWith(float(d[1].num(150)), S); n.vel = float(d[2].num(1)); } else if (d.t == Json::Arr) { n.vel = float(d[1].num(1)); n.freq = float(d[2].num(-1)) + 1; } // Perc: 3º número = instrumento
        if (n.pos >= 0 && n.pos < float(q.len)) q.n.push_back(n);
      }
      return q;
    }
    if (l >= NLANES) return q;
    std::string sn = p["syn"].t == Json::Str ? p["syn"].s : S["snd"][laneName(l)]["type"].s; auto& mp = SY[l - NDRUM]; auto it = mp.find(sn); q.syn = it == mp.end() ? DEF[l - NDRUM] : it->second;
    for (const auto& d : p["data"].a) {
      if (d[0].num(-1) < 0 || d[0].num() >= q.len) continue;
      if (l == FX) { q.n.push_back({ float(d[0].num()), float(q.len) - float(d[0].num()), float(d[2].num(1)), float(d[1].num()) }); continue; }
      if (d[1].t == Json::Arr) { int c = int(d[1].a.size()); for (int i = 0; i < c; ++i) q.n.push_back({ float(d[0].num()), float(d[2].num(1)), 1, float(d[1][size_t(i)].num()), i, c }); }
      else q.n.push_back({ float(d[0].num()), float(d[2].num(1)), float(d[3].num(1)), float(d[1].num()), 0, 1, int(d[4].num()) });
    }
    return q;
  }
  float tomFreq(float f) const { return tomFreqWith(f, st); }
  float tomFreqWith(float f, const Json& S) const { const auto& m = S["snd"]["tom"]["map"][std::to_string(int(f))]; return float(m.num(f)); }
  int defaultSyn(int l) const { return defaultSynWith(l, st); }
  int defaultSynWith(int l, const Json& S) const { if (l == PERC) { static const std::map<std::string, int> SD { { "ride909", RIDE }, { "shaker", SHAKER }, { "rattle", TAMB }, { "rim909", RIM } }; auto s = SD.find(S["snd"]["perc"]["type"].s); return s == SD.end() ? RIDE : s->second; } return l < NDRUM || l >= NLANES ? 0 : parseWith(Json::parse("{\"data\":[]}"), l, S).syn; }
  // o timbre de uma linha para a audição: o do loop tocando, senão o do 1º loop
  int synOf(int l) const { const Pattern* p = cur(l, lane[size_t(l)].active); if (!p) p = cur(l, 0); return p ? p->syn : defaultSyn(std::max(0, typeOf(l))); }
  // loops trocados com a música tocando: chegam prontos (Cmd::Pat) e os velhos voltam por aqui para serem apagados fora do áudio
  const Pattern* takeOld() { uint32_t r = gr.load(std::memory_order_relaxed); if (r == gw.load(std::memory_order_acquire)) return nullptr; const Pattern* p = gq[r]; gr.store((r + 1) % GN, std::memory_order_release); return p; }
  void prepare(const Kit& kk, float s, uint32_t seed = 20261130) {
    k = kk; sr = s; rng = { seed | 1 }; drums.init(k, sr, &smp, seed * 3 + 7); syn.init(sr, &smp, seed * 5 + 11); for (auto& c : cho) c.init(); for (auto& e : ech) { e.init(sr); e.len = float(60 / bpm * .75 * sr); } for (auto& x : xfx) if (x) { x->cho.init(); if (!x->ech.l.empty()) { x->ech.init(sr); x->ech.len = float(60 / bpm * .75 * sr); } } hall.init(sr, 1.9f, 2.1f, 4200, .022f); sglue.init(sr, -20, 1.6f, .03f, .18f, 0); now = 0; qn = 0; playing = false; meter = {}; fx.setup(sr); rx.setup(sr);
    for (auto& l : lane) { l.g.time(.006f, sr); l.g.snap(l.vol); l.active = -1; l.queued = -2; } for (auto& L : smpl) { L.v = {}; L.mrem = 0; }
    for (size_t i = 0; i < NDRUM; ++i) trim[i] = (i == PERC ? 1 : db(k.trim[i])) * db(mixDb[i]); for (size_t i = NDRUM; i < NLANES; ++i) strim[i] = db(mixDb[i]);
    room.init(sr, k.mix.rt, k.mix.size, k.mix.damp, k.mix.pre); glue.init(sr, k.mix.thr, k.mix.ratio, k.mix.atk, k.mix.rel, k.mix.make); lim.init(sr, .965f); lim.minGain = 1; satL = satR = Sat(); mv.time(.02f, sr); mv.snap(opt.master); dk = dt = 1; duckUntil = 0; dcL = dcR = {}; dcL.set(22, .7f, sr); dcR.set(22, .7f, sr);
  }
  bool push(Cmd c) { uint32_t w = cw.load(std::memory_order_relaxed), n = (w + 1) % CN; if (n == cr.load(std::memory_order_acquire)) { dropped++; return false; } cq[w] = c; cw.store(n, std::memory_order_release); return true; }
  uint32_t cmdRoom() const { return (cr.load(std::memory_order_acquire) + CN - cw.load(std::memory_order_relaxed) - 1) % CN; } // lugares livres na fila de comandos (as telas esperam quando enche)
  bool audible(int l) const { const auto& x = lane[size_t(l)]; bool any = false; for (auto& y : lane) any |= y.solo; return !x.mute && (!any || x.solo); }
  struct { float l = 0, r = 0; } meter;
  void process(float* L, float* R, int n) { stemOn.fill(0); stS = n <= MAXB ? stemBuf.load(std::memory_order_acquire) : nullptr; if (stS && !stWas) { for (auto& f : stDc) { f.like(dcL); f.reset(); } stRing.fill(0); stPre.fill(0); } stWas = stS != nullptr; if (stS) stN = n; stBase = 0; while (n > 0) { int m = std::min(n, 256); block(L, R, m); L += m; R += m; n -= m; stBase += m; } }
  // faixas separadas (1.7.11.2, X2): com stemBuf ligado (memória de quem grava: NST x 2 x MAXB), cada linha sai também sozinha,
  // já com os ganhos da mesa (Pump, ônibus da bateria e dos sintetizadores, volume da saída e limitador). A faixa ST_FX leva a
  // sala, o hall, o reverb, o delay e o echo; a ST_OS, os One Shots. Efeitos na música toda, Remix FX, audição e metrônomo ficam
  // só na mistura. stemOn diz quais faixas receberam algo no último process(); as outras ficaram em silêncio.
  static constexpr int NST = MAXL + 2, ST_FX = MAXL, ST_OS = MAXL + 1;
  std::atomic<float*> stemBuf { nullptr }; std::array<uint8_t, NST> stemOn {};
  float* stS = nullptr; int stN = 0, stBase = 0, stOff = 0;
  float* stem(int q, int c) { float* b = stS + (size_t(q) * 2 + size_t(c)) * MAXB; if (!stemOn[size_t(q)]) { stemOn[size_t(q)] = 1; float* o = stS + size_t(q) * 2 * MAXB; std::fill(o, o + stN, 0.f); std::fill(o + MAXB, o + MAXB + stN, 0.f); } return b + stOff; }
  float satX = 0, satY = 0, pxL = 0, pxR = 0, pRL = 0, pRR = 0; std::array<float, size_t(MAXL) * 2> stPre {}; bool stWas = false; std::array<Svf, size_t(NST) * 2> stDc {}; std::array<float, size_t(NST) * 2 * Limiter::W> stRing {}; // e o mesmo atraso do limitador (2 ms): as faixas saem alinhadas com a mistura, amostra por amostra // o mesmo corte de graves da saída (22 Hz), um por faixa e lado: sem ele a fase do bumbo e do baixo não bate com a mistura
  struct StemP { float* l; float* r; int bus, q; }; std::array<StemP, MAXL> stList {}; int nst = 0;
  // retrato para as telas: escrito pelo áudio no fim de cada bloco e lido por quem desenha, sem trava
  struct Snap { std::atomic<bool> playing { false }; std::atomic<int> step { 0 }, bar { 0 }; std::array<std::atomic<int>, MAXL> active {}, queued {}; std::array<std::atomic<float>, MAXL> peak {}; std::atomic<float> l { 0 }, r { 0 }; std::atomic<double> pos { 0 }, sd { 0 }; std::atomic<int64_t> now { 0 }, next { 0 }, shotAt { 0 }; std::atomic<int> audEnded { 0 }; } snap; // pos: amostras desde o 1º tempo depois da contagem
  float limiterGain() const { return lim.minGain; }

private:
  struct Clk { int64_t at = -1; bool hi = false; }; std::array<Clk, 4> clicks {}; float osVol = .8f; const Audio* aud = nullptr; bool audLoop = false; double audP = 0; int64_t audEnd = 0; float audG = 0;
  static constexpr uint32_t GN = 512; std::array<const Pattern*, GN> gq {}; std::atomic<uint32_t> gr { 0 }, gw { 0 }; int64_t bar0 = 0, clickAt = -1; bool clickHi = false;
  static constexpr uint32_t CN = 512; std::array<Cmd, CN> cq {}; std::atomic<uint32_t> cr { 0 }, cw { 0 };
  struct Ev { int64_t at; Hit h; Tone t; bool tone = false; }; std::array<Ev, QN> q {}; int qn = 0; Rng rng; Room room, hall; Glue glue, sglue; std::array<Chorus, 3> cho; std::array<Echo, 3> ech; Limiter lim; Sat satL, satR; Svf dcL, dcR; Smooth mv; std::array<float, NDRUM> trim {};
  float pump = .5f, dk = 1, dt = 1, dkk = 0; int64_t duckUntil = 0; float relK = 0; alignas(16) float bl[256], br[256];
  static constexpr float AHEAD = .012f; // o que está a menos disto já tem hora marcada: a variação de tempo pode adiantar a nota

  void play(bool count = false) { playing = true; step = 0; bar = count ? -1 : 0; next = double(now) + .001 * sr; bar0 = int64_t(next) + (count ? int64_t(240 / bpm * sr) : 0); } // começa já: quem toca no pad não espera
  void commands() {
    uint32_t r = cr.load(std::memory_order_relaxed);
    while (r != cw.load(std::memory_order_acquire)) {
      Cmd c = cq[r]; r = (r + 1) % CN; auto u = size_t(clampf(float(c.a), 0, MAXL - 1));
      switch (c.t) {
        case Cmd::Play: play(c.b != 0); if (c.at > now) { next = double(c.at); bar0 = c.at + (c.b ? int64_t(240 / bpm * sr) : 0); } break;
        case Cmd::Shot: shot(c.a, c.b != 0); break;
        case Cmd::ShotVol: osVol = c.f; break;
        case Cmd::Click: for (auto& k : clicks) if (k.at < 0) { k.at = c.at; k.hi = c.b != 0; break; } break;
        case Cmd::Aud: aud = c.q; audLoop = c.b != 0; audP = 0; audEnd = now + int64_t(c.f * sr); audG = 1; break;
        case Cmd::AudStop: if (aud) audG = -1; break; // some em 20 ms
        case Cmd::Met: met = c.b != 0; break;
        case Cmd::Fx: fx.set(c.a, c.b, c.f, c.g); break; // efeitos da barra: um campo por vez (fx.h)
        case Cmd::Rx: switch (c.b) { case 0: rx.filter(c.a, c.f, c.g); break; case 1: rx.gate(c.a, c.f); break; case 2: rx.pitch(c.a, c.f); break; case 3: case 7: rx.echo(c.a, c.f, c.g, c.b == 7); break; case 4: rx.tapeSet(int(c.f), c.a); break; case 5: rx.reset(); break; case 6: rx.open = c.a; break; } break;
        case Cmd::Pat: { const Pattern*& slot = c.b >= 8 ? preview[u] : u >= size_t(NLANES) && c.b >= 0 && c.b < 4 ? xbase[u][size_t(c.b)] : user[u][size_t(std::max(0, std::min(3, c.b - 4)))]; if (slot) give(slot); slot = c.p; break; }
        case Cmd::Lane: setLane(int(u), c.b); break; // linha criada (b = tipo) ou tirada (b = -1) pelas telas
        case Cmd::Snd: snd[u] = c.s; drums.ks[u] = c.s ? c.s->kit : nullptr; drums.tomOf[u] = c.s ? c.s->tom : -1; break; // linha trazida de outro gênero
        case Cmd::Smp: if (smpl[u].a != c.q) smpFade(int(u), .005f, .03f); smpl[u].a = c.q; smpl[u].lbpm = c.f > 0 ? c.f : 120; smpl[u].bars = std::max(1, c.b); break; // o som de uma linha de som ou de loop (som trocado: o velho some em 30 ms, antes de ser apagado)
        case Cmd::SmpStop: smpFade(int(u), .01f, .08f); break; // parar a fonte
        case Cmd::Tap: { auto& l = lane[u]; if (!playing) { l.active = c.b; l.queued = -2; play(); } else { int tg = l.queued != -2 ? l.queued : l.active, nt = tg == c.b ? -1 : c.b; l.queued = nt == l.active ? -2 : nt; } break; }
        case Cmd::Queue: if (!playing) { lane[u].active = c.b; lane[u].queued = -2; } else lane[u].queued = c.b == lane[u].active ? -2 : c.b; break; // cena: uma linha por vez
        case Cmd::Scene: if (!playing) play(); break;
        case Cmd::Pause: playing = false; qn = 0; syn.stopAll(); for (int z = NLANES; z < MAXL; ++z) smpFade(z, .01f, .08f); for (auto& l : lane) { if (l.queued != -2) { l.active = l.queued; l.queued = -2; } } break;
        case Cmd::Stop: playing = false; qn = 0; syn.stopAll(); for (int z = NLANES; z < MAXL; ++z) smpFade(z, .01f, .08f); for (auto& l : lane) { l.active = -1; l.queued = -2; } break;
        case Cmd::SetClip: lane[u].active = c.b; lane[u].queued = -2; break;
        case Cmd::Clip: { auto& l = lane[u]; int tg = l.queued != -2 ? l.queued : l.active, nt = tg == c.b ? -1 : c.b; l.queued = nt == l.active ? -2 : nt; break; }
        case Cmd::StopAll: for (auto& l : lane) l.queued = l.active == -1 ? -2 : -1; break;
        case Cmd::Volume: lane[u].vol = clampf(c.f, 0, 1.5f); break;
        case Cmd::Mute: lane[u].mute = c.b; break;
        case Cmd::Solo: lane[u].solo = c.b; break;
        case Cmd::Master: opt.master = c.f; mv.t = c.f; break;
        case Cmd::Pump: pump = c.f; break;
        case Cmd::Bpm: bpm = clampf(c.f, 40, 260); break;
        case Cmd::Launch: launch = c.b; break;
        case Cmd::Swing: swing = c.f; break;
        case Cmd::HitNow: if (typeOf(int(u)) < 0) break; if (typeOf(int(u)) >= NLANES) { if (typeOf(int(u)) == T_SMP) { Hit h; h.lane = T_SMP; h.slot = int(u); h.vel = c.f > 0 ? c.f : 1; add(now, h); } break; } if (typeOf(int(u)) >= NDRUM) { Tone t; t.lane = typeOf(int(u)); t.slot = int(u); t.syn = c.b; t.note = c.f; t.dur = c.g > 0 ? c.g : 1; addTone(now, t); } else { Hit h; h.lane = typeOf(int(u)); h.slot = int(u); h.vel = c.f > 0 ? c.f : 1; h.syn = c.b; h.freq = c.g > 0 ? c.g : 130.8f; add(now, h); } break;
      }
    }
    cr.store(r, std::memory_order_release);
    for (int i = 0; i < MAXL; ++i) lane[size_t(i)].g.t = audible(i) ? lane[size_t(i)].vol : 0;
  }
  // cria (tipo >= 0) ou tira (-1) uma linha das telas: o som dela para na hora e os loops voltam para serem apagados fora do áudio
  void setLane(int s, int t) {
    if (s < NLANES || s >= MAXL || t > T_LOOP) return; auto u = size_t(s);
    snd[u] = nullptr; drums.ks[u] = nullptr; drums.tomOf[u] = -1; smpl[u] = SLane();
    for (auto*& p : xbase[u]) if (p) { give(p); p = nullptr; } for (auto*& p : user[u]) if (p) { give(p); p = nullptr; } if (preview[u]) { give(preview[u]); preview[u] = nullptr; }
    { int w = 0; for (int i = 0; i < qn; ++i) { const auto& ev = q[size_t(i)]; if ((ev.tone ? ev.t.slot : ev.h.slot) != s) q[size_t(w++)] = ev; } qn = w; } // notas já marcadas desta linha não tocam mais
    drums.silence(s); syn.silence(s); auto& l = lane[u]; l.active = -1; l.queued = -2; l.mute = l.solo = false; l.vol = .5f; l.g.snap(0); l.peak = 0; ty[u] = t < 0 ? -1 : t;
    if (t >= NDRUM && xfx[u]) { auto& x = *xfx[u]; x.cho.init(); std::fill(x.ech.l.begin(), x.ech.l.end(), 0.f); std::fill(x.ech.r.begin(), x.ech.r.end(), 0.f); x.ech.p = 0; x.ech.len = float(60 / bpm * .75 * sr); }
  }
  void add(int64_t at, const Hit& h) { if (qn >= QN) { dropped++; return; } int i = qn++; while (i > 0 && q[size_t(i - 1)].at > at) { q[size_t(i)] = q[size_t(i - 1)]; --i; } q[size_t(i)] = { at, h, {}, false }; }
  void addTone(int64_t at, const Tone& t) { if (qn >= QN) { dropped++; return; } int i = qn++; while (i > 0 && q[size_t(i - 1)].at > at) { q[size_t(i)] = q[size_t(i - 1)]; --i; } q[size_t(i)].at = at; q[size_t(i)].t = t; q[size_t(i)].tone = true; }
  const Pattern* cur(int l, int i) const { if (i >= 4 && i < 8) return user[size_t(l)][size_t(i - 4)]; if (l >= NLANES) return i >= 0 && i < 4 ? xbase[size_t(l)][size_t(i)] : nullptr; const auto& v = pat[size_t(l)]; return i >= 0 && i < int(v.size()) ? &v[size_t(i)] : nullptr; }
  const Pattern* playingPat(int l) const { return preview[size_t(l)] ? preview[size_t(l)] : cur(l, lane[size_t(l)].active); } // no editor, o loop em edição toca no lugar do ativo
  void give(const Pattern* p) { uint32_t w = gw.load(std::memory_order_relaxed), n = (w + 1) % GN; if (n == gr.load(std::memory_order_acquire)) { dropped++; return; } gq[w] = p; gw.store(n, std::memory_order_release); }
  static int bars(const Pattern* p) { return p ? std::max(1, (p->len + 8) / 16) : 1; }
  void queues() {
    if (bar < 0) return;
    bool hit = launch == 2 ? step % 4 == 0 : launch == 1 ? step == 0 && bar % 2 == 0 : step == 0; if (!hit) return;
    for (int i = 0; i < MAXL; ++i) { auto& l = lane[size_t(i)]; if (l.queued == -2) continue; int nb = std::max(bars(cur(i, l.active)), bars(cur(i, l.queued))); if (launch != 2 && nb > 1 && bar % nb) continue; l.active = l.queued; l.queued = -2; }
  }
  // marca as notas de um 1/16
  void sequence() {
    queues(); if ((met || bar < 0) && step % 4 == 0) { clickAt = int64_t(next); clickHi = step == 0; } double sd = 60 / bpm / 4 * sr, base = next + (step % 2 ? swing * sd : 0);
    for (int s = 0; s < MAXL; ++s) { // as linhas de bateria: as do gênero e depois as criadas pelas telas (i = tipo)
      const int i = typeOf(s); if (i < 0 || i >= NDRUM) continue;
      const Pattern* p = bar < 0 ? nullptr : playingPat(s); if (!p) continue; int pos = (bar * 16 + step) % p->len;
      for (const auto& nt : p->n) if (int(nt.pos) == pos) {
        Hit h; h.lane = i; h.slot = s; h.vel = nt.vel; h.freq = nt.freq; h.syn = i == PERC && nt.freq > 0 ? int(nt.freq) - 1 : p->syn; h.pos = step; double at = base + (nt.pos - float(pos)) * sd; const Kit& hk = snd[size_t(s)] ? snd[size_t(s)]->kit->k : k;
        logNote(at, s, sd, drumNote(i, nt.freq), nt.vel);
        if (opt.human) {
          // execução: cada linha tem o seu jeito. O bumbo quase não sai do lugar; palmas e caixa chegam um pouco depois;
          // pratos e percussão andam mais. E o acento de cada lugar do compasso dá o balanço.
          static const float T[NDRUM] = { .12f, .5f, .6f, 1, .7f, .8f, 1 }, LT[NDRUM] = { 0, 1, .6f, 0, .2f, .5f, .3f }, AC[4] = { .97f, .86f, 1.04f, .90f };
          at += (clampf(rng.gauss(), -2, 2) * T[i] * hk.human.ms * .5f + LT[i] * hk.human.late) * .001f * sr;
          h.vel *= 1 + rng.gauss() * hk.human.vel * (i == KICK ? .2f : .8f); if (i == HAT || i == PERC) h.vel *= 1 + (AC[step % 4] - 1) * hk.human.accent;
          h.vel = clampf(h.vel, .12f, 1.35f);
        }
        add(std::max(now, int64_t(std::llround(at))), h);
      }
    }
    for (int s = NLANES; s < MAXL; ++s) { // linhas de som e de loop gravado (Criar novo): tocam certinho, sem variação de execução, como no motor antigo
      const int i = ty[size_t(s)]; if (i != T_SMP && i != T_LOOP) continue; Hit h; h.slot = s; h.lane = i;
      if (i == T_LOOP && step == 0 && lane[size_t(s)].active < 0 && smpOn(s)) { h.syn = 0; add(std::max(now, int64_t(std::llround(base))), h); } // desligado: o loop para no começo do compasso
      const Pattern* p = bar < 0 ? nullptr : playingPat(s); if (!p) continue; int pos = (bar * 16 + step) % p->len;
      if (i == T_LOOP) { if (p->loop && pos == 0) { h.syn = 1; add(std::max(now, int64_t(std::llround(base))), h); } continue; }
      for (const auto& nt : p->n) if (int(nt.pos) == pos) { h.vel = nt.vel; add(std::max(now, int64_t(std::llround(base + (nt.pos - float(pos)) * sd))), h); }
    }
    notes(sd, base);
    next += sd; if (++step == 16) { step = 0; ++bar; }
  }
  // notas dos sintetizadores: cada linha com o seu jeito de tocar. Acordes não caem juntos: a mão abre o acorde em poucos ms.
  // One Shots: os 8 sons de efeito, na hora ou no próximo 1/16 (quantize com a música tocando)
  void shot(int i, bool q) {
    int64_t at = q && playing ? int64_t(next) : now; snap.shotAt = at; const float beat = float(60 / bpm);
    static const float GAIN[8] = { -8.6f, -8.7f, -9.7f, -1.1f, -19.6f, 6.6f, 3.7f, 5.3f }; /* calibrado contra os One Shots de hoje */ const float gn = db(GAIN[std::min(7, std::max(0, i))]);
    auto tone = [&](int syn, float dur, int code, float off) { Tone t; t.lane = NLANES; t.slot = MAXL; t.syn = syn; t.dur = dur; t.code = code; t.note = 60; t.gain = gn; addTone(at + int64_t(off * sr), t); };
    switch (i) {
      case 0: tone(S_HORN, .11f, 0, 0); tone(S_HORN, .09f, 0, .15f); tone(S_HORN, .55f, 1, .28f); break;
      case 1: tone(S_SIREN, 1.8f, 0, 0); break;
      case 2: tone(S_LASER, .24f, 0, 0); tone(S_LASER, .24f, 1, .13f); break;
      case 3: tone(S_IMPACT, 2, 0, 0); break;
      case 4: tone(S_REWIND, .95f, 0, 0); break;
      case 5: tone(S_SAMPLE, 2, 0, 0); break;
      case 6: tone(S_RISER, beat * 4, 0, 0); break;
      default: tone(S_SAMPLE, 3, 1, 0); break;
    }
  }
  void notes(double sd, double base) {
    syn.phrase = float((((bar % 4) + 4) % 4) * 16 + step) / 64.f;
    static const float T[7] = { .6f, .3f, 1.6f, 5, 1.2f, 2.2f, 0 }, LT[7] = { .4f, 0, .8f, 0, .3f, 1.5f, 0 }, V[7] = { .07f, .02f, .06f, .05f, .12f, .09f, .03f };
    static const float AC[4] = { 1, .88f, .97f, .90f };
    for (int s = NDRUM; s < MAXL; ++s) { // os sintetizadores: os do gênero e depois as linhas criadas pelas telas (l = tipo)
      const int l = typeOf(s); if (l < NDRUM || l >= NLANES) continue;
      const Pattern* p = bar < 0 ? nullptr : playingPat(s); if (!p) continue; int pos = (bar * 16 + step) % p->len, k = l - NDRUM; float cv = 1, ct = 0;
      for (const auto& nt : p->n) if (int(nt.pos) == pos) {
        Tone h; h.lane = l; h.slot = s; h.syn = p->syn; h.idx = nt.idx; h.count = nt.count; h.note = nt.freq; h.vel = nt.vel; h.slide = nt.slide; h.step = bar * 16 + step; h.dur = float(nt.dur * sd / sr); double at = base + (nt.pos - float(pos)) * sd;
        if (l != FX) logNote(at, s, nt.dur * sd, nt.freq, nt.vel);
        if (l == FX) { int c = int(nt.freq); h.syn = c == 1 ? S_RISER : c == 2 ? S_DOWN : c == 3 ? S_IMPACT : S_REV; h.note = 60; h.dur = std::max(.3f, h.dur); at += double(syn.startDelay(h)) * sr; }
        if (opt.human && l != FX) {
          if (nt.idx == 0) { cv = 1 + rng.gauss() * V[k]; ct = clampf(rng.gauss(), -2, 2) * T[k] * .5f + LT[k]; }
          at += (ct + (nt.count > 1 ? float(nt.idx) * (l == PAD ? 6.f : 1.3f) * rng.uni() : 0)) * .001f * sr;
          h.vel = clampf(h.vel * cv * (1 + (nt.count > 1 ? .07f * rng.gauss() : 0)), .2f, 1.35f); if (l == ARP || l == BASS) { h.vel *= l == ARP ? AC[step % 4] : 1; h.dur *= 1 + .05f * rng.gauss(); }
        }
        addTone(std::max(now, int64_t(std::llround(at))), h);
      }
    }
  }
  void fire(const Hit& h) {
    if (h.lane >= NLANES) { smpFire(h); return; }
    const int sl = h.slot < 0 ? h.lane : h.slot;
    if (h.lane == HAT && !audible(sl)) { bool c = drums.k.human.choke; drums.k.human.choke = false; drums.trigger(h); drums.k.human.choke = c; } else drums.trigger(h);
    if (h.lane == KICK && audible(sl) && lane[size_t(sl)].vol > .05f && pump >= .02f) { dt = 1 - std::min(.92f, pump * .9f * std::min(1.f, h.vel)); dkk = 1 - std::exp(-1 / (.003f * sr)); duckUntil = now + int64_t(.025f * sr); relK = 1 - std::exp(-1 / float(60 / bpm * .16 * sr)); }
  }
  // linhas de som e de loop gravado: o som anterior da linha some em poucos ms (como no motor antigo); o loop só recomeça quando acaba
  bool smpOn(int s) const { for (auto& v : smpl[size_t(s)].v) if (v.a) return true; return false; }
  void smpFade(int s, float tau, float maxSec) { for (auto& v : smpl[size_t(s)].v) if (v.a) { v.dec = std::exp(-1 / (tau * sr)); const auto m = int64_t(maxSec * sr); v.left = v.left < 0 ? m : std::min(v.left, m); } }
  void smpFire(const Hit& h) {
    auto& L = smpl[size_t(h.slot)]; if (h.lane == T_LOOP && h.syn == 0) { smpFade(h.slot, .01f, .08f); L.mrem = 0; return; }
    if (!L.a || L.a->size() < 2) return; const double rate = L.a->sr * bpm / L.lbpm; // amostras do som por segundo, no andamento de agora
    if (h.lane == T_LOOP) { if (L.mrem / rate > .03) return; } else smpFade(h.slot, .008f, .06f);
    SVoice* w = nullptr; for (auto& v : L.v) if (!v.a) { w = &v; break; }
    if (!w) { w = &L.v[0]; for (auto& v : L.v) if (v.left >= 0 && (w->left < 0 || v.left < w->left)) w = &v; }
    *w = SVoice(); w->a = L.a; w->g = .9f * (h.lane == T_SMP ? h.vel : 1.f); w->loop = h.lane == T_LOOP; w->stop = double(L.a->size());
    if (w->loop) { L.mrem = double(L.bars) * 240 / L.lbpm * L.a->sr; w->stop = std::min(w->stop, L.mrem + .02 * rate); }
  }
  void smpRun(SVoice& v, double lr, int n) {
    const Audio& a = *v.a; const auto& R = a.R.size() == a.L.size() ? a.R : a.L; const double st = (v.loop ? lr : 1.0) * a.sr / sr, fe = .003 * sr * st;
    for (int i = 0; i < n; ++i) {
      size_t j = size_t(v.p); if (j + 1 >= a.size() || v.p >= v.stop || v.left == 0) { v.a = nullptr; return; }
      float f = float(v.p - double(j)), g = v.g * float(std::min(1.0, (v.stop - v.p) / fe)); bl[i] += (a.L[j] + f * (a.L[j + 1] - a.L[j])) * g; br[i] += (R[j] + f * (R[j + 1] - R[j])) * g;
      v.p += st; v.g *= v.dec; if (v.left > 0) --v.left;
    }
  }
  // audição de um som do usuário (Explorar): um de cada vez, em laço ou não, com fim marcado
  void audition(float& l, float& r, int64_t t) {
    if (audG < 0) { audFade -= 1.f / (.02f * sr); if (audFade <= 0) { aud = nullptr; audFade = 1; snap.audEnded++; return; } } else audFade = 1;
    const Audio& a = *aud; double rate = a.sr / sr; size_t i = size_t(audP); if (i + 1 >= a.size()) { if (audLoop) { audP = 0; i = 0; } else { aud = nullptr; snap.audEnded++; return; } }
    float f = float(audP - double(i)), x = a.L[i] + f * (a.L[i + 1] - a.L[i]), y = a.R[i] + f * (a.R[i + 1] - a.R[i]); audP += rate; l += x * .9f * audFade; r += y * .9f * audFade;
    if (t >= audEnd) { aud = nullptr; snap.audEnded++; }
  }
  float audFade = 1;
  void publish(const float* L, const float* R, int n) {
    snap.playing = playing; int s = playing ? (step + 15) % 16 : 0; snap.step = s; snap.bar = playing ? (step == 0 ? bar - 1 : bar) : 0; snap.pos = double(now - bar0); snap.sd = 60 / bpm / 4 * sr; snap.now = now; snap.next = int64_t(next); float a = 0, b = 0; for (int i = 0; i < n; ++i) { a = std::max(a, std::fabs(L[i])); b = std::max(b, std::fabs(R[i])); } float dl = snap.l.load() * .97f, dr_ = snap.r.load() * .97f; snap.l = std::max(a, dl); snap.r = std::max(b, dr_);
    for (size_t i = 0; i < MAXL; ++i) { snap.active[i] = lane[i].active; snap.queued[i] = lane[i].queued; if (lane[i].peak > snap.peak[i].load(std::memory_order_relaxed)) snap.peak[i].store(lane[i].peak, std::memory_order_relaxed); /* o maior desde a última leitura (quem lê zera) */ }
  }
  void block(float* L, float* R, int n) {
    commands(); syn.bpm = float(bpm); while (playing && next < double(now + n) + AHEAD * sr) sequence();
    int i = 0; while (i < n) { int e = 0; while (e < qn && q[size_t(e)].at <= now) { if (q[size_t(e)].tone) { syn.trigger(q[size_t(e)].t); } else fire(q[size_t(e)].h); ++e; } if (e) { for (int z = e; z < qn; ++z) q[size_t(z - e)] = q[size_t(z)]; qn -= e; }
      int m = n - i; if (qn) m = int(std::min<int64_t>(m, std::max<int64_t>(1, q[0].at - now))); stOff = stBase + i; segment(L + i, R + i, m); i += m; now += m; }
    publish(L, R, n);
  }
  void segment(float* L, float* R, int n) {
    fx.bpm = rx.bpm = float(bpm); fx.update(n); fx.clearSends(n); const bool fxS = fx.anySend();
    float dl[256], dr[256], kl[256], kr[256], sn[256]; for (int i = 0; i < n; ++i) dl[i] = dr[i] = kl[i] = kr[i] = sn[i] = 0;
    nst = 0; auto stAdd = [&](int q, int bus) -> StemP* { if (!stS) return nullptr; stList[size_t(nst)] = { stem(q, 0), stem(q, 1), bus, q }; return &stList[size_t(nst++)]; }; // bus: 0 bumbo, 1 bateria, 2 sintetizador, 3 som
    for (int q = 0; q < MAXL; ++q) { // bateria: as linhas do gênero e depois as criadas pelas telas (l = tipo, q = linha)
      const int l = typeOf(q); if (l < 0 || l >= NDRUM) continue;
      auto& s = lane[size_t(q)]; for (int i = 0; i < n; ++i) bl[i] = br[i] = 0; drums.render(q, bl, br, n);
      const Snd* X = snd[size_t(q)]; const bool fxI = fx.laneInserts(q); float* ol = l == KICK ? kl : dl; float* or_ = l == KICK ? kr : dr; float sd = opt.bus ? (X ? X->kit->k : k).mix.send[size_t(l)] : 0, tr = X ? X->g[size_t(l)] : trim[size_t(l)], pk = 0;
      StemP* sp = stAdd(q, l == KICK ? 0 : 1);
      for (int i = 0; i < n; ++i) { float g = s.g.next() * tr, a = bl[i] * g, b = br[i] * g; if (fxI) fx.insert(q, a, b); if (fxS) fx.send(q, i, a, b); ol[i] += a; or_[i] += b; sn[i] += (a + b) * .5f * sd; pk = std::max(pk, std::max(std::fabs(a), std::fabs(b))); if (sp) { sp->l[i] = a; sp->r[i] = b; } } s.peak = pk;
    }
    // sintetizadores: conjunto (chorus) nos acordes, pads e arpejo; eco nos acordes e na voz; sala grande
    float ml[256], mr[256], hs[256]; for (int i = 0; i < n; ++i) ml[i] = mr[i] = hs[i] = 0; syn.tick(n);
    static const float CH[7] = { 0, 0, .28f, .5f, .22f, 0, 0 }, HALL[7] = { .02f, 0, .16f, .30f, .24f, .26f, .28f }; const float et = float(60 / bpm * .75 * sr);
    for (int q = NDRUM; q < MAXL; ++q) { // as do gênero e depois as criadas pelas telas (l = tipo, q = linha; as novas têm conjunto e eco próprios)
      const int l = typeOf(q); if (l < NDRUM || l >= NLANES) continue;
      int z = l - NDRUM; auto& s = lane[size_t(q)]; const float stl = snd[size_t(q)] ? snd[size_t(q)]->g[size_t(l)] : strim[size_t(l)]; float xl[256], xr[256]; for (int i = 0; i < n; ++i) bl[i] = br[i] = xl[i] = xr[i] = 0; syn.render(q, bl, br, xl, xr, n);
      const bool fxI = fx.laneInserts(q); int c = l == CHORD ? 0 : l == PAD ? 1 : l == ARP ? 2 : -1, e = l == CHORD ? 0 : l == LEAD ? 1 : l == ARP ? 2 : -1; float pk = 0;
      XFx* xf = q >= NLANES ? xfx[size_t(q)].get() : nullptr; Chorus* chp = c < 0 ? nullptr : q < NLANES ? &cho[size_t(c)] : xf ? &xf->cho : nullptr; Echo* ecp = e < 0 ? nullptr : q < NLANES ? &ech[size_t(e)] : xf && !xf->ech.l.empty() ? &xf->ech : nullptr;
      StemP* sp = stAdd(q, 2);
      for (int i = 0; i < n; ++i) { if (chp) chp->run(bl[i], br[i], sr, CH[z]); float ex = 0, ey = 0; if (ecp) ecp->run(xl[i], xr[i], ex, ey, et); float g = s.g.next() * stl, a = (bl[i] + ex) * g, b = (br[i] + ey) * g; if (fxI) fx.insert(q, a, b); if (fxS) fx.send(q, i, a, b); ml[i] += a; mr[i] += b; if (opt.bus) hs[i] += (a + b) * .5f * HALL[z]; pk = std::max(pk, std::max(std::fabs(a), std::fabs(b))); if (sp) { sp->l[i] = a; sp->r[i] = b; } } s.peak = pk;
    }
    // linhas de som e de loop gravado (Criar novo): direto na mesa, como no motor antigo
    float pl[256], pr[256]; bool anyS = false;
    for (int q = NLANES; q < MAXL; ++q) {
      const int l = typeOf(q); if (l != T_SMP && l != T_LOOP) continue;
      if (!anyS) { anyS = true; for (int i = 0; i < n; ++i) pl[i] = pr[i] = 0; }
      auto& s = lane[size_t(q)]; auto& L = smpl[size_t(q)]; for (int i = 0; i < n; ++i) bl[i] = br[i] = 0; const double lr = bpm / L.lbpm;
      if (L.mrem > 0 && L.a) L.mrem -= lr * L.a->sr / sr * n; for (auto& v : L.v) if (v.a) smpRun(v, lr, n);
      const bool fxI = fx.laneInserts(q); float pk = 0;
      StemP* sp = stAdd(q, 3);
      for (int i = 0; i < n; ++i) { float g = s.g.next(), a = bl[i] * g, b = br[i] * g; if (fxI) fx.insert(q, a, b); if (fxS) fx.send(q, i, a, b); pl[i] += a; pr[i] += b; pk = std::max(pk, std::max(std::fabs(a), std::fabs(b))); if (sp) { sp->l[i] = a; sp->r[i] = b; } } s.peak = pk;
    }
    // One Shots: direto na mesa, depois do Pump
    float ol[256], orr[256], xa[256], xb[256]; for (int i = 0; i < n; ++i) ol[i] = orr[i] = xa[i] = xb[i] = 0; syn.render(MAXL, ol, orr, xa, xb, n); const float og = osVol * 1.2f * db(-3);
    const float drv = k.mix.drive, inv = 1 / drv;
    float* fxL = stS ? stem(ST_FX, 0) : nullptr; float* fxR = stS ? stem(ST_FX, 1) : nullptr; float* osL = stS ? stem(ST_OS, 0) : nullptr; float* osR = stS ? stem(ST_OS, 1) : nullptr;
    for (int i = 0; i < n; ++i) {
      float tgt = now + i < duckUntil ? dt : 1; dk += (tgt - dk) * (now + i < duckUntil ? dkk : relK);
      float l = kl[i] + dl[i] * dk, r = kr[i] + dr[i] * dk;
      float rDL = 1, rDR = 1, sg = 1, el = 0, er = 0, gD = 0; // gD: ganho da cola da bateria (0 = sem ônibus) // faixas separadas: quanto o ônibus da bateria mudou cada lado, o ganho do ônibus dos sintetizadores e a parte dos efeitos
      if (opt.bus) { float a, b; room.run(sn[i], a, b); const float ra = a * k.mix.room * dk, rb = b * k.mix.room * dk; l += ra; r += rb; const float l0 = l, r0 = r; float g = glue.run(l, r); l = satL.run(l * g * drv) * inv; r = satR.run(r * g * drv) * inv;
        if (stS) { // a saturação (tanh, sem chiado) olha a média desta amostra com a anterior (meio passo de atraso): nas faixas, a mesma média, e o aperto medido pela energia em 5 ms (a distorção em si fica só na mistura)
          const float xa = (l0 * g + pxL) * .5f, xb = (r0 * g + pxR) * .5f, sa = 1 / (.005f * sr); pxL = l0 * g; pxR = r0 * g;
          satX += sa * (xa * xa + xb * xb - satX); satY += sa * (l * l + r * r - satY); gD = g; rDL = rDR = satX > 1e-12f ? std::min(1.5f, std::sqrt(satY / satX)) : 1.f; const float ya = ra * g, yb = rb * g; el = (ya + pRL) * .5f * rDL; er = (yb + pRR) * .5f * rDR; pRL = ya; pRR = yb; } }
      l += ol[i] * og; r += orr[i] * og;
      float sl = ml[i], sr_ = mr[i]; if (opt.bus) { float a, b; hall.run(hs[i], a, b); sl += a; sr_ += b; float g = sglue.run(sl, sr_); sl *= g; sr_ *= g; if (stS) { sg = g; el += a * g * dk; er += b * g * dk; } } l += sl * dk; r += sr_ * dk;
      if (anyS) { l += pl[i]; r += pr[i]; }
      // efeitos na música toda (master), retornos de reverb, delay e echo, e o Remix FX
      if (fx.masterInserts()) fx.insert(MAXL, l, r); if (fxS) { fx.send(MAXL, i, l, r); const float l0 = l, r0 = r; fx.returns(i, l, r); if (stS) { el += l - l0; er += r - r0; } }
      if (rx.active() || rx.open) rx.run(l, r, double(now + i - bar0));
      if (aud) audition(l, r, now + i);
      dcL.run(l); dcR.run(r); float m = mv.next(); l = dcL.hp * m; r = dcR.hp * m; lim.run(l, r);
      if (stS) { const float G = m * lim.last, FL[4] = { rDL, rDL * dk, sg * dk, 1 }, FR[4] = { rDR, rDR * dk, sg * dk, 1 }; const size_t pos = size_t((now + i) % Limiter::W); auto dc = [&](int q, int c, float x) { const size_t u = size_t(q) * 2 + size_t(c); auto& f = stDc[u]; f.run(x); float& d = stRing[u * Limiter::W + pos]; const float o = d; d = f.hp; return o * G; };
        for (int j = 0; j < nst; ++j) { auto& p = stList[size_t(j)];
          if (p.bus <= 1 && gD > 0) { const float k = p.bus ? dk * gD : gD, a = p.l[i] * k, b = p.r[i] * k; float& pa = stPre[size_t(p.q) * 2], & pb = stPre[size_t(p.q) * 2 + 1]; p.l[i] = dc(p.q, 0, (a + pa) * .5f * rDL); p.r[i] = dc(p.q, 1, (b + pb) * .5f * rDR); pa = a; pb = b; continue; }
          p.l[i] = dc(p.q, 0, p.l[i] * FL[p.bus]); p.r[i] = dc(p.q, 1, p.r[i] * FR[p.bus]); }
        fxL[i] = dc(ST_FX, 0, el); fxR[i] = dc(ST_FX, 1, er); osL[i] = dc(ST_OS, 0, ol[i] * og); osR[i] = dc(ST_OS, 1, orr[i] * og); }
      for (auto& ck : clicks) if (ck.at >= 0 && now + i >= ck.at) { clickAt = ck.at; clickHi = ck.hi; ck.at = -1; }
      if (clickAt >= 0 && now + i >= clickAt) { float t = float(now + i - clickAt) / sr; if (t > .06f) clickAt = -1; else { float c = std::sin(TAU * (clickHi ? 1760.f : 1100.f) * t) * (clickHi ? .5f : .3f) * std::min(1.f, t / .002f) * std::exp(-t * 90); l += c; r += c; } } // metrônomo, depois da mesa (como no motor antigo)
      L[i] = l; R[i] = r;
    }
  }
};
}
