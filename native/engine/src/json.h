// Leitor de JSON pequeno, só para carregar os dados dos gêneros (nunca roda na hora de tocar).
#pragma once
#include <cstdlib>
#include <map>
#include <stdexcept>
#include <string>
#include <vector>
namespace gs {
struct Json {
  enum T { Null, Bool, Num, Str, Arr, Obj } t = Null;
  double n = 0; std::string s; std::vector<Json> a; std::map<std::string, Json> o;
  const Json& operator[](const std::string& k) const { static const Json z; auto i = o.find(k); return i == o.end() ? z : i->second; }
  const Json& operator[](size_t i) const { static const Json z; return i < a.size() ? a[i] : z; }
  double num(double d = 0) const { return t == Num || t == Bool ? n : d; }
  static Json parse(const std::string& x) { const char* p = x.c_str(); Json j = val(p); return j; }
private:
  static void ws(const char*& p) { while (*p == ' ' || *p == '\n' || *p == '\t' || *p == '\r') ++p; }
  static void need(const char*& p, char c) { ws(p); if (*p != c) throw std::runtime_error(std::string("JSON: esperava ") + c); ++p; }
  static std::string str(const char*& p) {
    need(p, '"'); std::string r;
    while (*p && *p != '"') { if (*p == '\\') { ++p; if (*p == 'n') r += '\n'; else if (*p == 'u') { r += '?'; for (int i = 0; i < 4 && p[1]; ++i) ++p; } else r += *p; ++p; } else r += *p++; }
    if (*p != '"') throw std::runtime_error("JSON: texto sem fim");
    ++p; return r;
  }
  static Json val(const char*& p) {
    ws(p); Json j;
    if (*p == '{') { j.t = Obj; ++p; ws(p); if (*p == '}') { ++p; return j; } for (;;) { ws(p); auto k = str(p); need(p, ':'); j.o[k] = val(p); ws(p); if (*p == ',') { ++p; continue; } need(p, '}'); return j; } }
    if (*p == '[') { j.t = Arr; ++p; ws(p); if (*p == ']') { ++p; return j; } for (;;) { j.a.push_back(val(p)); ws(p); if (*p == ',') { ++p; continue; } need(p, ']'); return j; } }
    if (*p == '"') { j.t = Str; j.s = str(p); return j; }
    if (*p == 't') { p += 4; j.t = Bool; j.n = 1; return j; }
    if (*p == 'f') { p += 5; j.t = Bool; return j; }
    if (*p == 'n') { p += 4; return j; }
    char* e; j.n = std::strtod(p, &e); if (e == p) throw std::runtime_error("JSON inválido"); j.t = Num; p = e; return j;
  }
};
}
