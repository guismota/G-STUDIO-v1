// Peças de som básicas. Nada aqui reserva memória na hora de tocar.
#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <vector>
namespace gs {
constexpr float PI = 3.14159265358979f, TAU = 2 * PI;
inline float db(float d) { return std::pow(10.f, d / 20.f); }
inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
// sorteio próprio: rápido e repetível (a mesma semente dá o mesmo som, o que permite comparar versões)
struct Rng {
  uint32_t s = 0x9e3779b9;
  uint32_t next() { s ^= s << 13; s ^= s >> 17; s ^= s << 5; return s; }
  float uni() { return float(next() >> 8) * (1.f / 16777216.f); }
  float bi() { return float(int32_t(next())) * (1.f / 2147483648.f); }
  float gauss() { return clampf((bi() + bi() + bi()) * 1.f, -2.2f, 2.2f); } // desvio perto de 1
  int upto(int n) { return int(next() % uint32_t(n)); }
};
// queda exponencial: sec = tempo até -60 dB
struct Decay { float v = 0, k = 0; void set(float peak, float sec, float sr) { v = peak; k = std::exp(-6.9078f / (std::max(.0005f, sec) * sr)); } float next() { float r = v; v *= k; return r; } };
struct Svf { // filtro de estado variável (passa-baixa, faixa e alta ao mesmo tempo)
  float g = 0, k = 1, a1 = 0, a2 = 0, a3 = 0, z1 = 0, z2 = 0, lp = 0, bp = 0, hp = 0;
  void set(float f, float q, float sr) { g = std::tan(PI * clampf(f, 10.f, sr * .47f) / sr); k = 1 / q; a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; }
  void reset() { z1 = z2 = 0; }
  void like(const Svf& o) { g = o.g; k = o.k; a1 = o.a1; a2 = o.a2; a3 = o.a3; } // só o ajuste de outro filtro; a memória do som (z1, z2) fica (copiar o filtro inteiro dava um tranco a cada bloco)
  void run(float x) { float v3 = x - z2; bp = a1 * z1 + a2 * v3; lp = z2 + a2 * z1 + a3 * v3; z1 = 2 * bp - z1; z2 = 2 * lp - z2; hp = x - k * bp - lp; }
};
struct Smooth { float v = 0, t = 0, k = .01f; void time(float sec, float sr) { k = 1 - std::exp(-1 / (sec * sr)); } void snap(float x) { v = t = x; } float next() { v += (t - v) * k; return v; } };
// saturação suave sem serrilhado (antiderivada da tanh)
struct Sat {
  double x1 = 0, F1 = 0;
  static double F(double x) { double a = std::fabs(x); return a + std::log1p(std::exp(-2 * a)) - 0.69314718056; }
  float run(float in) { double x = in, f = F(x), d = x - x1, y = std::fabs(d) > 1e-4 ? (f - F1) / d : std::tanh(.5 * (x + x1)); x1 = x; F1 = f; return float(y); }
};
// sala: rede de 8 atrasos com abafamento
struct Room {
  static constexpr int N = 8; std::array<std::vector<float>, N> d; std::array<int, N> p {}; std::array<float, N> lp {}, g {};
  std::vector<float> pre; int pp = 0; float damp = .4f; Svf hpL, hpR;
  void init(float sr, float rt, float size, float dampHz, float preSec) {
    const float ms[N] = { 11.3f, 13.7f, 17.1f, 19.9f, 23.3f, 27.7f, 31.1f, 37.3f };
    for (int i = 0; i < N; ++i) { int n = std::max(8, int(ms[i] * size * .001f * sr)); d[size_t(i)].assign(size_t(n), 0); p[size_t(i)] = 0; lp[size_t(i)] = 0; g[size_t(i)] = std::pow(10.f, -3.f * float(n) / (rt * sr)); }
    damp = 1 - std::exp(-TAU * dampHz / sr); pre.assign(size_t(std::max(1, int(preSec * sr))), 0); pp = 0; hpL.set(180, .7f, sr); hpR.set(180, .7f, sr);
  }
  void run(float in, float& L, float& R) {
    float x = pre[size_t(pp)]; pre[size_t(pp)] = in; if (++pp >= int(pre.size())) pp = 0;
    float o[N]; for (int i = 0; i < N; ++i) { auto u = size_t(i); float v = d[u][size_t(p[u])]; lp[u] += (v - lp[u]) * damp; o[i] = lp[u] * g[u]; }
    float m[N]; for (int i = 0; i < 4; ++i) { m[i] = o[i] + o[i + 4]; m[i + 4] = o[i] - o[i + 4]; }
    for (int h = 0; h < N; h += 4) { float a = m[h] + m[h + 2], b = m[h + 1] + m[h + 3], c = m[h] - m[h + 2], e = m[h + 1] - m[h + 3]; m[h] = a + b; m[h + 1] = a - b; m[h + 2] = c + e; m[h + 3] = c - e; }
    for (int i = 0; i < N; ++i) { auto u = size_t(i); d[u][size_t(p[u])] = m[i] * .35355339f + (i & 1 ? -x : x) + 1e-18f; if (++p[u] >= int(d[u].size())) p[u] = 0; }
    hpL.run((o[0] + o[2] - o[5] + o[7]) * .5f); hpR.run((o[1] - o[3] + o[4] + o[6]) * .5f); L = hpL.hp; R = hpR.hp;
  }
};
// compressor de grupo ("cola"): lento e suave, sem reagir ao grave do bumbo
struct Glue {
  float thr = -14, ratio = 2, knee = 8, env = 0, gr = 0, atk = 0, rel = 0, rms = 0, mk = 1; Svf sc;
  void init(float sr, float t, float r, float a, float rl, float make) { thr = t; ratio = r; atk = 1 - std::exp(-1 / (a * sr)); rel = 1 - std::exp(-1 / (rl * sr)); rms = 1 - std::exp(-1 / (.008f * sr)); mk = db(make); sc.set(110, .7f, sr); }
  float run(float l, float r) {
    sc.run((l + r) * .5f); env += (sc.hp * sc.hp - env) * rms; float L = 10 * std::log10(env + 1e-9f), o = L - thr, c = 0, s = 1 - 1 / ratio;
    if (o > knee / 2) c = o * s; else if (o > -knee / 2) { float z = o + knee / 2; c = s * z * z / (2 * knee); }
    gr += (c - gr) * (c > gr ? atk : rel); return db(-gr) * mk;
  }
};
// limitador final com antecipação: nunca deixa passar do teto
struct Limiter {
  static constexpr int W = 96; // 2 ms a 48 kHz
  float last = 1; // o ganho do último instante (faixas separadas)
  float ceil = .97f, rel = 0, hold = 1; std::array<float, W> dl {}, dr {}, req {}, box {}; int p = 0; double sum = W; float minGain = 1;
  void init(float sr, float c) { ceil = c; rel = 1 - std::exp(-1 / (.09f * sr)); req.fill(1); box.fill(1); sum = W; hold = 1; p = 0; dl.fill(0); dr.fill(0); }
  void run(float& l, float& r) {
    float pk = std::max(std::fabs(l), std::fabs(r)), g = pk > ceil ? ceil / pk : 1.f; req[size_t(p)] = g;
    float m = 1; for (float x : req) m = std::min(m, x);
    hold = m < hold ? m : hold + (m - hold) * rel;
    sum += double(hold) - double(box[size_t(p)]); box[size_t(p)] = hold;
    float G = float(sum / W); minGain = std::min(minGain, G); last = G;
    float ol = dl[size_t(p)], or_ = dr[size_t(p)]; dl[size_t(p)] = l; dr[size_t(p)] = r; if (++p >= W) p = 0;
    l = clampf(ol * G, -ceil, ceil); r = clampf(or_ * G, -ceil, ceil);
  }
};
}
