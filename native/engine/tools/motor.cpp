// Programa de console do motor (parte B): gera WAV, mede e compara. Nunca toca som.
//   motor gera   <house.json> <roteiros.json> <pasta smp> <saída> [A|B|C|D]   gera os WAVs dos roteiros
//   motor mede   <a.wav> [...]                                             pico, volume percebido e faixas
//   motor confere <house.json> <pasta smp>                                 relógio, variação, mudo, limites e custo
//   motor faixas <gênero.json> <pasta smp> [saída]                         faixas separadas: soma x mistura e mistura igual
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
static void loadSmp(Engine& e, const std::string& d) { for (auto n : { "clap909", "palma", "hat_c", "hat_o", "ride", "crash", "letsgo", "conga_hi", "conga_mid", "conga_lo", "bongo_hi", "bongo_lo", "logdrum" }) { Audio a; if (readWav(d + "/" + n + ".wav", a)) { float pk = 1e-6f; for (float x : a.L) pk = std::max(pk, std::fabs(x)); for (auto* v : { &a.L, &a.R }) for (float& x : *v) x /= pk; e.smp.m[n] = std::move(a); } else printf("AVISO: faltou %s\n", n); } }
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
  if (const char* ev = std::getenv("GS_VER")) { std::string q = ev; for (const char* k : { "bell", "pluck", "fm", "bass" }) { auto z = q.find(std::string(k) + "="); if (z == std::string::npos) continue; int n = std::atoi(q.c_str() + z + std::strlen(k) + 1); auto& V = synVer(); (std::string(k) == "bell" ? V.bell : std::string(k) == "pluck" ? V.pluck : std::string(k) == "fm" ? V.fm : V.bass) = n; } } // versões em teste (rodada 3)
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
    Engine e; auto J0m = Json::parse(slurp(v[2])); e.load(J0m); auto R = std::string(v[3]) == "-" ? Json() : Json::parse(slurp(v[3])); loadSmp(e, v[4]); const auto& J = std::string(v[3]) == "-" ? J0m["musica"] : R["jobs"][v[5]]; static const double T[NLANES] = { -13, -20, -27, -28.5, -27, -27, -25.5, -15.5, -18, -20.5, -25, -26, -22, -26 }; printf("{ ");
    for (int q = 0; q < 2; ++q) for (int l = 0; l < NLANES; ++l) { Json K = J; bool used = false; for (auto& s : K.a) { auto& o = s.o["lanes"].o; for (auto it = o.begin(); it != o.end();) if (it->first != laneName(l)) it = o.erase(it); else { used = true; ++it; } } if (!used) continue; double lv = loud(renderJob(e, K, J0m["style"]["bpm"].num(R["bpm"].num(124)), kit(e.kitId))); e.mixDb[size_t(l)] += float(T[l] - lv); if (q) printf("%s: %.1f, ", laneName(l), double(e.mixDb[size_t(l)])); }
    puts("}"); return 0;
  }
  if (m == "musica" && c >= 7) { Engine e; auto J0 = Json::parse(slurp(v[2])); e.load(J0); auto R = std::string(v[3]) == "-" ? Json() : Json::parse(slurp(v[3])); loadSmp(e, v[4]); auto a = renderJob(e, std::string(v[3]) == "-" ? J0["musica"] : R["jobs"][v[5]], J0["style"]["bpm"].num(R["bpm"].num(124)), kit(e.kitId)); writeWav24(v[6], a); printf("limitador %.1f dB, perdidos %u ", 20 * std::log10(e.limiterGain()), e.dropped.load()); measure(v[5], a); return 0; }
  if (m == "efeitos" && c >= 6) { // cada caso de fx-casos.json no motor novo: WAV e quanto o efeito acrescenta (volume percebido)
    Engine e; e.load(Json::parse(slurp(v[2]))); auto C = Json::parse(slurp(v[3])); loadSmp(e, v[4]); std::filesystem::create_directories(v[5]); static const char* FK[5] = { "rev", "dly", "ech", "dst", "flt" }; static const char* PK[NP] = { "mix", "decay", "tone", "fb", "beat", "drive", "cut", "res", "lfo" };
    static const float DEF[5][NP] = { { .35f, .5f, .6f, .4f, .6f, .4f, .6f, .25f, 0 }, { .35f, .5f, .6f, .4f, .6f, .4f, .6f, .25f, 0 }, { .5f, .5f, .6f, .55f, .6f, .4f, .6f, .25f, 0 }, { 1, .5f, .6f, .4f, .6f, .4f, .6f, .25f, 0 }, { .35f, .5f, .6f, .4f, .6f, .4f, .6f, .25f, 0 } };
    for (auto& cs : C["casos"].a) {
      e.fx.st = {}; e.prepare(kit(e.kitId), 48000); e.bpm = C["bpm"].num(124); for (int f = 0; f < 5; ++f) for (int q = 0; q < NP; ++q) e.push({ Cmd::Fx, f, q, DEF[f][q] });
      int fi = -1; for (int f = 0; f < 5; ++f) if (cs["fx"].s == FK[f]) fi = f;
      if (fi >= 0) { uint32_t mask = 0; for (auto& l : cs["links"].a) for (int z = 0; z < NLANES; ++z) if (l.s == laneName(z)) mask |= 1u << z; e.push({ Cmd::Fx, fi, FF_STYLE, float(cs["style"].num()) }); e.push({ Cmd::Fx, fi, FF_MASK, float(mask) }); e.push({ Cmd::Fx, fi, FF_MASTER, cs["master"].num() ? 1.f : 0.f }); for (int q = 0; q < NP; ++q) if (cs["p"][PK[q]].t == Json::Num) e.push({ Cmd::Fx, fi, q, float(cs["p"][PK[q]].n) }); e.push({ Cmd::Fx, fi, FF_ACT, 1 }); }
      for (auto& [k2, val] : C["lanes"].o) for (int z = 0; z < NLANES; ++z) if (k2 == laneName(z)) e.push({ Cmd::SetClip, z, int(val.num()) });
      e.push({ Cmd::Play }); const int bars = int(C["bars"].num(4)); Audio a; size_t n = size_t((bars * 240 / e.bpm + 4) * 48000), stop = size_t(bars * 240 / e.bpm * 48000); a.L.resize(n); a.R.resize(n); bool st = false;
      for (size_t i = 0; i < n; i += 128) { if (!st && i >= stop) { st = true; for (int z = 0; z < NLANES; ++z) e.push({ Cmd::SetClip, z, -1 }); } e.process(&a.L[i], &a.R[i], int(std::min<size_t>(128, n - i))); }
      writeWav24(std::string(v[5]) + "/" + cs["nome"].s + ".wav", a); printf("%-12s %6.1f LUFS  pico %.3f\n", cs["nome"].s.c_str(), loud(a), peak(a));
    }
    return 0;
  }
  if (m == "xpad" && c >= 4) { // efeitos como a tela manda (estado inteiro a cada mudança, como Motor::fxState): estalos e quanto o reenvio muda o som
    Engine e; e.load(Json::parse(slurp(v[2]))); loadSmp(e, v[3]); const std::string out = c > 4 ? v[4] : ""; if (!out.empty()) std::filesystem::create_directories(out);
    static const char* FK[5] = { "rev", "dly", "ech", "dst", "flt" }; static const int XP[5] = { P_MIX, -1, P_BEAT, P_DRIVE, P_CUT }; static const float ECHB[6] = { .125f, .25f, .5f, .75f, 1, 2 };
    struct St { bool act = false, master = false; int style = 0; uint32_t mask = 0; float xb = 0; float p[NP] { .35f, .5f, .6f, .4f, .6f, .4f, .6f, .25f, 0 }; };
    auto send = [&](int f, const St& s) { for (int q = 0; q < NP; ++q) e.push({ Cmd::Fx, f, q, s.p[q] }); e.push({ Cmd::Fx, f, FF_STYLE, float(s.style) }); e.push({ Cmd::Fx, f, FF_MASK, float(s.mask) }); e.push({ Cmd::Fx, f, FF_MASTER, s.master ? 1.f : 0.f }); e.push({ Cmd::Fx, f, FF_XB, s.xb }); e.push({ Cmd::Fx, f, FF_ACT, s.act ? 1.f : 0.f }); };
    // estalo: pico do que sobra acima de 10 kHz (pad, sub e os efeitos de tempo quase não têm nada lá; um corte seco espalha energia por todas as alturas)
    auto clicks = [](const Audio& a) { float m = 0; for (auto* x : { &a.L, &a.R }) { Svf h1, h2; h1.set(10000, .7f, 48000); h2 = h1; for (size_t j = 0; j < x->size(); ++j) { h1.run((*x)[j]); h2.run(h1.hp); if (j > 4800) m = std::max(m, std::fabs(h2.hp)); } } return m * 1000; };
    auto diffDb = [](const Audio& a, const Audio& b) { double s = 0, d = 0; for (size_t i = 0; i < a.size(); ++i) { s += double(a.L[i]) * a.L[i]; d += double(a.L[i] - b.L[i]) * (a.L[i] - b.L[i]); } return 10 * std::log10((d + 1e-20) / (s + 1e-20)); };
    // caso: 0 parado (estado uma vez), 1 repete o mesmo estado a cada 16 ms, 2 X-Pad (dedo indo e voltando, música toda), 3 liga e desliga a cada 1/4 de compasso
    std::vector<std::string> LN; { std::string q = std::getenv("GS_LINHAS") ? std::getenv("GS_LINHAS") : "pad,sub", t; for (char ch : q + ",") { if (ch == ',') { if (!t.empty()) LN.push_back(t); t.clear(); } else t += ch; } }
    const int SO = std::getenv("GS_FX") ? std::atoi(std::getenv("GS_FX")) : -1;
    auto render = [&](int f, int caso, int style) { e.fx.st = {}; e.prepare(kit(e.kitId), 48000); e.bpm = 124; if (std::getenv("GS_REVK")) e.fx.revK = float(std::atof(std::getenv("GS_REVK"))); for (int ff = 0; ff < 5; ++ff) send(ff, St());
      for (auto& z : LN) for (int l = 0; l < NLANES; ++l) if (laneName(l) == z) e.push({ Cmd::SetClip, l, 0 });
      St s; s.style = style; s.mask = 0; for (auto& z : LN) for (int l = 0; l < NLANES; ++l) if (laneName(l) == z) s.mask |= 1u << l; if (f == 3) s.p[P_MIX] = 1;
      if (caso != 2 && caso != 3) { s.act = true; send(f, s); }
      e.push({ Cmd::Play }); const size_t bar = size_t(240 / 124. * 48000), n = 4 * bar, X0 = bar / 2, X1 = 3 * bar + bar / 2; Audio a; a.L.resize(n); a.R.resize(n); size_t next = 0; bool down = false;
      for (size_t i = 0; i < n; i += 128) {
        if (i >= next) { next = i + 768;
          if (caso == 1) send(f, s);
          if (caso == 2) { if (i >= X0 && i < X1) { const float ph = float(i - X0) / float(X1 - X0), fr = ph < .5f ? ph * 2 : 2 - ph * 2; St x = s; x.mask = 0; x.master = true; x.act = true; if (f == 1) x.xb = ECHB[std::min(5, int(fr * 6))]; else x.p[XP[f]] = fr; send(f, x); down = true; } else if (down) { down = false; send(f, s); } }
          if (caso == 3) { St x = s; x.act = (i / (bar / 4)) % 2 == 1; send(f, x); } }
        e.process(&a.L[i], &a.R[i], int(std::min<size_t>(128, n - i))); }
      return a; };
    for (int f = 0; f < 5; ++f) for (int style = 0; style < 3; ++style) { if (SO >= 0 && f != SO) continue;
      auto a0 = render(f, 0, style); const float lg0 = e.limiterGain(); auto a1 = render(f, 1, style), a2 = render(f, 2, style), a3 = render(f, 3, style);
      printf("%s%d  pico acima de 10 kHz (x1000): parado %5.1f  repetindo %5.1f  X-Pad %5.1f  liga/desliga %5.1f | repetir o mesmo estado muda o som em %6.1f dB | limitador parado %.1f dB, pico %.2f\n", FK[f], style, clicks(a0), clicks(a1), clicks(a2), clicks(a3), diffDb(a0, a1), 20 * std::log10(lg0), [&] { float m = 0; for (float x : a0.L) m = std::max(m, std::fabs(x)); return m; }());
      if (!out.empty() && style == 0) { writeWav24(out + "/" + FK[f] + "-xpad.wav", a2); writeWav24(out + "/" + FK[f] + "-parado.wav", a0); writeWav24(out + "/" + FK[f] + "-repete.wav", a1); writeWav24(out + "/" + FK[f] + "-liga.wav", a3); }
    }
    return 0;
  }
  if (m == "faixas" && c >= 4) { // faixas separadas (X2): a soma das faixas tem que bater com a mistura; com elas ligadas, a mistura não muda
    const Json J = Json::parse(slurp(v[2])); float limG = 1; const std::string out = c > 4 ? v[4] : ""; if (!out.empty()) std::filesystem::create_directories(out);
    std::vector<float> buf(size_t(Engine::NST) * 2 * Engine::MAXB);
    auto caso = [&](const char* nome, float master, bool sends, bool stems, std::vector<Audio>* st) {
      auto E = std::make_unique<Engine>(); Engine& e = *E; e.load(J); loadSmp(e, v[3]); // um motor novo por rodada: o mesmo começo
      e.fx.st = {}; e.prepare(kit(e.kitId), 48000); e.bpm = 124; e.push({ Cmd::Master, 0, 0, master });
      const char* so = std::getenv("GS_SO"); if (std::getenv("GS_SEMBUS")) e.opt.bus = false; if (std::getenv("GS_SEMVAR")) e.opt.human = false;
      for (int l = 0; l < NLANES; ++l) if (!so || laneName(l) == std::string(so)) e.push({ Cmd::SetClip, l, l == FX ? 1 : 0 });
      if (sends) { auto fxs = [&](int f, uint32_t mask) { e.push({ Cmd::Fx, f, P_MIX, .5f }); e.push({ Cmd::Fx, f, FF_MASK, float(mask) }); e.push({ Cmd::Fx, f, FF_ACT, 1 }); }; fxs(0, (1u << CLAP) | (1u << CHORD) | (1u << PAD)); fxs(1, (1u << LEAD) | (1u << HAT)); }
      e.push({ Cmd::Play }); e.stemBuf = stems ? buf.data() : nullptr;
      const size_t n = size_t(8 * 240 / 124. * 48000); Audio a; a.L.resize(n); a.R.resize(n); if (st) st->assign(Engine::NST, Audio());
      for (size_t i = 0; i < n; i += 512) { const int k = int(std::min<size_t>(512, n - i)); if (i == 48000 * 3) e.push({ Cmd::Shot, 3, 0 }); e.process(&a.L[i], &a.R[i], k);
        if (st) for (int q = 0; q < Engine::NST; ++q) { auto& A = (*st)[size_t(q)]; if (A.L.empty()) { A.L.assign(n, 0); A.R.assign(n, 0); } if (!e.stemOn[size_t(q)]) continue; const float* sl = &buf[size_t(q) * 2 * Engine::MAXB]; for (int j = 0; j < k; ++j) { A.L[i + size_t(j)] = sl[j]; A.R[i + size_t(j)] = sl[Engine::MAXB + j]; } } }
      e.stemBuf = nullptr; limG = e.limiterGain(); (void) nome; return a; };
    int bad = 0;
    for (auto [nome, master, sends] : std::vector<std::tuple<const char*, float, bool>> { { "normal", .8f, false }, { "reverb e delay", .8f, true }, { "limitador forte", 2.5f, true } }) {
      Audio semF = caso(nome, master, sends, false, nullptr); std::vector<Audio> st; Audio a = caso(nome, master, sends, true, &st);
      bool igual = semF.L == a.L && semF.R == a.R; const size_t W = 0, n = a.size(); /* as faixas já saem com o atraso do limitador */ double s = 0, d = 0; int usadas = 0; float pk = 0;
      for (auto& x : st) { float m = 0; for (float y : x.L) m = std::max(m, std::fabs(y)); if (m > 1e-6f) usadas++; pk = std::max(pk, m); }
      for (size_t i = 48000; i + W < n; ++i) { double sl = 0, sr = 0; for (auto& x : st) { sl += x.L[i]; sr += x.R[i]; } const double ol = a.L[i + W], orr = a.R[i + W]; s += ol * ol + orr * orr; d += (ol - sl) * (ol - sl) + (orr - sr) * (orr - sr); }
      const double dif = 10 * std::log10((d + 1e-30) / (s + 1e-30));
      if (std::getenv("GS_DEPURA")) { int best = 0; double bd = 1e30; std::vector<double> S(n); for (size_t i = 0; i < n; ++i) { double x = 0; for (auto& y : st) x += y.L[i]; S[i] = x; } for (int w = 0; w < 400; ++w) { double dd = 0; for (size_t i = 48000; i + 400 < n; ++i) dd += (a.L[i + size_t(w)] - S[i]) * (a.L[i + size_t(w)] - S[i]); if (dd < bd) { bd = dd; best = w; } } double sx = 0, sy = 0; for (size_t i = 48000; i + 400 < n; ++i) { sx += S[i] * a.L[i + size_t(best)]; sy += S[i] * S[i]; } printf("  melhor atraso %d, escala %.3f, dif nele %.1f dB\n", best, sx / sy, 10 * std::log10(bd / (s / 2))); } const bool ok = igual && dif < -20; // a sobra é a distorção da saturação da bateria, que nenhuma faixa sozinha tem
      printf("%s  %-16s mistura igual com as faixas ligadas: %s; %d faixas com som; soma das faixas x mistura: %6.1f dB; maior pico de faixa %.2f; limitador %.1f dB\n", ok ? "ok   " : "FALHA", nome, igual ? "sim" : "NÃO", usadas, dif, pk, 20 * std::log10(limG));
      bad += !ok;
      if (!out.empty() && sends && master < 1) { writeWav24(out + "/mistura.wav", a); for (int q = 0; q < Engine::NST; ++q) { float m = 0; for (float y : st[size_t(q)].L) m = std::max(m, std::fabs(y)); if (m > 1e-6f) writeWav24(out + "/" + (q == Engine::ST_FX ? std::string("efeitos") : q == Engine::ST_OS ? std::string("oneshots") : std::string(laneName(q))) + ".wav", st[size_t(q)]); } }
    }
    puts(bad ? "faixas: com falhas" : "faixas: tudo certo"); return bad ? 1 : 0;
  }
  if (m == "oneshots" && c >= 5) { // os 8 One Shots no motor novo, um WAV cada (volume 1)
    Engine e; e.load(Json::parse(slurp(v[2]))); loadSmp(e, v[3]); std::filesystem::create_directories(v[4]);
    for (int i = 0; i < 8; ++i) { e.prepare(kit(e.kitId), 48000); e.push({ Cmd::ShotVol, 0, 0, 1 }); e.push({ Cmd::Shot, i, 0 }); Audio a; a.L.resize(size_t(48000 * 7.9)); a.R.resize(a.L.size()); e.process(a.L.data(), a.R.data(), int(a.L.size())); writeWav24(std::string(v[4]) + "/os" + std::to_string(i) + ".wav", a); printf("os%d %6.1f LUFS  pico %.3f\n", i, loud(a), peak(a)); }
    return 0;
  }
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
      // relógio: sem variação, cada batida tem que cair no lugar exato (Kick, 64 tempos; no 4x4 são 64 batidas, no bumbo quebrado bem menos)
      e.opt.human = false; e.opt.bus = false; e.prepare(k, 48000); float sw0 = e.swing; e.swing = 0; e.push({ Cmd::SetClip, KICK, 0 }); e.push({ Cmd::Play }); std::vector<float> L(48000 * 33), R(L.size()); std::vector<double> on; int was = 0;
      for (size_t i = 0; i < L.size(); ++i) { float a, b; e.process(&a, &b, 1); int t = 1 << 30; for (auto& x : e.drums.v[KICK]) if (x.on) t = std::min(t, x.t); if (t == 1 && was != 1) on.push_back(double(i)); was = t; }
      double worst = 0; for (size_t i = 1; i < on.size(); ++i) { double g = 60. / e.bpm / 4 * 48000, d = on[i] - on[0]; worst = std::max(worst, std::fabs(d - std::round(d / g) * g)); } snprintf(s, 256, "%zu batidas, maior erro %.2f amostra", on.size(), worst); ok(on.size() >= 24 && worst <= 1, "relógio", s); /* 24: o bumbo quebrado do Drum & Bass tem menos batidas que o 4x4 */ e.swing = sw0;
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
    { // efeitos da barra e Remix FX (C2b)
      printf("--- efeitos e Remix FX\n"); Engine e; e.load(J); loadSmp(e, v[3]); std::vector<float> a(128), b(128);
      auto cpu = [] { timespec t; clock_gettime(CLOCK_THREAD_CPUTIME_ID, &t); return double(t.tv_sec) + double(t.tv_nsec) * 1e-9; };
      auto runS = [&](double sec, float& pk, bool& nan, double& rmsOut) { pk = 0; nan = false; double q = 0; size_t nn = 0; for (int i = 0; i < int(sec * 48000 / 128); ++i) { e.process(a.data(), b.data(), 128); for (int z = 0; z < 128; ++z) { pk = std::max(pk, std::max(std::fabs(a[size_t(z)]), std::fabs(b[size_t(z)]))); nan |= !std::isfinite(a[size_t(z)]); q += double(a[size_t(z)]) * a[size_t(z)]; ++nn; } } rmsOut = std::sqrt(q / double(nn)); };
      // tudo ligado ao mesmo tempo, em todas as linhas e na master, nos 3 estilos de cada um
      for (int sty = 0; sty < 3; ++sty) {
        e.fx.st = {}; e.prepare(kit(e.kitId), 48000); for (int l = 0; l < NLANES; ++l) e.push({ Cmd::SetClip, l, 2 }); for (int f = 0; f < 5; ++f) { e.push({ Cmd::Fx, f, FF_STYLE, float(sty) }); e.push({ Cmd::Fx, f, FF_MASK, float((1u << NLANES) - 1) }); e.push({ Cmd::Fx, f, P_MIX, 1 }); e.push({ Cmd::Fx, f, P_FB, 1 }); e.push({ Cmd::Fx, f, P_DRIVE, 1 }); e.push({ Cmd::Fx, f, P_RES, 1 }); e.push({ Cmd::Fx, f, P_LFO, 1 }); e.push({ Cmd::Fx, f, FF_ACT, 1 }); }
        e.push({ Cmd::Play }); float pk; bool nan; double r0; long al = gAlloc; double t0 = cpu(); runS(10, pk, nan, r0); double c1 = cpu() - t0; snprintf(s, 256, "estilo %d, tudo no máximo: pico %.3f, %.1f%% de um núcleo, memória reservada %ld", sty + 1, pk, 100 * c1 / 10, long(gAlloc) - al); ok(pk < .97f && !nan && gAlloc == al && c1 / 10 < .10, "efeitos ligados", s);
      }
      // Remix FX inteiro por cima, música tocando
      e.fx.st = {}; e.prepare(kit(e.kitId), 48000); for (int l = 0; l < NLANES; ++l) e.push({ Cmd::SetClip, l, 0 }); e.push({ Cmd::Play }); e.push({ Cmd::Rx, 1, 6 }); float pk; bool nan; double r0, r1, r2;
      runS(4, pk, nan, r0); e.push({ Cmd::Rx, 1, 0, .2f, .8f }); e.push({ Cmd::Rx, 1, 1, .9f }); e.push({ Cmd::Rx, 1, 2, .9f }); e.push({ Cmd::Rx, 1, 7, .5f, 1 }); long al = gAlloc; double t0 = cpu(); runS(6, pk, nan, r1); double c1 = cpu() - t0;
      snprintf(s, 256, "filtro, gater, pitch e eco juntos: pico %.3f, %.1f%% de um núcleo, memória %ld", pk, 100 * c1 / 6, long(gAlloc) - al); ok(pk < .97f && !nan && gAlloc == al, "Remix FX", s);
      // o eco de dub nunca cresce: com a música parada, cada segundo mais baixo que o anterior
      e.push({ Cmd::Rx, 0, 0 }); e.push({ Cmd::Rx, 0, 1 }); e.push({ Cmd::Rx, 0, 2 }); e.push({ Cmd::Rx, 1, 3, .5f, 1 }); runS(.5, pk, nan, r0); e.push({ Cmd::Rx, 0, 3 }); e.push({ Cmd::Stop }); std::string o; double last = 9; bool down = true; for (int z = 0; z < 6; ++z) { runS(1, pk, nan, r2); o += std::to_string(int(20 * std::log10(r2 + 1e-9))) + " "; if (z > 0) down &= r2 < last * 1.02; last = r2; } ok(down, "eco de dub some sozinho (dB por segundo)", o);
      // fitas: reverse, scratch e tape stop soam com a música parada; soltar volta ao normal
      for (int t = 1; t <= 3; ++t) { e.prepare(kit(e.kitId), 48000); for (int l = 0; l < NLANES; ++l) e.push({ Cmd::SetClip, l, 0 }); e.push({ Cmd::Play }); e.push({ Cmd::Rx, 1, 6 }); runS(4, pk, nan, r0); e.push({ Cmd::Stop }); runS(.6, pk, nan, r1); e.push({ Cmd::Rx, 1, 4, float(t) }); runS(1.2, pk, nan, r1); e.push({ Cmd::Rx, 0, 4, float(t) }); runS(.6, pk, nan, r2); snprintf(s, 256, "%s: com a música parada %.0f dB, depois de soltar %.0f dB", t == 1 ? "reverse" : t == 2 ? "scratch" : "tape stop", 20 * std::log10(r1 + 1e-9), 20 * std::log10(r2 + 1e-9)); ok(r1 > 1e-3 && r2 < r1 * .3 && !nan, "fita", s); }
      // gater: metade de cada divisão em silêncio
      e.prepare(kit(e.kitId), 48000); e.push({ Cmd::SetClip, PAD, 0 }); e.push({ Cmd::Play }); runS(1, pk, nan, r0); e.push({ Cmd::Rx, 1, 1, .5f }); { std::vector<float> x(48000 * 2), y(x.size()); e.process(x.data(), y.data(), int(x.size())); int quiet = 0; for (size_t i = 0; i < x.size(); i += 48) { float m = 0; for (size_t j = i; j < i + 48 && j < x.size(); ++j) m = std::max(m, std::fabs(x[j])); quiet += m < 1e-3f; } snprintf(s, 256, "%.0f%% do tempo calado", 100. * quiet / (x.size() / 48.)); ok(quiet > int(x.size() / 48 * .35) && quiet < int(x.size() / 48 * .6), "gater", s); }
      ok(e.dropped == 0, "eventos perdidos", std::to_string(e.dropped.load()));
    }
    { // linhas criadas pelas telas (C4a): Livre e Criar novo, até 50 além das 14 do gênero
      printf("--- linhas das telas (Livre, Criar novo)\n"); Engine e; e.load(J); loadSmp(e, v[3]); std::vector<float> a(128), b(128); std::vector<std::unique_ptr<Pattern>> own;
      auto cpu = [] { timespec t; clock_gettime(CLOCK_THREAD_CPUTIME_ID, &t); return double(t.tv_sec) + double(t.tv_nsec) * 1e-9; };
      auto mk = [&](int sl, int t) { e.reserveLane(sl, t); e.push({ Cmd::Lane, sl, t }); const auto& L = e.st["p"][laneName(t)].a; for (size_t i = 0; i < std::min<size_t>(4, L.size()); ++i) { own.push_back(std::make_unique<Pattern>(e.parse(L[i], t))); e.push({ Cmd::Pat, sl, int(i), 0, 0, own.back().get() }); } };
      auto lvl = [&](double sec, float& pk, bool& nan) { double q = 0; size_t nn = 0; pk = 0; nan = false; for (int i = 0; i < int(sec * 48000 / 128); ++i) { e.process(a.data(), b.data(), 128); for (int z = 0; z < 128; ++z) { q += double(a[size_t(z)]) * a[size_t(z)] + double(b[size_t(z)]) * b[size_t(z)]; pk = std::max(pk, std::max(std::fabs(a[size_t(z)]), std::fabs(b[size_t(z)]))); nan |= !std::isfinite(a[size_t(z)]); } nn += 256; } return 10 * std::log10(q / double(nn) + 1e-20); };
      const double bar = 240 / e.bpm; float pk; bool nan;
      e.prepare(kit(e.kitId), 48000); for (int t = 0; t < NLANES; ++t) mk(NLANES + t, t); e.process(a.data(), b.data(), 128);
      // cada tipo: a linha nova com o loop 1 do gênero soa como a linha do gênero
      std::string o; double worst = 0; int cnt = 0;
      for (int t = 0; t < NLANES; ++t) { double d[2]; for (int w = 0; w < 2; ++w) { e.prepare(kit(e.kitId), 48000, 9); e.push({ Cmd::Volume, NLANES + t, 0, e.lane[size_t(t)].vol }); e.push({ Cmd::SetClip, w ? NLANES + t : t, 0 }); e.push({ Cmd::Play }); d[w] = lvl(bar * 4, pk, nan); }
        if (d[0] < -80) continue; ++cnt; worst = std::max(worst, std::fabs(d[1] - d[0])); if (std::fabs(d[1] - d[0]) > .5) { char z[64]; snprintf(z, 64, " %s %+.1f", laneName(t), d[1] - d[0]); o += z; } }
      snprintf(s, 256, "%d tipos, maior diferença %.2f dB%s", cnt, worst, o.c_str()); ok(worst <= .5 && cnt >= 10, "linha nova soa como a do gênero", s);
      // 50 linhas novas (os 14 tipos se repetindo) e as 14 do gênero tocando juntas
      for (int sl = NLANES; sl < MAXL; ++sl) { int t = (sl - NLANES) % NLANES; if (sl >= 2 * NLANES) mk(sl, t); }
      e.prepare(kit(e.kitId), 48000, 5); for (int sl = 0; sl < MAXL; ++sl) e.push({ Cmd::SetClip, sl, (sl / NLANES) % 4 }); e.push({ Cmd::Play }); e.process(a.data(), b.data(), 128);
      long al = gAlloc; uint32_t dr0 = e.dropped; double t0 = cpu(); float lg = 1; int vmax = 0; pk = 0; nan = false; for (int i = 0; i < int(bar * 8 * 48000 / 128); ++i) { e.process(a.data(), b.data(), 128); lg = std::min(lg, e.limiterGain()); vmax = std::max(vmax, e.syn.voices()); for (int z = 0; z < 128; ++z) { pk = std::max(pk, std::fabs(a[size_t(z)])); nan |= !std::isfinite(a[size_t(z)]); } }
      double c1 = cpu() - t0; snprintf(s, 256, "64 linhas: pico %.3f, limitador até %.1f dB, %d vozes de sintetizador, %.1f%% de um núcleo, memória %ld, perdidos %u", pk, 20 * std::log10(lg), vmax, 100 * c1 / (bar * 8), long(gAlloc) - al, e.dropped - dr0); ok(pk < .97f && !nan && gAlloc == al && e.dropped == dr0, "64 linhas juntas", s);
      // tirar uma linha com a música tocando: o som dela para na hora e os loops voltam para serem apagados
      e.prepare(kit(e.kitId), 48000, 5); e.push({ Cmd::SetClip, NLANES + CHORD, 0 }); e.push({ Cmd::SetClip, NLANES + KICK, 0 }); e.push({ Cmd::Play }); double r0 = lvl(bar * 2, pk, nan);
      e.push({ Cmd::Lane, NLANES + CHORD, -1 }); e.push({ Cmd::Lane, NLANES + KICK, -1 }); e.process(a.data(), b.data(), 128); int vz = 0; for (auto& x : e.drums.v[NLANES + KICK]) vz += x.on; for (auto& x : e.syn.v) vz += x.on && x.slot == NLANES + CHORD;
      lvl(4, pk, nan); double r1 = lvl(1, pk, nan); int back = 0; while (e.takeOld()) ++back; /* o rabo do reverb da mesa some em poucos segundos, como quando um loop para */
      snprintf(s, 256, "antes %.0f dB, vozes da linha logo depois %d, 4 s depois %.0f dB, loops devolvidos %d", r0, vz, r1, back); ok(r0 > -40 && vz == 0 && r1 < -90 && back >= 2, "tirar linha tocando", s);
      // efeito ligado só numa linha nova; e o solo dela cala as outras
      e.prepare(kit(e.kitId), 48000, 5); e.push({ Cmd::SetClip, NLANES + BASS, 0 }); e.push({ Cmd::Play }); double f0 = lvl(bar * 2, pk, nan);
      e.prepare(kit(e.kitId), 48000, 5); e.push({ Cmd::Fx, F_DST, FF_LINK, float(NLANES + BASS), 1 }); e.push({ Cmd::Fx, F_DST, FF_STYLE, 1 }); e.push({ Cmd::Fx, F_DST, FF_ACT, 1 }); e.push({ Cmd::SetClip, NLANES + BASS, 0 }); e.push({ Cmd::Play }); double f1 = lvl(bar * 2, pk, nan); bool lk = e.fx.on(F_DST, NLANES + BASS) && !e.fx.on(F_DST, BASS);
      e.push({ Cmd::Fx, F_DST, FF_ACT, 0 }); e.prepare(kit(e.kitId), 48000, 5); for (int sl = 0; sl < NLANES; ++sl) e.push({ Cmd::SetClip, sl, 0 }); e.push({ Cmd::SetClip, NLANES + BASS, 0 }); e.push({ Cmd::Play }); double all = lvl(bar * 2, pk, nan); e.push({ Cmd::Solo, NLANES + BASS, 1 }); double so = lvl(bar * 2, pk, nan); e.push({ Cmd::Solo, NLANES + BASS, 0 }); /* com as outras tocando, a humanização sorteia outros números: diferença pequena */
      snprintf(s, 256, "baixo novo %.1f dB, com distorção %.1f dB (só nele: %s), com as 14 do gênero %.1f dB, em solo %.1f dB", f0, f1, lk ? "sim" : "não", all, so); ok(lk && std::fabs(f1 - f0) > .5 && std::fabs(so - f0) < 1.5 && all - so > 3, "efeito e solo numa linha nova", s);
      ok(!nan, "números", nan ? "QUEBRADO" : "certos");
    }
    { // Criar novo (C4c): linha trazida de outro gênero (bateria, timbres e volumes dele), linha de som e linha de loop gravado
      printf("--- Criar novo (linhas de outros gêneros, de som e de loop gravado)\n"); std::vector<float> a(128), b(128); std::vector<std::unique_ptr<Pattern>> own; float pk = 0; bool nan = false;
      auto lvl = [&](Engine& e, double sec) { double q = 0; size_t nn = 0; pk = 0; for (int i = 0; i < int(sec * 48000 / 128); ++i) { e.process(a.data(), b.data(), 128); for (int z = 0; z < 128; ++z) { q += double(a[size_t(z)]) * a[size_t(z)] + double(b[size_t(z)]) * b[size_t(z)]; pk = std::max(pk, std::max(std::fabs(a[size_t(z)]), std::fabs(b[size_t(z)]))); nan |= !std::isfinite(a[size_t(z)]); } nn += 256; } return 10 * std::log10(q / double(nn) + 1e-20); };
      auto pat = [&](Engine& e, const char* js, int t) { own.push_back(std::make_unique<Pattern>(e.parse(Json::parse(js), t))); return own.back().get(); };
      // o gênero tocando a sua linha, contra um motor com outra bateria e sem os acertos de volume do gênero, tocando a linha trazida dele (sem a mesa, que é a do gênero em uso)
      Engine g; g.load(J); loadSmp(g, v[3]); g.opt.bus = false; Engine e; e.load(J); loadSmp(e, v[3]); e.opt.bus = false; const int outro = (g.kitId + 3) % NKITS; e.mixDb.fill(0); e.prepare(kit(outro), 48000);
      Snd sn; sn.kit = e.drums.kitSnd(g.kitId); sn.tom = g.drums.tomSmp ? 1 : 0; for (int t = 0; t < NLANES; ++t) sn.g[size_t(t)] = t < NDRUM ? (t == PERC ? 1 : db(kit(g.kitId).trim[size_t(t)])) * db(g.mixDb[size_t(t)]) : db(g.mixDb[size_t(t)]);
      const double bar = 240 / g.bpm; std::string o; double worst = 0; int cnt = 0;
      for (int t = 0; t < NLANES; ++t) {
        const auto& L = g.st["p"][laneName(t)].a; if (L.empty()) continue; const int sl = NLANES + t;
        g.prepare(kit(g.kitId), 48000, 9); g.push({ Cmd::SetClip, t, 0 }); g.push({ Cmd::Play }); const double d0 = lvl(g, bar * 4);
        e.prepare(kit(outro), 48000, 9); e.reserveLane(sl, t); e.push({ Cmd::Lane, sl, t }); e.push({ Cmd::Snd, sl, 0, 0, 0, nullptr, 0, nullptr, &sn }); own.push_back(std::make_unique<Pattern>(e.parseWith(L[0], t, g.st))); e.push({ Cmd::Pat, sl, 0, 0, 0, own.back().get() });
        e.push({ Cmd::Volume, sl, 0, g.lane[size_t(t)].vol }); e.push({ Cmd::SetClip, sl, 0 }); e.push({ Cmd::Play }); const double d1 = lvl(e, bar * 4);
        if (d0 < -80) continue; ++cnt; worst = std::max(worst, std::fabs(d1 - d0)); if (std::fabs(d1 - d0) > .5) { char z[64]; snprintf(z, 64, " %s %+.1f", laneName(t), d1 - d0); o += z; }
      }
      snprintf(s, 256, "%d tipos, maior diferença %.2f dB%s (outra bateria no motor: %s)", cnt, worst, o.c_str(), kit(outro).id); ok(worst <= .5 && cnt >= 10, "linha de outro gênero soa como no gênero dela", s);
      // linha de som: o som do app como está, a 0,9 da força (como no motor antigo); batidas seguidas cortam a anterior em poucos ms
      Audio cg; readWav(std::string(v[3]) + "/conga_hi.wav", cg); float cpk = 1e-6f; for (float x : cg.L) cpk = std::max(cpk, std::fabs(x)); const int S1 = NLANES + 20, S2 = NLANES + 21;
      e.opt.bus = true; e.prepare(kit(outro), 48000, 5); e.push({ Cmd::Lane, S1, T_SMP }); e.push({ Cmd::Smp, S1, 1, 0, 0, nullptr, 0, &cg }); e.push({ Cmd::Pat, S1, 0, 0, 0, pat(e, "{\"len\":16,\"data\":[0,4,8,12]}", T_SMP) }); e.push({ Cmd::Pat, S1, 1, 0, 0, pat(e, "{\"len\":16,\"data\":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]}", T_SMP) });
      e.push({ Cmd::Volume, S1, 0, 1 }); e.push({ Cmd::SetClip, S1, 0 }); e.push({ Cmd::Play }); long al = gAlloc; lvl(e, bar * 2); const float want = .9f * .8f * cpk, got = pk;
      e.push({ Cmd::SetClip, S1, 1 }); int vmax = 0; for (int i = 0; i < int(bar * 2 * 48000 / 128); ++i) { e.process(a.data(), b.data(), 128); int nv = 0; for (auto& x : e.smpl[size_t(S1)].v) nv += x.a != nullptr; vmax = std::max(vmax, nv); }
      e.push({ Cmd::Lane, S1, -1 }); e.process(a.data(), b.data(), 128); int vz = 0; for (auto& x : e.smpl[size_t(S1)].v) vz += x.a != nullptr;
      snprintf(s, 256, "pico %.3f (esperado %.3f), vozes juntas até %d, depois de tirar a linha %d, memória %ld", double(got), double(want), vmax, vz, long(gAlloc) - al); ok(std::fabs(20 * std::log10(got / want)) < 1 && vmax <= 2 && vz == 0 && gAlloc == al, "linha de som", s);
      // loop gravado (1 compasso a 120 BPM, com um estalo em cada tempo) tocando a 150 e a 100 BPM: os estalos caem nos tempos do andamento novo e o loop recomeça a cada compasso
      Audio lp; lp.sr = 44100; const size_t N = size_t(2.0 * 44100); lp.L.assign(N, 0); for (size_t k = 0; k < 4; ++k) for (size_t i = 0; i < 220; ++i) lp.L[k * N / 4 + i] = (i < 110 ? .8f : -.8f) * (1 - float(i) / 220.f); lp.R = lp.L;
      const Pattern* lpat = pat(e, "{\"len\":16,\"data\":\"loop\"}", T_LOOP); std::string lo; lo.reserve(512); bool lok = lpat->loop; long allocL = 0;
      for (double bpm : { 150.0, 100.0 }) {
        e.prepare(kit(outro), 48000, 5); e.push({ Cmd::Bpm, 0, 0, float(bpm) }); e.push({ Cmd::Lane, S2, T_LOOP }); e.push({ Cmd::Smp, S2, 1, 120, 0, nullptr, 0, &lp }); e.push({ Cmd::Pat, S2, 0, 0, 0, lpat }); e.push({ Cmd::Volume, S2, 0, 1 }); lvl(e, .1); /* a linha nova sobe do zero em 6 ms */ e.push({ Cmd::SetClip, S2, 0 }); e.push({ Cmd::Play });
        std::vector<int64_t> on; on.reserve(64); const long a0 = gAlloc; int64_t t = 0, quiet = 99999; const double bs = 240 / bpm * 48000; for (int i = 0; i < int(bs * 3 / 128); ++i) { e.process(a.data(), b.data(), 128); for (int z = 0; z < 128; ++z, ++t) { if (std::fabs(a[size_t(z)]) > .15f) { if (quiet > 2400) on.push_back(t); quiet = 0; } else ++quiet; } }
        allocL += gAlloc - a0; double md = 0; for (size_t k = 1; k < on.size(); ++k) md = std::max(md, std::fabs(double(on[k] - on[k - 1]) - bs / 4)); const double bd = on.size() >= 9 ? std::fabs(double(on[8] - on[0]) - 2 * bs) : 1e9;
        char z[128]; snprintf(z, 128, "%s%.0f BPM: %zu estalos, maior desvio %.1f ms, recomeço %.1f ms", lo.empty() ? "" : "; ", bpm, on.size(), md / 48, bd / 48); lo += z; lok &= on.size() == 12 && md < 48 && bd < 48;
        if (bpm == 100.0) { // desligado no meio do compasso: toca até o fim dele e para; com a música parada, some logo
          const long a1 = gAlloc; e.push({ Cmd::SetClip, S2, -1 }); const double r0 = lvl(e, bar * .4); lvl(e, 240 / bpm * .6 + .1); const double r1 = lvl(e, .3); e.push({ Cmd::SetClip, S2, 0 }); lvl(e, 240 / bpm * 1.2); e.push({ Cmd::Stop }); lvl(e, .1); const double r2 = lvl(e, .2); allocL += gAlloc - a1;
          snprintf(z, 128, "; desligado: %.0f dB até o fim do compasso, %.0f dB depois; parado: %.0f dB", r0, r1, r2); lo += z; lok &= r0 > -45 && r1 < -80 && r2 < -80; }
      }
      lo += allocL ? "; reservou memória tocando" : ""; ok(lok && allocL == 0, "loop gravado segue o andamento", lo);
      ok(!nan, "números", nan ? "QUEBRADO" : "certos");
    }
    printf(bad ? "%d FALHAS\n" : "tudo certo\n", bad); return bad ? 1 : 0;
  }
  puts("uso: motor gera|mede|monta|confere ..."); return 2;
} catch (const std::exception& x) { printf("ERRO: %s\n", x.what()); return 1; }
