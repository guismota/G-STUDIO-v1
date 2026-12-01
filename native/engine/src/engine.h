// Motor do G-STUDIO em C++ (parte B, prova): relógio, linhas, mesa, Pump e saída. C++ puro, sem JUCE e sem placa de som:
// quem chama process() decide o destino (um arquivo WAV agora; a placa de som e as telas, depois).
// Regra: process() nunca reserva memória, nunca espera e nunca lê arquivo. Comandos chegam por push() (fila sem trava).
#pragma once
#include "drums.h"
#include "json.h"
#include <atomic>
namespace gs {
struct Note { float pos, dur, vel, freq; }; // início e duração em 1/16: já serve para uma linha do tempo
struct Pattern { int len = 0, syn = -1; std::vector<Note> n; std::string name; };
struct Cmd { enum T { Play, Stop, Clip, SetClip, StopAll, Volume, Mute, Solo, Master, Pump, Bpm, Launch, Swing, HitNow } t; int a = 0, b = 0; float f = 0; };
struct Options { bool human = true, bus = true; float master = .8f; };

class Engine {
public:
  static constexpr int MAXB = 2048, QN = 256;
  struct LaneState { int active = -1, queued = -2; bool mute = false, solo = false; float vol = .5f; Smooth g; float peak = 0; };
  Kit k; Drums drums; Samples smp; Options opt; float sr = 48000; std::array<LaneState, NLANES> lane; std::array<std::vector<Pattern>, NLANES> pat; float swing = 0; std::atomic<uint32_t> dropped { 0 };
  bool playing = false; int step = 0, bar = 0; double bpm = 124, next = 0; int64_t now = 0; int launch = 0; // 0 compasso, 1 dois compassos, 2 tempo

  void load(const Json& j) {
    const auto& st = j["style"]; bpm = st["bpm"].num(124); swing = float(st["swing"].num()); pump = float(st["snd"]["sc"].num(.5));
    static const std::map<std::string, int> SY { { "ride909", RIDE }, { "shaker", SHAKER }, { "rattle", TAMB }, { "rim909", RIM } };
    for (int l = 0; l < NLANES; ++l) {
      auto u = size_t(l); lane[u].vol = float(j["lanes"][laneName(l)]["vol"].num(.5)); pat[u].clear(); if (l >= NDRUM) continue; // os sintetizadores entram na B2
      for (const auto& p : st["p"][laneName(l)].a) {
        Pattern q; q.len = int(p["len"].num(16)); q.name = p["name"].s; if (p["syn"].t == Json::Str) { auto s = SY.find(p["syn"].s); q.syn = s == SY.end() ? RIM : s->second; } else if (l == PERC) q.syn = RIDE;
        for (const auto& d : p["data"].a) {
          Note n { float(d.t == Json::Num ? d.n : d[0].num()), 1, 1, 0 };
          if (l == TOM) { auto key = std::to_string(int(d[1].num())); const auto& mp = st["snd"]["tom"]["map"][key]; n.freq = float(mp.num(d[1].num())); n.vel = float(d[2].num(1)); } else if (d.t == Json::Arr) n.vel = float(d[1].num(1));
          q.n.push_back(n);
        }
        pat[u].push_back(std::move(q));
      }
    }
  }
  void prepare(const Kit& kk, float s, uint32_t seed = 20261130) {
    k = kk; sr = s; rng = { seed | 1 }; drums.init(k, sr, &smp, seed * 3 + 7); now = 0; qn = 0; playing = false; meter = {};
    for (auto& l : lane) { l.g.time(.006f, sr); l.g.snap(l.vol); l.active = -1; l.queued = -2; }
    for (size_t i = 0; i < NDRUM; ++i) trim[i] = i == PERC ? 1 : db(k.trim[i]);
    room.init(sr, k.mix.rt, k.mix.size, k.mix.damp, k.mix.pre); glue.init(sr, k.mix.thr, k.mix.ratio, k.mix.atk, k.mix.rel, k.mix.make); lim.init(sr, .965f); lim.minGain = 1; satL = satR = Sat(); mv.time(.02f, sr); mv.snap(opt.master); dk = dt = 1; duckUntil = 0; dcL = dcR = {}; dcL.set(22, .7f, sr); dcR.set(22, .7f, sr);
  }
  bool push(Cmd c) { uint32_t w = cw.load(std::memory_order_relaxed), n = (w + 1) % CN; if (n == cr.load(std::memory_order_acquire)) { dropped++; return false; } cq[w] = c; cw.store(n, std::memory_order_release); return true; }
  bool audible(int l) const { const auto& x = lane[size_t(l)]; bool any = false; for (auto& y : lane) any |= y.solo; return !x.mute && (!any || x.solo); }
  struct { float l = 0, r = 0; } meter;
  void process(float* L, float* R, int n) { while (n > 0) { int m = std::min(n, 256); block(L, R, m); L += m; R += m; n -= m; } }
  float limiterGain() const { return lim.minGain; }

private:
  static constexpr uint32_t CN = 512; std::array<Cmd, CN> cq {}; std::atomic<uint32_t> cr { 0 }, cw { 0 };
  struct Ev { int64_t at; Hit h; }; std::array<Ev, QN> q {}; int qn = 0; Rng rng; Room room; Glue glue; Limiter lim; Sat satL, satR; Svf dcL, dcR; Smooth mv; std::array<float, NDRUM> trim {};
  float pump = .5f, dk = 1, dt = 1, dkk = 0; int64_t duckUntil = 0; float relK = 0; alignas(16) float bl[256], br[256];
  static constexpr float AHEAD = .012f; // o que está a menos disto já tem hora marcada: a variação de tempo pode adiantar a nota

  void commands() {
    uint32_t r = cr.load(std::memory_order_relaxed);
    while (r != cw.load(std::memory_order_acquire)) {
      Cmd c = cq[r]; r = (r + 1) % CN; auto u = size_t(clampf(float(c.a), 0, NLANES - 1));
      switch (c.t) {
        case Cmd::Play: playing = true; step = bar = 0; next = double(now) + (AHEAD + .006) * sr; break;
        case Cmd::Stop: playing = false; qn = 0; for (auto& l : lane) { l.active = -1; l.queued = -2; } break;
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
        case Cmd::HitNow: if (c.a < NDRUM) { Hit h; h.lane = c.a; h.vel = c.f > 0 ? c.f : 1; h.syn = c.b; h.freq = 130.8f; add(now, h); } break;
      }
    }
    cr.store(r, std::memory_order_release);
    for (int i = 0; i < NLANES; ++i) lane[size_t(i)].g.t = audible(i) ? lane[size_t(i)].vol : 0;
  }
  void add(int64_t at, const Hit& h) { if (qn >= QN) { dropped++; return; } int i = qn++; while (i > 0 && q[size_t(i - 1)].at > at) { q[size_t(i)] = q[size_t(i - 1)]; --i; } q[size_t(i)] = { at, h }; }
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
        Hit h; h.lane = i; h.vel = nt.vel; h.freq = nt.freq; h.syn = p->syn; h.pos = step; double at = base + (nt.pos - float(pos)) * sd;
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
    next += sd; if (++step == 16) { step = 0; ++bar; }
  }
  void fire(const Hit& h) {
    if (h.lane == HAT && !audible(HAT)) { bool c = drums.k.human.choke; drums.k.human.choke = false; drums.trigger(h); drums.k.human.choke = c; } else drums.trigger(h);
    if (h.lane == KICK && audible(KICK) && lane[KICK].vol > .05f && pump >= .02f) { dt = 1 - std::min(.92f, pump * .9f * std::min(1.f, h.vel)); dkk = 1 - std::exp(-1 / (.003f * sr)); duckUntil = now + int64_t(.025f * sr); relK = 1 - std::exp(-1 / float(60 / bpm * .16 * sr)); }
  }
  void block(float* L, float* R, int n) {
    commands(); while (playing && next < double(now + n) + AHEAD * sr) sequence();
    int i = 0; while (i < n) { int e = 0; while (e < qn && q[size_t(e)].at <= now) { fire(q[size_t(e)].h); ++e; } if (e) { for (int z = e; z < qn; ++z) q[size_t(z - e)] = q[size_t(z)]; qn -= e; }
      int m = n - i; if (qn) m = int(std::min<int64_t>(m, std::max<int64_t>(1, q[0].at - now))); segment(L + i, R + i, m); i += m; now += m; }
  }
  void segment(float* L, float* R, int n) {
    float dl[256], dr[256], kl[256], kr[256], sn[256]; for (int i = 0; i < n; ++i) dl[i] = dr[i] = kl[i] = kr[i] = sn[i] = 0;
    for (int l = 0; l < NDRUM; ++l) {
      auto& s = lane[size_t(l)]; for (int i = 0; i < n; ++i) bl[i] = br[i] = 0; drums.render(l, bl, br, n);
      float* ol = l == KICK ? kl : dl; float* or_ = l == KICK ? kr : dr; float sd = opt.bus ? k.mix.send[size_t(l)] : 0, tr = trim[size_t(l)], pk = s.peak * .9995f;
      for (int i = 0; i < n; ++i) { float g = s.g.next() * tr, a = bl[i] * g, b = br[i] * g; ol[i] += a; or_[i] += b; sn[i] += (a + b) * .5f * sd; pk = std::max(pk, std::max(std::fabs(a), std::fabs(b))); } s.peak = pk;
    }
    const float drv = k.mix.drive, inv = 1 / drv;
    for (int i = 0; i < n; ++i) {
      float tgt = now + i < duckUntil ? dt : 1; dk += (tgt - dk) * (now + i < duckUntil ? dkk : relK);
      float l = kl[i] + dl[i] * dk, r = kr[i] + dr[i] * dk;
      if (opt.bus) { float a, b; room.run(sn[i], a, b); l += a * k.mix.room * dk; r += b * k.mix.room * dk; float g = glue.run(l, r); l = satL.run(l * g * drv) * inv; r = satR.run(r * g * drv) * inv; }
      dcL.run(l); dcR.run(r); float m = mv.next(); l = dcL.hp * m; r = dcR.hp * m; lim.run(l, r); L[i] = l; R[i] = r;
    }
  }
};
}
