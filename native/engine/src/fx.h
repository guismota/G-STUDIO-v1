// Efeitos da barra (reverb, delay, echo, distorção e filtro) e o Remix FX (parte C2b). Os mesmos controles e as mesmas
// contas de tempo do motor antigo (src/engine/fx.js e remix.js); por dentro, som melhor: o reverb é uma sala de verdade
// (rede de atrasos) no lugar do chiado, o delay de fita varia e satura, a distorção não serrilha e o filtro do LFO é
// suave. Tudo é reservado em setup(); na hora de tocar nada reserva memória. Efeito desligado e sem rabo não gasta nada.
#pragma once
#include "dsp.h"
#include "kits.h"
namespace gs {
enum FxK { F_REV, F_DLY, F_ECH, F_DST, F_FLT, NFX };
enum FxP { P_MIX, P_DECAY, P_TONE, P_FB, P_BEAT, P_DRIVE, P_CUT, P_RES, P_LFO, NP };
enum FxField { FF_ACT = 100, FF_STYLE, FF_MASK, FF_MASTER, FF_XB, FF_LINK }; // FF_MASK: as 14 linhas do gênero de uma vez; FF_LINK: uma linha (f = linha, g = ligada) // campos de Cmd::Fx (b); abaixo de 100, um parâmetro
inline float toneHz(float v) { return 600.f * std::pow(20.f, v); }
inline float qFromDb(float d) { return std::pow(10.f, d / 20.f); } // o Q do passa-baixa/alta do navegador é em dB
struct FxState { bool act = false, master = false; int style = 0; uint64_t mask = 0; float xb = 0; float p[NP] { .35f, .5f, .6f, .4f, .6f, .4f, .6f, .25f, 0 }; };

// linha de atraso com leitura fracionária
struct Line {
  std::vector<float> b; int w = 0;
  void init(size_t n) { b.assign(n, 0); w = 0; }
  void clear() { std::fill(b.begin(), b.end(), 0.f); }
  void put(float x) { b[size_t(w)] = x; if (++w >= int(b.size())) w = 0; }
  float at(float d) const { float q = float(w) - d; int n = int(b.size()); while (q < 0) q += float(n); int i = int(q); float f = q - float(i); int j = i + 1 >= n ? 0 : i + 1; i = i >= n ? 0 : i; return b[size_t(i)] + f * (b[size_t(j)] - b[size_t(i)]); }
};

// reverb: 8 atrasos que se misturam (sala, salão e placa), com abafamento e leve movimento para não soar metálico
struct Verb {
  static constexpr int N = 8; std::array<Line, N> d; std::array<float, N> len {}, lp {}, g {}; Line pre; float damp = .3f, sr = 48000, ph = 0, preLen = 300; Svf tl, tr, hl, hr;
  void setup(float s) { sr = s; ph = 0; for (auto& x : d) x.init(size_t(.12f * sr)); pre.init(size_t(.06f * sr)); hl.set(120, .7f, sr); hr.set(120, .7f, sr); }
  void clear() { for (auto& x : d) x.clear(); pre.clear(); lp.fill(0); }
  void set(int style, float rt, float tone, float preS) {
    static const float ms[3][N] = { { 9.1f, 11.3f, 13.7f, 15.9f, 18.1f, 20.3f, 23.9f, 27.1f }, { 29.3f, 35.9f, 41.1f, 47.3f, 53.9f, 61.1f, 67.3f, 73.7f }, { 13.1f, 17.3f, 21.7f, 26.9f, 31.1f, 37.3f, 43.7f, 49.9f } };
    for (int i = 0; i < N; ++i) { len[size_t(i)] = ms[style][i] * .001f * sr; g[size_t(i)] = std::pow(10.f, -3.f * len[size_t(i)] / (std::max(.1f, rt) * sr)); }
    damp = 1 - std::exp(-TAU * clampf(tone * (style == 2 ? 1.6f : 1.f), 800, 16000) / sr); preLen = std::max(1.f, preS * sr); tl.set(toneHz(.85f), .7f, sr); tr.like(tl);
  }
  void run(float il, float ir, float& ol, float& orr) {
    pre.put((il + ir) * .5f); float x = pre.at(preLen); ph += TAU * .31f / sr; if (ph > TAU) ph -= TAU; float mo = std::sin(ph) * 6;
    float o[N]; for (int i = 0; i < N; ++i) { auto u = size_t(i); float v = d[u].at(len[u] + (i < 2 ? (i ? -mo : mo) : 0)); lp[u] += (v - lp[u]) * damp; o[i] = lp[u] * g[u]; }
    float m[N]; for (int i = 0; i < 4; ++i) { m[i] = o[i] + o[i + 4]; m[i + 4] = o[i] - o[i + 4]; }
    for (int h = 0; h < N; h += 4) { float a = m[h] + m[h + 2], b = m[h + 1] + m[h + 3], c = m[h] - m[h + 2], e = m[h + 1] - m[h + 3]; m[h] = a + b; m[h + 1] = a - b; m[h + 2] = c + e; m[h + 3] = c - e; }
    for (int i = 0; i < N; ++i) d[size_t(i)].put(m[i] * .35355339f + (i & 1 ? -x : x) + 1e-18f);
    hl.run(o[0] + o[2] - o[5] + o[7]); hr.run(o[1] - o[3] + o[4] + o[6]); ol = hl.hp * .5f; orr = hr.hp * .5f;
  }
};

class Effects {
public:
  std::array<FxState, NFX> st {}; float sr = 48000, bpm = 124;
  // envios (stereo) que as linhas enchem a cada bloco; o motor zera antes
  float rL[256] {}, rR[256] {}, dL[256] {}, dR[256] {}, eL[256] {}, eR[256] {};
  void setup(float s) {
    sr = s; verb.setup(sr); dl.init(size_t(2.1f * sr)); dr.init(size_t(2.1f * sr)); el.init(size_t(4.1f * sr)); er.init(size_t(4.1f * sr)); lfo = 0; wow = 0; first = true; for (auto& x : tail) x = 0; for (auto& r : ret) r.snap(0);
    for (auto& i : ins) i = Ins(); verb.clear(); dl.clear(); dr.clear(); el.clear(); er.clear(); dDt.snap(.5f * sr); eDt.snap(.5f * sr); dDt.time(.03f, sr); eDt.time(.03f, sr); for (auto& r : ret) r.time(.03f, sr);
  }
  void set(int fx, int field, float v, float g = 0) {
    if (fx < 0 || fx >= NFX) return; auto& s = st[size_t(fx)];
    if (field == FF_LINK) { const int z = int(v); if (z >= 0 && z < MAXL) { if (g != 0) s.mask |= uint64_t(1) << z; else s.mask &= ~(uint64_t(1) << z); } return; }
    if (field == FF_ACT) { bool was = s.act; s.act = v != 0; if (was && !s.act && fx <= F_ECH) tail[size_t(fx)] = int64_t(tailSec(fx) * sr); if (s.act && fx <= F_ECH) tail[size_t(fx)] = 0; } // só reverb, delay e echo têm rabo (antes a distorção e o filtro escreviam fora da lista)
    else if (field == FF_STYLE) { const int ns = int(clampf(v, 0, 2)); if (fx == F_REV && ns != s.style && !s.act && tail[F_REV] <= 0 && ret[F_REV].v < 1e-4f) verb.clear(); s.style = ns; } // limpar com o reverb soando dava estalo; a tela manda o estado inteiro a cada mexida
    else if (field == FF_MASK) s.mask = (s.mask & ~uint64_t(0x3FFF)) | (uint64_t(v) & 0x3FFF);
    else if (field == FF_MASTER) s.master = v != 0;
    else if (field == FF_XB) s.xb = v;
    else if (field >= 0 && field < NP) s.p[field] = clampf(v, 0, 1);
  }
  // quanto tempo o rabo soa depois de desligar (as mesmas contas do motor antigo)
  float tailSec(int fx) const {
    static const float RT[3] = { 1, 2.6f, 1.8f }, PRE[3] = { .006f, .022f, .001f };
    const auto& s = st[size_t(fx)]; if (fx == F_REV) return RT[s.style] * (.35f + s.p[P_DECAY] * 1.3f) + PRE[s.style] + .2f;
    float g = fx == F_DLY ? std::min(.88f, s.p[P_FB] * .9f) : std::min(.93f, s.p[P_FB] * .97f), d = (fx == F_DLY ? dlyBeats() : echBeats()) * 60 / bpm;
    float n = g > .01f ? std::log(.001f) / std::log(g) : 1; return std::min(10.f, std::max(1.f, n * d + .3f));
  }
  bool on(int fx, int lane) const { const auto& s = st[size_t(fx)]; return s.act && !s.master && (s.mask >> lane & 1u); }
  bool onMaster(int fx) const { const auto& s = st[size_t(fx)]; return s.act && s.master; }
  bool laneInserts(int lane) const { return on(F_DST, lane) || on(F_FLT, lane) || ins[size_t(lane)].fading(); }
  bool masterInserts() const { return onMaster(F_DST) || onMaster(F_FLT) || ins[MAXL].fading(); }
  // uma vez por bloco: coeficientes e o que precisa rodar
  void update(int n) {
    const auto& D = st[F_DLY]; const auto& E = st[F_ECH]; const auto& R = st[F_REV]; const auto& F = st[F_FLT];
    static const float RT[3] = { 1, 2.6f, 1.8f }, PRE[3] = { .006f, .022f, .001f };
    verb.set(R.style, RT[R.style] * (.35f + R.p[P_DECAY] * 1.3f), toneHz(R.p[P_TONE]), PRE[R.style]);
    dDt.t = std::min(1.9f, dlyBeats() * 60 / bpm) * sr; eDt.t = std::min(3.9f, echBeats() * 60 / bpm) * sr;
    dFb = std::min(.88f, D.p[P_FB] * .9f); eFb = std::min(.93f, E.p[P_FB] * .97f);
    dTone.set(toneHz(D.p[P_TONE]) * (D.style == 2 ? .35f : 1), .7f, sr); dTone2.like(dTone);
    eHp.set(E.style == 1 ? 380.f : 140.f, .7f, sr); eHp2.like(eHp); eLp.set(E.style == 1 ? 2300.f : E.style == 2 ? 4200.f : 6500.f, .7f, sr); eLp2.like(eLp);
    for (int k = 0; k < 3; ++k) { bool live = st[size_t(k)].act || tail[size_t(k)] > 0; run[size_t(k)] = live || ret[size_t(k)].v > 1e-4f; static const float G[3] = { 1.6f, 1.1f, 1.25f }; ret[size_t(k)].t = live ? st[size_t(k)].p[P_MIX] * G[k] : 0; if (tail[size_t(k)] > 0) tail[size_t(k)] = std::max<int64_t>(0, tail[size_t(k)] - n); }
    // filtro: corte por estilo, ressonância e LFO no tempo da música (meia volta por tempo)
    lfo += TAU * float(bpm / 120.) * float(n) / sr; if (lfo > TAU) lfo -= TAU;
    float v = F.p[P_CUT], hz = F.style == 0 ? 60 * std::pow(300.f, v) : F.style == 1 ? 20 * std::pow(400.f, v) : 150 * std::pow(40.f, v); hz *= std::pow(2.f, std::sin(lfo) * F.p[P_LFO] * 2400 / 1200 * (F.act ? 1 : 0));
    const float kb = 1 - std::exp(-float(n) / (.015f * sr)); auto glide = [&](float& cur, float tgt) { cur = first ? tgt : std::exp(std::log(cur) + (std::log(tgt) - std::log(cur)) * kb); };
    glide(fHz, hz); fQ = F.style == 2 ? 1 + F.p[P_RES] * 9 : qFromDb(.7f + F.p[P_RES] * 14);
    const auto& S = st[F_DST]; static const float PREG[3] = { 12, 30, 8 }; glide(dPre, 1 + S.p[P_DRIVE] * PREG[S.style]); glide(dToneHz, toneHz(S.p[P_TONE])); dMix += first ? S.p[P_MIX] - dMix : (S.p[P_MIX] - dMix) * kb; first = false;
    for (auto& i : ins) if (i.used) i.coef(*this);
  }
  // inserção numa linha (ou na master, lane = MAXL): distorção e depois filtro
  void insert(int lane, float& l, float& r) {
    auto& I = ins[size_t(lane)]; const bool m = lane == MAXL; if (!I.used) { I.used = true; I.coef(*this); } // antes o 1º bloco rodava com o filtro zerado
    // liga e desliga em ~8 ms (antes era seco: estalo); ligando do zero, começa sem a memória da última vez
    const float tD = (m ? onMaster(F_DST) : on(F_DST, lane)) ? 1.f : 0.f, tF = (m ? onMaster(F_FLT) : on(F_FLT, lane)) ? 1.f : 0.f, kf = 1 - std::exp(-1 / (.008f * sr));
    if (tD > 0 && I.wD <= 0) I.freshD(); if (tF > 0 && I.wF <= 0) I.freshF();
    I.wD += (tD - I.wD) * kf; if (tD == 0 && I.wD < 1e-4f) I.wD = 0; I.wF += (tF - I.wF) * kf; if (tF == 0 && I.wF < 1e-4f) I.wF = 0;
    if (I.wD > 0) { const auto& S = st[F_DST]; static const float OUT[3] = { .6f * 1.40f, .4f * 1.58f, .55f * 1.16f }; /* calibrado contra o motor antigo */ float a = shape(I, 0, l * dPre), b = shape(I, 1, r * dPre); I.tl.run(a); I.tr.run(b); float w = dMix * OUT[S.style], xl = l * (1 - dMix) + I.tl.lp * w, xr = r * (1 - dMix) + I.tr.lp * w; l += (xl - l) * I.wD; r += (xr - r) * I.wD; }
    if (I.wF > 0) { const auto& F = st[F_FLT]; I.fl.run(l); I.fr.run(r); float k = F.style == 2 ? 1.8f : 1, xl = (F.style == 0 ? I.fl.lp : F.style == 1 ? I.fl.hp : I.fl.bp * I.fl.k) * k, xr = (F.style == 0 ? I.fr.lp : F.style == 1 ? I.fr.hp : I.fr.bp * I.fr.k) * k; /* passa-faixa com pico em 0 dB, como no navegador */ l += (xl - l) * I.wF; r += (xr - r) * I.wF; }
  }
  // envios de uma linha (ou da master) para reverb, delay e echo
  void send(int lane, int i, float l, float r) {
    const bool m = lane == MAXL;
    if (m ? onMaster(F_REV) : on(F_REV, lane)) { rL[i] += l; rR[i] += r; }
    if (m ? onMaster(F_DLY) : on(F_DLY, lane)) { dL[i] += l; dR[i] += r; }
    if (m ? onMaster(F_ECH) : on(F_ECH, lane)) { eL[i] += l; eR[i] += r; }
  }
  bool anySend() const { return run[0] || run[1] || run[2]; }
  // retorno dos três efeitos de tempo, somado na saída
  void returns(int i, float& L, float& R) {
    if (run[F_REV]) { float a, b; verb.run(rL[i], rR[i], a, b); float g = ret[F_REV].next(); verb.tl.run(a); verb.tr.run(b); static const float SK[3] = { .91f, 1.05f, .88f }; const float kk = revK * SK[st[F_REV].style]; L += verb.tl.lp * g * kk; R += verb.tr.lp * g * kk; }
    if (run[F_DLY]) delay(i, L, R); if (run[F_ECH]) echo(i, L, R);
  }
  void clearSends(int n) { for (int i = 0; i < n; ++i) rL[i] = rR[i] = dL[i] = dR[i] = eL[i] = eR[i] = 0; }
  float revK = .9f;
private:
  struct Ins { bool used = false; Svf tl, tr, fl, fr; Sat s0, s1; float hold[2] {}, ph = 0, wD = 0, wF = 0; bool fading() const { return wD > 0 || wF > 0; } void freshD() { tl.reset(); tr.reset(); s0 = s1 = Sat(); hold[0] = hold[1] = 0; } void freshF() { fl.reset(); fr.reset(); } void coef(const Effects& e) { tl.set(e.dToneHz, .7f, e.sr); tr.like(tl); fl.set(e.fHz, e.fQ, e.sr); fr.set(e.fHz, e.fQ, e.sr); } };
  std::array<Ins, MAXL + 1> ins {}; Verb verb; Line dl, dr, el, er; Smooth dDt, eDt; std::array<Smooth, 3> ret; std::array<int64_t, 3> tail {}; std::array<bool, 3> run {};
  bool first = true; float dMix = 1; float dFb = 0, eFb = 0, lfo = 0, wow = 0, fHz = 1000, fQ = .7f, dPre = 1, dToneHz = 6000; Svf dTone, dTone2, eHp, eHp2, eLp, eLp2; Sat dSat, dSat2, eSat, eSat2;
  float dlyBeats() const { static const float B[3] = { .75f, .5f, 1 }; const auto& s = st[F_DLY]; return s.xb > 0 ? s.xb : B[s.style]; }
  float echBeats() const { static const float B[6] = { .125f, .25f, .5f, .75f, 1, 2 }; return B[int(std::lround(st[F_ECH].p[P_BEAT] * 5))]; }
  // distorção: Drive arredonda, Fuzz corta torto, Crush reduz bits e amostras
  float shape(Ins& I, int c, float x) {
    switch (st[F_DST].style) {
      case 0: return (c ? I.s1 : I.s0).run(2.5f * x) / std::tanh(2.5f);
      case 1: { float y = x * 3; y = y > .85f ? .85f + .15f * std::tanh((y - .85f) * 4) : y < -1 ? -1 - .1f * std::tanh((-1 - y) * 4) : y; return y; }
      default: { if (c == 0) { I.ph += 1; } if (I.ph >= 3) I.ph -= 3; if (I.ph < 1) I.hold[c] = std::round(clampf(x, -1.2f, 1.2f) * 5) / 5; return I.hold[c]; }
    }
  }
  void delay(int i, float& L, float& R) {
    const auto& D = st[F_DLY]; float t = dDt.next(); if (D.style == 2) { wow += TAU * .7f / sr; if (wow > TAU) wow -= TAU; t *= 1 + .0025f * std::sin(wow); }
    float a = dl.at(t), b = dr.at(t), g = ret[F_DLY].next(); dTone.run(a); dTone2.run(b); float fa = dTone.lp, fb = dTone2.lp; if (D.style == 2) { fa = dSat.run(fa * 1.2f) / 1.2f; fb = dSat2.run(fb * 1.2f) / 1.2f; }
    if (D.style == 1) { dl.put(dL[i] * .5f + dR[i] * .5f + fb * dFb); dr.put(fa); L += a * g * .9f; R += fb * g * .9f; } // ping-pong: um lado de cada vez
    else { dl.put(dL[i] + fa * dFb); dr.put(dR[i] + fb * dFb); L += fa * g; R += fb * g; }
  }
  void echo(int i, float& L, float& R) {
    const auto& E = st[F_ECH]; float t = eDt.next(); if (E.style == 1) { wow += TAU * .55f / sr * .5f; t += .0018f * sr * std::sin(wow); }
    float a = el.at(t), b = er.at(t), g = ret[F_ECH].next(); eHp.run(a); eHp2.run(b); eLp.run(eHp.hp); eLp2.run(eHp2.hp); float fa = eLp.lp, fb = eLp2.lp;
    if (E.style == 1) { fa = eSat.run(fa * 2) / 2; fb = eSat2.run(fb * 2) / 2; }
    el.put(eL[i] + fa * eFb); er.put(eR[i] + fb * eFb); L += fa * g; R += fb * g;
  }
};

// Remix FX: filtro de DJ, gater, pitch, eco de dub e reverse / scratch / tape stop. Fica entre a mesa e o volume geral.
class Remix {
public:
  float sr = 48000, bpm = 124; bool open = false;
  void setup(float s) {
    sr = s; ringL.assign(size_t(4 * sr), 0); ringR = ringL; rw = 0; pl.init(size_t(.25f * sr)); pr.init(size_t(.25f * sr)); el.init(size_t(4.1f * sr)); er.init(size_t(4.1f * sr)); reset();
    lpF.snap(20000); hpF.snap(20); lpF.time(.02f, sr); hpF.time(.02f, sr); live.time(.012f, sr); live.snap(1); tapeG.time(.02f, sr); tapeG.snap(0); gateG.time(.0015f, sr); gateG.snap(1); send.time(.008f, sr); send.snap(0); wetP.time(.012f, sr); wetP.snap(0); eTime.time(.12f, sr); eTime.snap(.75f * 60 / bpm * sr);
  }
  void reset() { fOn = gOn = pOn = eOn = false; tape = 0; tapeOn = false; fx = .5f; fy = 0; ech = 0; eFbT = 0; }
  void filter(bool on, float x, float y) { fOn = on && std::fabs(x - .5f) >= .02f; fx = x; fy = y; }
  void gate(bool on, float v) { gOn = on; static const float DV[4] = { 1, 2, 4, 8 }; div = DV[std::min(3, int(v * 4))]; }
  void pitch(bool on, float v) { semi = std::round((v - .5f) * 24); pOn = on && semi != 0; }
  void echo(bool on, float x, float y, bool first) { static const float DIV[5] = { .5f, .75f, 1, 1.5f, 2 }; eOn = on; if (!on) return; float t = DIV[std::min(4, int(x * 5))] * 60 / bpm * sr; if (first) eTime.snap(t); eTime.t = t; eFbT = .2f + y * .48f; eLpHz = 3400 - y * 1900; ech = int64_t(12 * sr); }
  void tapeSet(int action, bool on) { // 1 reverse, 2 scratch, 3 tape stop
    if (!on) { tapeOn = false; tapeG.t = 0; live.time(tape == 3 ? .06f : .015f, sr); live.t = 1; return; }
    tape = action; tapeOn = true; tapeG.snap(1); tapeG.t = 1; tp = 0; tt = 0; live.time(.008f, sr); live.t = 0; frozen = rw; const float beat = 60 / bpm * sr;
    tlen = action == 1 ? std::min(3.5f * sr, 2 * beat) : action == 2 ? beat / 2 : 2.2f * .5f * sr + .05f * sr;
  }
  bool active() const { return fOn || gOn || pOn || eOn || ech > 0 || tapeOn || tapeG.v > 1e-4f || live.v < .999f || lpF.v < 19900 || hpF.v > 21 || gateG.v < .999f || wetP.v > 1e-4f; }
  // pos: amostras desde o 1º tempo (para o gater cortar no tempo)
  void run(float& L, float& R, double pos) {
    // filtro: esquerda passa-baixa, direita passa-alta, altura ressonância
    lpF.t = fOn && fx < .5f ? 60 * std::pow(20000.f / 60, fx / .5f) : 20000; hpF.t = fOn && fx > .5f ? 20 * std::pow(9000.f / 20, (fx - .5f) / .5f) : 20; float q = fOn ? qFromDb(.7f + fy * 14) : .7f;
    if ((++k & 15) == 0) { float a = lpF.next(), b = hpF.next(); for (int i = 0; i < 15; ++i) { lpF.next(); hpF.next(); } lp1.set(a, fx < .5f ? q : .7f, sr); lp2.set(a, fx < .5f ? q : .7f, sr); hp1.set(b, fx > .5f ? q : .7f, sr); hp2.set(b, fx > .5f ? q : .7f, sr); }
    lp1.run(L); lp2.run(R); hp1.run(lp1.lp); hp2.run(lp2.lp); L = hp1.hp; R = hp2.hp;
    // gater: corta metade de cada divisão, no tempo da música
    double per = sr * 60 / bpm / div, ph = gOn ? std::fmod(std::max(0.0, pos), per) / per : 0; gateG.t = gOn && ph >= .5 ? 0 : 1; float gg = gateG.next(); L *= gg; R *= gg;
    // pitch: duas leituras de um atraso que anda mais rápido ou mais devagar, cruzadas
    pl.put(L); pr.put(R); wetP.t = pOn ? 1 : 0; float w = wetP.next();
    if (w > 1e-4f) { const float D = .1f * sr, rate = std::pow(2.f, semi / 12); pph += (1 - rate) / D; pph -= std::floor(pph); float p2 = pph + .5f; p2 -= std::floor(p2); float d1 = 8 + pph * D, d2 = 8 + p2 * D, w1 = std::sin(PI * pph), w2 = std::sin(PI * p2); float a = pl.at(d1) * w1 + pl.at(d2) * w2, b = pr.at(d1) * w1 + pr.at(d2) * w2; L = L * (1 - w) + a * w; R = R * (1 - w) + b * w; }
    // eco de dub: tocar joga o som no eco; soltar deixa o rabo sumir. Nunca cresce: cada volta sai mais fraca
    send.t = eOn ? 1 : 0; float s = send.next(); eFb += ((eOn || ech > 0 ? eFbT : 0) - eFb) * .0005f; if (ech > 0 && !eOn) --ech;
    if (eOn || ech > 0) { if ((k & 15) == 0) { eLp.set(eLpHz, qFromDb(.9f), sr); eLp2.like(eLp); eHp.set(260, .7f, sr); eHp2.like(eHp); } wob += TAU * .35f / sr; if (wob > TAU) wob -= TAU; float t = eTime.next() + .0012f * sr * std::sin(wob), a = el.at(t), b = er.at(t);
      eHp.run(a); eHp2.run(b); eLp.run(eHp.hp); eLp2.run(eHp2.hp); float fa = esa.run(eLp.lp * 1.6f) / 1.6f, fb = esb.run(eLp2.lp * 1.6f) / 1.6f; el.put(L * s + fa * eFb); er.put(R * s + fb * eFb); L += fa * .8f; R += fb * .8f; }
    // a memória curta do que está tocando (para reverse, scratch e tape stop) para de gravar enquanto a fita toca
    float lv = live.next(); L *= lv; R *= lv;
    if (!tapeOn && (open || tape)) { ringL[size_t(rw)] = L; ringR[size_t(rw)] = R; if (++rw >= int(ringL.size())) rw = 0; }
    if (tapeOn || tapeG.v > 1e-4f) { float a, b; tapeRead(a, b); float tg = tapeG.next(); L += a * tg; R += b * tg; }
  }
private:
  std::vector<float> ringL, ringR; int rw = 0, frozen = 0, tape = 0, k = 0; bool tapeOn = false, fOn = false, gOn = false, pOn = false, eOn = false; float fx = .5f, fy = 0, div = 4, semi = 0, eFbT = 0, eFb = 0, eLpHz = 3000, wob = 0; double pph = 0, tp = 0, tt = 0, tlen = 0; int64_t ech = 0;
  Smooth lpF, hpF, live, gateG, send, wetP, eTime, tapeG; Svf lp1, lp2, hp1, hp2, eHp, eHp2, eLp, eLp2; Line pl, pr, el, er; Sat esa, esb;
  float ring(double back, bool right) const { int n = int(ringL.size()); double q = double(frozen) - back; while (q < 0) q += n; int i = int(q) % n; float f = float(q - std::floor(q)); int j = (i + 1) % n; const auto& v = right ? ringR : ringL; return v[size_t(i)] + f * (v[size_t(j)] - v[size_t(i)]); }
  void tapeRead(float& a, float& b) {
    const double len = std::max(64.0, tlen); float g = 1;
    if (tape == 1) { double back = 1 + std::fmod(tp, len); a = ring(back, false); b = ring(back, true); tp += 1; } // ao contrário, em laço
    else if (tape == 2) { double ph = std::fmod(tp, 2 * len), back = ph < len ? len - ph : ph - len + 1; a = ring(back, false); b = ring(back, true); tt += 1; tp += 1.05 + .55 * std::sin(TAU * bpm / 60 * 2 * tt / sr); } // vai e volta
    else { double t = tt / sr, rate = std::max(.015, 1 - (1 - .015) * t / 2.2); g = t < 2.2 * .82 ? 1.f : float(std::max(0.0, 1 - (t - 2.2 * .82) / (2.2 * .18 + .05))); double back = std::max(1.0, len - tp); a = ring(back, false) * g; b = ring(back, true) * g; tp += rate; } // a fita parando
    if (tape != 2) tt += 1; // soltou: a fita some em 20 ms (tapeG)
  }
};
}
