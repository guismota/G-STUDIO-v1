// As 7 linhas de bateria. Cada batida sorteia pequenas diferenças (afinação, duração, brilho, qual das variações do prato
// entra e quanto de cada uma), para duas batidas nunca saírem iguais. Os pratos são calculados uma vez, ao carregar.
#pragma once
#include "dsp.h"
#include "kits.h"
#include "wav.h"
#include <map>
#include <memory>
#include <string>
namespace gs {
struct Samples { std::map<std::string, Audio> m; const Audio* get(const char* n) const { auto i = m.find(n); return i == m.end() || !i->second.size() ? nullptr : &i->second; } };
// várias pancadas do mesmo prato: as mesmas frequências, com força e fase diferentes em cada uma
struct Metal {
  static constexpr int NV = 5; std::array<Audio, NV> v;
  void make(float sr, float sec, float fc, float bw, float tHi, float noise, float width, int modes, uint32_t seed) {
    Rng base { seed }; std::vector<float> f, sh;
    for (int i = 0; i < modes; ++i) { float u = (float(i) + base.uni()) / float(modes), fr = 1800.f * std::pow(16500.f / 1800.f, u), x = std::log2(fr / fc) / bw; f.push_back(fr); sh.push_back(std::exp(-x * x) + .10f); }
    for (int k = 0; k < NV; ++k) {
      Rng r { seed * 31 + uint32_t(k) * 7919u + 1 }; auto& a = v[size_t(k)]; size_t n = size_t(sec * sr); a.sr = sr; a.L.assign(n, 0); a.R.assign(n, 0);
      // cada modo do prato é um oscilador que some aos poucos; são calculados de 8 em 8, para o processador aproveitar
      size_t nm = f.size(); std::vector<double> C(nm), Z(nm), WC(nm), WS(nm); std::vector<float> E(nm), DK(nm), PL(nm), PR(nm);
      for (size_t m = 0; m < nm; ++m) {
        float fr = f[m] * (1 + r.bi() * .0012f), amp = sh[m] * (.35f + std::fabs(r.gauss())), tau = tHi * std::pow(fc / fr, .55f) * (.55f + .9f * r.uni()), pan = r.bi() * width; double c = std::cos(TAU * r.uni());
        DK[m] = std::exp(-6.9f / (tau * sec * sr)); PL[m] = std::sqrt(.5f * (1 - pan)); PR[m] = std::sqrt(.5f * (1 + pan)); C[m] = c; Z[m] = std::sqrt(1 - c * c) * (r.bi() > 0 ? 1 : -1); WC[m] = std::cos(double(TAU) * fr / sr); WS[m] = std::sin(double(TAU) * fr / sr); E[m] = amp;
      }
      constexpr size_t B = 8;
      for (size_t m0 = 0; m0 < nm; m0 += B) {
        double c[B] {}, z[B] {}, wc[B] {}, ws[B] {}; float e[B] {}, dk[B] {}, pl[B] {}, pr[B] {}; for (size_t j = 0; j < B && m0 + j < nm; ++j) { size_t m = m0 + j; c[j] = C[m]; z[j] = Z[m]; wc[j] = WC[m]; ws[j] = WS[m]; e[j] = E[m]; dk[j] = DK[m]; pl[j] = PL[m]; pr[j] = PR[m]; }
        for (size_t i = 0; i < n; ++i) { float l = 0, q = 0; for (size_t j = 0; j < B; ++j) { float x = float(c[j]) * e[j]; l += x * pl[j]; q += x * pr[j]; double t = c[j] * wc[j] - z[j] * ws[j]; z[j] = z[j] * wc[j] + c[j] * ws[j]; c[j] = t; e[j] *= dk[j]; } a.L[i] += l; a.R[i] += q; }
      }
      // chiado do prato, filtrado na mesma região, e uma leve distorção que mistura tudo
      Svf hl, hr; hl.set(fc, .6f, sr); hr.set(fc, .6f, sr); float rm = 0; for (size_t i = 0; i < std::min<size_t>(n, 2400); ++i) rm += a.L[i] * a.L[i] + a.R[i] * a.R[i]; rm = std::sqrt(rm / 4800);
      float nd = std::exp(-6.9f / (tHi * sec * .8f * sr)), e = noise * rm * 1.6f; float pk = 0;
      for (size_t i = 0; i < n; ++i) { float c = r.bi(); hl.run(c * (1 - width * .5f) + r.bi() * width * .7f); hr.run(c * (1 - width * .5f) + r.bi() * width * .7f); a.L[i] += hl.bp * e; a.R[i] += hr.bp * e; e *= nd; }
      for (size_t i = 0; i < n; ++i) { a.L[i] = std::tanh(a.L[i] / (rm * 3.2f)); a.R[i] = std::tanh(a.R[i] / (rm * 3.2f)); pk = std::max(pk, std::max(std::fabs(a.L[i]), std::fabs(a.R[i]))); }
      for (size_t i = 0; i < n; ++i) { float fd = std::min(1.f, float(n - i) / 2000.f) / pk; a.L[i] *= fd; a.R[i] *= fd; }
    }
  }
};
struct Reader { // toca um trecho gravado em qualquer velocidade
  const Audio* a = nullptr; double p = 0, r = 1; bool done() const { return !a || p + 2 >= double(a->size()); }
  void start(const Audio* x, float rate, float sr, double at = 0) { a = x; p = at; r = x ? rate * x->sr / sr : 1; }
  void next(float& l, float& q) { if (done()) { l = q = 0; return; } size_t i = size_t(p); float f = float(p - double(i)); l = a->L[i] + f * (a->L[i + 1] - a->L[i]); q = a->R[i] + f * (a->R[i + 1] - a->R[i]); p += r; }
};
// a bateria de outro gênero (Criar novo: linha trazida de outro gênero), com os seus pratos calculados uma vez
struct KitSnd { Kit k; Metal hat, ride, jing; void make(const Kit& kk, float sr) { k = kk; hat.make(sr, 1.1f, k.hat.fc, k.hat.bw, k.hat.tHi, k.hat.noise, k.hat.width, 300, 0x1234u + uint32_t(k.id[0])); ride.make(sr, 2.4f, k.perc.rideFc, 1.5f, .8f, .7f, k.hat.width * .8f, 300, 0x4321u + uint32_t(k.id[0])); jing.make(sr, .25f, 6800, .9f, .5f, .5f, .6f, 120, 0x777u + uint32_t(k.id[0])); } };
struct Hit { int lane = 0; float vel = 1, freq = 0; int syn = 0, pos = 0, slot = -1; }; // lane: o tipo (KICK...); slot: a linha do motor (-1 = a do gênero)
enum Syn { RIDE, SHAKER, TAMB, RIM, CONGA_HI, CONGA_MID, CONGA_LO, BONGO_HI, BONGO_LO, CONGA_MUTE, LOGDRUM, GUIRO, CAMPANA, TIMBAL_HI, TIMBAL_LO, NPERC }; // LOGDRUM: tambor de madeira gravado (Afrohouse); GUIRO a TIMBAL_LO: sintetizados (Cumbia)
inline bool gravada(int s) { return s >= CONGA_HI && s <= LOGDRUM; }

struct DrumVoice {
  bool on = false; int t = 0, end = 0, lane = 0, syn = 0, slot = 0; float amp = 1, fade = 1, fk = 0, pl = 1, pr = 1;
  float ph = 0, ph2 = 0, f = 0, x1 = 0, x2 = 0, x3 = 0, mix = 0; Decay e1, e2, e3, e4, e5; Svf s1, s2, s3, s4; Reader ra, rb, rc; Rng rng;
  std::array<int, 8> bt {}; std::array<float, 8> ba {}, bp {}; int nb = 0; Svf hb[6];
  void cut(float sec, float sr) { if (on) fk = fade / (sec * sr); }
};
class Drums {
public:
  static constexpr int NV = 5; // vozes por linha
  Kit k; float sr = 48000; Samples* smp = nullptr; bool tomSmp = false; Metal hat, ride, jing; float snare0 = 1;
  DrumVoice v[MAXL][NV]; Rng rng; std::array<float, MAXL> drift {}; std::array<int, MAXL> last {}; // vozes e deriva por linha do motor
  // Criar novo: linhas com a bateria de outro gênero (nullptr = a do gênero carregado) e toms por congas (-1 = como o gênero)
  std::array<const KitSnd*, MAXL> ks {}; std::array<int, MAXL> tomOf = [] { std::array<int, MAXL> t {}; t.fill(-1); return t; }(); std::array<std::unique_ptr<KitSnd>, NKITS> extra;
  const KitSnd* kitSnd(int id) { id = std::max(0, std::min(NKITS - 1, id)); auto& e = extra[size_t(id)]; if (!e) { auto n = std::make_unique<KitSnd>(); n->make(kit(id), sr); e = std::move(n); } return e.get(); } // fora do áudio
  const Kit& kitOf(int slot) const { const KitSnd* x = ks[size_t(slot)]; return x ? x->k : k; }
  void init(const Kit& kk, float s, Samples* sm, uint32_t seed) {
    k = kk; sr = s; smp = sm; rng = { seed | 1 }; drift.fill(0); last.fill(0); for (auto& l : v) for (auto& x : l) x = DrumVoice();
    hat.make(sr, 1.1f, k.hat.fc, k.hat.bw, k.hat.tHi, k.hat.noise, k.hat.width, 300, 0x1234u + uint32_t(k.id[0]));
    ride.make(sr, 2.4f, k.perc.rideFc, 1.5f, .8f, .7f, k.hat.width * .8f, 300, 0x4321u + uint32_t(k.id[0]));
    jing.make(sr, .25f, 6800, .9f, .5f, .5f, .6f, 120, 0x777u + uint32_t(k.id[0]));
  }
  bool sounding() const { for (auto& l : v) for (auto& x : l) if (x.on) return true; return false; }
  int voices() const { int n = 0; for (auto& l : v) for (auto& x : l) n += x.on; return n; }
  float dr(int slot) { auto& d = drift[size_t(slot)]; d += -.2f * d + .35f * rng.gauss(); return d * kitOf(slot).human.drift; } // deriva lenta, como um aparelho analógico
  DrumVoice& take(int lane, int slot) {
    DrumVoice* b = &v[slot][0]; for (auto& x : v[slot]) { if (!x.on) { b = &x; break; } if (x.t > b->t) b = &x; }
    *b = DrumVoice(); b->on = true; b->lane = lane; b->slot = slot; b->rng.s = rng.next() | 1; return *b;
  }
  void fadeOthers(int slot, DrumVoice* keep, float sec) { for (auto& x : v[slot]) if (&x != keep) x.cut(sec, sr); }
  void silence(int slot) { for (auto& x : v[slot]) x.on = false; } // linha tirada pelas telas
  void chokeOpen() { for (auto& x : v[OHAT]) if (x.t > int(.012f * sr)) x.cut(.035f, sr); }
  void pan(DrumVoice& x, float p) { p = clampf(p, -1, 1); x.pl = std::sqrt(.5f * (1 - p)) * 1.41421f; x.pr = std::sqrt(.5f * (1 + p)) * 1.41421f; }
  void trigger(const Hit& h) {
    const int sl = h.slot < 0 ? h.lane : h.slot; const KitSnd* X = ks[size_t(sl)]; const Kit& k = X ? X->k : this->k; const Metal& hat = X ? X->hat : this->hat; const bool tomSmp = tomOf[size_t(sl)] < 0 ? this->tomSmp : tomOf[size_t(sl)] != 0;
    auto& x = take(h.lane, sl); float d = dr(sl), vel = h.vel, g = [this] { return rng.gauss(); }(); auto G = [this] { return rng.gauss(); };
    x.amp = vel * (1 + k.human.vel * .35f * G() * (h.lane == KICK ? .3f : 1)); x.end = int(3 * sr); pan(x, k.mix.pan[size_t(h.lane)] + .03f * G());
    (void) g; float hard = clampf(vel, .3f, 1.25f);
    switch (h.lane) {
      case KICK: {
        fadeOthers(sl, &x, .004f); x.f = k.kick.f1 * (1 + .004f * G()); float dec = k.kick.dec * (1 + .02f * d + .015f * G()) * (.8f + .2f * hard);
        x.e1.set(k.kick.f2 - k.kick.f1, k.kick.sweep * 6.9f * .5f, sr); x.e2.set((k.kick.f0 - k.kick.f2) * (.85f + .15f * hard + .04f * G()), k.kick.snap * 6.9f * .7f, sr); x.e3.set(1, dec * 1.9f, sr);
        x.e4.set(k.kick.click * hard * (1 + .18f * G()), .011f * (1 + .15f * G()), sr); x.e5.set(k.kick.knock * hard * (1 + .1f * G()), .05f, sr);
        x.s1.set(k.kick.clickHz * (1 + .08f * G()), .8f, sr); x.s2.set(9000, .7f, sr); x.mix = 900 + 80 * G(); x.end = int((dec * 1.9f + .1f) * sr); break; }
      case CLAP: {
        x.nb = std::min(8, k.clap.n); float at = 0; for (int i = 0; i < x.nb; ++i) { auto u = size_t(i); x.bt[u] = int(at * sr); x.ba[u] = (.7f + .3f * float(i + 1) / float(x.nb)) * (1 + .22f * G()); x.bp[u] = (i % 2 ? 1.f : -1.f) * k.clap.width * rng.uni(); at += std::max(.004f, k.clap.gap + k.clap.jit * G()); }
        x.e1.set(0, .03f, sr); x.e2.set(0, 1, sr); x.f = k.clap.dec * (1 + .07f * G() + .03f * d); x.s1.set(k.clap.f * (1 + .035f * G() + .02f * d), k.clap.q, sr); x.s2.set(k.clap.f2 * (1 + .04f * G()), 1.1f, sr); x.s3.set(k.clap.f * (1 + .03f * G()), k.clap.q, sr); x.s4.set(k.clap.f2 * (1 + .04f * G()), 1.1f, sr);
        if (k.clap.smp > 0) x.ra.start(smp->get("clap909"), 1 + .018f * G(), sr); if (k.clap.palma > 0) x.rb.start(smp->get("palma"), .97f + .03f * G(), sr); x.end = int(.9f * sr); break; }
      case SNARE: {
        fadeOthers(sl, &x, .02f); x.f = k.snare.f * (1 + .01f * G() + .006f * d); x.mix = k.snare.f2 / k.snare.f; x.e1.set(k.snare.drop, .05f, sr); x.e2.set(k.snare.tone * (.55f + .45f * hard), k.snare.dec * (1 + .06f * G()), sr); x.e3.set(k.snare.tone * .5f * hard, k.snare.dec * .55f, sr);
        x.e4.set(k.snare.noise * std::pow(hard, 1.15f) * (1 + .06f * G()), k.snare.ndec * (.55f + .45f * hard) * (1 + .07f * G()), sr); x.s1.set(k.snare.nhp, .7f, sr); x.s2.set(k.snare.nlp * (.35f + .65f * std::min(1.f, hard)) * (1 + .06f * G()), .7f, sr); x.s3.set(k.snare.nhp, .7f, sr); x.s4.set(k.snare.nlp * (.35f + .65f * std::min(1.f, hard)), .7f, sr); x.end = int(.5f * sr); break; }
      case HAT: case OHAT: {
        bool op = h.lane == OHAT; fadeOthers(sl, &x, op ? .02f : .012f); if (!op && k.human.choke) chokeOpen();
        pickTwo(x, hat, op ? 1.f : 1.02f, d); x.e1.set(1, (op ? k.hat.odec * 1.35f : k.hat.dec * (.8f + .35f * hard)) * (1 + .11f * G() + .05f * d), sr); x.e2.set(k.hat.tick * hard * (1 + .2f * G()), .004f, sr);
        float lp = k.hat.lp + k.hat.lpVel * (hard - .75f) * 1.4f + 500 * G(); x.s1.set(k.hat.hp * (1 + .04f * G()), .75f, sr); x.s2.set(k.hat.hp * (1 + .04f * G()), .75f, sr); x.s3.set(lp, .7f, sr); x.s4.set(lp, .7f, sr);
        if (k.hat.smp > 0) x.rc.start(smp->get(op ? "hat_o" : "hat_c"), 1 + .03f * G(), sr); x.end = int((op ? k.hat.odec * 1.8f : k.hat.dec * 2.2f) * sr); break; }
      case TOM: {
        if (tomSmp) { x.syn = h.freq >= 180 ? CONGA_HI : h.freq >= 130 ? CONGA_MID : CONGA_LO; x.amp *= db(-3); perc(x, h, hard, d); break; } // toms tocados por congas gravadas (Deep House, Ocean Drive)
        x.f = h.freq * (1 + .006f * G() + .004f * d); x.e1.set(k.tom.bend * (.8f + .2f * hard), .11f, sr); float dec = k.tom.dec * (1 + .05f * G()) * std::pow(130.f / std::max(60.f, h.freq), .3f); x.e2.set(1, dec * 1.25f, sr); x.e3.set(k.tom.over * hard * (1 + .2f * G()), dec * .4f, sr); x.e4.set(k.tom.skin * hard * (1 + .15f * G()), .035f, sr); x.s1.set(1500 * (1 + .1f * G()), .7f, sr);
        pan(x, h.freq > 160 ? -.35f : h.freq > 120 ? 0 : .35f); x.end = int(dec * 1.4f * sr); break; }
      default: x.syn = h.syn; x.amp *= db(h.syn < 4 ? k.trim[size_t(PERC + h.syn)] : -3.f); perc(x, h, hard, d); last[size_t(sl)] = h.pos;
    }
  }
  void render(int slot, float* L, float* R, int n) { for (auto& x : v[slot]) if (x.on) voice(x, L, R, n); }
private:
  void pickTwo(DrumVoice& x, const Metal& m, float rate, float d) { int a = rng.upto(Metal::NV), b = (a + 1 + rng.upto(Metal::NV - 1)) % Metal::NV; float rt = rate * (1 + .012f * rng.gauss() + .008f * d); x.ra.start(&m.v[size_t(a)], rt, sr); x.rb.start(&m.v[size_t(b)], rt * (1 + .004f * rng.gauss()), sr); x.mix = .15f + .7f * rng.uni(); }
  void perc(DrumVoice& x, const Hit& h, float hard, float d) {
    const KitSnd* X = ks[size_t(x.slot)]; const Kit& k = X ? X->k : this->k; const Metal& ride = X ? X->ride : this->ride; const Metal& jing = X ? X->jing : this->jing;
    auto G = [this] { return rng.gauss(); };
    if (x.syn == RIDE) { for (auto& o : v[x.slot]) if (&o != &x && o.syn == RIDE) o.cut(.5f, sr); pickTwo(x, ride, 1, d * .5f); x.e1.set(1, k.perc.rideDec * (1 + .08f * G()), sr); x.f = 4100 * (1 + .01f * G()); x.e2.set(k.perc.ping * hard * (1 + .15f * G()), .30f, sr); x.s1.set(9000 + 5000 * (hard - .7f) + 600 * G(), .7f, sr); x.s2.set(9000 + 5000 * (hard - .7f), .7f, sr); if (k.perc.rideSmp > 0) x.rc.start(smp->get("ride"), 1 + .02f * G(), sr); x.end = int(k.perc.rideDec * 1.1f * sr); }
    else if (x.syn == GUIRO) { const bool lon = hard > .95f; x.f = (lon ? 62.f : 85.f) * (1 + .06f * G()); x.x1 = (lon ? .15f : .045f) * (1 + .08f * G()) * sr; x.ph = rng.uni() * TAU; x.e1.set(1, .02f, sr); x.s1.set(3300 * (1 + .06f * G()), 1.6f, sr); x.s2.set(6800, .9f, sr); pan(x, -.2f + .05f * G()); x.end = int(x.x1 + .08f * sr); }
    else if (x.syn == CAMPANA) { x.f = 562 * (1 + .005f * G()); x.mix = 845 * (1 + .005f * G()); x.ph = x.ph2 = 0; x.e1.set(1, .055f * (1 + .1f * G()), sr); x.e2.set(.35f, .28f, sr); x.s1.set(2300, .9f, sr); pan(x, .25f + .05f * G()); x.end = int(.5f * sr); }
    else if (x.syn == TIMBAL_HI || x.syn == TIMBAL_LO) { const bool hi = x.syn == TIMBAL_HI; x.f = (hi ? 440.f : 330.f) * (1 + .008f * G()); x.mix = x.f * 1.51f; x.ph = x.ph2 = 0; x.e1.set(.25f * hard, .025f, sr); x.e2.set(1, .16f * (1 + .1f * G()), sr); x.e3.set(.55f, .42f, sr); x.e4.set(.9f * hard * hard, .03f, sr); x.s1.set(3200, 1.1f, sr); pan(x, hi ? .3f : .45f); x.end = int(.7f * sr); }
    else if (x.syn >= CONGA_HI) { // percussão gravada (CC0): afinação, força e brilho mudam a cada toque
      static const char* N[] = { "conga_hi", "conga_mid", "conga_lo", "bongo_hi", "bongo_lo", "conga_hi", "logdrum" }; static const float RT[] = { .966f, 1.07f, .95f, .953f, 1, 1.09f, 1 }, PN[] = { -.28f, .1f, .34f, .42f, .22f, -.28f, .15f }; int z = x.syn - CONGA_HI;
      x.ra.start(smp->get(N[z]), RT[z] * (1 + .008f * G() + .012f * (hard - .8f)), sr, 20 * rng.uni()); x.e1.set(1, x.syn == CONGA_MUTE ? .11f : 1.4f, sr); float lp = 2200 + 8500 * hard * hard + 400 * G(); x.s1.set(lp, .7f, sr); x.s2.set(90, .7f, sr); pan(x, PN[z] + .04f * G()); x.end = int(.75f * sr); }
    else if (x.syn == SHAKER) { bool fwd = hard > .75f; x.f = (fwd ? .020f : .030f) * (1 + .2f * G()); x.e1.set(1, (fwd ? .085f : .06f) * (1 + .12f * G()), sr); x.mix = .35f + .25f * rng.uni(); x.s1.set(k.perc.shakeF * (fwd ? 1.04f : .92f) * (1 + .05f * G()), k.perc.shakeQ, sr); x.s2.set(k.perc.shakeF * 1.55f, 1.2f, sr); x.end = int(.2f * sr); }
    else if (x.syn == TAMB) { x.nb = 4; float at = 0; for (int i = 0; i < 4; ++i) { auto u = size_t(i); x.bt[u] = int(at * sr); x.ba[u] = (1 - .2f * float(i)) * (1 + .25f * G()); at += .010f + .007f * rng.uni(); } pickTwo(x, jing, 1, d); x.rc.start(&jing.v[size_t(rng.upto(Metal::NV))], 1.12f + .03f * G(), sr); x.e1.set(0, .09f, sr); x.s1.set(4200, .7f, sr); x.s2.set(4200, .7f, sr); x.end = int(.25f * sr); }
    else { x.f = 480 * (1 + .012f * G()); x.mix = 1720 * (1 + .012f * G()); x.e1.set(.8f, .05f * (1 + .1f * G()), sr); x.e2.set(.6f * hard, .035f * (1 + .1f * G()), sr); x.e3.set(.5f * hard * (1 + .2f * G()), .012f, sr); x.s1.set(3800 * (1 + .1f * G()), .7f, sr); x.end = int(.12f * sr); }
    (void) h;
  }
  void voice(DrumVoice& x, float* L, float* R, int n) {
    const Kit& k = kitOf(x.slot);
    const float w = TAU / sr, satC = std::tanh(k.kick.drive);
    for (int i = 0; i < n; ++i) {
      float l = 0, r = 0;
      switch (x.lane == TOM && gravada(x.syn) ? PERC : x.lane) {
        case KICK: {
          float f = x.f + x.e1.next() + x.e2.next(); x.ph += w * f; if (x.ph > TAU) x.ph -= TAU;
          float hold = k.kick.hold * sr, a = x.t < hold ? 1.f : x.e3.next(), att = std::min(1.f, float(x.t) / 24.f);
          float y = std::sin(x.ph) * a * att * x.amp; y = (std::tanh(k.kick.drive * (y + k.kick.asym * y * y))) / satC;
          x.x1 += w * x.mix * .62f; float kn = std::sin(x.x1) * x.e5.next(); x.mix *= .9985f; // "toc" do ataque
          x.s1.run(x.rng.bi()); x.s2.run(x.s1.hp); l = r = y * .9f + (x.s2.lp * x.e4.next() + kn) * x.amp * .55f; break; }
        case CLAP: {
          for (int b = 0; b < x.nb; ++b) if (x.t == x.bt[size_t(b)]) { x.x1 = x.ba[size_t(b)]; x.x2 = x.bp[size_t(b)]; x.e1.set(x.x1, b == x.nb - 1 ? x.f * 1.5f : .022f, sr); }
          float e = x.e1.next(), c = x.rng.bi(), nl = c + x.rng.bi() * k.clap.width, nr = c + x.rng.bi() * k.clap.width; x.s1.run(nl); x.s2.run(nl); x.s3.run(nr); x.s4.run(nr);
          float a = (x.s1.bp + x.s2.bp * k.clap.hi) * e * (1 - x.x2 * .5f), b = (x.s3.bp + x.s4.bp * k.clap.hi) * e * (1 + x.x2 * .5f);
          l = std::tanh(a * k.clap.drive); r = std::tanh(b * k.clap.drive);
          if (x.ra.a) { float p, q; x.ra.next(p, q); l = l * (1 - k.clap.smp * .5f) + p * k.clap.smp; r = r * (1 - k.clap.smp * .5f) + q * k.clap.smp; }
          if (x.rb.a) { float p, q; x.rb.next(p, q); l += p * k.clap.palma * .7f; r += q * k.clap.palma * .7f; }
          l *= x.amp; r *= x.amp; break; }
        case SNARE: {
          float b = 1 + x.e1.next(); x.ph += w * x.f * b; x.ph2 += w * x.f * x.mix * b; if (x.ph > TAU) x.ph -= TAU; if (x.ph2 > TAU) x.ph2 -= TAU;
          float t = std::sin(x.ph) * x.e2.next() + std::sin(x.ph2) * x.e3.next(), ne = x.e4.next(), c = x.rng.bi(); x.s1.run(c + .3f * x.rng.bi()); x.s2.run(x.s1.hp); x.s3.run(c + .3f * x.rng.bi()); x.s4.run(x.s3.hp);
          float att = std::min(1.f, float(x.t) / 12.f); l = std::tanh((t + x.s2.lp * ne) * k.snare.drive * x.amp * att) * .8f; r = std::tanh((t + x.s4.lp * ne) * k.snare.drive * x.amp * att) * .8f; break; }
        case HAT: case OHAT: {
          float a, b, c, d; x.ra.next(a, b); x.rb.next(c, d); float m = x.mix, e = x.e1.next(), tk = x.e2.next(); if (tk > 1e-4f) { float z = x.rng.bi() * tk; a += z; b += z; }
          l = a * m + c * (1 - m); r = b * m + d * (1 - m);
          if (x.rc.a) { float p, q; x.rc.next(p, q); l = l * (1 - .6f * k.hat.smp) + p * k.hat.smp; r = r * (1 - .6f * k.hat.smp) + q * k.hat.smp; }
          x.s1.run(l); x.s2.run(r); x.s3.run(x.s1.hp); x.s4.run(x.s2.hp); float att = std::min(1.f, float(x.t) / 14.f); l = x.s3.lp * e * att * x.amp; r = x.s4.lp * e * att * x.amp; break; }
        case TOM: {
          float b = 1 + x.e1.next(); x.ph += w * x.f * b; x.ph2 += w * x.f * 1.594f * b; if (x.ph > TAU) x.ph -= TAU; if (x.ph2 > TAU) x.ph2 -= TAU; x.s1.run(x.rng.bi());
          l = r = std::tanh((std::sin(x.ph) * x.e2.next() + std::sin(x.ph2) * x.e3.next() + x.s1.lp * x.e4.next()) * k.tom.drive * x.amp * std::min(1.f, float(x.t) / 24.f)) * .75f; break; }
        default:
          if (x.syn == RIDE) {
            float a, b, c, d; x.ra.next(a, b); x.rb.next(c, d); float m = x.mix, e = x.e1.next(); x.ph += w * x.f; if (x.ph > TAU) x.ph -= TAU; float pg = std::sin(x.ph + .6f * std::sin(x.ph * 1.0f)) * x.e2.next();
            l = a * m + c * (1 - m); r = b * m + d * (1 - m); if (x.rc.a) { float p, q; x.rc.next(p, q); l = l * (1 - .6f * k.perc.rideSmp) + p * k.perc.rideSmp; r = r * (1 - .6f * k.perc.rideSmp) + q * k.perc.rideSmp; }
            x.s1.run(l * e + pg); x.s2.run(r * e + pg); l = x.s1.lp * x.amp; r = x.s2.lp * x.amp;
          } else if (x.syn == GUIRO) { /* raspador: ruído que passa pelos dentes, em pulsos; cresce até o fim da raspada e corta */
            x.ph += w * x.f; if (x.ph > TAU) x.ph -= TAU; float s = std::max(0.f, std::sin(x.ph)), tooth = s * s * s * s, e = float(x.t) < x.x1 ? .55f + .45f * float(x.t) / x.x1 : x.e1.next(); x.s1.run(x.rng.bi()); x.s2.run(x.rng.bi()); float y = (x.s1.bp * 1.6f + .25f * x.s2.hp) * (.25f + .75f * tooth) * e; l = r = y * x.amp;
          } else if (x.syn == CAMPANA) { x.ph += w * x.f; x.ph2 += w * x.mix; if (x.ph > TAU) x.ph -= TAU; if (x.ph2 > TAU) x.ph2 -= TAU; float y = std::tanh(3 * std::sin(x.ph)) + .8f * std::tanh(3 * std::sin(x.ph2)), e = x.e1.next() + x.e2.next() * .3f; x.s1.run(y); l = r = std::tanh(x.s1.bp * 1.2f) * e * x.amp * .6f;
          } else if (x.syn == TIMBAL_HI || x.syn == TIMBAL_LO) { float b = 1 + x.e1.next(); x.ph += w * x.f * b; x.ph2 += w * x.mix * b; if (x.ph > TAU) x.ph -= TAU; if (x.ph2 > TAU) x.ph2 -= TAU; x.s1.run(x.rng.bi()); float y = std::sin(x.ph) * x.e2.next() + .45f * std::sin(x.ph2) * x.e3.next() + x.s1.bp * x.e4.next() * 1.5f; l = r = std::tanh(y * 1.4f) * x.amp * .7f;
          } else if (x.syn >= CONGA_HI) { float a, b; x.ra.next(a, b); x.s1.run(a); x.s2.run(x.s1.lp); l = r = x.s2.hp * x.e1.next() * x.amp; if (x.ra.done()) x.end = std::min(x.end, x.t + 2);
          } else if (x.syn == SHAKER) {
            float at = x.f * sr, e = x.t < at ? std::pow(float(x.t) / at, 1.6f) : x.e1.next(), c = x.rng.bi(); if (x.rng.uni() > x.mix) c *= .35f; x.s1.run(c); x.s2.run(c); l = (x.s1.bp + .4f * x.s2.bp) * e * x.amp; r = (x.s1.bp + .25f * x.s2.bp) * e * x.amp;
          } else if (x.syn == TAMB) {
            for (int b = 0; b < x.nb; ++b) if (x.t == x.bt[size_t(b)]) { x.e1.set(x.ba[size_t(b)], b == x.nb - 1 ? .12f : .05f, sr); (b % 3 == 0 ? x.ra : b % 3 == 1 ? x.rb : x.rc).p = 0; }
            float a, b, c, d, f, g; x.ra.next(a, b); x.rb.next(c, d); x.rc.next(f, g); float e = x.e1.next(); x.s1.run(a + c + f); x.s2.run(b + d + g); l = x.s1.hp * e * x.amp * .6f; r = x.s2.hp * e * x.amp * .6f;
          } else {
            x.ph += w * x.f; x.ph2 += w * x.mix; x.s1.run(x.rng.bi()); float y = std::sin(x.ph) * x.e1.next() + std::sin(x.ph2) * x.e2.next() + x.s1.hp * x.e3.next(); l = r = std::tanh(y * k.perc.rimDrive * std::min(1.f, float(x.t) / 6.f)) * x.amp * .7f;
          }
      }
      if (x.fk > 0) { x.fade -= x.fk; if (x.fade <= 0) { x.on = false; return; } }
      float tail = !gravada(x.syn) && x.end - x.t < 480 ? float(x.end - x.t) / 480.f : 1.f;
      L[i] += l * x.pl * x.fade * tail; R[i] += r * x.pr * x.fade * tail;
      if (++x.t >= x.end) { x.on = false; return; }
    }
  }
};
}
