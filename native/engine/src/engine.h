// Motor do G-STUDIO em C++ (parte B, prova): relógio, linhas, mesa, Pump e saída. C++ puro, sem JUCE e sem placa de som:
// quem chama process() decide o destino (um arquivo WAV agora; a placa de som e as telas, depois).
// Regra: process() nunca reserva memória, nunca espera e nunca lê arquivo. Comandos chegam por push() (fila sem trava).
#pragma once
#include "synths.h"
#include "json.h"
#include <atomic>
namespace gs {
struct Note { float pos, dur, vel, freq; int idx = 0, count = 1, slide = 0; }; // início e duração em 1/16: já serve para uma linha do tempo
struct Pattern { int len = 0, syn = -1; std::vector<Note> n; std::string name; };
struct Cmd { enum T { Play, Stop, Clip, SetClip, StopAll, Volume, Mute, Solo, Master, Pump, Bpm, Launch, Swing, HitNow, Tap, Queue, Pause, Scene } t; int a = 0, b = 0; float f = 0; };
struct Options { bool human = true, bus = true; float master = .8f; };

class Engine {
public:
  static constexpr int MAXB = 2048, QN = 256;
  struct LaneState { int active = -1, queued = -2; bool mute = false, solo = false; float vol = .5f; Smooth g; float peak = 0; };
  Kit k; Drums drums; Synths syn; Samples smp; Options opt; float sr = 48000; std::array<LaneState, NLANES> lane; std::array<std::vector<Pattern>, NLANES> pat; float swing = 0; std::atomic<uint32_t> dropped { 0 };
  std::array<float, NLANES> mixDb {}, strim {}; // acerto de volume do gênero, em dB
  bool playing = false; int step = 0, bar = 0; double bpm = 124, next = 0; int64_t now = 0; int launch = 0; // 0 compasso, 1 dois compassos, 2 tempo

  void load(const Json& j) {
    const auto& st = j["style"]; bpm = st["bpm"].num(124); swing = float(st["swing"].num()); pump = float(st["snd"]["sc"].num(.5)); for (int l = 0; l < NLANES; ++l) mixDb[size_t(l)] = float(j["mix"][laneName(l)].num(0));
    static const std::map<std::string, int> SY { { "ride909", RIDE }, { "shaker", SHAKER }, { "rattle", TAMB }, { "rim909", RIM } };
    for (int l = 0; l < NLANES; ++l) {
      auto u = size_t(l); if (l >= NDRUM) { loadNotes(j, l); continue; } lane[u].vol = float(j["lanes"][laneName(l)]["vol"].num(.5)); pat[u].clear();
      for (const auto& p : st["p"][laneName(l)].a) {
        Pattern q; q.len = int(p["len"].num(16)); q.name = p["name"].s; if (p["syn"].t == Json::Str) { auto s = SY.find(p["syn"].s); q.syn = s == SY.end() ? RIM : s->second; } else if (l == PERC) q.syn = RIDE;
        for (const auto& d : p["data"].a) {
          Note n { float(d.t == Json::Num ? d.n : d[0].num()), 1, 1, 0 };
          if (l == TOM) { auto key = std::to_string(int(d[1].num())); const auto& mp = st["snd"]["tom"]["map"][key]; n.freq = float(mp.num(d[1].num())); n.vel = float(d[2].num(1)); } else if (d.t == Json::Arr) { n.vel = float(d[1].num(1)); n.freq = float(d[2].num(-1)) + 1; } // Perc: 3º número = instrumento
          q.n.push_back(n);
        }
        pat[u].push_back(std::move(q));
      }
    }
  }
  void loadNotes(const Json& j, int l) {
    auto u = size_t(l); const auto& st = j["style"]; lane[u].vol = float(j["lanes"][laneName(l)]["vol"].num(.5)); pat[u].clear();
    static const std::map<std::string, int> SY[7] = { { { "organ", S_ORGB }, { "saw", S_SAWB }, { "pluck", S_PLKB }, { "moog", S_MOOG }, { "donk", S_DONK } }, {}, { { "m1", S_M1 }, { "piano", S_PIANO }, { "dub", S_DUB }, { "keys", S_KEYS }, { "super", S_SUPER }, { "orgl", S_ORGL } }, { { "strings", S_STR }, { "warm", S_WARM }, { "choir", S_CHOIR }, { "swell", S_SWELL }, { "juno", S_JUNO } }, { { "pluck", S_PLUCK }, { "bell", S_BELL } }, { { "vchop", S_VCHOP }, { "pluck", S_LPLUCK }, { "fm", S_FM }, { "go", S_GO }, { "soul", S_SOUL }, { "orgl", S_ORGL } }, {} };
    static const int DEF[7] = { S_ORGB, S_SUB, S_M1, S_STR, S_PLUCK, S_VCHOP, S_RISER };
    for (const auto& p : st["p"][laneName(l)].a) {
      Pattern q; q.len = int(p["len"].num(16)); q.name = p["name"].s; std::string sn = p["syn"].t == Json::Str ? p["syn"].s : st["snd"][laneName(l)]["type"].s; auto& mp = SY[l - NDRUM]; auto it = mp.find(sn); q.syn = it == mp.end() ? DEF[l - NDRUM] : it->second;
      for (const auto& d : p["data"].a) {
        if (l == FX) { q.n.push_back({ float(d[0].num()), float(q.len) - float(d[0].num()), float(d[2].num(1)), float(d[1].num()) }); continue; }
        if (d[1].t == Json::Arr) { int c = int(d[1].a.size()); for (int i = 0; i < c; ++i) q.n.push_back({ float(d[0].num()), float(d[2].num(1)), 1, float(d[1][size_t(i)].num()), i, c }); }
        else q.n.push_back({ float(d[0].num()), float(d[2].num(1)), float(d[3].num(1)), float(d[1].num()), 0, 1, int(d[4].num()) });
      }
      pat[u].push_back(std::move(q));
    }
  }
  void prepare(const Kit& kk, float s, uint32_t seed = 20261130) {
    k = kk; sr = s; rng = { seed | 1 }; drums.init(k, sr, &smp, seed * 3 + 7); syn.init(sr, &smp, seed * 5 + 11); for (auto& c : cho) c.init(); for (auto& e : ech) { e.init(sr); e.len = float(60 / bpm * .75 * sr); } hall.init(sr, 1.9f, 2.1f, 4200, .022f); sglue.init(sr, -20, 1.6f, .03f, .18f, 0); now = 0; qn = 0; playing = false; meter = {};
    for (auto& l : lane) { l.g.time(.006f, sr); l.g.snap(l.vol); l.active = -1; l.queued = -2; }
    for (size_t i = 0; i < NDRUM; ++i) trim[i] = (i == PERC ? 1 : db(k.trim[i])) * db(mixDb[i]); for (size_t i = NDRUM; i < NLANES; ++i) strim[i] = db(mixDb[i]);
    room.init(sr, k.mix.rt, k.mix.size, k.mix.damp, k.mix.pre); glue.init(sr, k.mix.thr, k.mix.ratio, k.mix.atk, k.mix.rel, k.mix.make); lim.init(sr, .965f); lim.minGain = 1; satL = satR = Sat(); mv.time(.02f, sr); mv.snap(opt.master); dk = dt = 1; duckUntil = 0; dcL = dcR = {}; dcL.set(22, .7f, sr); dcR.set(22, .7f, sr);
  }
  bool push(Cmd c) { uint32_t w = cw.load(std::memory_order_relaxed), n = (w + 1) % CN; if (n == cr.load(std::memory_order_acquire)) { dropped++; return false; } cq[w] = c; cw.store(n, std::memory_order_release); return true; }
  bool audible(int l) const { const auto& x = lane[size_t(l)]; bool any = false; for (auto& y : lane) any |= y.solo; return !x.mute && (!any || x.solo); }
  struct { float l = 0, r = 0; } meter;
  void process(float* L, float* R, int n) { while (n > 0) { int m = std::min(n, 256); block(L, R, m); L += m; R += m; n -= m; } }
  // retrato para as telas: escrito pelo áudio no fim de cada bloco e lido por quem desenha, sem trava
  struct Snap { std::atomic<bool> playing { false }; std::atomic<int> step { 0 }, bar { 0 }; std::array<std::atomic<int>, NLANES> active {}, queued {}; std::array<std::atomic<float>, NLANES> peak {}; std::atomic<float> l { 0 }, r { 0 }; } snap;
  float limiterGain() const { return lim.minGain; }

private:
  static constexpr uint32_t CN = 512; std::array<Cmd, CN> cq {}; std::atomic<uint32_t> cr { 0 }, cw { 0 };
  struct Ev { int64_t at; Hit h; Tone t; bool tone = false; }; std::array<Ev, QN> q {}; int qn = 0; Rng rng; Room room, hall; Glue glue, sglue; std::array<Chorus, 3> cho; std::array<Echo, 3> ech; Limiter lim; Sat satL, satR; Svf dcL, dcR; Smooth mv; std::array<float, NDRUM> trim {};
  float pump = .5f, dk = 1, dt = 1, dkk = 0; int64_t duckUntil = 0; float relK = 0; alignas(16) float bl[256], br[256];
  static constexpr float AHEAD = .012f; // o que está a menos disto já tem hora marcada: a variação de tempo pode adiantar a nota

  void play() { playing = true; step = bar = 0; next = double(now) + .001 * sr; } // começa já: quem toca no pad não espera
  void commands() {
    uint32_t r = cr.load(std::memory_order_relaxed);
    while (r != cw.load(std::memory_order_acquire)) {
      Cmd c = cq[r]; r = (r + 1) % CN; auto u = size_t(clampf(float(c.a), 0, NLANES - 1));
      switch (c.t) {
        case Cmd::Play: play(); break;
        case Cmd::Tap: { auto& l = lane[u]; if (!playing) { l.active = c.b; l.queued = -2; play(); } else { int tg = l.queued != -2 ? l.queued : l.active, nt = tg == c.b ? -1 : c.b; l.queued = nt == l.active ? -2 : nt; } break; }
        case Cmd::Queue: if (!playing) { lane[u].active = c.b; lane[u].queued = -2; } else lane[u].queued = c.b == lane[u].active ? -2 : c.b; break; // cena: uma linha por vez
        case Cmd::Scene: if (!playing) play(); break;
        case Cmd::Pause: playing = false; qn = 0; syn.stopAll(); for (auto& l : lane) { if (l.queued != -2) { l.active = l.queued; l.queued = -2; } } break;
        case Cmd::Stop: playing = false; qn = 0; syn.stopAll(); for (auto& l : lane) { l.active = -1; l.queued = -2; } break;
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
        case Cmd::HitNow: if (c.a >= NDRUM) { Tone t; t.lane = c.a; t.syn = c.b; t.note = c.f; t.dur = 1; addTone(now, t); } else { Hit h; h.lane = c.a; h.vel = c.f > 0 ? c.f : 1; h.syn = c.b; h.freq = 130.8f; add(now, h); } break;
      }
    }
    cr.store(r, std::memory_order_release);
    for (int i = 0; i < NLANES; ++i) lane[size_t(i)].g.t = audible(i) ? lane[size_t(i)].vol : 0;
  }
  void add(int64_t at, const Hit& h) { if (qn >= QN) { dropped++; return; } int i = qn++; while (i > 0 && q[size_t(i - 1)].at > at) { q[size_t(i)] = q[size_t(i - 1)]; --i; } q[size_t(i)] = { at, h, {}, false }; }
  void addTone(int64_t at, const Tone& t) { if (qn >= QN) { dropped++; return; } int i = qn++; while (i > 0 && q[size_t(i - 1)].at > at) { q[size_t(i)] = q[size_t(i - 1)]; --i; } q[size_t(i)].at = at; q[size_t(i)].t = t; q[size_t(i)].tone = true; }
  const Pattern* cur(int l, int i) const { const auto& v = pat[size_t(l)]; return i >= 0 && i < int(v.size()) ? &v[size_t(i)] : nullptr; }
  static int bars(const Pattern* p) { return p ? std::max(1, (p->len + 8) / 16) : 1; }
  void queues() {
    bool hit = launch == 2 ? step % 4 == 0 : launch == 1 ? step == 0 && bar % 2 == 0 : step == 0; if (!hit) return;
    for (int i = 0; i < NLANES; ++i) { auto& l = lane[size_t(i)]; if (l.queued == -2) continue; int nb = std::max(bars(cur(i, l.active)), bars(cur(i, l.queued))); if (launch != 2 && nb > 1 && bar % nb) continue; l.active = l.queued; l.queued = -2; }
  }
  // marca as notas de um 1/16
  void sequence() {
    queues(); double sd = 60 / bpm / 4 * sr, base = next + (step % 2 ? swing * sd : 0);
    for (int i = 0; i < NDRUM; ++i) {
      const Pattern* p = cur(i, lane[size_t(i)].active); if (!p) continue; int pos = (bar * 16 + step) % p->len;
      for (const auto& nt : p->n) if (int(nt.pos) == pos) {
        Hit h; h.lane = i; h.vel = nt.vel; h.freq = nt.freq; h.syn = i == PERC && nt.freq > 0 ? int(nt.freq) - 1 : p->syn; h.pos = step; double at = base + (nt.pos - float(pos)) * sd;
        if (opt.human) {
          // execução: cada linha tem o seu jeito. O bumbo quase não sai do lugar; palmas e caixa chegam um pouco depois;
          // pratos e percussão andam mais. E o acento de cada lugar do compasso dá o balanço.
          static const float T[NDRUM] = { .12f, .5f, .6f, 1, .7f, .8f, 1 }, LT[NDRUM] = { 0, 1, .6f, 0, .2f, .5f, .3f }, AC[4] = { .97f, .86f, 1.04f, .90f };
          at += (clampf(rng.gauss(), -2, 2) * T[i] * k.human.ms * .5f + LT[i] * k.human.late) * .001f * sr;
          h.vel *= 1 + rng.gauss() * k.human.vel * (i == KICK ? .2f : .8f); if (i == HAT || i == PERC) h.vel *= 1 + (AC[step % 4] - 1) * k.human.accent;
          h.vel = clampf(h.vel, .12f, 1.35f);
        }
        add(std::max(now, int64_t(std::llround(at))), h);
      }
    }
    notes(sd, base);
    next += sd; if (++step == 16) { step = 0; ++bar; }
  }
  // notas dos sintetizadores: cada linha com o seu jeito de tocar. Acordes não caem juntos: a mão abre o acorde em poucos ms.
  void notes(double sd, double base) {
    syn.phrase = float((bar % 4) * 16 + step) / 64.f;
    static const float T[7] = { .6f, .3f, 1.6f, 5, 1.2f, 2.2f, 0 }, LT[7] = { .4f, 0, .8f, 0, .3f, 1.5f, 0 }, V[7] = { .07f, .02f, .06f, .05f, .12f, .09f, .03f };
    static const float AC[4] = { 1, .88f, .97f, .90f };
    for (int l = NDRUM; l < NLANES; ++l) {
      const Pattern* p = cur(l, lane[size_t(l)].active); if (!p) continue; int pos = (bar * 16 + step) % p->len, k = l - NDRUM; float cv = 1, ct = 0;
      for (const auto& nt : p->n) if (int(nt.pos) == pos) {
        Tone h; h.lane = l; h.syn = p->syn; h.idx = nt.idx; h.count = nt.count; h.note = nt.freq; h.vel = nt.vel; h.slide = nt.slide; h.step = bar * 16 + step; h.dur = float(nt.dur * sd / sr); double at = base + (nt.pos - float(pos)) * sd;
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
    if (h.lane == HAT && !audible(HAT)) { bool c = drums.k.human.choke; drums.k.human.choke = false; drums.trigger(h); drums.k.human.choke = c; } else drums.trigger(h);
    if (h.lane == KICK && audible(KICK) && lane[KICK].vol > .05f && pump >= .02f) { dt = 1 - std::min(.92f, pump * .9f * std::min(1.f, h.vel)); dkk = 1 - std::exp(-1 / (.003f * sr)); duckUntil = now + int64_t(.025f * sr); relK = 1 - std::exp(-1 / float(60 / bpm * .16 * sr)); }
  }
  void publish(const float* L, const float* R, int n) {
    snap.playing = playing; int s = playing ? (step + 15) % 16 : 0; snap.step = s; snap.bar = playing ? (step == 0 ? std::max(0, bar - 1) : bar) : 0; float a = 0, b = 0; for (int i = 0; i < n; ++i) { a = std::max(a, std::fabs(L[i])); b = std::max(b, std::fabs(R[i])); } float dl = snap.l.load() * .97f, dr_ = snap.r.load() * .97f; snap.l = std::max(a, dl); snap.r = std::max(b, dr_);
    for (size_t i = 0; i < NLANES; ++i) { snap.active[i] = lane[i].active; snap.queued[i] = lane[i].queued; snap.peak[i] = lane[i].peak; }
  }
  void block(float* L, float* R, int n) {
    commands(); syn.bpm = float(bpm); while (playing && next < double(now + n) + AHEAD * sr) sequence();
    int i = 0; while (i < n) { int e = 0; while (e < qn && q[size_t(e)].at <= now) { if (q[size_t(e)].tone) { syn.trigger(q[size_t(e)].t); } else fire(q[size_t(e)].h); ++e; } if (e) { for (int z = e; z < qn; ++z) q[size_t(z - e)] = q[size_t(z)]; qn -= e; }
      int m = n - i; if (qn) m = int(std::min<int64_t>(m, std::max<int64_t>(1, q[0].at - now))); segment(L + i, R + i, m); i += m; now += m; }
    publish(L, R, n);
  }
  void segment(float* L, float* R, int n) {
    float dl[256], dr[256], kl[256], kr[256], sn[256]; for (int i = 0; i < n; ++i) dl[i] = dr[i] = kl[i] = kr[i] = sn[i] = 0;
    for (int l = 0; l < NDRUM; ++l) {
      auto& s = lane[size_t(l)]; for (int i = 0; i < n; ++i) bl[i] = br[i] = 0; drums.render(l, bl, br, n);
      float* ol = l == KICK ? kl : dl; float* or_ = l == KICK ? kr : dr; float sd = opt.bus ? k.mix.send[size_t(l)] : 0, tr = trim[size_t(l)], pk = s.peak * .9995f;
      for (int i = 0; i < n; ++i) { float g = s.g.next() * tr, a = bl[i] * g, b = br[i] * g; ol[i] += a; or_[i] += b; sn[i] += (a + b) * .5f * sd; pk = std::max(pk, std::max(std::fabs(a), std::fabs(b))); } s.peak = pk;
    }
    // sintetizadores: conjunto (chorus) nos acordes, pads e arpejo; eco nos acordes e na voz; sala grande
    float ml[256], mr[256], hs[256]; for (int i = 0; i < n; ++i) ml[i] = mr[i] = hs[i] = 0; syn.tick(n);
    static const float CH[7] = { 0, 0, .28f, .5f, .22f, 0, 0 }, HALL[7] = { .02f, 0, .16f, .30f, .24f, .26f, .28f }; const float et = float(60 / bpm * .75 * sr);
    for (int l = NDRUM; l < NLANES; ++l) {
      int z = l - NDRUM; auto& s = lane[size_t(l)]; float xl[256], xr[256]; for (int i = 0; i < n; ++i) bl[i] = br[i] = xl[i] = xr[i] = 0; syn.render(l, bl, br, xl, xr, n);
      int c = l == CHORD ? 0 : l == PAD ? 1 : l == ARP ? 2 : -1, e = l == CHORD ? 0 : l == LEAD ? 1 : l == ARP ? 2 : -1; float pk = s.peak * .9995f;
      for (int i = 0; i < n; ++i) { if (c >= 0) cho[size_t(c)].run(bl[i], br[i], sr, CH[z]); float ex = 0, ey = 0; if (e >= 0) ech[size_t(e)].run(xl[i], xr[i], ex, ey, et); float g = s.g.next() * strim[size_t(l)], a = (bl[i] + ex) * g, b = (br[i] + ey) * g; ml[i] += a; mr[i] += b; if (opt.bus) hs[i] += (a + b) * .5f * HALL[z]; pk = std::max(pk, std::max(std::fabs(a), std::fabs(b))); } s.peak = pk;
    }
    const float drv = k.mix.drive, inv = 1 / drv;
    for (int i = 0; i < n; ++i) {
      float tgt = now + i < duckUntil ? dt : 1; dk += (tgt - dk) * (now + i < duckUntil ? dkk : relK);
      float l = kl[i] + dl[i] * dk, r = kr[i] + dr[i] * dk;
      if (opt.bus) { float a, b; room.run(sn[i], a, b); l += a * k.mix.room * dk; r += b * k.mix.room * dk; float g = glue.run(l, r); l = satL.run(l * g * drv) * inv; r = satR.run(r * g * drv) * inv; }
      float sl = ml[i], sr_ = mr[i]; if (opt.bus) { float a, b; hall.run(hs[i], a, b); sl += a; sr_ += b; float g = sglue.run(sl, sr_); sl *= g; sr_ *= g; } l += sl * dk; r += sr_ * dk;
      dcL.run(l); dcR.run(r); float m = mv.next(); l = dcL.hp * m; r = dcR.hp * m; lim.run(l, r); L[i] = l; R[i] = r;
    }
  }
};
}
