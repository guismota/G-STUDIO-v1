import { expect, type Page, type TestInfo } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const TARGET = process.env.GS_TARGET || 'legacy';
export const BASELINE = process.env.GS_BASELINE === '1';
export const T0 = new Date('2026-11-25T12:00:00-03:00');

// a referência e as comparações rodam no tamanho principal do iPad; as capturas rodam nos 4 tamanhos
export const isMainView = (info: TestInfo) => info.project.name.endsWith('1180x820');
export const browserOf = (info: TestInfo) => info.project.name.split('-')[0];

type Seed = { onboarded?: boolean; terms?: boolean; tours?: boolean; iphone?: boolean; extra?: Record<string, string> };

// Prepara a página antes do app carregar: sorteio fixo (Math.random repetível), iPad com toque e o que já foi
// "visto" no primeiro acesso. Nada disso muda o app, só o navegador de teste.
export async function prepare(page: Page, info: TestInfo, seed: Seed = {}) {
  const s = { onboarded: true, terms: true, tours: true, ...seed };
  await page.addInitScript(({ s, ipad }) => {
    let a = 0x9e3779b9;
    (window as any).__gsSeed = (n: number) => { a = n };
    Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
    // taxa de amostragem fixa (48 kHz, a do iPad): sem isso o navegador usa a da placa de som em uso no Mac (44,1 ou
    // 48 kHz, conforme o alto-falante ou fone ligado), e os ruídos dos pratos mudam de uma para outra
    const AC0 = window.AudioContext;
    if (AC0) {
      const Fixed = class extends AC0 { constructor(o?: AudioContextOptions) { super(Object.assign({ sampleRate: 48000 }, o || {})) } };
      (window as any).AudioContext = Fixed;
      if ((window as any).webkitAudioContext) (window as any).webkitAudioContext = Fixed;
    }
    // som mudo nos testes: nada sai pelos alto-falantes. A saída final do app vai para um volume zero antes da placa
    // de som; tudo antes disso (as linhas, a mesa, os medidores e as medições dos testes) continua igual.
    const BAC = (window as any).BaseAudioContext || window.AudioContext;
    const dd = BAC && Object.getOwnPropertyDescriptor(BAC.prototype, 'destination');
    if (dd && dd.get) Object.defineProperty(BAC.prototype, 'destination', {
      configurable: true,
      get() {
        if (typeof OfflineAudioContext !== 'undefined' && this instanceof OfflineAudioContext) return dd.get!.call(this);
        if (!this.__gsMute) { const g = new GainNode(this, { gain: 0 }); g.connect(dd.get!.call(this)); this.__gsMute = g }
        return this.__gsMute;
      },
    });
    if (ipad || s.iphone) Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5 });
    if (s.iphone) Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'iPhone' });
    if (sessionStorage.getItem('gs_seeded')) return; // só na primeira carga: recarregar não apaga o que o app salvou
    sessionStorage.setItem('gs_seeded', '1');
    if (s.onboarded) localStorage.setItem('gstudio_onboarded', '1');
    if (s.terms) localStorage.setItem('gstudio_terms', JSON.stringify({ v: '1.0', at: 1764082800000 }));
    if (s.tours) { localStorage.setItem('gstudio_tour_home', '1'); localStorage.setItem('gstudio_tour_sess', '1'); localStorage.setItem('gstudio_tour_mixer', '1') } // mixer: aviso único da 1.7.10.2
    for (const k in s.extra || {}) localStorage.setItem(k, s.extra![k]);
  }, { s, ipad: !!info.project.metadata.ipad });
}

// Abre o app com o relógio da página parado: animações e desenhos em canvas só andam quando o teste manda.
export async function openFrozen(page: Page, info: TestInfo, seed: Seed = {}) {
  await prepare(page, info, seed);
  await page.clock.install({ time: T0 });
  await page.clock.pauseAt(new Date(T0.getTime() + 10));
  await page.goto('/');
  await fontsReady(page);
  await page.clock.runFor(3000); // abertura (1 s), some (1,5 s) e liga a tela inicial
  await fontsReady(page);
  await page.clock.runFor(1000);
}

export async function fontsReady(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(['400 100px "Rubik Mono One"', '900 100px "Rubik"', '800 100px "Big Shoulders Display"', '700 100px "Archivo"', '400 40px "Instrument Serif"']
      .map(f => document.fonts.load(f).catch(() => null)));
  });
}

export async function gs<T = unknown>(page: Page, fn: string, ...args: unknown[]): Promise<T> {
  return page.evaluate(({ fn, args }) => (window as any).__gs[fn](...args), { fn, args }) as Promise<T>;
}

// nomes trocados de propósito, com aprovação do dono, depois da 1.7.8.1. Ao gerar as capturas de referência a partir
// da 1.7.8.1 (legacy/), a tela dela recebe os nomes novos antes da captura, para a comparação continuar valendo.
// 2026-11-29: "Órgão M1" vira "Órgão" e os loops "M1 Riff", "M1 Riff 2" e "M1 Stab" viram "Riff", "Riff 2" e "Stab".
// 1.7.10.1: a descrição do Modo economia passa a citar a faixa (que ele agora também desliga).
export const RENAMES: Record<string, string> = { 'Órgão M1': 'Órgão', 'M1 Riff': 'Riff', 'M1 Riff 2': 'Riff 2', 'M1 Stab': 'Stab',
  'Desliga luzes, laser, espectro e animações de fundo. Poupa bateria.': 'Desliga luzes, laser, espectro, a faixa e as animações de fundo. Poupa bateria.' };
export async function applyRenames(page: Page) {
  await page.evaluate(R => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { const t = n.textContent || '', k = t.trim(); if (k in R) n.textContent = t.replace(k, R[k]) }
  }, RENAMES);
}

// mudanças de tela aprovadas pelo dono depois da 1.7.8.1: ao gerar a referência a partir da 1.7.8.1, a tela dela recebe
// a mudança antes da captura (com o CSS da própria versão nova), e o resto da tela continua comparado com a 1.7.8.1.
//   1.7.9.8: botão Q ("Quando a cena entra") na barra da sessão, depois do Remix FX
//   1.7.9.9: linha para arrastar entre Drums e Synth, no vão entre os grupos da tela principal
//   1.7.10.2: botão Mixer na barra da sessão, antes do Remix FX (só no computador; no iPad o mixer abre pela borda)
const APPROVED_CSS = ['33-quantize.css', '35-linha-entre-grupos.css', '38-mixer.css'].map(f => readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'styles', f), 'utf8')).join('\n');
export async function applyApproved(page: Page) {
  await page.evaluate(css => {
    if (!document.getElementById('gsApproved')) { const st = document.createElement('style'); st.id = 'gsApproved'; st.textContent = css; document.head.appendChild(st) }
    const rmx = document.getElementById('rmxBtn');
    if (rmx && !document.getElementById('qBtn')) { const q = document.createElement('button'); q.className = 'hw'; q.id = 'qBtn'; q.textContent = 'Q'; rmx.after(q) }
    if (rmx && !document.getElementById('mixBtn') && !(navigator.maxTouchPoints > 1)) {
      const m = document.createElement('button'); m.className = 'hw'; m.id = 'mixBtn';
      m.innerHTML = '<svg viewBox="0 0 16 16"><path d="M4 2v12M8 2v12M12 2v12" stroke="currentColor" stroke-width="1.4"/><rect x="2.2" y="8.5" width="3.6" height="2.4" rx=".6" fill="currentColor"/><rect x="6.2" y="4" width="3.6" height="2.4" rx=".6" fill="currentColor"/><rect x="10.2" y="10" width="3.6" height="2.4" rx=".6" fill="currentColor"/></svg>Mixer';
      rmx.before(m);
    }
    const g = document.getElementById('grid'), gl = g ? g.querySelectorAll(':scope > .gl') : [];
    if (g && gl.length === 2 && !g.querySelector('.gdiv') && document.querySelector('.tab.on[data-s="main"]')) {
      const n = +((gl[0] as HTMLElement).style.gridRow.match(/span (\d+)/) || [])[1];
      if (n) { const dv = document.createElement('div'); dv.className = 'gdiv'; dv.style.gridRow = String(n + 1); dv.style.gridColumn = '1 / 3'; g.appendChild(dv) }
    }
  }, APPROVED_CSS);
}

export async function shot(page: Page, name: string, target?: ReturnType<Page['locator']>) {
  if (TARGET === 'legacy') { await applyRenames(page); await applyApproved(page) }
  await (target ? expect(target).toHaveScreenshot(name) : expect(page).toHaveScreenshot(name));
}

// coleta erros do console e da página
export function watchConsole(page: Page) {
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) });
  page.on('pageerror', e => errors.push('erro na página: ' + e.message));
  return errors;
}
