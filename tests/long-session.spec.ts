// Sessão longa (só quando pedida): GS_LONG=1, duração em minutos em GS_LONG_MIN (padrão 60).
//   GS_TARGET=build GS_LONG=1 GS_LONG_MIN=60 npx playwright test tests/long-session.spec.ts
// Troca de gênero a cada GS_LONG_SWITCH_MIN minutos (padrão 15).
// Toca o app por muito tempo, mudo, como alguém se apresentando: solta pads e cenas, liga e desliga efeitos, mexe no
// Remix FX, para tudo e volta, e troca de gênero de tempos em tempos. A cada 30 s mede:
//   - memória da página (Chromium: memória do JavaScript depois de limpar o lixo; nos dois: memória do processo)
//   - quantos elementos a página tem e quantos nós de áudio estão vivos (Chromium) — não podem ir se acumulando
//   - vozes: notas criadas e já desligadas pela limpeza (engine/voices.js)
//   - folga do agendador: quanto ele está adiantado em relação ao relógio do áudio (abaixo de 0 = nota atrasada)
//   - a maior travada da página (tempo sem conseguir rodar nada) e a carga do áudio (Chromium)
//   - se ainda sai som (o maior valor do medidor da saída)
// Grava tudo em test-results/<teste>/sessao-longa.json. No fim confere: nenhum erro no console, o som nunca sumiu,
// o áudio nunca parou e nenhuma nota atrasou. O crescimento da memória vai no relatório para analisar.
import { test, expect, type Page } from '@playwright/test';
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { prepare, gs, isMainView, watchConsole, browserOf, TARGET } from './helpers';

const ON = process.env.GS_LONG === '1';
const MIN = Number(process.env.GS_LONG_MIN || 60);
const GENRES = ['house', 'techno', 'dnb', 'afro', 'deep', 'vice', 'acid', 'cumbia', 'funk', 'solomun', 'acidtechno'];
const SWITCH_MS = Number(process.env.GS_LONG_SWITCH_MIN || 15) * 60_000, SAMPLE_MS = 30_000;

// sorteio repetível do lado do teste (o do app já é fixo por prepare)
function seeded(n: number) { let a = n; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

// memória dos processos do navegador de teste (MB): o processo da página (WebKit: WebContent; Chromium: renderer)
function procMB(br: string): number {
  try {
    const out = execSync('ps -axo rss=,command=', { encoding: 'utf8', maxBuffer: 1 << 24 });
    const want = br === 'webkit' ? (l: string) => /ms-playwright\/webkit/.test(l) && /WebContent/.test(l)
      : (l: string) => /ms-playwright\/chromium/.test(l) && /--type=renderer/.test(l);
    return Math.round(out.split('\n').filter(want).reduce((s, l) => s + (parseInt(l, 10) || 0), 0) / 1024);
  } catch { return -1 }
}

test('sessão longa: tocar por muito tempo sem acumular nem atrasar', async ({ page }, info) => {
  test.skip(!ON, 'só quando pedida (GS_LONG=1)');
  test.skip(TARGET !== 'build', 'só na versão nova');
  test.skip(!isMainView(info), 'roda no tamanho principal');
  test.setTimeout((MIN + 10) * 60_000);
  const br = browserOf(info), rnd = seeded(20261129), errors = watchConsole(page);
  const W = (ms: number) => page.waitForTimeout(ms);

  // Chromium: memória do JavaScript, nós de áudio vivos e carga do áudio pelo protocolo de depuração do navegador
  let cdp: any = null, rtCtx = '';
  const nodes = new Map<string, number>();
  if (br === 'chromium') {
    cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    await cdp.send('WebAudio.enable');
    cdp.on('WebAudio.contextCreated', (e: any) => { if (e.context.contextType === 'realtime') rtCtx = e.context.contextId });
    cdp.on('WebAudio.audioNodeCreated', (e: any) => { const k = e.node.contextId; nodes.set(k, (nodes.get(k) || 0) + 1) });
    cdp.on('WebAudio.audioNodeWillBeDestroyed', (e: any) => { const k = e.contextId; nodes.set(k, (nodes.get(k) || 0) - 1) });
  }

  await prepare(page, info);
  await page.goto('/');
  await page.locator('#hero').waitFor({ state: 'visible' });
  await W(1500);
  await page.locator('.htile[data-ch="CH01"]').click(); // o primeiro toque liga o áudio, como no iPad
  await page.waitForFunction(() => document.body.classList.contains('in-session'));
  await W(1000);

  // vigia dentro da página: a cada 25 ms (o mesmo ritmo do agendador) anota a maior travada, a menor folga do
  // agendador, as notas atrasadas e o maior valor do medidor da saída; o teste lê e zera a cada 30 s
  await page.evaluate(() => {
    const w = window as any, G = w.__gs;
    w.__ls = { gap: 0, ahead: 9, late: 0, n: 0, lv: 0, nan: 0 };
    let last = performance.now();
    setInterval(() => {
      const now = performance.now(), L = w.__ls; L.gap = Math.max(L.gap, now - last); last = now;
      const s = G.sched(); if (s.ahead !== null) { L.n++; L.ahead = Math.min(L.ahead, s.ahead); if (s.ahead < 0) L.late++ }
      const m = G.levels().master; if (m[0] !== m[0] || m[1] !== m[1]) L.nan++; else L.lv = Math.max(L.lv, m[0] || 0, m[1] || 0); // NaN: a saída virou "não número" (som quebrado)
    }, 25);
  });

  const state = () => gs<any>(page, 'state');
  const startGenre = async (g: string) => {
    await gs(page, 'enterGenre', g); await W(800);
    await gs(page, 'playSlot', Math.floor(rnd() * 4)); await W(1500);
  };
  // se a música parou ou todas as linhas ficaram desligadas (de tanto tirar pads), solta um padrão inteiro de novo
  const ensurePlaying = async () => {
    const st = await state();
    if (!st.playing || !(st.lanes as any[]).some(l => l.active >= 0 || (l.queued !== null && l.queued >= 0))) { await gs(page, 'playSlot', Math.floor(rnd() * 4)); await W(500) }
  };

  // o "músico": cada ação é sorteada pelo peso; um clique que falhar é contado e a sessão segue
  const pad = async () => {
    const lanes = ((await state()).lanes as any[]).map(l => l.key);
    for (let k = 0; k < 6; k++) {
      const lane = lanes[Math.floor(rnd() * lanes.length)], slot = Math.floor(rnd() * 4);
      if (!(await gs(page, 'hasPat', lane, slot))) continue; // pad vazio abriria o editor
      await page.locator(`#session .lane[data-lane="${lane}"] .clip[data-slot="${slot}"]`).click({ timeout: 3000 }); return 'pad';
    }
    return 'pad (nenhum)';
  };
  const scene = async () => {
    const sc = page.locator('#scenes .sc:not(#stopall):not(.empty)'), n = await sc.count();
    if (!n) return 'cena (nenhuma)';
    await sc.nth(Math.floor(rnd() * n)).click({ timeout: 3000 }); return 'cena';
  };
  const fx = async () => {
    // tocar na aba escolhe o efeito (tocar de novo abre a janela dele); o botão de ligar liga ou desliga o escolhido
    const tag = ['Dly', 'Ech', 'Dist', 'Flt', 'Rev'][Math.floor(rnd() * 5)];
    await page.getByRole('button', { name: tag, exact: true }).click({ timeout: 3000 });
    if (rnd() < .5) { await page.keyboard.press('Escape'); await page.locator('#fxPw').click({ timeout: 3000 }); return 'efeito ' + tag + ' liga/desliga' }
    return 'efeito ' + tag;
  };
  const remix = async () => {
    await page.locator('#rmxBtn').click({ timeout: 3000 }); await W(600);
    const pads = page.locator('#rxF, #rxE, #rxG, #rxD'), n = await pads.count();
    if (n) {
      const b = await pads.nth(Math.floor(rnd() * n)).boundingBox();
      if (b) {
        await page.mouse.move(b.x + b.width * rnd(), b.y + b.height * rnd()); await page.mouse.down();
        await page.mouse.move(b.x + b.width * rnd(), b.y + b.height * rnd(), { steps: 12 }); await W(1500 + rnd() * 2000); await page.mouse.up();
      }
    }
    await W(400); await page.locator('#rmxBtn').click({ timeout: 3000 }); return 'remix';
  };
  const stopAll = async () => { await page.locator('#stopall').click({ timeout: 3000 }); await W(4000); await gs(page, 'playSlot', Math.floor(rnd() * 4)); return 'parar tudo' };
  const ACTS: [number, () => Promise<string>][] = [[50, pad], [20, scene], [15, fx], [10, remix], [5, stopAll]];
  const pick = () => { let r = rnd() * 100; for (const [w, f] of ACTS) { if ((r -= w) < 0) return f } return pad };

  const samples: any[] = [], log: string[] = [], acts: string[] = [];
  let fails = 0, actions = 0, gi = 0;
  const t0 = Date.now(), end = t0 + MIN * 60_000;
  let nextSample = t0, nextSwitch = t0 + SWITCH_MS;

  const sample = async () => {
    const win = await page.evaluate(() => { const w = window as any, L = w.__ls; w.__ls = { gap: 0, ahead: 9, late: 0, n: 0, lv: 0, nan: 0 }; return L });
    const v = await gs<any>(page, 'voices'), sc = await gs<any>(page, 'sched'), st = await state();
    const s: any = {
      min: +((Date.now() - t0) / 60_000).toFixed(1), genre: GENRES[gi % GENRES.length], playing: st.playing, audio: sc.state,
      gapMs: Math.round(win.gap), aheadMs: win.n ? Math.round(win.ahead * 1000) : null, late: win.late, outLv: +win.lv.toFixed(3), nan: win.nan,
      voicesMade: v.made, voicesFreed: v.freed, voicesLive: v.made - v.freed, dom: await gs(page, 'dom'), procMB: procMB(br),
    };
    if (cdp) {
      await cdp.send('HeapProfiler.collectGarbage');
      const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x: any) => [x.name, x.value]));
      s.heapMB = +(m.JSHeapUsedSize / 1048576).toFixed(1); s.listeners = m.JSEventListeners;
      s.audioNodes = rtCtx ? nodes.get(rtCtx) || 0 : null;
      if (rtCtx) { try { const r = (await cdp.send('WebAudio.getRealtimeData', { contextId: rtCtx })).realtimeData; s.renderCap = +r.renderCapacity.toFixed(3) } catch { s.renderCap = null } }
    }
    // sem som: guarda o estado dos efeitos e das linhas para entender o porquê
    if (s.playing && s.outLv <= 0) s.why = await page.evaluate(() => ({ fx: Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('gstudio_fx') || '{}')).map(([k, v]: any) => [k, { on: v.on, style: v.style, master: v.master, links: v.links }])), remix: document.querySelector('#rmx.open') ? 'aberto' : 'fechado', lanes: (window as any).__gs.state().lanes.filter((l: any) => l.active >= 0).map((l: any) => l.key) }));
    samples.push(s);
    console.log(`[${br}] ${JSON.stringify(s)}`);
  };

  await startGenre(GENRES[0]);
  while (Date.now() < end) {
    if (Date.now() >= nextSample) { await sample(); nextSample += SAMPLE_MS }
    if (Date.now() >= nextSwitch) {
      gi++; nextSwitch += SWITCH_MS; log.push(`${((Date.now() - t0) / 60_000).toFixed(1)} min: troca para ${GENRES[gi % GENRES.length]}`);
      await startGenre(GENRES[gi % GENRES.length]); continue;
    }
    try { const what = await pick()(); actions++; acts.push(`${((Date.now() - t0) / 60_000).toFixed(2)} ${what}`) } catch (e: any) { fails++; log.push(`${((Date.now() - t0) / 60_000).toFixed(1)} min: falhou ${String(e.message || e).split('\n')[0]}`); await page.keyboard.press('Escape') }
    await ensurePlaying().catch(() => {});
    await W(3000 + rnd() * 5000);
  }
  await sample();
  await gs(page, 'stop');

  const report = { browser: br, minutes: MIN, actions, fails, log, errors, samples, acts };
  writeFileSync(info.outputPath('sessao-longa.json'), JSON.stringify(report, null, 1));
  console.log(`[${br}] ações: ${actions}, falhas: ${fails}, erros no console: ${errors.length}`);

  const playingS = samples.filter(s => s.playing);
  expect(errors, errors.join('\n')).toEqual([]);
  expect(samples.filter(s => s.audio !== 'running'), 'o áudio parou').toEqual([]);
  expect(playingS.filter(s => s.outLv <= 0).map(s => `${s.min} min (NaN: ${s.nan}) ${JSON.stringify(s.why)}`), 'o som sumiu enquanto tocava').toEqual([]);
  expect(samples.reduce((n, s) => n + s.late, 0), 'notas atrasadas').toBe(0);
  expect(fails, 'cliques que falharam').toBeLessThanOrEqual(Math.max(3, actions * 0.02));
});
