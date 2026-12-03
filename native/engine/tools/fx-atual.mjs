// Grava em WAV os efeitos da barra no motor ATUAL (JavaScript), sem placa de som, para calibrar os do motor novo.
// Uso: node native/engine/tools/fx-atual.mjs <pasta>
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(dir, '../../..'), out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const C = JSON.parse(fs.readFileSync(path.join(dir, 'fx-casos.json')));
const server = await createServer({ root: ROOT, server: { port: 4199, host: '127.0.0.1', strictPort: true }, logLevel: 'error' }); await server.listen();
const browser = await chromium.launch({ args: ['--mute-audio'] });
try {
  for (const cs of C.casos) {
    const dur = C.bars * 240 / C.bpm + 4, page = await browser.newPage();
    page.on('pageerror', e => console.log('erro na página:', e.message));
    await page.addInitScript(dur => {
      let a = 20261203; Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
      window.AudioContext = window.webkitAudioContext = class extends OfflineAudioContext { constructor() { super(2, Math.ceil(dur * 48000), 48000); window.__off = this } resume() { return Promise.resolve() } };
      const si = window.setInterval; window.setInterval = (f, ms, ...r) => { if (ms === 25) { window.__tick = f; return -1 } return si(f, ms, ...r) };
      localStorage.setItem('gstudio_onboarded', '1'); localStorage.setItem('gstudio_terms', JSON.stringify({ v: '1.0', at: 1764082800000 }));
    }, dur);
    await page.goto('http://127.0.0.1:4199/'); await page.waitForTimeout(1200);
    const b64 = await page.evaluate(async ({ cs, C, dur }) => {
      const M = await import('/src/app/all.js'); M.enterGenre('house'); M.initAudio(); await new Promise(r => setTimeout(r, 3000));
      const { EL, ES, FXDEF } = M, ctx = window.__off; ES.bpm = C.bpm;
      const fx = {}; for (const k in FXDEF) fx[k] = { on: false, style: 0, p: Object.assign({}, FXDEF[k].def), links: [], master: false, mode: 'knob', xt: false, xb: null };
      if (cs.fx) Object.assign(fx[cs.fx], { on: true, style: cs.style || 0, links: cs.links || [], master: !!cs.master }, { p: Object.assign(fx[cs.fx].p, cs.p || {}) });
      M.fxApply({ type: 'fx.sync', fx, rebuild: 'project' });
      EL.cols.forEach(c => { c.active = C.lanes[c.key] != null ? C.lanes[c.key] : -1; c.queued = null });
      const Q = 128 / 48000, end = C.bars * 240 / C.bpm; let t = 0, stopped = false;
      const arm = () => { t = Math.ceil((t + .025) / Q) * Q; if (t < dur - .02) ctx.suspend(t).then(() => { if (!stopped && ctx.currentTime >= end) { stopped = true; EL.cols.forEach(c => { c.active = -1 }) } if (window.__tick) window.__tick(); arm(); OfflineAudioContext.prototype.resume.call(ctx) }) };
      arm(); M.startTransport(); const buf = await ctx.startRendering();
      const x = new Float32Array(buf.length * 2); for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) x[i * 2 + c] = d[i] }
      const u = new Uint8Array(x.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s);
    }, { cs, C, dur });
    await page.close(); const pcm = Buffer.from(b64, 'base64'), h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(48000, 24); h.writeUInt32LE(384000, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
    fs.writeFileSync(path.join(out, cs.nome + '.wav'), Buffer.concat([h, pcm])); console.log('ok', cs.nome);
  }
} finally { await browser.close(); await server.close() }
