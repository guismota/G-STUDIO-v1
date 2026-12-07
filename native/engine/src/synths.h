// As 7 linhas de sintetizador (parte B2, House). Uma voz por nota. Cada nota sorteia afinação fina, brilho, força e tempo de
// ataque, e os osciladores passeiam devagar: duas notas nunca saem iguais. As notas dos loops são as do gênero.
#pragma once
#include "drums.h"
namespace gs {
enum SynId { S_ORGB, S_SAWB, S_PLKB, S_SUB, S_M1, S_PIANO, S_DUB, S_KEYS, S_STR, S_WARM, S_CHOIR, S_SWELL, S_PLUCK, S_BELL, S_VCHOP, S_LPLUCK, S_FM, S_GO, S_RISER, S_IMPACT, S_DOWN, S_REV, S_MOOG, S_DONK, S_SUPER, S_SOUL, S_JUNO, S_ORGL, S_HORN, S_SIREN, S_LASER, S_REWIND, S_SAMPLE, S_ACID, S_ACIDT, S_ROLO, S_BALAFON, S_MARIMBA, S_808, S_TUIM, S_CUMBIA, NSYN };
// teclado solo da cumbia villera (rodada 7): quadrada e serra, anasalado, vibrato que entra depois do ataque, "bend" de rodinha (acento = sobe de meio tom; deslize = vai da nota anterior)
// 808 e tuim (rodada 6, MPEB): o grave do funk (seno com soco no ataque, saturação e deslize) e o bip curto que cai de altura
// balafom e marimba (rodada 4, Afrohouse): timbres próprios que tocam como o pluck "madeira" (2) e o sino "marimba" (2), qualquer que seja GS_VER
// versões dos timbres (rodada 3): 0 = som antigo; 1 a 3 = versões novas. Escolhidas (2026-12-06, pelo dono pedir menos agudo e menos robô):
// sino 1 (vidro), pluck da linha Arp 3 (analógico abafado), bleep fm 2 (metal macio), baixo macio S_ROLO 2 (abafado). As outras ficam para comparar (GS_VER).
struct SynVer { int bell = 1, pluck = 3, fm = 2, bass = 2; };
inline SynVer& synVer() { static SynVer v; return v; }
constexpr float MARIMBA_DB = 3.0f, BELL1_DB = 1.4f, PLUCK3_DB = 2.0f, FM2_DB = 1.8f; // acerto das versões escolhidas para ficarem no volume das antigas
// volume de cada timbre, em dB, para ficar no do motor atual (achado com "motor calibra")
inline std::array<float, NSYN>& synTrim() { static std::array<float, NSYN> t { { 0.9f, 4.3f, -1.1f, -2.3f, -10.9f, -28.4f, -19.4f, -20.1f, -24.4f, -26.3f, -34.0f, -25.2f, -16.1f, -18.7f, 6.1f, -15.5f, -15.0f, 10.2f, -11.1f, 5.2f, -12.3f, 2.4f, 0, 0, -14, -8, -22, -12, 0, 0, 0, 0, 0, 3.5f, 3.5f, 4, -16.1f, -18.7f, 0, 0, -8 } }; return t; }
inline float m2f(float m) { return 440.f * std::pow(2.f, (m - 69) / 12); }
inline float cents(float c) { return std::pow(2.f, c / 1200); }
inline float blep(float p, float d) { if (p < d) { p /= d; return p + p - p * p - 1; } if (p > 1 - d) { p = (p - 1) / d; return p * p + p + p + 1; } return 0; }
inline float saw(float p, float d) { return 2 * p - 1 - blep(p, d); }
inline float sqr(float p, float d) { float q = p + .5f; if (q >= 1) q -= 1; return (p < .5f ? 1.f : -1.f) + blep(p, d) - blep(q, d); }
struct Tone { int lane = 0, syn = 0, idx = 0, count = 1, code = 0, step = 0, slide = 0, slot = -1; /* lane: o tipo; slot: a linha do motor (-1 = a do gênero) */ float note = 60, vel = 1, dur = .1f, gain = 1; };
struct Echo { // eco no tempo da música, que vai escurecendo e cruza os lados
  std::vector<float> l, r; int p = 0; float len = 1000; Svf a, b, c, d; float fb = .42f;
  void init(float sr) { l.assign(size_t(2.2f * sr), 0); r = l; p = 0; a.set(2600, .6f, sr); b = a; c.set(260, .7f, sr); d = c; }
  void run(float x, float y, float& ol, float& or_, float target) {
    len += (target - len) * .0008f; int n = int(l.size()); float q = float(p) - len; while (q < 0) q += float(n); int i = int(q); float f = q - float(i); int j = i + 1 < n ? i + 1 : 0; i = std::min(i, n - 1);
    float u = l[size_t(i)] + f * (l[size_t(j)] - l[size_t(i)]), w = r[size_t(i)] + f * (r[size_t(j)] - r[size_t(i)]); a.run(u); b.run(w); c.run(a.lp); d.run(b.lp); ol = c.hp; or_ = d.hp;
    l[size_t(p)] = x * .9f + y * .1f + or_ * fb; r[size_t(p)] = y * .35f + x * .15f + ol * fb; if (++p >= n) p = 0;
  }
};
struct Chorus { // conjunto: duas cópias atrasadas que oscilam devagar
  std::array<float, 2048> b {}; int p = 0; float ph = 0; void init() { b.fill(0); p = 0; ph = 0; } // ph também volta ao começo: o mesmo pedaço soa igual depois de recomeçar
  float at(float d) const { float q = float(p) - d + 2048; int i = int(q); float f = q - float(i); return b[size_t(i & 2047)] * (1 - f) + b[size_t((i + 1) & 2047)] * f; }
  void run(float& l, float& r, float sr, float mix) { b[size_t(p)] = (l + r) * .5f; ph += TAU * .53f / sr; if (ph > TAU) ph -= TAU; float s = std::sin(ph), c = std::cos(ph); l += mix * at(.0105f * sr * (1 + .16f * s)); r += mix * at(.0132f * sr * (1 + .16f * c)); p = (p + 1) & 2047; }
};
struct SynVoice {
  bool on = false; int lane = 0, syn = 0, t = 0, gate = 0, code = 0, slot = 0; float f = 100, amp = 1, hard = 1, fade = 1, fk = 0, pl = 1, pr = 1;
  float e = 0, att = 100, sus = 1, dk = 1, rk = 1; float ph[4] {}, inc[4] {}, det[4] {}, dp[4] {}, dr[4] {}; float cut0 = 0, cut1 = 0, tau = 1, q = 1, vib = 0, vr = 0, vp = 0, bend = 0;
  Svf s[8]; Decay d1, d2, d3; Rng rng; Reader ra, rb; float gl = 1, gr = 1;
  int np = 0; float pr_[28], pi_[28], wc[28], ws[28], pk[28]; float len = 1;
  float ld[4] {}, lg = .1f, gtau = .022f; // 303: estados do filtro de 4 polos, coeficiente e tempo do deslize
  void cut(float sec, float sr) { if (on) fk = fade / (sec * sr); }
};
class Synths {
public:
  static constexpr int NV = 64; SynVoice v[NV]; float sr = 48000, bpm = 124; Samples* smp = nullptr; Rng rng; std::array<float, MAXL + 1> drift {}; float lfo = 0, phrase = 0; std::array<float, MAXL + 1> lastF {}; Audio crashRev;
  double now = 0; std::array<float, MAXL + 1> accCap {}; std::array<double, MAXL + 1> accT {}; std::array<bool, MAXL + 1> acidSl {}; /* por linha do motor */ // 303: acento acumulado e deslize pendente
  void init(float s, Samples* sm, uint32_t seed) {
    sr = s; smp = sm; rng = { seed | 1 }; for (auto& x : v) x = SynVoice(); drift.fill(0); lastF.fill(0); lfo = phrase = 0; now = 0; accCap.fill(0); accT.fill(0); acidSl.fill(false); if (auto* c = smp->get("crash")) { crashRev = *c; std::reverse(crashRev.L.begin(), crashRev.L.end()); std::reverse(crashRev.R.begin(), crashRev.R.end()); }
  }
  int voices() const { int n = 0; for (auto& x : v) n += x.on; return n; }
  void silence(int slot) { for (auto& x : v) if (x.on && x.slot == slot) x.on = false; } // linha tirada pelas telas
  void stopAll() { for (auto& x : v) if (x.on && x.t < x.gate) { x.gate = x.t; if (x.lane == FX || x.lane == LEAD) x.cut(.15f, sr); } }
  void trigger(const Tone& h0) {
    Tone h = h0; int force = 0; const int sl = h.slot < 0 ? h.lane : h.slot; if (h.syn == S_BALAFON) { h.syn = S_PLUCK; force = 2; } else if (h.syn == S_MARIMBA) { h.syn = S_BELL; force = 2; }
    auto G = [this] { return rng.gauss(); }; auto& d = drift[size_t(sl)]; if (h.idx == 0) d += -.15f * d + .3f * G();
    if (h.syn == S_ACID || h.syn == S_ACIDT) { // 303: uma voz por linha; depois de uma nota com deslize, a próxima não ataca de novo
      SynVoice* o = nullptr; for (auto& w : v) if (w.on && w.slot == sl && (w.syn == S_ACID || w.syn == S_ACIDT) && w.fk <= 0 && w.t < w.gate) o = &w;
      const bool leg = o && acidSl[size_t(sl)]; acidSl[size_t(sl)] = h.slide != 0;
      if (leg) { float cur = o->f * o->bend; o->f = m2f(h.note) * cents(1.6f * G()); o->bend = cur / o->f; o->gate = o->t + std::max(int(.05f * sr), int((h.slide ? h.dur + .03f : std::min(h.dur, .35f)) * sr)); lastF[size_t(sl)] = o->f; return; }
      if (o) o->cut(.006f, sr);
    }
    // baixo e sub são de uma voz só; acorde novo abafa o anterior, como a mão que troca de posição
    if (h.idx == 0) for (auto& o : v) if (o.on && o.slot == sl && o.fk <= 0) { if (h.lane == BASS) o.cut(.010f, sr); else if (h.lane == SUB) o.cut(.014f, sr); else if (h.lane == CHORD) o.cut(.12f, sr); else if (h.lane == LEAD && (h.syn == S_VCHOP || h.syn == S_GO)) o.cut(.02f, sr); }
    SynVoice* b = nullptr; for (auto& o : v) if (!o.on) { b = &o; break; } if (!b) { b = &v[0]; for (auto& o : v) if (o.t - o.gate > b->t - b->gate) b = &o; }
    auto& x = *b; x = SynVoice(); x.on = true; x.lane = h.lane; x.slot = sl; x.syn = h.syn; x.code = h.code; x.rng.s = rng.next() | 1; x.f = m2f(h.note) * cents(2.2f * d + 1.6f * G()); x.hard = clampf(h.vel * (1 + .05f * G()), .2f, 1.35f); x.amp = x.hard * db(synTrim()[size_t(h.syn)]) * h.gain; x.len = h.dur; x.gate = int(h.dur * sr);
    float spread = h.count > 1 ? (float(h.idx) / float(h.count - 1) - .5f) : 0; for (int i = 0; i < 4; ++i) { x.ph[i] = rng.uni(); x.dp[i] = rng.uni(); x.dr[i] = (.12f + .5f * rng.uni()) / sr; }
    auto env = [&](float a, float dec, float s, float rel) { x.att = std::max(1.f, a * sr); x.dk = std::exp(-1 / (std::max(.001f, dec) * sr)); x.sus = s; x.rk = std::exp(-1 / (std::max(.001f, rel) * sr)); };
    auto gateMin = [&](float s) { x.gate = std::max(x.gate, int(s * sr)); }; auto panTo = [&](float p) { p = clampf(p, -1, 1); x.pl = std::sqrt(.5f * (1 - p)) * 1.41421f; x.pr = std::sqrt(.5f * (1 + p)) * 1.41421f; };
    x.bend = 1; if (h.slide && lastF[size_t(sl)] > 0) x.bend = lastF[size_t(sl)] / x.f; lastF[size_t(sl)] = x.f; float sweep = .5f - .5f * std::cos(TAU * phrase); // abre e fecha ao longo de 4 compassos
    switch (h.syn) {
      case S_MOOG: gateMin(.05f); env(.003f, .5f, .8f, .045f); x.cut0 = (420 + 1500 * x.hard * x.hard) * (1 + .35f * sweep) * (1 + .08f * G() + .06f * d); x.cut1 = 190; x.tau = .13f * (1 + .1f * G()); x.q = 1.5f; x.det[0] = -3 + G(); x.det[1] = 4 + G(); x.ph[2] = 0; break;
      case S_DONK: gateMin(.07f); env(.002f, .22f, .5f, .03f); x.d1.set(3.4f * x.hard * (1 + .45f * sweep) * (1 + .1f * G()), .20f * (1 + .1f * G()), sr); x.d2.set(.25f * x.hard, .02f, sr); x.ph[0] = x.ph[1] = 0; break;
      case S_SUPER: gateMin(.1f); env(.003f, .30f, .28f, .09f); x.det[0] = -14 + 2 * G(); x.det[1] = -5 + G(); x.det[2] = 6 + G(); x.det[3] = 15 + 2 * G(); x.cut0 = (1500 + 3800 * sweep) * (.75f + .3f * x.hard) * (1 + .06f * G()); x.cut1 = 420 + 500 * sweep; x.tau = .16f; x.q = 1.25f; panTo(spread * .6f); break;
      case S_SOUL: gateMin(.09f); env(.018f, .6f, .75f, .09f); x.det[0] = -3; x.det[1] = 4; x.vib = 16; x.vr = 5.3f + .25f * G(); x.s[0].set(2300 + 1500 * x.hard, .8f, sr); x.ph[0] = x.ph[1] = 0; break;
      case S_JUNO: gateMin(.25f); env(std::min(.30f * (1 + .15f * G()), h.dur * .6f), 3, .92f, .45f); x.det[0] = -6 + G(); x.det[1] = 6 + G(); x.cut0 = 700 + 2400 * sweep; x.q = 1.0f; x.vib = 2; x.vr = 4.2f + .3f * G(); panTo(spread * .8f); break;
      // baixo ácido (303): filtro de 4 polos que chia; acento abre mais o filtro, fecha mais rápido e soa mais alto; acentos seguidos
      // acumulam (o filtro abre cada vez mais); sem acento o filtro fecha devagar; o deslize é tratado antes (a voz continua)
      case S_ACID: case S_ACIDT: {
        const bool acc = h.vel > 1.05f, hard = h.syn == S_ACIDT; float sw = .35f + 1.15f * sweep; x.code = acc; x.bend = 1; x.gtau = .034f;
        float& cap = accCap[size_t(sl)]; cap *= float(std::exp(-(now - accT[size_t(sl)]) / (.28 * sr))); accT[size_t(sl)] = now; if (acc) cap = std::min(2.2f, cap + 1);
        x.gate = std::max(int(.05f * sr), std::min(x.gate, int((h.slide ? h.dur + .03f : std::min(h.dur, .35f)) * sr)));
        env(.003f, 1.2f, .45f, .008f);
        x.cut1 = (hard ? 330.f : 280.f) + 260 * sw; x.cut0 = std::min(12000.f, (acc ? 3000.f : 1700.f) * (hard ? 1.3f : 1) * sw * (1 + .45f * cap) * (1 + .06f * G() + .05f * d));
        x.tau = acc ? .075f * (1 + .1f * G()) : .16f * (.75f + .5f * sw) * (1 + .1f * G());
        x.q = (acc ? 3.45f : 3.05f) + (hard ? .25f : 0); /* realimentação do filtro (4 = assobia sozinho) */ x.s[2].set(105, .55f, sr);
        x.amp *= (acc ? 1.15f : .87f) * (x.lane == ARP ? .13f : x.lane == LEAD ? .45f : 1.f); /* no agudo o 303 soa muito mais alto que os outros timbres da linha: -18 dB no Arp, -7 no Lead */ x.ph[0] = .5f; /* começa no zero da onda: sem estalo no ataque */ break; }
      // One Shots (tipo NLANES, linha MAXL do motor, direto na mesa)
      case S_HORN: { float l = h.dur; x.gate = int(l * sr); env(.012f, 9, 1, .08f); x.det[0] = -9; x.det[1] = 0; x.det[2] = 9; x.f = 1; x.code = h.code; x.s[0].set(1400 * (1 + .03f * G()), .7f, sr); x.s[1] = x.s[0]; panTo(.15f * G()); break; }
      case S_SIREN: x.gate = int(1.8f * sr); env(.04f, 9, 1, .1f); x.f = 620 * (1 + .02f * G()); x.s[0].set(2800, .7f, sr); x.s[1] = x.s[0]; break;
      case S_LASER: x.gate = int(.24f * sr); env(.001f, .24f / 5, 0, .02f); x.f = 3200 * (1 + .04f * G()); panTo(h.code ? .35f : -.35f); break;
      case S_REWIND: x.gate = int(.95f * sr); env(.05f, 9, 1, .06f); x.s[0].set(600, 1.5f, sr); x.s[1].set(2500, .7f, sr); x.s[2] = x.s[0]; break;
      case S_SAMPLE: { const Audio* a = smp->get(h.code ? "crash" : "letsgo"); x.ra.start(a, 1 + .01f * G(), sr); x.rb.start(a, 1.004f * (1 + .01f * G()), sr, 2); x.gate = a ? int(double(a->size()) / a->sr * sr) : 1; env(.002f, 99, 1, .05f); break; }
      case S_ORGL: gateMin(.07f); env(.003f, .12f, .8f, .05f); x.d1.set(1, .5f, sr); x.d2.set(.12f * x.hard, .012f, sr); x.s[0].set(3800 + 1500 * x.hard, .7f, sr); x.s[1].set(3000, 1.f, sr); x.ph[0] = 0; panTo(spread * .4f); break;
      case S_ORGB: gateMin(.08f); env(.003f, .08f, .86f, .042f); x.d1.set(1, .35f, sr); x.d2.set(.10f * x.hard * (1 + .3f * G()), .012f, sr); x.s[0].set(2500 * (1 + .08f * G()), .7f, sr); x.s[1].set(2400, 1.f, sr); x.ph[0] = 0; break;
      case S_SAWB: gateMin(.06f); env(.005f, .3f, .95f, .045f); x.cut0 = 1350 * (.8f + .35f * x.hard) * (1 + .07f * G() + .05f * d); x.cut1 = 175; x.tau = .055f * (1 + .08f * G()); x.q = 1.9f; x.ph[1] = 0; break;
      case S_PLKB: x.gate = std::min(std::max(x.gate, int(.06f * sr)), int(.4f * sr)); env(.003f, .3f, .95f, .038f); x.cut0 = 2500 * (.75f + .35f * x.hard) * (1 + .08f * G() + .06f * d); x.cut1 = 140; x.tau = .038f * (1 + .1f * G()); x.q = 1.8f; break;
      case S_ROLO: { const int bv = std::max(1, synVer().bass); x.code = bv; gateMin(.06f); env(.004f, .35f, .85f, .05f); x.ph[0] = x.ph[1] = 0; x.det[0] = 0; x.det[1] = 3 + G(); /* baixo macio (Túnel e Pista) */
        if (bv == 1) { x.cut0 = x.cut1 = 900; x.q = .7f; x.tau = 1; x.d1.set(.45f * x.hard, .1f, sr); }
        else if (bv == 2) { x.cut0 = 650 * (.8f + .35f * x.hard) * (1 + .06f * G() + .05f * d); x.cut1 = 120; x.tau = .07f * (1 + .1f * G()); x.q = .9f; }
        else { x.cut0 = x.cut1 = 1500; x.q = .7f; x.tau = 1; x.d1.set(1.6f * x.hard * (1 + .1f * G()), .05f, sr); }
        break; }
      case S_808: gateMin(.1f); env(.002f, .9f, .6f, .06f); x.gtau = .06f; x.ph[0] = 0; x.d1.set(1.3f * (.7f + .3f * x.hard), .028f * (1 + .1f * G()), sr); x.d2.set(.5f * x.hard, .004f, sr); x.s[0].set(2600, .7f, sr); x.s[1].set(28, .7f, sr); break;
      case S_CUMBIA: gateMin(.08f); env(.006f, .9f, .8f, .07f); x.det[0] = -5 + G(); x.det[1] = 6 + G(); x.vib = 24; x.vr = 5.6f + .3f * G(); x.gtau = .045f; if (!h.slide && h.vel > 1.05f) { x.bend = cents(-100); x.gtau = .07f; } x.s[0].set(3400 + 1200 * x.hard, .8f, sr); x.s[1].set(1250, 1.6f, sr); panTo(.05f * G()); break;
      case S_TUIM: gateMin(.05f); env(.001f, (std::min(h.dur, .3f) + .06f) / 4, 0, .03f); x.ph[0] = 0; x.d1.set(1.6f * (1 + .08f * G()), .03f, sr); x.s[0].set(6500, .7f, sr); panTo(.15f * G()); break;
      case S_SUB: gateMin(.08f); env(.007f, 1, 1, .022f); x.ph[0] = 0; x.f = m2f(h.note) * cents(.6f * G()); x.s[0].set(240, .7f, sr); break;
      case S_M1: gateMin(.08f); env(.003f, .06f, .6f, .035f); x.d1.set(1, .35f, sr); x.d2.set(.09f * x.hard * (1 + .3f * G()), .012f, sr); x.s[0].set((4300 + 900 * x.hard) * (1 + .06f * G()), .7f, sr); x.s[1].set(3000, 1.f, sr); panTo(spread * .5f); break;
      case S_PIANO: {
        x.np = 14; x.e = 1; float B = .00032f * std::pow(x.f / 261.f, 1.2f); float T = 5.2f * std::pow(261.f / x.f, .45f); int n = 0;
        for (int i = 1; i <= 14; ++i) { float fk = float(i) * x.f * std::sqrt(1 + B * float(i * i)); if (fk > 15000) break; float a = std::fabs(std::sin(PI * float(i) * .127f)) * std::exp(-float(i - 1) * (.30f - .11f * std::min(1.2f, x.hard))) * (1 + .1f * G()) * (i == 1 ? 1.35f : 1.f); for (int c = 0; c < 2; ++c) { float ff = fk * cents((c ? 1 : -1) * (.5f + .5f * rng.uni())), w = TAU * ff / sr, p0 = .3f * rng.bi(); x.pr_[n] = a * std::sin(p0); x.pi_[n] = a * std::cos(p0); x.wc[n] = std::cos(w); x.ws[n] = std::sin(w); x.pk[n] = std::exp(-6.9f / (T / (1 + .33f * float(i)) * sr)); ++n; } }
        x.np = n; gateMin(.85f + .25f * rng.uni()); env(.0015f, 9, 1, .16f); x.d2.set(.5f * x.hard * (1 + .2f * G()), .022f, sr); x.s[0].set(1300 * (1 + .1f * G()), .9f, sr); panTo(spread * .7f + .05f * G()); break; }
      case S_DUB: x.gate = int(.16f * sr * (1 + .06f * G())); env(.004f, .07f, .25f, .05f); x.det[0] = -7; x.det[1] = 7; x.cut0 = 1500 * (1 + .10f * G() + .12f * d); x.cut1 = 360; x.tau = .075f; x.q = 1.4f; panTo(spread * .5f); break;
      case S_KEYS: gateMin(.3f); env(.003f, 1.1f, .42f, .13f); x.d1.set(.5f + 1.15f * x.hard * (1 + .12f * G()), 3.2f, sr); x.d2.set(.10f * x.hard * x.hard * (1 + .2f * G()), .28f, sr); x.ph[0] = x.ph[1] = 0; panTo(spread * .35f); break;
      case S_STR: gateMin(.25f); env(std::min(.24f * (1 + .15f * G()), h.dur * .7f), 2, .92f, .24f); x.det[0] = -12 + 2 * G(); x.det[1] = 1.5f * G(); x.det[2] = 12 + 2 * G(); x.cut0 = 3500 + 400 * G(); x.q = .7f; x.vib = 5.5f; x.vr = 4.7f + .35f * G(); panTo(spread * .6f); break;
      case S_WARM: gateMin(.25f); env(std::min(.55f * (1 + .12f * G()), h.dur * .7f), 3, .95f, .42f); x.det[0] = -7 + G(); x.det[1] = 7 + G(); x.cut0 = 620; x.cut1 = 1750; x.q = .8f; x.vib = 1.5f; x.vr = 3.2f + .4f * G(); panTo(spread * .5f); break;
      case S_CHOIR: gateMin(.25f); env(std::min(.42f * (1 + .2f * G()), h.dur * .7f), 3, .95f, .38f); x.det[0] = -6 + 2 * G(); x.det[1] = 6 + 2 * G(); x.vib = 9; x.vr = 5.1f + .5f * G(); panTo(spread * .8f); break;
      case S_SWELL: gateMin(.3f); env(std::max(.3f, h.dur * .85f), 3, 1, .12f); x.det[0] = -10 + G(); x.det[1] = 10 + G(); x.cut0 = 250; x.cut1 = 5200; x.q = 1.1f; x.vib = 2; x.vr = 4; panTo(spread * .7f); break;
      case S_PLUCK: if (const int pv = force ? force : synVer().pluck) { gateMin(.05f); x.code = pv; x.det[0] = -4 + G(); x.det[1] = 4 + G(); panTo(.25f * std::sin(lfo * 2.3f + 1) + .1f * G());
        if (pv == 1) { env(.004f, (h.dur + .18f) / 4.5f, 0, .07f); x.cut0 = (1500 + 900 * x.hard * x.hard) * (1 + .2f * std::sin(lfo) + .06f * G()); x.cut1 = 300; x.tau = (.12f + h.dur * .4f) / 2.6f; x.q = .75f; } /* macio: triângulo, filtro sem ressonância */
        else if (pv == 2) { env(.001f, (h.dur + .2f) / 5, 0, .06f); x.cut0 = x.cut1 = 5200; x.tau = 1; x.q = .7f; x.d1.set(.55f * x.hard, .09f, sr); x.d2.set(.22f * x.hard, .035f, sr); x.d3.set(.5f * x.hard, .005f, sr); x.s[2].set(2600 * (1 + .1f * G()), 1.4f, sr); x.ph[0] = x.ph[1] = 0; } /* madeira: batida de baqueta */
        else { env(.003f, (h.dur + .2f) / 4.2f, 0, .08f); x.cut0 = (1100 + 1300 * x.hard * x.hard) * (1 + .15f * std::sin(lfo) + .06f * G()); x.cut1 = 220; x.tau = (.16f + h.dur * .4f) / 2.2f; x.q = 1.05f; } /* analógico abafado */
        x.amp *= db(pv == 3 ? PLUCK3_DB : 0.f); break; }
        gateMin(.05f); env(.002f, (h.dur + .14f) / 5.2f, 0, .05f); x.det[0] = -5 + G(); x.det[1] = 5 + G(); x.cut0 = (3300 + 2300 * x.hard * x.hard) * (1 + .28f * std::sin(lfo) + .07f * G()); x.cut1 = 380; x.tau = (.1f + h.dur * .35f) / 2.6f; x.q = 1.7f; panTo(.28f * std::sin(lfo * 2.3f + 1) + .12f * G()); break;
      case S_BELL: case S_FM: { float dd = h.syn == S_BELL ? .2f : std::max(h.dur, .4f); x.gate = int((dd + .9f) * sr); env(.003f, (dd + .8f) / 6.5f, 0, .1f); x.d1.set(1.9f * (.6f + .4f * x.hard) * (1 + .12f * G()), .85f, sr); x.d2.set(.25f, .18f, sr); x.ph[0] = x.ph[1] = x.ph[2] = 0; panTo((h.syn == S_BELL ? .4f : .2f) * rng.bi()); const int bv = h.syn == S_BELL ? (force ? force : synVer().bell) : synVer().fm; x.code = bv;
        if (bv && h.syn == S_BELL) { x.s[0].set(bv == 2 ? 6000.f : 8000.f, .7f, sr); x.s[2].set(5000 * (1 + .1f * G()), 1.5f, sr);
          if (bv == 1) { x.d1.set(.5f * x.hard, .45f, sr); x.d2.set(.25f * x.hard, .12f, sr); x.d3.set(.3f * x.hard, .004f, sr); } /* vidro */
          else if (bv == 2) { env(.001f, (dd + .35f) / 5.5f, 0, .08f); x.d1.set(.4f * x.hard, .07f, sr); x.d2.set(.12f * x.hard, .02f, sr); x.d3.set(.25f * x.hard, .003f, sr); } /* marimba */
          else { x.d1.set(.9f * (.6f + .4f * x.hard) * (1 + .1f * G()), .35f, sr); } } /* fm redondo */
        if (bv && h.syn == S_FM) { x.s[0].set(bv == 2 ? 4500.f : 9000.f, .7f, sr);
          if (bv == 1) { x.d1.set(.04f, .025f, sr); x.d2.set(.15f * x.hard, .15f, sr); } /* bleep puro */
          else if (bv == 2) x.d1.set(1.4f * (.6f + .4f * x.hard) * (1 + .1f * G()), .12f, sr); /* metal macio */
          else x.d1.set(.7f * (.6f + .4f * x.hard) * (1 + .1f * G()), .5f, sr); } /* vidro */
        if (bv) x.amp *= db(h.syn == S_BELL ? (bv == 1 ? BELL1_DB : force ? MARIMBA_DB : 0.f) : (bv == 2 ? FM2_DB : 0.f)); /* versão nova no volume da antiga */
        break; }
      case S_LPLUCK: gateMin(.1f); env(.003f, (h.dur + .12f) / 5, 0, .05f); x.det[0] = -4 + G(); x.det[1] = 4 + G(); x.cut0 = 3600 * (.7f + .35f * x.hard) * (1 + .08f * G()); x.cut1 = 650; x.tau = .065f; x.q = 1.1f; panTo(.08f * G()); break;
      case S_VCHOP: case S_GO: {
        static const float SL[5][2] = { { 0, .2f }, { .27f, .13f }, { .49f, .14f }, { .63f, .09f }, { .71f, .17f } }; bool go = h.syn == S_GO; float off = go ? .71f : SL[h.step % 5][0], ln = go ? .52f : SL[h.step % 5][1], rate = std::pow(2.f, (h.note - (go ? 67 : 62)) / 12) * cents(5 * G());
        const Audio* a = smp->get("letsgo"); float real = ln / rate, dd = std::min(real, std::max(.07f, h.dur * 1.15f)); x.gate = int(dd * sr); env(.004f, 9, 1, .02f); off += .004f * rng.uni(); x.ra.start(a, rate, sr, off * (a ? a->sr : 1)); x.rb.start(a, rate * cents(9 + 2 * G()), sr, (off + .003f) * (a ? a->sr : 1)); x.s[0].set(190, .7f, sr); x.s[1].set(190, .7f, sr); x.s[2].set(2700 * (1 + .12f * G()), .8f, sr); x.s[3].set(2700 * (1 + .12f * G()), .8f, sr); x.s[4].set(7500 + 2500 * x.hard, .7f, sr); x.s[5] = x.s[4]; break; }
      case S_RISER: x.gate = int(h.dur * sr); env(.01f, 99, 1, .02f); for (int i = 0; i < 2; ++i) x.s[i].set(220, 1.6f, sr); break;
      case S_IMPACT: x.gate = int(2.4f * sr); env(.0008f, 99, 1, .1f); x.f = 112 * (1 + .02f * G()); x.d1.set(1, 2.0f, sr); x.d2.set(.5f, 1.6f, sr); x.ph[0] = 0; x.ra.start(smp->get("crash"), .86f * (1 + .02f * G()), sr); break;
      case S_DOWN: x.len = std::min(h.dur, 3.5f); x.gate = int(x.len * sr); env(.002f, 99, 1, .02f); break;
      default: x.len = std::min(h.dur, 60 / bpm * 4); x.gate = int(x.len * sr); env(.004f, 99, 1, .01f); { const Audio* a = crashRev.size() ? &crashRev : nullptr; x.ra.start(a, 1, sr, a ? std::max(0.0, double(a->size()) - double(x.len) * a->sr) : 0); } x.s[0].set(3800, .7f, sr); x.s[1] = x.s[0]; x.s[2].set(900, .7f, sr); x.s[3] = x.s[2]; break;
    }
  }
  // atraso em amostras até uma nota do tipo "reverse" começar (ela termina na virada)
  float startDelay(const Tone& h) const { return h.syn == S_REV ? std::max(0.f, h.dur - std::min(h.dur, 60 / bpm * 4)) : 0; }
  void tick(int n) { now += n; lfo += TAU * float(n) * bpm / 60 / 4 / 7.3f / sr; if (lfo > 1e4f) lfo -= TAU * 1591; }
  // devolve o que vai para o eco em el/er
  void render(int slot, float* L, float* R, float* eL, float* eR, int n) { for (auto& x : v) if (x.on && x.slot == slot) voice(x, L, R, eL, eR, n); }
private:
  void control(SynVoice& x) { // a cada 16 amostras: filtros, afinação e deriva
    float t = float(x.t) / sr, vb = 0; if (x.vib > 0) { x.vp += TAU * x.vr * 16 / sr; if (x.vp > TAU) x.vp -= TAU; vb = x.vib * std::sin(x.vp) * clampf((t - .25f) / .6f, 0, 1); }
    for (int i = 0; i < 3; ++i) { x.dp[i] += x.dr[i] * 16; if (x.dp[i] > 1) x.dp[i] -= 1; x.inc[i] = x.f * x.bend * cents(x.det[i] + vb + (x.lane == PAD ? 4.f : 1.2f) * std::sin(TAU * x.dp[i])) / sr; }
    x.bend = 1 + (x.bend - 1) * std::exp(-16 / (x.gtau * sr)); if (x.syn == S_SUPER) x.inc[3] = x.f * cents(x.det[3]) / sr; float c = 1000;
    switch (x.syn) {
      case S_SAWB: case S_PLKB: case S_DUB: case S_PLUCK: case S_LPLUCK: case S_MOOG: case S_SUPER: case S_ACID: case S_ACIDT: case S_ROLO: c = x.cut1 * std::pow(x.cut0 / x.cut1, std::exp(-t / x.tau)); x.s[0].set(c, x.q, sr); x.s[1].set(c, x.q, sr); if (x.syn == S_MOOG) x.s[2].set(c * 1.2f, .6f, sr); if (x.syn == S_ACID || x.syn == S_ACIDT) { float g = std::tan(PI * clampf(c, 20.f, sr * .45f) / sr); x.lg = g / (1 + g); } break;
      case S_JUNO: c = x.cut0 * (1 + .18f * std::sin(TAU * x.dp[1])); x.s[0].set(c, x.q, sr); x.s[1].set(c, x.q, sr); x.s[2].set(130, .7f, sr); x.s[3].set(130, .7f, sr); break;
      case S_STR: c = x.cut0 * (1 + .14f * std::sin(TAU * x.dp[0])); x.s[0].set(c, x.q, sr); x.s[1].set(c, x.q, sr); x.s[2].set(150, .7f, sr); x.s[3].set(150, .7f, sr); break;
      case S_WARM: c = x.cut0 + (x.cut1 - x.cut0) * std::min(1.f, t / (x.len * .7f)); c *= 1 + .12f * std::sin(TAU * x.dp[1]); x.s[0].set(c, x.q, sr); x.s[1].set(c, x.q, sr); break;
      case S_SWELL: c = x.cut0 * std::pow(x.cut1 / x.cut0, std::min(1.f, float(x.t) / x.att)); x.s[0].set(c, x.q, sr); x.s[1].set(c, x.q, sr); break;
      case S_CHOIR: { float w = .5f + .5f * std::sin(TAU * (x.dp[2] + t * .05f)); const float A[4] = { 780, 1180, 2750, 3500 }, O[4] = { 470, 830, 2600, 3300 }; for (int i = 0; i < 4; ++i) x.s[i].set(A[i] + (O[i] - A[i]) * w, i < 2 ? 5.f : 8.f, sr); break; }
      case S_RISER: { float u = std::min(1.f, t / x.len); c = 220 * std::pow(43.f, u); x.s[0].set(c, 1.6f, sr); x.s[1].set(c * 1.04f, 1.6f, sr); x.s[2].set(250, .7f, sr); x.inc[0] = 90 * std::pow(12.2f, u) / sr; x.inc[1] = x.inc[0] * 1.006f; break; }
      case S_DOWN: { float u = std::min(1.f, t / x.len); c = 9000 * std::pow(.02f, u); x.s[0].set(c, 1.5f, sr); x.s[1].set(c * .96f, 1.5f, sr); break; }
      case S_IMPACT: c = 300 + 4700 * std::exp(-t / .4f); x.s[0].set(c, .7f, sr); x.s[1].set(c, .7f, sr); break;
      default: break;
    }
  }
  void adv(SynVoice& x, int i) { x.ph[i] += x.inc[i]; if (x.ph[i] >= 1) x.ph[i] -= 1; }
  void voice(SynVoice& x, float* L, float* R, float* eL, float* eR, int n) {
    const bool ech = x.syn == S_DUB || x.syn == S_VCHOP || x.syn == S_GO || x.syn == S_FM || x.syn == S_LPLUCK || x.syn == S_SUPER || x.syn == S_SIREN || x.syn == S_SOUL || x.syn == S_ORGL || x.syn == S_PLUCK || x.syn == S_BELL || x.syn == S_TUIM || x.syn == S_CUMBIA; const float es = x.syn == S_DUB ? .75f : x.syn == S_SUPER ? .42f : x.syn == S_SOUL || x.syn == S_PLUCK ? .30f : x.syn == S_ORGL ? .16f : x.syn == S_GO || x.syn == S_VCHOP ? .34f : .22f;
    for (int i = 0; i < n; ++i) {
      if ((x.t & 15) == 0) control(x);
      if (x.t < x.gate) { if (float(x.t) < x.att) x.e = std::min(1.f, float(x.t + 1) / x.att); else x.e = x.sus + (x.e - x.sus) * x.dk; } else { x.e *= x.rk; }
      if (x.t > int(x.att) && x.e < 2e-4f) { x.on = false; return; }
      float l = 0, r = 0; const float w = x.f / sr;
      switch (x.syn) {
        case S_MOOG: { adv(x, 0); adv(x, 1); x.ph[2] += x.f * x.bend / sr; if (x.ph[2] >= 1) x.ph[2] -= 1; x.s[0].run(std::tanh((saw(x.ph[0], x.inc[0]) * .7f + sqr(x.ph[1], x.inc[1]) * .5f) * 1.3f)); x.s[2].run(x.s[0].lp); l = r = std::tanh((x.s[2].lp * 1.1f + .75f * std::sin(TAU * x.ph[2])) * 1.25f) * x.e; break; }
        case S_DONK: { float ff = x.f * x.bend / sr; x.ph[0] += ff; if (x.ph[0] >= 1) x.ph[0] -= 1; float a = TAU * x.ph[0], I = x.d1.next(); float y = std::sin(a + I * std::sin(a * 2 + .4f * I * std::sin(a))) * .7f + .6f * std::sin(a) + x.rng.bi() * x.d2.next(); l = r = std::tanh(y * 1.5f) * x.e; break; }
        case S_SUPER: { for (int k = 0; k < 4; ++k) adv(x, k); float a = saw(x.ph[0], x.inc[0]), b = saw(x.ph[1], x.inc[1]), c = saw(x.ph[2], x.inc[2]), d = saw(x.ph[3], x.inc[3]); x.s[0].run(a + .8f * b + .6f * c + .2f * d); x.s[1].run(d + .8f * c + .6f * b + .2f * a); l = std::tanh(x.s[0].lp * .5f) * 2 * x.e; r = std::tanh(x.s[1].lp * .5f) * 2 * x.e; break; }
        case S_SOUL: { adv(x, 0); adv(x, 1); float tri = 1 - 4 * std::fabs(x.ph[0] - .5f), y = tri + .35f * saw(x.ph[1], x.inc[1]) + .04f * x.rng.bi(); x.s[0].run(std::tanh(y * 1.3f)); l = r = x.s[0].lp * x.e; break; }
        case S_JUNO: { adv(x, 0); adv(x, 1); float pw = .5f + .32f * std::sin(TAU * x.dp[2]), q = x.ph[0] + pw; if (q >= 1) q -= 1; float pu = saw(x.ph[0], x.inc[0]) - saw(q, x.inc[0]), sw2 = saw(x.ph[1], x.inc[1]); x.s[0].run(pu + .5f * sw2); x.s[1].run(.6f * pu + .9f * sw2); x.s[2].run(x.s[0].lp); x.s[3].run(x.s[1].lp); l = x.s[2].hp * x.e; r = x.s[3].hp * x.e; break; }
        case S_ORGL: { x.ph[0] += w; if (x.ph[0] >= 1) x.ph[0] -= 1; float a = TAU * x.ph[0], rot = std::sin(TAU * 6.1f * float(x.t) / sr), y = std::sin(a + .05f * rot) + .7f * std::sin(2 * a) + .55f * std::sin(3 * a) + (x.f * 4 < 16000 ? .4f * std::sin(4 * a) : 0) * x.d1.next() + (x.f * 8 < 16000 ? .18f * std::sin(8 * a) : 0); x.s[1].run(x.rng.bi()); x.s[0].run(y * .6f + x.s[1].bp * x.d2.next() * 8); float z = std::tanh(x.s[0].lp * 1.1f) * x.e; l = z * (1 + .18f * rot); r = z * (1 - .18f * rot); break; }
        case S_ACID: case S_ACIDT: { const float fw = x.f * x.bend / sr; x.ph[0] += fw; if (x.ph[0] >= 1) x.ph[0] -= 1; float y = saw(x.ph[0], fw), G1 = x.lg, B1 = 1 - G1, k = x.q;
          float S = B1 * (G1 * G1 * G1 * x.ld[0] + G1 * G1 * x.ld[1] + G1 * x.ld[2] + x.ld[3]), u = std::tanh((y - k * S) / (1 + k * G1 * G1 * G1 * G1));
          for (int j = 0; j < 4; ++j) { float vv = (u - x.ld[j]) * G1, o = vv + x.ld[j]; x.ld[j] = o + vv; u = o; }
          x.s[2].run(u); float z = x.syn == S_ACIDT ? std::tanh(x.s[2].hp * 7.f) * .45f : std::tanh(x.s[2].hp * 4.5f) * .5f; /* corte do grave antes e saturação por último: segura os picos da ressonância em cada volta da onda (o Acid Techno, mais sujo) */ l = r = z * x.e; break; } /* como no original, o grave cai quando a ressonância sobe; e um corte abaixo de ~105 Hz deixa o fundo para o Sub e o bumbo */
        case S_HORN: { float t = float(x.t) / sr, ln = float(x.gate) / sr, bend = x.code ? 1.02f - .08f * std::min(1.f, t / ln) : 1.02f - .02f * std::min(1.f, t / ln); static const float FR[3] = { 415, 554, 698 }; float y = 0; for (int k = 0; k < 3; ++k) { x.ph[k] += FR[k] * bend * cents(x.det[k]) / sr; if (x.ph[k] >= 1) x.ph[k] -= 1; y += saw(x.ph[k], FR[k] / sr); } x.s[0].run(std::tanh(y * 1.6f)); x.s[1].run(std::tanh(y * 1.5f + .05f)); l = x.s[0].bp * x.e * 1.4f; r = x.s[1].bp * x.e * 1.4f; break; }
        case S_SIREN: { float t = float(x.t) / sr, rate = 2.5f + 4.5f * t / 1.8f; x.vp += TAU * rate / sr; if (x.vp > TAU) x.vp -= TAU; float tri = 2 / PI * std::asin(std::sin(x.vp)), f = x.f + 320 * tri; x.ph[0] += f / sr; if (x.ph[0] >= 1) x.ph[0] -= 1; float y = sqr(x.ph[0], f / sr); x.s[0].run(y); x.s[1].run(y); l = x.s[0].lp * x.e * .45f; r = x.s[1].lp * x.e * .45f; break; }
        case S_LASER: { float t = float(x.t) / sr, f = x.f * std::pow(120 / x.f, std::min(1.f, t / .22f)); x.ph[0] += f / sr; if (x.ph[0] >= 1) x.ph[0] -= 1; l = r = saw(x.ph[0], f / sr) * x.e * .5f; break; }
        case S_REWIND: { float t = float(x.t) / sr, f = t < .3f ? 180 * std::pow(1400.f / 180, t / .3f) : 1400 * std::pow(60.f / 1400, std::min(1.f, (t - .3f) / .6f)); x.ph[0] += f / sr; if (x.ph[0] >= 1) x.ph[0] -= 1; if ((x.t & 15) == 0) { float bf = t < .3f ? 600 * std::pow(5.f, t / .3f) : 3000 * std::pow(200.f / 3000, std::min(1.f, (t - .3f) / .6f)); x.s[0].set(bf, 1.5f, sr); x.s[2].set(bf * 1.03f, 1.5f, sr); } float y = saw(x.ph[0], f / sr), n = x.rng.bi(); x.s[0].run(y); x.s[2].run(y * .9f); x.s[1].run(n); float dk = std::exp(-t * 3); l = (x.s[0].bp * .9f + x.s[1].hp * .25f * dk) * x.e; r = (x.s[2].bp * .9f + x.s[1].hp * .25f * dk) * x.e; break; }
        case S_SAMPLE: { float a, b, c, d; x.ra.next(a, b); x.rb.next(c, d); l = (a * .8f + c * .3f) * x.e; r = (b * .3f + d * .8f) * x.e; if (x.ra.done()) x.gate = std::min(x.gate, x.t); break; }
        case S_ORGB: case S_M1: { x.ph[0] += w; if (x.ph[0] >= 1) x.ph[0] -= 1; float a = TAU * x.ph[0], s1 = std::sin(a), c1 = std::cos(a), s2 = 2 * s1 * c1, c2 = 1 - 2 * s1 * s1, s3 = s2 * c1 + c2 * s1, c3 = c2 * c1 - s2 * s1, s4 = 2 * s2 * c2, c4 = 1 - 2 * s2 * s2, s6 = 2 * s3 * c3, s8 = 2 * s4 * c4, dk = .42f + .58f * x.d1.next() * std::min(1.2f, x.hard); if (x.f * 8 > 18000) s8 = 0;
          float y = s1 + dk * (.75f * s2 + .48f * s3 + .34f * s4 + .18f * s6 + (x.syn == S_M1 ? .13f * s8 : 0)); x.s[1].run(x.rng.bi()); x.s[0].run(y + x.s[1].bp * x.d2.next() * 8); l = r = std::tanh(x.s[0].lp * (x.syn == S_ORGB ? 1.15f : .75f)) * x.e; break; }
        case S_SAWB: { adv(x, 0); x.ph[1] += w; if (x.ph[1] >= 1) x.ph[1] -= 1; x.s[0].run(saw(x.ph[0], x.inc[0]) * .8f); x.s[1].run(x.s[0].lp); l = r = std::tanh((x.s[1].lp + .75f * std::sin(TAU * x.ph[1])) * 1.5f) * x.e; break; }
        case S_PLKB: { adv(x, 0); x.ph[1] += w * .5f; if (x.ph[1] >= 1) x.ph[1] -= 1; x.s[0].run(saw(x.ph[0], x.inc[0]) * .75f + sqr(x.ph[1], w * .5f) * .6f); l = r = std::tanh(x.s[0].lp * 1.8f) * x.e; break; }
        case S_ROLO: { adv(x, 0); adv(x, 1); const float a = TAU * x.ph[0]; float y;
          if (x.code == 2) { x.s[0].run(saw(x.ph[0], x.inc[0]) * .8f); x.s[1].run(x.s[0].lp); y = std::tanh((x.s[1].lp + .7f * std::sin(a)) * 1.1f); }
          else { y = x.code == 1 ? std::tanh((std::sin(a) + x.d1.next() * std::sin(2 * a) + .25f * (1 - 4 * std::fabs(x.ph[1] - .5f))) * 1.1f) : std::tanh((.8f * std::sin(a + x.d1.next() * std::sin(a)) + .4f * std::sin(a)) * 1.1f); x.s[0].run(y); y = x.s[0].lp; }
          l = r = y * x.e; break; }
        case S_808: { const float fw = x.f * x.bend * (1 + x.d1.next()) / sr; x.ph[0] += fw; if (x.ph[0] >= 1) x.ph[0] -= 1; float y = std::sin(TAU * x.ph[0]) + x.d2.next() * x.rng.bi() * .3f; y = std::tanh(y * 2.4f) * .8f; x.s[0].run(y); x.s[1].run(x.s[0].lp); l = r = x.s[1].hp * x.e; break; } /* saturação: o 808 aparece também em caixa pequena; corte abaixo de 28 Hz */
        case S_CUMBIA: { adv(x, 0); adv(x, 1); float y = sqr(x.ph[0], x.inc[0]) * .55f + saw(x.ph[1], x.inc[1]) * .5f; x.s[0].run(y); x.s[1].run(y); l = r = std::tanh((x.s[0].lp + .5f * x.s[1].bp) * 1.2f) * x.e; break; }
        case S_TUIM: { const float fw = x.f * (1 + x.d1.next()) / sr; x.ph[0] += fw; if (x.ph[0] >= 1) x.ph[0] -= 1; const float a = TAU * x.ph[0]; x.s[0].run(std::sin(a) + .25f * std::sin(2 * a)); l = r = x.s[0].lp * x.e; break; }
        case S_SUB: { x.ph[0] += w; if (x.ph[0] >= 1) x.ph[0] -= 1; float y = std::sin(TAU * x.ph[0]); y = std::tanh(1.25f * y + .10f * y * y); x.s[0].run(y); l = r = x.s[0].lp * x.e; break; }
        case S_PIANO: { for (int k = 0; k < x.np; ++k) { float a = x.pr_[k] * x.wc[k] - x.pi_[k] * x.ws[k], b = x.pi_[k] * x.wc[k] + x.pr_[k] * x.ws[k]; x.pr_[k] = a * x.pk[k]; x.pi_[k] = b * x.pk[k]; ((k & 1) ? r : l) += a; } x.s[0].run(x.rng.bi()); float h = x.s[0].bp * x.d2.next(); l = (l + .35f * r + h) * x.e; r = (r + .25f * l + h) * x.e; l *= .8f; break; }
        case S_DUB: { adv(x, 0); adv(x, 1); x.s[0].run(saw(x.ph[0], x.inc[0])); x.s[1].run(saw(x.ph[1], x.inc[1])); l = (x.s[0].lp + .4f * x.s[1].lp) * x.e; r = (x.s[1].lp + .4f * x.s[0].lp) * x.e; break; }
        case S_KEYS: { x.ph[0] += w; if (x.ph[0] >= 1) x.ph[0] -= 1; float a = TAU * x.ph[0], tn = x.f * 14 < 15000 ? std::sin(14.02f * a) * x.d2.next() : 0; float y = std::sin(a + x.d1.next() * std::sin(a)) + tn; y = y + .14f * y * y; float tr = .16f * std::sin(TAU * 4.4f * float(x.t) / sr + 1); l = y * x.e * (1 + tr); r = y * x.e * (1 - tr); break; }
        case S_STR: { for (int k = 0; k < 3; ++k) adv(x, k); float a = saw(x.ph[0], x.inc[0]), b = saw(x.ph[1], x.inc[1]), c = saw(x.ph[2], x.inc[2]); x.s[0].run(a + .7f * b + .25f * c); x.s[1].run(c + .7f * b + .25f * a); x.s[2].run(x.s[0].lp); x.s[3].run(x.s[1].lp); l = x.s[2].hp * x.e; r = x.s[3].hp * x.e; break; }
        case S_WARM: { adv(x, 0); adv(x, 1); float a = saw(x.ph[0], x.inc[0]), b = 1 - 4 * std::fabs(x.ph[1] - .5f); x.s[0].run(a + .8f * b); x.s[1].run(a * .8f + b * 1.1f); l = x.s[0].lp * x.e; r = x.s[1].lp * x.e; break; }
        case S_CHOIR: { adv(x, 0); adv(x, 1); float y = saw(x.ph[0], x.inc[0]) + saw(x.ph[1], x.inc[1]) + .12f * x.rng.bi(); const float A[4] = { 1, .62f, .13f, .05f }; float o = 0, p = 0; for (int k = 0; k < 4; ++k) { x.s[k].run(y); o += x.s[k].bp * A[k] / x.s[k].k * .2f; p += (k & 1 ? -1.f : 1.f) * x.s[k].bp * A[k] * .05f; } l = (o + p) * x.e; r = (o - p) * x.e; break; }
        case S_SWELL: { adv(x, 0); adv(x, 1); x.s[0].run(saw(x.ph[0], x.inc[0])); x.s[1].run(saw(x.ph[1], x.inc[1])); l = (x.s[0].lp + .3f * x.s[1].lp) * x.e; r = (x.s[1].lp + .3f * x.s[0].lp) * x.e; break; }
        case S_PLUCK: if (x.code) { adv(x, 0); adv(x, 1);
            if (x.code == 1) { float a = 1 - 4 * std::fabs(x.ph[0] - .5f), b = 1 - 4 * std::fabs(x.ph[1] - .5f); x.s[0].run(a + .3f * saw(x.ph[1], x.inc[1])); x.s[1].run(b + .3f * saw(x.ph[0], x.inc[0])); l = (x.s[0].lp + .3f * x.s[1].lp) * x.e; r = (x.s[1].lp + .3f * x.s[0].lp) * x.e; }
            else if (x.code == 2) { float a = TAU * x.ph[0], y = std::sin(a) + x.d1.next() * std::sin(2 * a) + (x.f * 3 < 18000 ? x.d2.next() * std::sin(3 * a) : 0) + .3f * std::sin(TAU * x.ph[1]); x.s[2].run(x.rng.bi()); y += x.s[2].bp * x.d3.next(); x.s[0].run(y * .7f); l = r = x.s[0].lp * x.e; }
            else { x.s[0].run(saw(x.ph[0], x.inc[0]) + .6f * sqr(x.ph[1], x.inc[1])); x.s[1].run(saw(x.ph[1], x.inc[1]) + .6f * sqr(x.ph[0], x.inc[0])); l = std::tanh(x.s[0].lp * 1.2f) / 1.2f * x.e; r = std::tanh(x.s[1].lp * 1.2f) / 1.2f * x.e; }
            break; }
          { adv(x, 0); adv(x, 1); x.s[0].run(saw(x.ph[0], x.inc[0])); x.s[1].run(saw(x.ph[1], x.inc[1])); l = (x.s[0].lp + .5f * x.s[1].lp) * x.e; r = (x.s[1].lp + .5f * x.s[0].lp) * x.e; break; }
        case S_LPLUCK: { adv(x, 0); adv(x, 1); float a = 1 - 4 * std::fabs(x.ph[0] - .5f), b = saw(x.ph[1], x.inc[1]) * .35f; x.s[0].run(a + b); l = r = x.s[0].lp * x.e; break; }
        case S_BELL: case S_FM: if (x.code) { const int v = x.code; float y;
            if (x.syn == S_FM && v == 1) { x.ph[0] += w * (1 + x.d1.next()); if (x.ph[0] >= 1) x.ph[0] -= 1; float a = TAU * x.ph[0]; y = std::sin(a) + x.d2.next() * std::sin(2 * a); }
            else { x.ph[0] += w; if (x.ph[0] >= 1) x.ph[0] -= 1; const float a = TAU * x.ph[0];
              if (x.syn == S_BELL && v == 1) { y = std::sin(a) + x.d1.next() * std::sin(2 * a) + (x.f * 3 < 18000 ? x.d2.next() * std::sin(3 * a) : 0); x.s[2].run(x.rng.bi()); y += x.s[2].bp * x.d3.next(); }
              else if (x.syn == S_BELL && v == 2) { y = std::sin(a) + (x.f * 4 < 18000 ? x.d1.next() * std::sin(4 * a) : 0) + (x.f * 10 < 18000 ? x.d2.next() * std::sin(10 * a) : 0); x.s[2].run(x.rng.bi()); y += x.s[2].bp * x.d3.next(); }
              else if (x.syn == S_BELL) { float I = x.d1.next(); x.ph[2] += w * cents(7); if (x.ph[2] >= 1) x.ph[2] -= 1; float b = TAU * x.ph[2]; y = .75f * (std::sin(a + I * std::sin(a)) + .5f * std::sin(b + I * std::sin(b))); }
              else if (v == 2) { x.ph[1] += w * 1.41f; if (x.ph[1] >= 1) x.ph[1] -= 1; y = std::sin(a + (.15f + x.d1.next()) * std::sin(TAU * x.ph[1])); }
              else { float I = x.d1.next(); x.ph[2] += w * cents(5); if (x.ph[2] >= 1) x.ph[2] -= 1; float b = TAU * x.ph[2]; y = .65f * (std::sin(a + I * std::sin(2 * a)) + std::sin(b + I * std::sin(2 * b))); } }
            x.s[0].run(y); l = r = x.s[0].lp * x.e; break; }
          { x.ph[0] += w; if (x.ph[0] >= 1) x.ph[0] -= 1; x.ph[1] += w * 3.5f; if (x.ph[1] >= 1) x.ph[1] -= 1; float I = x.f * 3.5f * 4 > 20000 ? .5f : 1, y = std::sin(TAU * x.ph[0] + I * x.d1.next() * std::sin(TAU * x.ph[1])) + x.d2.next() * std::sin(2 * TAU * x.ph[0]); l = r = y * x.e; break; }
        case S_VCHOP: case S_GO: { float a, b, c, d; x.ra.next(a, b); x.rb.next(c, d); x.s[0].run(a * .85f + c * .4f); x.s[1].run(a * .85f + c * .15f + .25f * c); float p = x.s[0].hp, q = x.s[1].hp; x.s[2].run(p); x.s[3].run(q); x.s[4].run(p + .5f * x.s[2].bp); x.s[5].run(q + .5f * x.s[3].bp); l = x.s[4].lp * x.e; r = x.s[5].lp * x.e; if (x.ra.done()) x.gate = std::min(x.gate, x.t); break; }
        case S_RISER: { float u = std::min(1.f, float(x.t) / float(std::max(1, x.gate))), g = std::pow(10.f, -3.2f * (1 - u)); adv(x, 0); adv(x, 1); float nc = x.rng.bi(); x.s[0].run(nc * .75f + x.rng.bi() * .6f); x.s[1].run(nc * .75f + x.rng.bi() * .6f); x.s[2].run(saw(x.ph[0], x.inc[0]) + saw(x.ph[1], x.inc[1])); float z = x.s[2].hp * .12f; l = (x.s[0].bp + z) * g * x.e; r = (x.s[1].bp + z) * g * x.e; break; }
        case S_IMPACT: { float tt = float(x.t) / sr, f = 28 + (x.f - 28) * std::exp(-tt / .35f); x.ph[0] += f / sr; if (x.ph[0] >= 1) x.ph[0] -= 1; float b = std::tanh(1.4f * std::sin(TAU * x.ph[0])) * x.d1.next(), a, c; x.ra.next(a, c); x.s[0].run(x.rng.bi()); x.s[1].run(x.rng.bi()); float z = x.d2.next(); l = (b * .8f + x.s[0].lp * z * .7f + a * .35f) * x.e; r = (b * .8f + x.s[1].lp * z * .7f + c * .35f) * x.e; break; }
        case S_DOWN: { float u = std::min(1.f, float(x.t) / float(std::max(1, x.gate))), g = std::pow(10.f, -2.6f * u), nc = x.rng.bi(); x.s[0].run(nc * .75f + x.rng.bi() * .6f); x.s[1].run(nc * .75f + x.rng.bi() * .6f); l = x.s[0].bp * g * x.e; r = x.s[1].bp * g * x.e; break; }
        default: { float u = std::min(1.f, float(x.t) / float(std::max(1, x.gate))), g = std::pow(10.f, -1.4f * (1 - u)), a, c; x.ra.next(a, c); x.s[2].run(a); x.s[3].run(c); x.s[0].run(x.rng.bi()); x.s[1].run(x.rng.bi()); l = (x.s[2].hp * 1.1f + x.s[0].hp * .35f * g) * g * x.e; r = (x.s[3].hp * 1.1f + x.s[1].hp * .35f * g) * g * x.e; }
      }
      if (x.fk > 0) { x.fade -= x.fk; if (x.fade <= 0) { x.on = false; return; } }
      float g = x.amp * x.fade; l *= g * x.pl; r *= g * x.pr; L[i] += l; R[i] += r; if (ech) { eL[i] += l * es; eR[i] += r * es; } ++x.t;
    }
  }
};
}
