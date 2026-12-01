// Ler e gravar WAV (fora da hora de tocar).
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <fstream>
#include <string>
#include <vector>
namespace gs {
struct Audio { std::vector<float> L, R; double sr = 48000; size_t size() const { return L.size(); } };
inline bool readWav(const std::string& f, Audio& a) {
  std::ifstream in(f, std::ios::binary); if (!in) return false;
  std::vector<char> b((std::istreambuf_iterator<char>(in)), {}); if (b.size() < 44 || memcmp(b.data(), "RIFF", 4)) return false;
  auto u16 = [&](size_t i) { return uint16_t((uint8_t) b[i] | (uint8_t) b[i + 1] << 8); };
  auto u32 = [&](size_t i) { return uint32_t(u16(i)) | uint32_t(u16(i + 2)) << 16; };
  int fmt = 0, ch = 0, bits = 0;
  for (size_t p = 12; p + 8 <= b.size();) {
    uint32_t n = u32(p + 4); if (!memcmp(&b[p], "fmt ", 4)) { fmt = u16(p + 8); ch = u16(p + 10); a.sr = u32(p + 12); bits = u16(p + 22); if (fmt == 0xFFFE) fmt = u16(p + 32); }
    if (!memcmp(&b[p], "data", 4) && ch) {
      size_t by = size_t(bits / 8), end = std::min(b.size(), p + 8 + n), fr = (end - p - 8) / (by * size_t(ch)); a.L.resize(fr); a.R.resize(fr);
      for (size_t i = 0; i < fr; ++i) for (int c = 0; c < 2; ++c) {
        size_t q = p + 8 + (i * size_t(ch) + size_t(std::min(c, ch - 1))) * by; float v = 0;
        if (fmt == 3) memcpy(&v, &b[q], 4); else if (bits == 16) v = float(int16_t(u16(q))) / 32768.f; else if (bits == 24) v = float(int32_t((uint8_t) b[q] << 8 | (uint8_t) b[q + 1] << 16 | uint32_t((uint8_t) b[q + 2]) << 24)) / 2147483648.f;
        (c ? a.R : a.L)[i] = v;
      }
      return true;
    }
    p += 8 + n + (n & 1);
  }
  return false;
}
inline bool writeWav24(const std::string& f, const Audio& a) {
  std::ofstream o(f, std::ios::binary); if (!o) return false;
  auto w32 = [&](uint32_t v) { o.write((char*) &v, 4); }; auto w16 = [&](uint16_t v) { o.write((char*) &v, 2); };
  uint32_t n = uint32_t(a.size() * 6); o.write("RIFF", 4); w32(36 + n); o.write("WAVEfmt ", 8); w32(16); w16(1); w16(2); w32(uint32_t(a.sr)); w32(uint32_t(a.sr) * 6); w16(6); w16(24); o.write("data", 4); w32(n);
  std::vector<char> b(n); size_t k = 0;
  for (size_t i = 0; i < a.size(); ++i) for (float x : { a.L[i], a.R[i] }) { int32_t v = int32_t(std::lround(std::max(-1.f, std::min(1.f, x)) * 8388607.f)); b[k++] = char(v); b[k++] = char(v >> 8); b[k++] = char(v >> 16); }
  o.write(b.data(), n); return bool(o);
}
}
