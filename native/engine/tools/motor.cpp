// Programa de console do motor (parte B): gera WAV, mede e compara. Nunca toca som.
//   motor gera   <house.json> <roteiros.json> <pasta smp> <saída> [A|B|C|D]   gera os WAVs dos roteiros
//   motor mede   <a.wav> [...]                                             pico, volume percebido e faixas
//   motor confere <house.json> <pasta smp>                                 relógio, variação, mudo, limites e custo
//   motor monta  <saída.wav> <silêncio em s>[:volume LUFS] <a.wav> [...]   junta vários, com o volume equilibrado
#include "../src/engine.h"
#include <ctime>
#include <cstdio>
#include <filesystem>
#include <new>
using namespace gs;
static std::atomic<long> gAlloc { 0 };
void* operator new(size_t n) { gAlloc++; if (void* p = std::malloc(n ? n : 1)) return p; throw std::bad_alloc(); }
void operator delete(void* p) noexcept { std::free(p); }
void operator delete(void* p, size_t) noexcept { std::free(p); }
static std::string slurp(const std::string& f) { std::ifstream i(f); if (!i) throw std::runtime_error("não abri " + f); return { (std::istreambuf_iterator<char>(i)), {} }; }
static void loadSmp(Engine& e, const std::string& d) { for (auto n : { "clap909", "palma", "hat_c", "hat_o", "ride", "crash", "letsgo", "conga_hi", "conga_mid", "conga_lo", "bongo_hi", "bongo_lo" }) { Audio a; if (readWav(d + "/" + n + ".wav", a)) { float pk = 1e-6f; for (float x : a.L) pk = std::max(pk, std::fabs(x)); for (auto* v : { &a.L, &a.R }) for (float& x : *v) x /= pk; e.smp.m[n] = std::move(a); } else printf("AVISO: faltou %s\n", n); } }
// volume percebido (filtro K da norma BS.1770, com os trechos quase mudos de fora)
static double loud(const Audio& a) {
  auto bq = [](std::vector<float> x, double b0, double b1, double b2, double a1, double a2) { double z1 = 0, z2 = 0; for (float& s : x) { double y = b0 * s + z1; z1 = b1 * s - a1 * y + z2; z2 = b2 * s - a2 * y; s = float(y); } return x; };
  std::vector<double> bl; std::vector<float> c[2]; int k = 0; for (auto* v : { &a.L, &a.R }) c[k++] = bq(bq(*v, 1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, .73248077421585), 1, -2, 1, -1.99004745483398, .99007225036621);
  for (size_t i = 0; i + 19200 <= a.size(); i += 4800) { double s = 0; for (size_t j = i; j < i + 19200; ++j) s += double(c[0][j]) * c[0][j] + double(c[1][j]) * c[1][j]; bl.push_back(s / 19200); }
  auto gate = [&](double th) { double s = 0; int n = 0; for (double x : bl) if (-.691 + 10 * std::log10(x + 1e-12) > th) { s += x; ++n; } return n ? -.691 + 10 * std::log10(s / n) : -99; };
  return gate(gate(-70) - 10);
}
static float peak(const Audio& a) { float p = 0; for (auto* v : { &a.L, &a.R }) for (float x : *v) p = std::max(p, std::fabs(x)); return p; }
static double rms(const std::vector<float>& x) { double s = 0; for (float v : x) s += v * v; return std::sqrt(s / std::max<size_t>(1, x.size())); }
static void measure(const char* nm, const Audio& a) {
  printf("%-34s pico %.3f  volume %6.1f LUFS  crista %4.1f dB | faixas dB", nm, peak(a), loud(a), 20 * std::log10(peak(a) / (rms(a.L) + 1e-9)));
  const float ed[] = { 20, 60, 120, 300, 800, 2500, 6000, 10000, 20000 };
  for (int b = 0; b < 8; ++b) { Svf h, h2, l, l2; h.set(ed[b], .7f, 48000); h2 = h; l.set(ed[b + 1], .7f, 48000); l2 = l; double s = 0; for (size_t i = 0; i < a.size(); ++i) { h.run((a.L[i] + a.R[i]) * .5f); h2.run(h.hp); l.run(h2.hp); l2.run(l.lp); s += l2.lp * l2.lp; } printf(" %5.1f", 10 * std::log10(s / double(a.size()) + 1e-12)); } 
  double m = 0, sd = 0; for (size_t i = 0; i < a.size(); ++i) { float x = a.L[i] + a.R[i], y = a.L[i] - a.R[i]; m += x * x; sd += y * y; } printf(" | lados/meio %.0f%%\n", 100 * std::sqrt(sd / (m + 1e-12)));
}
static Audio renderJob(Engine& e, const Json& secs, double bpm, const Kit& k, uint32_t seed = 20261130) {
  e.prepare(k, 48000, seed); e.bpm = bpm; e.launch = 2; int bars = 0; std::vector<int> st; for (auto& s : secs.a) { st.push_back(bars); bars += int(s["bars"].num()); }
  auto slot = [&](size_t i, int l) { return i < secs.a.size() ? int(secs[i]["lanes"][laneName(l)].num(-1)) : -1; };
  for (int l = 0; l < NLANES; ++l) e.push({ Cmd::SetClip, l, slot(0, l) }); e.push({ Cmd::Play });
  Audio a; size_t n = size_t((bars * 240 / bpm + 1.5) * 48000); a.L.resize(n); a.R.resize(n); int done = 0;
  for (size_t i = 0; i < n; i += 128) {
    if (e.step >= 13 && done == e.bar) { ++done; for (size_t z = 0; z <= st.size(); ++z) if ((z < st.size() ? st[z] : bars) == e.bar + 1) for (int l = 0; l < NLANES; ++l) { int s = slot(z, l); if (s != e.lane[size_t(l)].active) { if (s >= 0) e.push({ Cmd::Clip, l, s }); else e.push({ Cmd::Clip, l, e.lane[size_t(l)].active }); } } }
    e.process(&a.L[i], &a.R[i], int(std::min<size_t>(128, n - i)));
  }
  return a;
}
int main(int c, char** v) try {
  std::string m = c > 1 ? v[1] : "";
  if (m == "gera" && c >= 6) {
    Engine e; e.load(Json::parse(slurp(v[2]))); auto R = Json::parse(slurp(v[3])); loadSmp(e, v[4]); std::filesystem::create_directories(v[5]);
    for (int i = 0; i < NKITS; ++i) { const Kit& k = kit(i); if (c > 6 && k.id != std::string(v[6])) continue; for (auto& [job, secs] : R["jobs"].o) { auto a = renderJob(e, secs, R["bpm"].num(124), k); std::string f = std::string(v[5]) + "/" + job + "-" + k.id + ".wav"; writeWav24(f, a); printf("%-12s limitador %.1f dB  ", (job + "-" + k.id).c_str(), 20 * std::log10(e.limiterGain())); measure("", a); } }
    return 0;
  }
  if (m == "calibra" && c >= 6) { // acha o volume de cada som que iguala o do motor atual (pasta v[5] com os WAVs dele)
    Engine e; e.load(Json::parse(slurp(v[2]))); auto R = Json::parse(slurp(v[3])); loadSmp(e, v[4]); const char* J[] = { "kick", "clap", "snare", "hat", "ohat", "tom", "ride", "shaker", "tamb", "rim" };
    for (int i = 0; i < NKITS; ++i) { Kit k = kit(i); std::string o = std::string(k.id) + " { {"; for (size_t j = 0; j < 10; ++j) { Audio ref; if (!readWav(std::string(v[5]) + "/" + J[j] + ".wav", ref)) throw std::runtime_error("falta referência"); double lr = loud(ref), df = 0; for (int z = 0; z < 6; ++z) { df = lr - loud(renderJob(e, R["jobs"][J[j]], R["bpm"].num(124), k)); k.trim[j] += float(df); } char s[32]; snprintf(s, 32, "%s %.1ff", j ? "," : "", double(k.trim[j])); o += s; if (std::fabs(df) > .5) printf("(%s %s: sobrou %.1f dB)\n", k.id, J[j], df); } printf("%s } }\n", o.c_str()); }
    return 0;
  }
  if (m == "calibras" && c >= 6) { // o mesmo para os sintetizadores, com a bateria E
    Engine e; e.load(Json::parse(slurp(v[2]))); auto R = Json::parse(slurp(v[3])); loadSmp(e, v[4]); auto& T = synTrim(); static const char* J[NSYN] = { "bass0", "bass2", "bass3", "sub1", "chord0", "chord1", "chord2", "chord3", "pad0", "pad1", "pad2", "pad3", "arp0", "arp3", "lead0", "lead1", "lead2", "lead3", "fx0", "fx1", "fx2", "fx3" };
    for (int z = 0; z <= S_REV; ++z) { Audio ref; if (!readWav(std::string(v[5]) + "/" + J[z] + ".wav", ref)) throw std::runtime_error(std::string("falta ") + J[z]); double lr = loud(ref), df = 0; for (int q = 0; q < 6; ++q) { df = lr - loud(renderJob(e, R["jobs"][J[z]], R["bpm"].num(124), kit(4))); T[size_t(z)] += float(df); } printf("%s%.1ff", z ? ", " : "", double(T[size_t(z)])); if (std::fabs(df) > .5) fprintf(stderr, "(%s sobrou %.1f)", J[z], df); } puts(""); return 0;
  }
  if (m == "mixa" && c >= 6) { // volume de cada linha sozinha na música inteira, e o acerto até o alvo de cada uma
    Engine e; e.load(Json::parse(slurp(v[2]))); auto R = Json::parse(slurp(v[3])); loadSmp(e, v[4]); const auto& J = R["jobs"][v[5]]; static const double T[NLANES] = { -13, -20, -27, -28.5, -27, -27, -25.5, -15.5, -18, -20.5, -25, -26, -22, -26 }; printf("{ ");
    for (int q = 0; q < 2; ++q) for (int l = 0; l < NLANES; ++l) { Json K = J; bool used = false; for (auto& s : K.a) { auto& o = s.o["lanes"].o; for (auto it = o.begin(); it != o.end();) if (it->first != laneName(l)) it = o.erase(it); else { used = true; ++it; } } if (!used) continue; double lv = loud(renderJob(e, K, R["bpm"].num(124), kit(4))); e.mixDb[size_t(l)] += float(T[l] - lv); if (q) printf("%s: %.1f, ", laneName(l), double(e.mixDb[size_t(l)])); }
    puts("}"); return 0;
  }
  if (m == "musica" && c >= 7) { Engine e; e.load(Json::parse(slurp(v[2]))); auto R = Json::parse(slurp(v[3])); loadSmp(e, v[4]); auto a = renderJob(e, R["jobs"][v[5]], R["bpm"].num(124), kit(4)); writeWav24(v[6], a); printf("limitador %.1f dB, perdidos %u ", 20 * std::log10(e.limiterGain()), e.dropped.load()); measure(v[5], a); return 0; }
  if (m == "mede") { for (int i = 2; i < c; ++i) { Audio a; if (!readWav(v[i], a)) { printf("não li %s\n", v[i]); continue; } measure(std::filesystem::path(v[i]).filename().c_str(), a); } return 0; }
  if (m == "monta" && c > 4) {
    std::vector<Audio> in; double lo = 0; for (int i = 4; i < c; ++i) { Audio a; if (!readWav(v[i], a)) throw std::runtime_error(std::string("não li ") + v[i]); in.push_back(std::move(a)); } { auto t = std::string(v[3]); auto q = t.find(':'); lo = q == std::string::npos ? loud(in[0]) : std::atof(t.c_str() + q + 1); }
    std::vector<float> g; float top = 0; for (auto& a : in) { g.push_back(db(float(lo - loud(a)))); top = std::max(top, peak(a) * g.back()); } float all = top > .97f ? .97f / top : 1; Audio o; for (size_t i = 0; i < in.size(); ++i) { for (size_t j = 0; j < in[i].size(); ++j) { o.L.push_back(in[i].L[j] * g[i] * all); o.R.push_back(in[i].R[j] * g[i] * all); } o.L.insert(o.L.end(), size_t(std::atof(v[3]) * 48000), 0); o.R.resize(o.L.size(), 0); printf("%s: %+.1f dB\n", std::filesystem::path(v[4 + i]).filename().c_str(), 20 * std::log10(g[i] * all)); }
    return writeWav24(v[2], o) ? 0 : 1;
  }
  if (m == "confere" && c >= 4) {
    int bad = 0; auto ok = [&](bool b, const char* t, const std::string& d) { printf("%s  %s: %s\n", b ? "ok   " : "FALHA", t, d.c_str()); bad += !b; }; char s[256]; auto J = Json::parse(slurp(v[2]));
    for (int ki = 0; ki < NKITS; ++ki) {
      const Kit& k = kit(ki); printf("--- %s %s\n", k.id, k.name); Engine e; e.load(J); loadSmp(e, v[3]);
      // relógio: sem variação, cada batida tem que cair no lugar exato (Kick, 64 tempos)
      e.opt.human = false; e.opt.bus = false; e.prepare(k, 48000); float sw0 = e.swing; e.swing = 0; e.push({ Cmd::SetClip, KICK, 0 }); e.push({ Cmd::Play }); std::vector<float> L(48000 * 33), R(L.size()); std::vector<double> on; int was = 0;
      for (size_t i = 0; i < L.size(); ++i) { float a, b; e.process(&a, &b, 1); int t = 1 << 30; for (auto& x : e.drums.v[KICK]) if (x.on) t = std::min(t, x.t); if (t == 1 && was != 1) on.push_back(double(i)); was = t; }
      double worst = 0; for (size_t i = 1; i < on.size(); ++i) { double g = 60. / 124 / 4 * 48000, d = on[i] - on[0]; worst = std::max(worst, std::fabs(d - std::round(d / g) * g)); } snprintf(s, 256, "%zu batidas, maior erro %.2f amostra", on.size(), worst); ok(on.size() >= 64 && worst <= 1, "relógio", s); e.swing = sw0;
      // variação: a mesma batida (mesmo lugar do compasso, 16 compassos) nunca igual à anterior, linha por linha
      e.opt.human = true; e.opt.bus = false; std::string out; bool diff = true;
      for (int l = 0; l < NDRUM; ++l) { std::vector<std::vector<float>> h; e.prepare(k, 48000, 99); for (int z = 0; z < 16; ++z) { e.push({ Cmd::HitNow, l, RIDE, 1 }); std::vector<float> a(19200), b(19200); e.process(a.data(), b.data(), 19200); std::vector<float> z0(96000), z1(96000); e.process(z0.data(), z1.data(), 96000); h.push_back(a); }
        double mn = 99, mx = -99; for (size_t z = 1; z < h.size(); ++z) { double d = 0, p = 0; for (size_t i = 0; i < h[z].size(); ++i) { double q = h[z][i] - h[z - 1][i]; d += q * q; p += h[z][i] * h[z][i]; } double r = 10 * std::log10(d / (p + 1e-15) + 1e-15); mn = std::min(mn, r); mx = std::max(mx, r); } snprintf(s, 256, "%s %.0f a %.0f dB; ", laneName(l), mn, mx); out += s; diff &= mn > -60; }
      ok(diff, "diferença entre batidas seguidas (0 dB = outra batida)", out);
      // nada clipa, nada mudo, sem números quebrados: todas as linhas, os 4 loops, em 8 compassos
      e.opt.bus = true; float top = 0; bool mute = false, nan = false; std::string mm;
      for (int p = 0; p < 4; ++p) { e.prepare(k, 48000, 5); for (int l = 0; l < NDRUM; ++l) e.push({ Cmd::SetClip, l, p }); e.push({ Cmd::Play }); std::array<float, NDRUM> pk {}; float a[128], b[128]; for (int i = 0; i < 48000 * 16 / 128; ++i) { e.process(a, b, 128); for (int z = 0; z < 128; ++z) { top = std::max(top, std::max(std::fabs(a[z]), std::fabs(b[z]))); nan |= !std::isfinite(a[z]) || !std::isfinite(b[z]); } for (size_t l = 0; l < NDRUM; ++l) pk[l] = std::max(pk[l], e.lane[l].peak); } for (size_t l = 0; l < NDRUM; ++l) if (pk[l] < .01f) { mute = true; mm += std::string(laneName(int(l))) + " "; } }
      snprintf(s, 256, "pico %.3f%s%s, linhas mudas: %s", top, nan ? ", NÚMERO QUEBRADO" : "", "", mute ? mm.c_str() : "nenhuma"); ok(top < .97f && !nan && !mute, "saída", s);
      // mudo, solo e volume
      e.prepare(k, 48000, 5); e.push({ Cmd::SetClip, KICK, 0 }); e.push({ Cmd::SetClip, HAT, 3 }); e.push({ Cmd::Mute, KICK, 1 }); e.push({ Cmd::Mute, HAT, 1 }); e.push({ Cmd::Play }); { std::vector<float> a(96000), b(96000); e.process(a.data(), b.data(), 96000); std::vector<float> t(a.begin() + 24000, a.end()); double q = rms(t); e.push({ Cmd::Mute, HAT, 0 }); e.push({ Cmd::Solo, HAT, 1 }); e.process(a.data(), b.data(), 96000); double q2 = rms(a); ok(q < 1e-4 && q2 > 1e-3, "mudo e solo", std::to_string(q) + " / " + std::to_string(q2)); e.push({ Cmd::Solo, HAT, 0 }); e.push({ Cmd::Mute, KICK, 0 }); e.push({ Cmd::Stop }); e.process(a.data(), b.data(), 96000); e.process(a.data(), b.data(), 96000); double q3 = rms(std::vector<float>(a.begin() + 48000, a.end())); ok(q3 < 1e-5, "para e fica em silêncio", std::to_string(q3)); }
      // custo: bateria toda no loop mais cheio, blocos de 128; e o pior caso, todas as vozes (35) ao mesmo tempo
      struct C { static double now() { timespec t; clock_gettime(CLOCK_THREAD_CPUTIME_ID, &t); return double(t.tv_sec) + double(t.tv_nsec) * 1e-9; } }; e.prepare(k, 48000, 5); for (int l = 0; l < NDRUM; ++l) e.push({ Cmd::SetClip, l, 2 }); e.push({ Cmd::Play }); float a[128], b[128]; long al = gAlloc; double tot = 0, w = 0; std::vector<double> ts; ts.reserve(8000); al = gAlloc; for (int i = 0; i < 7500; ++i) { auto t0 = C::now(); e.process(a, b, 128); double d = (C::now() - t0); tot += d; w = std::max(w, d); ts.push_back(d); } long al2 = gAlloc; std::sort(ts.begin(), ts.end());
      snprintf(s, 256, "%.2f%% de um núcleo; pior bloco %.0f%% do prazo; 99,9%%: %.1f%%; memória reservada tocando: %ld", 100 * tot / 20, 100 * w / (128 / 48000.), 100 * ts[7492] / (128 / 48000.), al2 - al); ok(tot / 20 < .10 && al2 == al, "custo da bateria", s);
      double full = 0; int nv = 0; for (int i = 0; i < 400; ++i) { if (i % 8 == 0) for (int l = 0; l < NDRUM; ++l) for (int z = 0; z < 5; ++z) e.push({ Cmd::HitNow, l, RIDE, 1 }); auto t0 = C::now(); e.process(a, b, 128); full += (C::now() - t0); nv = std::max(nv, e.drums.voices()); } snprintf(s, 256, "%d vozes: %.2f%% de um núcleo", nv, 100 * full / (400 * 128 / 48000.)); ok(full / (400 * 128 / 48000.) < .10, "custo com muitas vozes", s);
      ok(e.dropped == 0, "eventos perdidos", std::to_string(e.dropped.load()));
    }
    { // House inteiro: 14 linhas com a bateria E
      printf("--- House inteiro (bateria E)\n"); Engine e; e.load(J); loadSmp(e, v[3]); const Kit& k = kit(4); std::vector<float> a(128), b(128); int fails = 0;
      // todos os 28 timbres: a mesma nota 8 vezes nunca sai igual, nem muda, nem quebrada
      std::string out; double worst = 99; bool nan = false, quiet = false;
      static const int LN[NSYN] = { BASS, BASS, BASS, SUB, CHORD, CHORD, CHORD, CHORD, PAD, PAD, PAD, PAD, ARP, ARP, LEAD, LEAD, LEAD, LEAD, FX, FX, FX, FX, BASS, BASS, CHORD, LEAD, PAD, LEAD }; static const char* NM[NSYN] = { "orgao", "serra", "101", "sub", "m1", "piano", "dub", "rhodes", "cordas", "quente", "coro", "swell", "pluck", "sino", "voz", "pluck2", "fm", "go", "riser", "impacto", "down", "reverse", "moog", "donk", "super", "soul", "juno", "orgao solo" };
      for (int z = 0; z < NSYN; ++z) { std::vector<std::vector<float>> h; e.opt.bus = false; e.prepare(k, 48000, 77); for (int r = 0; r < 8; ++r) { e.push({ Cmd::HitNow, LN[z], z, LN[z] <= SUB ? 41.f : 65.f }); std::vector<float> x(48000), y(48000); e.process(x.data(), y.data(), 48000); for (float q : x) nan |= !std::isfinite(q); std::vector<float> w(48000 * 4), w2(w.size()); e.process(w.data(), w2.data(), int(w.size())); h.push_back(x); } double mn = 99, p0 = 0; for (size_t r = 1; r < h.size(); ++r) { double d = 0, p = 0; for (size_t i = 0; i < h[r].size(); ++i) { double q = h[r][i] - h[r - 1][i]; d += q * q; p += h[r][i] * h[r][i]; } p0 = std::sqrt(p / 48000); mn = std::min(mn, 10 * std::log10(d / (p + 1e-15) + 1e-15)); quiet |= p0 < 3e-4; } if (p0 < 3e-4) out += std::string("MUDO:") + NM[z] + " "; snprintf(s, 256, "%s %.0f; ", NM[z], mn); out += s; worst = std::min(worst, mn); }
      ok(worst > -60 && !nan && !quiet, "28 timbres, notas seguidas diferentes (dB)", out); e.opt.bus = true;
      float top = 0; bool mute = false; std::string mm; nan = false; float lg = 1; int vmax = 0;
      for (int p = 0; p < 4; ++p) { e.prepare(k, 48000, 5); for (int l = 0; l < NLANES; ++l) e.push({ Cmd::SetClip, l, p }); e.push({ Cmd::Play }); std::array<float, NLANES> pk {}; for (int i = 0; i < 48000 * 16 / 128; ++i) { e.process(a.data(), b.data(), 128); vmax = std::max(vmax, e.syn.voices() + e.drums.voices()); for (int z = 0; z < 128; ++z) { top = std::max(top, std::max(std::fabs(a[z]), std::fabs(b[z]))); nan |= !std::isfinite(a[z]) || !std::isfinite(b[z]); } for (size_t l = 0; l < NLANES; ++l) pk[l] = std::max(pk[l], e.lane[l].peak); } lg = std::min(lg, e.limiterGain()); for (size_t l = 0; l < NLANES; ++l) if (pk[l] < .005f) { mute = true; mm += std::string(laneName(int(l))) + std::to_string(p) + " "; } }
      snprintf(s, 256, "pico %.3f, limitador até %.1f dB, até %d vozes, mudas: %s%s", top, 20 * std::log10(lg), vmax, mute ? mm.c_str() : "nenhuma", nan ? " NÚMERO QUEBRADO" : ""); ok(top < .97f && !nan && !mute, "14 linhas juntas, 4 loops", s);
      auto cpu = [] { timespec t; clock_gettime(CLOCK_THREAD_CPUTIME_ID, &t); return double(t.tv_sec) + double(t.tv_nsec) * 1e-9; };
      for (int p = 0; p < 4; ++p) { e.prepare(k, 48000, 5); for (int l = 0; l < NLANES; ++l) e.push({ Cmd::SetClip, l, p }); e.push({ Cmd::Play }); double tot = 0, w = 0; long al = gAlloc; for (int i = 0; i < 7500; ++i) { double t0 = cpu(); e.process(a.data(), b.data(), 128); double d = cpu() - t0; tot += d; w = std::max(w, d); } snprintf(s, 256, "loop %d em todas as linhas: %.1f%% de um núcleo; pior bloco %.0f%% do prazo; memória reservada: %ld", p + 1, 100 * tot / 20, 100 * w / (128 / 48000.), long(gAlloc) - al); ok(tot / 20 < .10 && gAlloc == al, "custo, 14 linhas", s); }
      // 64 vozes de sintetizador ao mesmo tempo, timbre por timbre (o mais caro manda)
      for (int z : { S_STR, S_CHOIR, S_PIANO, S_M1 }) { e.prepare(k, 48000, 5); for (int i = 0; i < 64; ++i) e.push({ Cmd::HitNow, LN[z], z, 48.f + float(i % 24) }); e.process(a.data(), b.data(), 128); int nv = 0; double t = 0; for (int i = 0; i < 300; ++i) { double t0 = cpu(); e.process(a.data(), b.data(), 128); t += cpu() - t0; nv = std::max(nv, e.syn.voices()); } snprintf(s, 256, "%d vozes de %s: %.1f%% de um núcleo", nv, NM[z], 100 * t / (300 * 128 / 48000.)); ok(t / (300 * 128 / 48000.) < .10, "64 sons", s); }
      e.prepare(k, 48000, 5); for (int l = 0; l < NLANES; ++l) e.push({ Cmd::SetClip, l, 1 }); e.push({ Cmd::Play }); std::vector<float> x(48000 * 12), y(x.size()); e.process(x.data(), y.data(), 48000 * 4); e.push({ Cmd::Stop }); e.process(x.data(), y.data(), 48000 * 12); double q = rms(std::vector<float>(x.begin() + 48000 * 11, x.end())); ok(q < 1e-4, "para e fica em silêncio", std::to_string(q)); ok(e.dropped == 0, "eventos perdidos", std::to_string(e.dropped.load())); (void) fails;
    }
    printf(bad ? "%d FALHAS\n" : "tudo certo\n", bad); return bad ? 1 : 0;
  }
  puts("uso: motor gera|mede|monta|confere ..."); return 2;
} catch (const std::exception& x) { printf("ERRO: %s\n", x.what()); return 1; }
