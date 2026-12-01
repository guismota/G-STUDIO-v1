// Gera em WAV o que o motor ATUAL (JavaScript) toca, para comparar com o motor novo. Nada sai nos alto-falantes: o
// navegador usa um contexto de áudio "offline" (calcula o som num arquivo, sem placa de som). 48 kHz.
// Uso: node native/engine/tools/atual.mjs <pasta de saída>
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(dir, '../../..');
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const R = JSON.parse(fs.readFileSync(path.join(dir, 'roteiros.json')));
const server = await createServer({ root: ROOT, server: { port: 4199, host: '127.0.0.1', strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await chromium.launch({ args: ['--mute-audio'] });
try {
  for (const [job, secs] of Object.entries(R.jobs)) {
    const bars = secs.reduce((a, s) => a + s.bars, 0), dur = bars * 240 / R.bpm + 1.5;
    const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
    page.on('pageerror', e => console.log('erro na página:', e.message));
    await page.addInitScript(dur => {
      let a = 20261130; Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
      const n = Math.ceil(dur * 48000);
      window.AudioContext = window.webkitAudioContext = class extends OfflineAudioContext { constructor() { super(2, n, 48000); window.__off = this } resume() { return Promise.resolve() } };
      // o relógio do agendador (25 ms) é chamado por nós, no tempo do cálculo
      const si = window.setInterval; window.setInterval = (f, ms, ...r) => { if (ms === 25) { window.__tick = f; return -1 } return si(f, ms, ...r) };
      localStorage.setItem('gstudio_onboarded', '1'); localStorage.setItem('gstudio_terms', JSON.stringify({ v: '1.0', at: 1764082800000 }));
    }, dur);
    await page.goto('http://127.0.0.1:4199/'); await page.waitForTimeout(1500);
    const res = await page.evaluate(async ({ secs, dur, bpm }) => {
      const M = await import('/src/app/all.js');
      M.enterGenre('house'); M.initAudio(); await new Promise(r => setTimeout(r, 4000)); // amostras decodificadas
      const { EL, ES, SMP } = M, ctx = window.__off;
      ES.cfg.launch = 'beat'; ES.bpm = bpm;
      const starts = []; let b = 0; secs.forEach(s => { starts.push(b); b += s.bars });
      const slot = (s, c) => s && s.lanes[c.key] != null ? s.lanes[c.key] : -1;
      EL.cols.forEach(c => { c.active = slot(secs[0], c); c.queued = null });
      const pre = () => { // troca de trecho: fica na fila no fim do compasso anterior e entra no tempo 1
        if (ES.step < 13) return; const i = starts.indexOf(ES.bar + 1), s = i >= 0 ? secs[i] : ES.bar + 1 >= b ? { lanes: {} } : null;
        if (s) EL.cols.forEach(c => { const n = slot(s, c); if (n !== c.active) c.queued = n });
      };
      const Q = 128 / 48000; let t = 0;
      const arm = () => { t = Math.ceil((t + .025) / Q) * Q; if (t < dur - .02) ctx.suspend(t).then(() => { if (window.__tick) { pre(); window.__tick() } arm(); OfflineAudioContext.prototype.resume.call(ctx) }) };
      arm(); M.startTransport();
      const buf = await ctx.startRendering();
      const x = new Float32Array(buf.length * 2); for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) x[i * 2 + c] = d[i] }
      const u = new Uint8Array(x.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
      return { b64: btoa(s), bars: ES.bar, smp: Object.keys(SMP).length, genre: ES.genre };
    }, { secs, dur, bpm: R.bpm });
    await page.close();
    const pcm = Buffer.from(res.b64, 'base64'), h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(48000, 24); h.writeUInt32LE(384000, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
    fs.writeFileSync(path.join(out, job + '.wav'), Buffer.concat([h, pcm]));
    let pk = 0, q = 0; const f = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.length)); for (const v of f) { pk = Math.max(pk, Math.abs(v)); q += v * v }
    console.log(job.padEnd(8), 'compassos', bars, '| chegou a', res.bars, '| amostras', res.smp, '| pico', pk.toFixed(3), '| rms', Math.sqrt(q / f.length).toFixed(4));
  }
} finally { await browser.close(); await server.close() }
