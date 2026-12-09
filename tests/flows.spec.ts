// Fluxos completos que envolvem o motor e arquivos: gravar a saída, importar um som e gravar pelo microfone; e, só na
// versão nova, o que mudou depois da 1.7.8.1 (atalho 0, eco de dub, gater, pads do Remix FX, Q, Esc no Editar e Adicionar sons).
// Os primeiros rodam igual na 1.7.8.1 e na versão nova (mudos, como os outros testes).
import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { prepare, gs, isMainView, TARGET } from './helpers';

async function enterHouse(page: Page) {
  await page.goto('/');
  const tile = page.locator('.htile[data-ch="CH01"]');
  await tile.waitFor({ state: 'visible' });
  await page.waitForTimeout(1500);
  await tile.click({ force: true });
  await page.waitForFunction(() => document.body.classList.contains('in-session'));
  await page.waitForTimeout(1500);
}

test('gravação da saída: contagem, gravar, parar e baixar o WAV', async ({ page }, info) => {
  test.skip(!isMainView(info), 'roda no tamanho principal');
  await prepare(page, info);
  await enterHouse(page);
  await page.locator('#recBtn').click(); // contagem de 3 tempos e grava (o relógio entra junto)
  await expect(page.locator('#recBtn')).toHaveClass(/cnt/);
  await page.waitForTimeout(5000);
  await expect(page.locator('#recBtn')).toHaveClass(/rec/);
  await page.locator('#recBtn').click(); // para
  await expect(page.locator('#recDone')).toHaveClass(/open/);
  await expect(page.locator('#rdInfo')).toContainText('WAV');
  await expect(page.locator('#recBtn .rtime')).toHaveText('Rec');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#rdWav').click()]);
  const f = await dl.path();
  const size = fs.statSync(f!).size;
  expect(size, 'WAV com uns 3 s de som').toBeGreaterThan(400_000);
  expect(fs.readFileSync(f!).subarray(0, 4).toString()).toBe('RIFF');
});

// lê um .mid (formato 1): faixas com nome e notas (início em ticks, canal, nota, força)
function readMidi(u: Buffer) {
  let p = 0; const r32 = () => { const v = u.readUInt32BE(p); p += 4; return v }, r16 = () => { const v = u.readUInt16BE(p); p += 2; return v };
  const vlq = () => { let v = 0, b; do { b = u[p++]; v = v * 128 + (b & 127) } while (b & 128); return v };
  expect(u.subarray(0, 4).toString()).toBe('MThd'); p = 8; const fmt = r16(), nt = r16(), ppq = r16(); const tracks: { name: string; on: { t: number; ch: number; n: number; v: number }[]; off: number; tempo?: number }[] = [];
  for (let k = 0; k < nt; k++) {
    expect(u.subarray(p, p + 4).toString()).toBe('MTrk'); p += 4; const end = r32() + p; let t = 0; const tr = { name: '', on: [] as { t: number; ch: number; n: number; v: number }[], off: 0, tempo: undefined as number | undefined };
    while (p < end) { t += vlq(); const st = u[p++];
      if (st === 0xff) { const ty = u[p++], len = vlq(); if (ty === 3) tr.name = u.subarray(p, p + len).toString(); if (ty === 0x51) tr.tempo = u.readUIntBE(p, 3); p += len }
      else if ((st & 0xf0) === 0x90) { tr.on.push({ t, ch: st & 15, n: u[p], v: u[p + 1] }); p += 2 } else if ((st & 0xf0) === 0x80) { tr.off++; p += 2 } else throw new Error('evento ' + st) }
    tracks.push(tr);
  }
  return { fmt, ppq, tracks };
}

test('gravação: baixar o MIDI com as notas que tocaram (1.7.11.2)', async ({ page }, info) => {
  test.skip(!isMainView(info) || TARGET === 'legacy', 'só na versão nova');
  await prepare(page, info);
  await enterHouse(page);
  const scene = page.locator('#scenes .sc').nth(2);
  const b = await scene.boundingBox(); await page.mouse.move(b!.x + b!.width / 2, b!.y + b!.height / 2); await page.mouse.down(); await page.mouse.up(); // cena 3 (muitas linhas) e o relógio começa
  await expect(scene).toHaveClass(/\bon\b/, { timeout: 4000 });
  await page.locator('#recBtn').click();
  await expect(page.locator('#recBtn')).toHaveClass(/rec/, { timeout: 6000 });
  await page.waitForTimeout(4200); // pouco mais de 2 compassos a 124 BPM
  await page.locator('#recBtn').click();
  await expect(page.locator('#recDone')).toHaveClass(/open/, { timeout: 15000 }); // com o Mac ocupado, fechar o arquivo leva mais tempo
  await expect(page.locator('#rdMid')).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#rdMid').click()]);
  expect(dl.suggestedFilename()).toMatch(/\.mid$/);
  const m = readMidi(fs.readFileSync((await dl.path())!));
  expect(m.fmt).toBe(1); expect(m.ppq).toBe(480);
  expect(m.tracks[0].tempo, 'andamento de 124 BPM').toBe(Math.round(60e6 / 124));
  const kick = m.tracks.find(t => t.name === 'Kick');
  expect(kick, 'faixa do bumbo').toBeTruthy();
  expect(kick!.on.every(e => e.ch === 9 && e.n === 36), 'bumbo no canal 10, nota 36').toBe(true);
  expect(kick!.on.length, 'uns 2 compassos de bumbo').toBeGreaterThanOrEqual(6);
  const offs = new Set(kick!.on.map(e => e.t % 120)); // na grade de 1/16; os contratempos podem vir com o swing do gênero (todos iguais)
  expect(offs.has(0) && offs.size <= 2, 'bumbo na grade de 1/16: ' + kick!.on.map(e => e.t).join(',')).toBe(true);
  expect(kick!.on.filter(e => e.t % 480 === 0).length, 'bumbo nos tempos').toBeGreaterThanOrEqual(6);
  const syn = m.tracks.filter(t => t.on.length && t.on[0].ch !== 9);
  expect(syn.length, 'linhas de notas com canal próprio').toBeGreaterThan(0);
  for (const t of m.tracks.slice(1)) expect(t.off, 'cada nota termina: ' + t.name).toBe(t.on.length);
  const last = Math.max(...m.tracks.flatMap(t => t.on.map(e => e.t)));
  const [wd] = await Promise.all([page.waitForEvent('download'), page.locator('#rdWav').click()]);
  const secs = (fs.statSync((await wd.path())!).size - 44) / 4 / 48000; // duração do WAV (16 bits, estéreo, 48 kHz)
  expect(last / 480 * 60 / 124, 'nada depois do fim da gravação').toBeLessThan(secs);
});

test('gravação: botão das faixas separadas (motor em C++, simulado no site) (1.7.11.2)', async ({ page }, info) => {
  test.skip(TARGET === 'legacy' || !(isMainView(info) || info.project.name.includes('mac') || info.project.name.includes('1024')), 'só na versão nova');
  await prepare(page, info);
  await enterHouse(page);
  await page.locator('#recBtn').click();
  await expect(page.locator('#recBtn')).toHaveClass(/rec/, { timeout: 6000 });
  await page.waitForTimeout(800);
  await page.locator('#recBtn').click();
  await expect(page.locator('#recDone')).toHaveClass(/open/);
  await expect(page.locator('#rdStems'), 'no site não há faixas separadas').toBeHidden();
  // o motor em C++ manda: gravação pronta com 4 faixas a caminho e, depois, o .zip pronto
  await gs(page, 'evento', { type: 'rec.done', seconds: 1, mime: 'audio/wav', wav: { id: 'rec:wav', size: 1 }, m4a: null, notes: null, stems: { count: 4, ready: false } });
  await expect(page.locator('#rdStems')).toBeVisible();
  await expect(page.locator('#rdStems')).toBeDisabled();
  await gs(page, 'evento', { type: 'rec.stems', ok: true, size: 6803058, count: 4 });
  await expect(page.locator('#rdStems')).toBeEnabled();
  await expect(page.locator('#rdStems')).toHaveText(/(faixas|stems) \(4\)/i);
  await page.waitForTimeout(300);
  await page.screenshot({ path: test.info().outputPath('faixas.png') });
});

test('importar um som no Explorar', async ({ page }, info) => {
  test.skip(!isMainView(info), 'roda no tamanho principal');
  const fix = JSON.parse(fs.readFileSync('tests/fixtures/dados-1.7.8.1.json', 'utf8'));
  const ref = fix.expected.lib.items[0]; // o mesmo arquivo importado na 1.7.8.1
  await prepare(page, info);
  await page.goto('/');
  await page.locator('#expOpen').waitFor({ state: 'visible' });
  await page.waitForTimeout(1500);
  await page.locator('#expOpen').click();
  await page.waitForTimeout(1500);
  await page.setInputFiles('#xFile', 'tests/fixtures/som-usuario.wav');
  await page.waitForFunction(() => (window as any).__gs.lib().items.length === 1);
  const it = (await gs<any>(page, 'lib')).items[0];
  const pick = (o: any) => ({ name: o.name, cat: o.cat, kind: o.kind, bpm: o.bpm, bars: o.bars, dur: o.dur, size: o.size });
  expect(pick(it)).toEqual(pick(ref));
  expect((await gs<[string, number][]>(page, 'idbKeys')).map(x => x[0])).toEqual([it.id]);
});

test('primeira audição de um som do app logo depois de abrir: toca, sem "Som indisponível" (corrigido na 1.7.9.2)', async ({ page }, info) => {
  test.skip(!isMainView(info) || TARGET === 'legacy', 'só na versão nova: na 1.7.8.1 a primeira audição falha');
  await prepare(page, info);
  await page.goto('/');
  await page.locator('#expOpen').waitFor({ state: 'visible' });
  await page.waitForTimeout(1500);
  await page.locator('#expOpen').click();
  await page.waitForTimeout(900);
  // o primeiro toque do app liga o áudio; os sons gravados do app (CC0) ainda estão sendo preparados nessa hora
  const row = page.locator('#xList .xrow').first();
  await expect(row.locator('b')).toHaveText(/bong/i);
  // guarda todo aviso (balão) que aparecer depois do toque
  await page.evaluate(() => { const t = document.getElementById('xToast')!; (window as any).__toasts = []; new MutationObserver(() => { if (t.classList.contains('show')) (window as any).__toasts.push(t.textContent) }).observe(t, { attributes: true, childList: true }) });
  await row.locator('.xplay').click();
  await page.waitForTimeout(2500);
  expect(await page.evaluate(() => (window as any).__toasts)).toEqual([]);
});

test('gravar pelo microfone e salvar em Meus sons', async ({ page, browserName }, info) => {
  test.skip(!isMainView(info) || browserName !== 'chromium', 'microfone simulado só no Chromium');
  await page.context().grantPermissions(['microphone']);
  await prepare(page, info);
  await page.goto('/');
  await page.locator('#expOpen').waitFor({ state: 'visible' });
  await page.waitForTimeout(1500);
  await page.locator('#expOpen').click();
  await page.waitForTimeout(1500);
  await page.locator('#xRecBtn').click();
  await expect(page.locator('#xRec')).toHaveClass(/open/);
  await page.locator('#xRecGo').click();
  await expect(page.locator('#xRec')).toHaveClass(/rec/);
  await page.waitForTimeout(1500);
  await page.locator('#xRecGo').click();
  await expect(page.locator('#xRecT')).toContainText('Pronto:');
  await expect(page.locator('#xRecGo')).toHaveText('Gravar de novo');
  await page.locator('#xRecSave').click();
  await page.waitForFunction(() => (window as any).__gs.lib().items.length === 1);
  const it = (await gs<any>(page, 'lib')).items[0];
  expect([it.name, it.rec, it.kind]).toEqual(['Gravação 1', true, 'oneshot']);
  expect(it.dur).toBeGreaterThan(.5);
  await expect(page.locator('#xRec')).not.toHaveClass(/open/);
});

test('tocando: visor, pads, medidores e luzes andam; parado, voltam', async ({ page }, info) => {
  test.skip(!isMainView(info), 'roda no tamanho principal');
  await prepare(page, info);
  await enterHouse(page);
  await page.locator('#play').click();
  await expect(page.locator('#play')).toHaveClass(/on/);
  await page.waitForTimeout(2500);
  await expect(page.locator('#lcdPos')).not.toHaveText('1.1.1');
  const insets = await page.evaluate(() => {
    const top = (el: Element | null) => { const m = /inset\(([\d.]+)%/.exec((el as HTMLElement | null)?.style.clipPath || ''); return m ? +m[1] : 100 };
    return { master: top(document.querySelector('#mL')), lanes: [...document.querySelectorAll('#session .lane')].map(l => top(l.querySelector('[style*="clip-path"]'))) };
  });
  expect(insets.master, 'medidor da saída subiu').toBeLessThan(60);
  expect(insets.lanes.filter(v => v < 90).length, 'medidores das linhas subiram').toBeGreaterThan(3);
  expect(await page.locator('#session .clip.play').count(), 'pads tocando acesos').toBeGreaterThan(3);
  await page.locator('#play').click();
  await expect(page.locator('#play')).not.toHaveClass(/on/);
  await expect(page.locator('#lcdPos')).toHaveText('1.1.1');
});

test('pads, fila, cena e parar tudo pela tela', async ({ page }, info) => {
  test.skip(!isMainView(info), 'roda no tamanho principal');
  await prepare(page, info);
  await enterHouse(page);
  const pad = (lane: number, slot: number) => page.locator('#session .lane').nth(lane).locator('.clip').nth(slot);
  const press = async (loc: ReturnType<typeof pad>) => { const b = await loc.boundingBox(); await page.mouse.move(b!.x + b!.width / 2, b!.y + b!.height / 2); await page.mouse.down(); await page.mouse.up() };
  await press(pad(0, 0)); // kick, loop 1: começa a tocar
  await expect(page.locator('#play')).toHaveClass(/on/);
  await expect(pad(0, 0)).toHaveClass(/play/);
  await press(pad(3, 1)); // hi-hat, loop 2: vai para a fila e entra no próximo compasso
  await expect(pad(3, 1)).toHaveClass(/\bq\b/);
  await expect(pad(3, 1)).toHaveClass(/play/, { timeout: 4000 });
  const scene3 = page.locator('#scenes .sc').nth(2);
  await press(scene3); // cena 3 entra no próximo compasso
  await expect(scene3).toHaveClass(/\bon\b/, { timeout: 4000 });
  await expect(pad(0, 0)).not.toHaveClass(/play/, { timeout: 4000 });
  // parar tudo no fim do compasso, pelo botão Parar (na 1.7.8.1 o atalho 0 não funciona: ele "clica" no botão, mas o
  // botão só reage ao toque)
  await press(page.locator('#stopall'));
  await expect(page.locator('#session .clip.play')).toHaveCount(0, { timeout: 4000 });
  await page.locator('#play').click();
  await expect(page.locator('#play')).not.toHaveClass(/on/);
});

test('atalho 0: parar tudo no fim do compasso (corrigido na 1.7.9.1)', async ({ page }, info) => {
  test.skip(!isMainView(info) || TARGET === 'legacy', 'só na versão nova: na 1.7.8.1 o atalho 0 não funciona');
  await prepare(page, info);
  await enterHouse(page);
  const pad = page.locator('#session .lane').nth(0).locator('.clip').nth(0);
  const b = await pad.boundingBox(); await page.mouse.move(b!.x + b!.width / 2, b!.y + b!.height / 2); await page.mouse.down(); await page.mouse.up();
  await expect(pad).toHaveClass(/play/);
  await page.mouse.move(5, 5);
  await page.keyboard.press('0');
  await expect(page.locator('#session .clip.play')).toHaveCount(0, { timeout: 4000 });
  await page.locator('#play').click();
  await expect(page.locator('#play')).not.toHaveClass(/on/);
});

test('piano roll: gravar uma nota pelo teclado do computador', async ({ page }, info) => {
  test.skip(!isMainView(info), 'roda no tamanho principal');
  await prepare(page, info);
  await enterHouse(page);
  await gs(page, 'openClipEditor', 'bass', 4); // loop vazio do baixo ("Meu 1")
  await page.waitForTimeout(800);
  await expect(page.locator('#rlGrid .st')).toHaveCount(0);
  await page.locator('#rlRec').click(); // contagem de um compasso e começa a gravar
  await page.waitForTimeout(2600);
  await page.keyboard.down('a'); await page.waitForTimeout(250); await page.keyboard.up('a');
  await expect(page.locator('#rlGrid .st')).toHaveCount(1);
  await page.locator('#rlPlay').click();
  await expect(page.locator('#play')).not.toHaveClass(/on/);
});

// ---------- 1.7.11.3 ----------
test('piano roll: criar, marcar, mover, esticar e apagar notas como numa DAW (1.7.11.3)', async ({ page }, info) => {
  test.skip(!isMainView(info) || TARGET === 'legacy', 'só na versão nova');
  await prepare(page, info);
  await enterHouse(page);
  await gs(page, 'openClipEditor', 'bass', 4); // loop vazio do baixo ("Meu 1")
  await page.waitForTimeout(600);
  const cell = (r: number, i: number) => page.locator(`#rlGrid .ncell[data-r="${r}"][data-i="${i}"]`);
  const box = async (r: number, i: number) => (await cell(r, i).boundingBox())!;
  const notes = () => page.evaluate(() => [...document.querySelectorAll('#rlGrid .ncell.st')].map(e => {
    const el = e as HTMLElement, r = +el.dataset.r!, s = +el.dataset.i!;
    let l = 1; while (document.querySelector(`#rlGrid .ncell[data-r="${r}"][data-i="${s + l}"]:not(.st).on`)) l++;
    return { r, s, l, sel: el.classList.contains('sel') };
  }));
  const tap = async (r: number, i: number, dx = .5) => { const b = await box(r, i); await page.mouse.click(b.x + b.width * dx, b.y + b.height / 2) };
  const drag = async (x0: number, y0: number, x1: number, y1: number) => {
    await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 });
    await page.mouse.move(x1, y1, { steps: 4 }); await page.mouse.up();
  };
  // toque no vazio cria a nota de 1/16, já marcada
  await tap(6, 2);
  expect(await notes()).toEqual([{ r: 6, s: 2, l: 1, sel: true }]);
  // arrastar pelo meio: 3 passos para a direita e 2 linhas para cima
  let a = await box(6, 2), b = await box(4, 5);
  await drag(a.x + a.width / 2, a.y + a.height / 2, b.x + b.width / 2, b.y + b.height / 2);
  expect(await notes()).toEqual([{ r: 4, s: 5, l: 1, sel: true }]);
  // esticar pela ponta direita até o passo 8 (tamanho 4)
  a = await box(4, 5); b = await box(4, 8);
  await drag(a.x + a.width - 2, a.y + a.height / 2, b.x + b.width * .7, b.y + b.height / 2);
  expect(await notes()).toEqual([{ r: 4, s: 5, l: 4, sel: true }]);
  // esticar pela ponta esquerda: o começo vai para o passo 3, o fim fica no 8
  a = await box(4, 5); b = await box(4, 3);
  await drag(a.x + 2, a.y + a.height / 2, b.x + b.width * .3, b.y + b.height / 2);
  expect(await notes()).toEqual([{ r: 4, s: 3, l: 6, sel: true }]);
  // nota nova nasce com o último tamanho usado (6)
  await tap(8, 10);
  expect(await notes()).toEqual([{ r: 4, s: 3, l: 6, sel: false }, { r: 8, s: 10, l: 6, sel: true }]);
  // toque marca; dois toques apagam
  await tap(4, 5); await page.waitForTimeout(450);
  expect((await notes()).find(n => n.r === 4)!.sel).toBe(true);
  await tap(4, 5); await tap(4, 5);
  expect(await notes()).toEqual([{ r: 8, s: 10, l: 6, sel: false }]);
  // botão Apagar nota e tecla Delete
  await expect(page.locator('#rlDelNote')).toBeDisabled();
  await tap(8, 12); await expect(page.locator('#rlDelNote')).toBeEnabled();
  await page.keyboard.press('Delete');
  expect(await notes()).toEqual([]);
  // no baixo, uma nota por vez: soltar uma nota em cima de outra corta a de baixo
  await page.waitForTimeout(450);
  await tap(5, 0); await page.waitForTimeout(450); await tap(9, 8); await page.waitForTimeout(450);
  a = await box(9, 8); b = await box(9, 2);
  await drag(a.x + a.width / 2, a.y + a.height / 2, b.x + b.width / 2, b.y + b.height / 2);
  expect(await notes()).toEqual([{ r: 5, s: 0, l: 2, sel: false }, { r: 9, s: 2, l: 6, sel: true }]);
  // sair com notas não salvas pergunta (1.7.11.4): Cancelar fica; Salvar em Meu 1 guarda e sai
  await page.locator('#rlClose').click();
  await expect(page.locator('#bkModal')).toHaveClass(/open/);
  await page.locator('#bkFoot button', { hasText: 'Cancelar' }).click();
  await expect(page.locator('#roll')).toHaveClass(/open/);
  expect((await notes()).length).toBe(2);
  await page.keyboard.press('Escape'); // Esc também pergunta
  await expect(page.locator('#bkModal')).toHaveClass(/open/);
  await page.locator('#bkFoot button.pri').click();
  await expect(page.locator('#roll')).not.toHaveClass(/open/);
  expect(await page.evaluate(() => { const u = JSON.parse(localStorage.getItem('looppads_user') || '{}'); return Object.values(u).some((a: any) => a && a[0] && a[0].data.length === 2) })).toBe(true);
  // abrir de novo sem mexer e sair: não pergunta
  await gs(page, 'openClipEditor', 'bass', 4);
  await page.waitForTimeout(400);
  expect((await notes()).length).toBe(2);
  await page.locator('#rlClose').click();
  await expect(page.locator('#roll')).not.toHaveClass(/open/);
  await expect(page.locator('#bkModal')).not.toHaveClass(/open/);
});

test('layouts da sessão: Clássico e Ao vivo trocam e ficam guardados; Performance e Edição antigos voltam ao Clássico (1.7.11.8)', async ({ page }, info) => {
  test.skip(!isMainView(info) || TARGET === 'legacy', 'só na versão nova');
  await prepare(page, info, { extra: { gstudio_view: 'perf' } }); // guardado pela 1.7.11.6 ou 1.7.11.7
  await enterHouse(page);
  const cls = () => page.evaluate(() => document.body.className.match(/view-\w+/g));
  expect(await cls()).toEqual(['view-classic']);
  expect(await page.evaluate(() => localStorage.getItem('gstudio_view'))).toBe('classic');
  await expect(page.locator('#viewSel')).toBeVisible(); // desde a 1.7.11.9 (V2), com o Ao vivo
  for (const id of ['#edDock']) expect(await page.locator(id).count(), id).toBe(0);
  await gs(page, 'act', 'view.set', 'edit'); // nome antigo: ignorado
  expect(await cls()).toEqual(['view-classic']);
  await gs(page, 'act', 'view.set', 'live'); // a mesma ação que o MIDI e os atalhos vão usar
  expect(await cls()).toEqual(['view-live']);
  await page.reload();
  await page.waitForFunction(() => document.body.classList.contains('view-live'));
  await gs(page, 'act', 'view.set', 'classic');
  expect(await page.evaluate(() => localStorage.getItem('gstudio_view'))).toBe('classic');
});

test('layout Ao vivo: canais em pé com loops, fader, medidor, FX e M/S; menu com os botões da fileira (1.7.11.9)', async ({ page }, info) => {
  test.skip(TARGET === 'legacy', 'só na versão nova');
  await prepare(page, info, { extra: { gstudio_view: 'live' } });
  await enterHouse(page);
  await expect(page.locator('body')).toHaveClass(/view-live/);
  const vis = (sel: string) => page.locator(sel).first().isVisible();
  for (const sel of ['.stape', '.tabs .tab', '#undoBtn', '#mixBtn', '#qBtn', '#sizeBtn', '#saveBtn', '#session > .ruler', '#session .lane .strip', '#session .lane [data-kv]']) expect(await vis(sel), sel).toBe(false);
  for (const sel of ['#viewSel', '#lvMenu', '#rmxBtn', '#play', '#editTog', '#scenes', '#session .lane .lfd', '#session .lane .lfx', '#session .lane .mute']) expect(await vis(sel), sel).toBe(true);
  // cada canal em pé: nome em cima, os 4 loops, depois o fader, o FX e M/S; tudo cabe sem rolar para baixo
  const kick = page.locator('#session .lane[data-lane="kick"]');
  const nmB = (await kick.locator('.lh b').boundingBox())!, c0 = (await kick.locator('.clip[data-slot="0"]').boundingBox())!, c3 = (await kick.locator('.clip[data-slot="3"]').boundingBox())!;
  const fd = (await kick.locator('.lfd').boundingBox())!, fx = (await kick.locator('.lfx').boundingBox())!, ms = (await kick.locator('.mute').boundingBox())!;
  expect(nmB.y + nmB.height).toBeLessThanOrEqual(c0.y + 1);
  expect(c0.y + c0.height).toBeLessThanOrEqual(c3.y);
  expect(c3.y + c3.height).toBeLessThanOrEqual(fd.y + 1);
  expect(fd.y + fd.height).toBeLessThanOrEqual(fx.y + 1);
  expect(fx.y + fx.height).toBeLessThanOrEqual(ms.y + 1);
  expect(fd.height).toBeGreaterThan(60);
  expect(c0.height).toBeGreaterThanOrEqual(34);
  expect(await kick.locator('.clip:visible').count()).toBe(4);
  const vp = page.viewportSize()!;
  expect(ms.y + ms.height).toBeLessThanOrEqual(vp.height);
  // os canais ficam lado a lado, sem passar da tela quando cabem (house tem 14)
  const lanes = page.locator('#session .lane');
  const first = (await lanes.first().boundingBox())!, last = (await lanes.last().boundingBox())!;
  expect(last.x).toBeGreaterThan(first.x);
  expect(last.x + last.width).toBeLessThanOrEqual(vp.width);
  // fader: arrastar para baixo abaixa o volume da linha; dois toques voltam ao de fábrica
  const vol = () => kick.locator('.lfd').evaluate(e => parseFloat(getComputedStyle(e).getPropertyValue('--v')));
  const v0 = await vol();
  await page.mouse.move(fd.x + fd.width / 2, fd.y + fd.height / 2); await page.mouse.down();
  await page.mouse.move(fd.x + fd.width / 2, fd.y + fd.height / 2 + fd.height * .3, { steps: 6 }); await page.mouse.up();
  const v1 = await vol();
  expect(v1).toBeLessThan(v0 - .2);
  await page.mouse.click(fd.x + fd.width / 2, fd.y + 10); await page.mouse.click(fd.x + fd.width / 2, fd.y + 10);
  expect(Math.abs((await vol()) - v0)).toBeLessThan(.02);
  // FX do canal: liga e desliga o Reverb só nesta linha
  await kick.locator('.lfx').click();
  await expect(page.locator('#lfxPop')).toHaveClass(/open/);
  await page.locator('#lfxPop [data-fx="rev"]').click();
  await expect(kick.locator('.lfx')).toHaveClass(/\bon\b/);
  await expect(page.locator('#lfxPop [data-fx="rev"]')).toHaveClass(/\bon\b/);
  await page.locator('#lfxPop [data-fx="rev"]').click();
  await expect(kick.locator('.lfx')).not.toHaveClass(/\bon\b/);
  await page.mouse.click(vp.width / 2, 5); // tocar fora fecha
  await expect(page.locator('#lfxPop')).not.toHaveClass(/open/);
  // menu: os botões que saíram da fileira; o Mixer abre o de sempre
  await page.locator('#lvMenu').click();
  await expect(page.locator('#lvPop')).toHaveClass(/open/);
  expect(await page.locator('#lvPop button').count()).toBe(6);
  await page.locator('#lvPop button').nth(2).click();
  await expect(page.locator('#mixer')).toHaveClass(/open/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#mixer')).not.toHaveClass(/open/);
  // de volta ao Clássico: tudo como antes
  await page.locator('#viewSel button[data-v="classic"]').click();
  await expect(page.locator('body')).toHaveClass(/view-classic/);
  for (const sel of ['#undoBtn', '#mixBtn', '#session > .ruler']) expect(await vis(sel), sel).toBe(true);
  for (const sel of ['#lvMenu', '#session .lane .lfd', '#session .lane .lfx']) expect(await vis(sel), sel).toBe(false);
});

test('Ao vivo: Editar abre o editor em tela cheia, com Voltar e Salvar (1.7.12)', async ({ page }, info) => {
  test.skip(TARGET === 'legacy', 'só na versão nova');
  await prepare(page, info, { extra: { gstudio_view: 'live' } });
  await enterHouse(page);
  const vp = page.viewportSize()!;
  await page.locator('#editTog').click();
  // bateria: a grade de passos ocupa a tela inteira
  await page.locator('#session .lane[data-lane="kick"] .clip[data-slot="0"]').click();
  await expect(page.locator('#clipEd')).toHaveClass(/open/);
  await expect.poll(async () => (await page.locator('#clipEd .sheet').boundingBox())!.width).toBeGreaterThanOrEqual(vp.width - 2); // depois da animação de abrir
  expect((await page.locator('#clipEd .sheet').boundingBox())!.height).toBeGreaterThanOrEqual(vp.height - 2);
  await expect(page.locator('#ceCancel')).toHaveText(/Voltar|Back/);
  await expect(page.locator('#ceSave')).toBeVisible();
  await page.locator('#ceCancel').click();
  await expect(page.locator('#clipEd')).not.toHaveClass(/open/);
  // instrumento: o piano roll, também com Voltar
  await page.locator('#session .lane[data-lane="sub"] .clip[data-slot="0"]').click();
  await expect(page.locator('#roll')).toHaveClass(/open/);
  await expect(page.locator('#rlClose')).toHaveText(/Voltar|Back/);
  await page.locator('#rlClose').click();
  await expect(page.locator('#roll')).not.toHaveClass(/open/);
  // no Clássico o editor de passos continua janelinha, com Cancelar
  await page.locator('#viewSel button[data-v="classic"]').click();
  await page.locator('#session .lane[data-lane="kick"] .clip[data-slot="0"]').click();
  await expect(page.locator('#clipEd')).toHaveClass(/open/);
  await page.waitForTimeout(400);
  expect((await page.locator('#clipEd .sheet').boundingBox())!.width).toBeLessThan(vp.width - 20);
  await expect(page.locator('#ceCancel')).toHaveText(/Cancelar|Cancel/);
});

// ---------- 1.7.9.8 ----------
test('Remix FX: o eco de dub some sozinho depois de soltar (corrigido na 1.7.9.8)', async ({ page }, info) => {
  test.skip(!isMainView(info) || TARGET === 'legacy', 'só na versão nova: na 1.7.8.1 o eco cresce sem parar');
  test.setTimeout(120_000);
  await prepare(page, info);
  await enterHouse(page);
  await page.locator('#rmxBtn').click(); await page.waitForTimeout(800);
  const b = (await page.locator('#rxE .rxs').boundingBox())!;
  await page.mouse.move(b.x + b.width * .55, b.y + b.height * .05); await page.mouse.down(); // pad no alto: realimentação máxima
  await gs(page, 'measure', 0, 4);
  await page.mouse.up();
  const db = (x: number) => 20 * Math.log10(Math.max(x, 1e-9)), tail: number[] = [];
  for (let k = 0; k < 4; k++) tail.push(db((await gs<any>(page, 'measureIdle', 2)).masterRms));
  // com a música parada, o rabo do eco tem que ir caindo e terminar baixo (na 1.7.8.1 subia até uns -6 dB)
  expect(tail[3], `rabo do eco a cada 2 s: ${tail.map(v => v.toFixed(1)).join(', ')} dB`).toBeLessThan(tail[0] - 15);
  expect(tail[3]).toBeLessThan(-30);
});

test('Remix FX: usar o gater várias vezes não abaixa nem corta o som (corrigido na 1.7.9.8)', async ({ page }, info) => {
  test.skip(!isMainView(info) || TARGET === 'legacy', 'só na versão nova: na 1.7.8.1 o som caía a cada uso e, no Safari, sumia no 3º');
  test.setTimeout(120_000);
  await prepare(page, info);
  await enterHouse(page);
  await gs(page, 'playSlot', 0); await page.waitForTimeout(1000);
  await page.locator('#rmxBtn').click(); await page.waitForTimeout(800);
  const db = (x: number) => 20 * Math.log10(Math.max(x, 1e-9)), lv = async () => db((await gs<any>(page, 'measureIdle', 2)).masterRms);
  const before = await lv(), after: number[] = [];
  for (let k = 1; k <= 4; k++) {
    const b = (await page.locator('#rxG .rxst').boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height * (k % 2 ? .3 : .8)); await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height * (k % 2 ? .6 : .2), { steps: 6 }); // muda a divisão no meio do gesto
    await page.waitForTimeout(800); await page.mouse.up(); await page.waitForTimeout(500);
    after.push(await lv());
  }
  for (const v of after) expect(Math.abs(v - before), `antes ${before.toFixed(1)} dB, depois de cada uso: ${after.map(x => x.toFixed(1)).join(', ')} dB`).toBeLessThan(1);
});

test('Remix FX: sem o Lock os pads voltam ao soltar, até fora do pad; com o Lock ficam (1.7.9.8)', async ({ page }, info) => {
  test.skip(TARGET === 'legacy' || !(isMainView(info) || info.project.name.includes('mac')), 'só na versão nova, no iPad e no Mac');
  await prepare(page, info);
  await enterHouse(page);
  await page.locator('#rmxBtn').click(); await page.waitForTimeout(800);
  const dot = (id: string) => page.evaluate(id => { const s = document.querySelector(id + ' .rxs') as HTMLElement; return { on: s.classList.contains('on'), x: parseFloat(s.style.getPropertyValue('--x')) } }, id);
  for (const id of ['#rxF', '#rxE']) {
    const b = (await page.locator(id + ' .rxs').boundingBox())!;
    await page.mouse.move(b.x + b.width * .2, b.y + b.height * .2); await page.mouse.down();
    await page.mouse.move(b.x + b.width * .8, b.y + b.height * .3, { steps: 6 });
    expect((await dot(id)).on).toBe(true);
    await page.mouse.move(b.x + b.width * 1.5, b.y - 40, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(100);
    expect(await dot(id)).toEqual({ on: false, x: 50 });
    await page.locator(id + ' .rxlock').click();
    await page.mouse.move(b.x + b.width * .3, b.y + b.height * .4); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(100);
    const l = await dot(id);
    expect(l.on).toBe(true); expect(Math.abs(l.x - 30)).toBeLessThan(1);
    await page.locator(id + ' .rxlock').click(); await page.waitForTimeout(100);
    expect((await dot(id)).on).toBe(false);
  }
});

test('Q na sessão escolhe quando a cena entra; Esc fecha o Q e sai do Editar (1.7.9.8)', async ({ page }, info) => {
  test.skip(TARGET === 'legacy', 'só na versão nova');
  await prepare(page, info);
  await enterHouse(page);
  await page.locator('#qBtn').click();
  await expect(page.locator('#qPop')).toBeVisible();
  await expect(page.locator('#qSeg button.on')).toHaveAttribute('data-v', 'bar'); // o padrão de Configurações
  await page.locator('#qSeg button[data-v="2bar"]').click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('gstudio_cfg') || '{}').launch)).toBe('2bar');
  const bb = (await page.locator('#qPop').boundingBox())!, vw = page.viewportSize()!.width;
  expect(bb.x).toBeGreaterThanOrEqual(0); expect(bb.x + bb.width).toBeLessThanOrEqual(vw);
  await page.keyboard.press('Escape');
  await expect(page.locator('#qPop')).toBeHidden();
  await page.locator('#editTog').click();
  await expect(page.locator('body')).toHaveClass(/editing/);
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).not.toHaveClass(/editing/);
  const sv = (await page.locator('#saveBtn').boundingBox())!;
  expect(sv.x + sv.width).toBeLessThanOrEqual(vw); // a barra com o Q continua cabendo
});

test('Adicionar sons (Criar novo): o "+ Adicionar" cabe na tela em todos os tamanhos (corrigido na 1.7.9.8)', async ({ page }, info) => {
  test.skip(TARGET === 'legacy', 'só na versão nova: na 1.7.8.1 a lista passava da tela no iPad');
  await prepare(page, info);
  await page.goto('/');
  await page.locator('#hero').waitFor({ state: 'visible' }); await page.waitForTimeout(1200);
  await gs(page, 'novoEnter'); await page.waitForTimeout(800);
  await page.locator('#session .empty-state button').click(); await page.waitForTimeout(1000);
  for (const chip of [/^Todos$/, /^Instrumentos$/]) {
    await page.locator('.xc', { hasText: chip }).first().click(); await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.xrow')].slice(0, 30), vw = innerWidth;
      return { n: rows.length, out: rows.filter(x => { const a = x.querySelector('.xadd1'); return !a || a.getBoundingClientRect().right > vw }).length, list: (document.querySelector('.xlist') as HTMLElement).scrollWidth - (document.querySelector('.xlist') as HTMLElement).clientWidth };
    });
    expect(r.n).toBeGreaterThan(0);
    expect(r, 'linhas com o "+ Adicionar" fora da tela').toMatchObject({ out: 0, list: 0 });
  }
});

// ---------- 1.7.9.9 ----------
test('Efeitos: desligado, o delay continua soando até sumir, com a linha encolhendo na aba; religar cancela (1.7.9.9)', async ({ page }, info) => {
  test.skip(!isMainView(info) || TARGET === 'legacy', 'só na versão nova: na 1.7.8.1 o rabo era cortado em uns 2 s');
  test.setTimeout(120_000);
  await prepare(page, info);
  await enterHouse(page);
  await gs(page, 'setFx', 'dly', false, { fb: .85, mix: .6 });
  await page.getByRole('button', { name: 'Dly', exact: true }).click(); await page.waitForTimeout(200);
  await page.locator('#fxPw').click(); // liga
  await gs(page, 'measure', 0, 2); // toca 2 compassos com o delay e para
  await page.locator('#fxPw').click(); // desliga: o rabo continua
  await expect(page.locator('.fxtab[data-fx="dly"]')).toHaveClass(/tail/);
  await expect(page.locator('#fxPw')).toHaveClass(/tail/);
  const db = (x: number) => 20 * Math.log10(Math.max(x, 1e-9)), w: number[] = [];
  for (let i = 0; i < 3; i++) w.push(db((await gs<any>(page, 'measureIdle', 1)).masterRms));
  // com a música parada, as repetições continuam audíveis e vão caindo (na 1.7.8.1: uns -28 dB no 2º segundo)
  expect(w[1], `rabo a cada 1 s: ${w.map(v => v.toFixed(0)).join(', ')} dB`).toBeGreaterThan(-22);
  expect(w[2]).toBeLessThan(w[0]);
  await page.locator('#fxPw').click(); // religa durante o rabo: a linha some
  await expect(page.locator('.fxtab[data-fx="dly"]')).not.toHaveClass(/tail/);
});

test('Linha entre Drums e Synth: arrastar muda os dois grupos juntos, fica salvo e dois toques voltam ao automático (1.7.9.9)', async ({ page }, info) => {
  test.skip(TARGET === 'legacy', 'só na versão nova');
  await prepare(page, info);
  await enterHouse(page);
  const H = () => page.evaluate(() => { let d = 0, s = 0; document.querySelectorAll('#grid .lane').forEach(r => { const h = r.getBoundingClientRect().height; if (r.classList.contains('syn')) s += h; else d += h }); return { d, s } });
  const h0 = await H(), b = (await page.locator('.gdiv').boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + 120, { steps: 8 }); await page.mouse.up();
  const h1 = await H();
  expect(h1.d).toBeGreaterThan(h0.d + 30); expect(h1.s).toBeLessThan(h0.s - 30);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('gstudio_layout') || '{}').gw)).toBeGreaterThan(1);
  await enterHouse(page); // reabre: continua igual
  expect(Math.abs((await H()).d - h1.d)).toBeLessThan(4);
  const c = (await page.locator('.gdiv').boundingBox())!;
  await page.mouse.click(c.x + c.width / 2, c.y + c.height / 2); await page.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
  await page.waitForTimeout(200);
  expect(Math.abs((await H()).d - h0.d)).toBeLessThan(4);
});

// ---------- 1.7.10 ----------
test('Arquivo .gstudio: salvar com a prévia e um som importado e abrir num aparelho sem dados (1.7.10)', async ({ page, browser }, info) => {
  test.skip(!isMainView(info) || TARGET === 'legacy', 'só na versão nova');
  test.setTimeout(120_000);
  const noShare = () => page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'canShare', { value: undefined, configurable: true }) }); // sempre o caminho do download
  await prepare(page, info); await noShare();
  await page.goto('/');
  await page.locator('#expOpen').waitFor({ state: 'visible' }); await page.waitForTimeout(1500);
  await page.locator('#expOpen').click(); await page.waitForTimeout(1500);
  await page.setInputFiles('#xFile', 'tests/fixtures/som-usuario.wav');
  await page.waitForFunction(() => (window as any).__gs.lib().items.length === 1);
  const it = (await gs<any>(page, 'lib')).items[0];
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  await gs(page, 'novoEnter'); await page.waitForTimeout(800);
  await gs(page, 'novoAddLib', it.id); await page.waitForTimeout(800);
  await page.locator('#saveBtn').click();
  const item = page.locator('#xMenu.open button', { hasText: 'Salvar em arquivo' }); // no iPad
  await expect(item).toBeVisible();
  await expect(page.locator('#xMenu.open button', { hasText: 'Salvar na tela inicial' })).toBeVisible();
  await item.click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#bkFoot .hw.pri').click()]);
  expect(dl.suggestedFilename()).toMatch(/\.gstudio$/);
  const file = info.outputPath('projeto.gstudio'); await dl.saveAs(file);
  const d = JSON.parse(fs.readFileSync(file, 'utf8'));
  expect(d).toMatchObject({ app: 'G-STUDIO', kind: 'project', v: 1 });
  expect(d.thumb).toMatch(/^data:image\/png;base64,/);
  expect(d.lib.map((x: any) => x.id)).toEqual([it.id]);
  expect(typeof d.files[it.id]).toBe('string');
  expect(d.project.novo.lanes.map((l: any) => l.smp)).toContain(it.id);
  // "outro aparelho": navegador novo, sem nenhum dado salvo
  const u = info.project.use as any;
  const ctx2 = await browser.newContext({ viewport: u.viewport, userAgent: u.userAgent, hasTouch: u.hasTouch, deviceScaleFactor: u.deviceScaleFactor, locale: u.locale, baseURL: u.baseURL, serviceWorkers: 'block' });
  const p2 = await ctx2.newPage();
  await prepare(p2, info);
  await p2.goto('/'); await p2.locator('#projOpen').waitFor({ state: 'visible' }); await p2.waitForTimeout(1500);
  expect((await gs<any>(p2, 'lib')).items.length).toBe(0);
  await p2.locator('#projOpen').click(); await p2.waitForTimeout(400);
  const [fc] = await Promise.all([p2.waitForEvent('filechooser'), p2.locator('#plOpenFile').click()]);
  await fc.setFiles(file);
  await expect(p2.locator('.pfopen img')).toBeVisible();
  await expect(p2.locator('.pfopen .pfsnd')).toHaveText('1 som seu vem junto');
  await p2.locator('#pfOpen').click();
  await p2.waitForFunction(() => document.body.classList.contains('in-session') && document.body.classList.contains('novo'));
  expect((await gs<any>(p2, 'lib')).items.map((x: any) => x.id)).toEqual([it.id]);
  expect((await gs<[string, number][]>(p2, 'idbKeys')).map(x => x[0])).toEqual([it.id]);
  expect((await gs<any>(p2, 'state')).lanes.length).toBeGreaterThan(0);
  await ctx2.close();
});

test('Salvar: no Mac aparece "Salvar no computador" e "Salvar na tela inicial" leva para Projetos (1.7.10)', async ({ page }, info) => {
  test.skip(TARGET === 'legacy' || !info.project.name.includes('mac'), 'só na versão nova, no tamanho de Mac');
  await prepare(page, info);
  await enterHouse(page);
  await page.locator('#saveBtn').click();
  await expect(page.locator('#xMenu.open button', { hasText: 'Salvar no computador' })).toBeVisible();
  await page.locator('#xMenu.open button', { hasText: 'Salvar na tela inicial' }).click();
  await expect(page.locator('#projSave')).toHaveClass(/open/);
});

// ---------- 1.7.10.1 ----------
test('Modo economia: a faixa some na sessão e para na tela inicial, e os enfeites param (1.7.10.1)', async ({ page }, info) => {
  test.skip(TARGET === 'legacy' || !(isMainView(info) || info.project.name.includes('mac')), 'só na versão nova, no iPad e no Mac');
  await prepare(page, info, { extra: { gstudio_cfg: JSON.stringify({ eco: true }) } });
  await page.goto('/');
  await page.locator('.htile[data-ch="CH01"]').waitFor({ state: 'visible' }); await page.waitForTimeout(1500);
  expect(await page.evaluate(() => document.body.classList.contains('eco'))).toBe(true);
  // enfeites da tela inicial: nenhuma animação contínua rodando
  const deco = ['.tape .tk', '.card .wave', '.card .art img', '.card .grain', '.band .static', '.band .osc', '.band .eq i', '.band .screen img', '.band .ch', '.flive i', '.fhead h1 mark', '.hxtop h1 mark'];
  const running = await page.evaluate(sel => sel.flatMap(s => [...document.querySelectorAll(s)].flatMap(e => e.getAnimations().filter(a => a.playState === 'running').map(() => s))), deco);
  expect(running, 'enfeites ainda animando: ' + running.join(', ')).toEqual([]);
  await expect(page.locator('#home .tape')).toBeVisible(); // na tela inicial a faixa fica, parada
  await enterHouse(page);
  await expect(page.locator('.stape')).toBeHidden(); // na sessão a faixa some
  await expect(page.locator('#lights')).toBeHidden();
});

// ---------- 1.7.10.2 ----------
test('Mixer: abre pela tecla e pela borda; volume, mudo, solo e efeito mudam a sessão; fecha pelo gesto e pelo Esc (1.7.10.2)', async ({ page }, info) => {
  test.skip(!isMainView(info) || TARGET === 'legacy', 'só na versão nova');
  await prepare(page, info);
  await enterHouse(page);
  await expect(page.locator('#mixBtn')).toBeVisible(); // desde a 1.7.10.3 o botão aparece também no iPad
  await page.locator('#mixBtn').click();
  await expect(page.locator('#mixer')).toHaveClass(/open/);
  await page.waitForTimeout(400);
  await page.locator('#mxBack').click();
  await expect(page.locator('#mixer')).not.toHaveClass(/open/);
  await page.waitForTimeout(400);
  const lane = (k: string) => gs<any>(page, 'state').then(s => s.lanes.find((l: any) => l.key === k));
  await page.keyboard.press('Tab');
  await expect(page.locator('#mixer')).toHaveClass(/open/);
  await page.waitForTimeout(500); // o mixer entra deslizando
  expect(await page.locator('#mixer .mxs:not(.mxm)').count()).toBe((await gs<any>(page, 'state')).lanes.length);
  // volume do Kick: arrastar o fader para baixo
  const v0 = (await lane('kick')).vol, f = (await page.locator('#mixer .mxs[data-lane="kick"] .mxf').boundingBox())!;
  await page.mouse.move(f.x + f.width / 2, f.y + f.height * .3); await page.mouse.down(); await page.mouse.move(f.x + f.width / 2, f.y + f.height * .6, { steps: 6 }); await page.mouse.up();
  expect((await lane('kick')).vol).toBeLessThan(v0 - .1);
  // mudo no Clap e solo no Snare: a sessão acompanha
  await page.locator('#mixer .mxs[data-lane="clap"] .m').click();
  expect((await lane('clap')).muted).toBe(true);
  await expect(page.locator('#session .lane[data-lane="clap"]')).toHaveClass(/muted/);
  await page.locator('#mixer .mxs[data-lane="snare"] .s').click();
  await expect(page.locator('#mixer .mxs[data-lane="snare"] .s')).toHaveClass(/on/);
  // efeito: liga o delay no Arp
  await page.locator('#mixer .mxs[data-lane="arp"] .fxl button[data-fx="dly"]').click();
  await expect(page.locator('#mixer .mxs[data-lane="arp"] .fxl button[data-fx="dly"]')).toHaveClass(/\b(ln|on)\b/); // ligado ao canal (aceso se o delay estiver ligado)
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('gstudio_fx') || '{}').dly?.links || [])).toContain('arp');
  // "+" dos plugins: em breve
  await page.locator('#mixer .mxs[data-lane="kick"] .plus').click();
  await expect(page.locator('#xToast')).toHaveText('Plugins: em breve · BETA');
  // fecha arrastando para a direita no topo do mixer; abre de novo pela borda direita; Esc fecha
  const t = (await page.locator('#mixer .mxtop').boundingBox())!;
  await page.mouse.move(t.x + 300, t.y + t.height / 2); await page.mouse.down(); await page.mouse.move(t.x + 420, t.y + t.height / 2, { steps: 6 }); await page.mouse.up();
  await expect(page.locator('#mixer')).not.toHaveClass(/open/);
  await page.waitForTimeout(500);
  const vw = page.viewportSize()!.width, e = (await page.locator('#mixEdge').boundingBox())!;
  // a 24 px da borda: só pega na área maior da 1.7.10.3 (antes eram 16)
  await page.mouse.move(vw - 24, e.y + e.height / 2); await page.mouse.down(); await page.mouse.move(vw - 140, e.y + e.height / 2, { steps: 8 }); await page.mouse.up();
  await expect(page.locator('#mixer')).toHaveClass(/open/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#mixer')).not.toHaveClass(/open/);
});

test('Mixer no Mac: botão no alto abre e fecha (1.7.10.2)', async ({ page }, info) => {
  test.skip(TARGET === 'legacy' || !info.project.name.includes('mac'), 'só na versão nova, no tamanho de Mac');
  await prepare(page, info);
  await enterHouse(page);
  await page.locator('#mixBtn').click();
  await expect(page.locator('#mixer')).toHaveClass(/open/);
  await page.locator('#mxBack').click();
  await expect(page.locator('#mixer')).not.toHaveClass(/open/);
});

// ---------- 1.7.10.3 ----------
test('Borda do mixer no iPad: a área maior não cobre pads, cenas, Salvar nem Parar (1.7.10.3)', async ({ page }, info) => {
  test.skip(TARGET === 'legacy' || !info.project.name.includes('ipad'), 'só na versão nova, nos iPads');
  await prepare(page, info);
  await enterHouse(page);
  const r = await page.evaluate(() => {
    const edge = document.getElementById('mixEdge')!, b = edge.getBoundingClientRect();
    // cada controle visível perto da borda: o ponto mais à direita dele tem que continuar sendo dele
    const cov = [...document.querySelectorAll('.dev button, .dev .clip, .dev .knob')].filter(e => { const q = e.getBoundingClientRect(); return q.width > 0 && q.right > innerWidth - 60 && q.top >= 0 && q.bottom <= innerHeight }).filter(e => {
      const q = e.getBoundingClientRect(); return document.elementFromPoint(q.right - 2, q.top + q.height / 2) === edge;
    }).map(e => e.id || e.className);
    return { larg: b.width, pega: document.elementFromPoint(innerWidth - 24, innerHeight / 2) === edge, cov };
  });
  expect(r).toEqual({ larg: 28, pega: true, cov: [] });
});

// ---------- 1.7.10.4 ----------
const mxPos = (page: any) => page.evaluate(() => { const e = document.getElementById('mixer')!, c = getComputedStyle(e); return { x: Math.round(c.transform === 'none' ? 0 : new DOMMatrixReadOnly(c.transform).m41), vis: c.visibility, open: e.classList.contains('open') } });

test('Mixer: canais iguais que cabem na tela, um medidor por canal, dB alinhado e avisos longe do M e do S (1.7.10.4)', async ({ page }, info) => {
  test.skip(TARGET === 'legacy', 'só na versão nova');
  await prepare(page, info);
  await enterHouse(page);
  await page.locator('#mixBtn').click();
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => {
    const q = (s: string) => [...document.querySelectorAll<HTMLElement>(s)], ch = document.getElementById('mxCh')!, w = q('#mxCh .mxs').map(e => e.getBoundingClientRect().width);
    const words = q('#mxCh .nm').filter(e => { const g = document.createRange(); g.selectNodeContents(e); const lines = new Set([...g.getClientRects()].map(b => Math.round(b.top))).size; return lines > (e.textContent || '').split(/[\s-]+/).length }).map(e => e.textContent);
    return { dif: Math.max(...w) - Math.min(...w), sobra: ch.scrollWidth - ch.clientWidth, medidores: q('#mxCh .mxs').map(e => e.querySelectorAll('.met').length).filter((v, i, a) => a.indexOf(v) === i),
      medMaster: q('#mxMaster .met').length, db: q('#mixer .mxl .db').map(e => Math.round(e.getBoundingClientRect().top)).filter((v, i, a) => a.indexOf(v) === i).length, partidos: words,
      tampa: q('#mxCh .mxs').filter(e => e.querySelector('.th')!.getBoundingClientRect().right > e.querySelector('.met')!.getBoundingClientRect().left).length };
  });
  expect(r.dif).toBeLessThan(.5);
  expect({ ...r, dif: 0 }).toEqual({ dif: 0, sobra: 0, medidores: [1], medMaster: 2, db: 1, partidos: [], tampa: 0 });
  await page.locator('#mixer .mxs[data-lane="kick"] .plus').click();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => { const t = document.getElementById('xToast')!.getBoundingClientRect(); return [...document.querySelectorAll('#mixer .ms button')].filter(b => { const q = b.getBoundingClientRect(); return q.left < t.right && q.right > t.left && q.top < t.bottom && q.bottom > t.top }).length })).toBe(0);
  // Modo economia: os medidores dos canais (parados nesse modo) somem; o do Master continua
  await page.evaluate(() => document.body.classList.add('eco'));
  await expect(page.locator('#mxCh .met').first()).toBeHidden();
  await expect(page.locator('#mxMaster .met').first()).toBeVisible();
});

test('Mixer: abrir e fechar acompanham o dedo, e fechar tem animação (1.7.10.4)', async ({ page }, info) => {
  test.skip(!isMainView(info) || TARGET === 'legacy', 'só na versão nova');
  await prepare(page, info);
  await enterHouse(page);
  const W = page.viewportSize()!.width, y = page.viewportSize()!.height / 2;
  // abre: a tela acompanha o dedo e, solta depois de 22% da largura, termina de abrir
  await page.mouse.move(W - 12, y); await page.mouse.down();
  for (const x of [W - 40, W - 200, W - 500]) { await page.mouse.move(x, y); await page.waitForTimeout(100); expect((await mxPos(page)).x).toBe(x + 12) }
  expect((await mxPos(page)).open).toBe(false);
  await page.waitForTimeout(200); await page.mouse.up(); await page.waitForTimeout(600);
  expect(await mxPos(page)).toEqual({ x: 0, vis: 'visible', open: true });
  // fecha pelo botão: continua visível enquanto sai e só então some
  await page.locator('#mxBack').click(); await page.waitForTimeout(60);
  const mid = await mxPos(page);
  expect(mid.vis).toBe('visible'); expect(mid.open).toBe(false);
  await page.waitForTimeout(700);
  expect((await mxPos(page)).vis).toBe('hidden');
  // arrasto curto e devagar volta
  await page.mouse.move(W - 12, y); await page.mouse.down();
  for (let x = W - 20; x >= W - 110; x -= 10) { await page.mouse.move(x, y); await page.waitForTimeout(30) }
  await page.waitForTimeout(200); await page.mouse.up(); await page.waitForTimeout(600);
  expect(await mxPos(page)).toMatchObject({ vis: 'hidden', open: false });
  // fecha arrastando o topo: acompanha o dedo
  await page.locator('#mixBtn').click(); await page.waitForTimeout(600);
  await page.mouse.move(500, 30); await page.mouse.down();
  for (const x of [520, 700, 900]) { await page.mouse.move(x, 30); await page.waitForTimeout(100); expect((await mxPos(page)).x).toBe(x - 500) }
  await page.waitForTimeout(200); await page.mouse.up(); await page.waitForTimeout(700);
  expect(await mxPos(page)).toMatchObject({ vis: 'hidden', open: false });
});

test('Teclado: Shift+Tab começa a andar pelos botões e o Tab não abre o mixer até o próximo clique (1.7.10.4)', async ({ page }, info) => {
  test.skip(!isMainView(info) || TARGET === 'legacy', 'só na versão nova');
  await prepare(page, info);
  await enterHouse(page);
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
  await expect(page.locator('#mixer')).not.toHaveClass(/open/);
  await page.mouse.click(600, 5); await page.keyboard.press('Tab');
  await expect(page.locator('#mixer')).toHaveClass(/open/);
});

// ---------- 1.7.10.6 (A2: o motor tem a própria cópia do andamento, do transporte e dos ajustes) ----------
test('Motor com estado próprio: volume das prévias, andamento depois da prévia e visor ao parar (1.7.10.6)', async ({ page }, info) => {
  test.skip(!isMainView(info) || TARGET === 'legacy', 'só na versão nova');
  test.setTimeout(90_000);
  await prepare(page, info);
  await page.goto('/');
  await page.locator('#hero').waitFor({ state: 'visible' });
  await page.waitForTimeout(1500);
  // o volume escolhido em Configurações vale para a prévia seguinte, mesmo sem nenhuma tocando na hora
  const preview = async () => { await page.locator('#hero .hprev').click(); await page.waitForTimeout(400); const m = await gs<any>(page, 'measureIdle', 2); await page.locator('#hero .hprev').click(); await page.waitForTimeout(900); return m.masterRms as number };
  await preview(); // a primeira só liga o áudio
  const full = await preview();
  await page.locator('#cfgOpen').click();
  await page.locator('#cfgModal input[type=range]').first().evaluate((i: HTMLInputElement) => { i.value = '20'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })) });
  await page.locator('#cfgClose').click();
  await page.waitForTimeout(400);
  const low = await preview();
  expect(low / full).toBeGreaterThan(.1); expect(low / full).toBeLessThan(.35);
  // a prévia toca no andamento do gênero dela e não mexe no da sessão
  await enterHouse(page);
  const bpm0 = (await gs<any>(page, 'state')).bpm;
  await page.locator('#bp').click();
  expect((await gs<any>(page, 'state')).bpm).toBe(bpm0 + 1);
  await gs(page, 'playSlot', 0);
  const a = await gs<any>(page, 'sched'); await page.waitForTimeout(2000);
  const pos = (await gs<any>(page, 'state')).bar * 16 + (await gs<any>(page, 'state')).step;
  const b = await gs<any>(page, 'sched');
  expect(Math.abs(pos - (b.now - a.now) / (60 / (bpm0 + 1) / 4))).toBeLessThan(4); // o relógio do motor anda no andamento da tela
  await expect(page.locator('#lcdPos')).not.toHaveText('1.1.1');
  await page.locator('#play').click();
  await expect(page.locator('#lcdPos')).toHaveText('1.1.1');
});

// ---------- 1.7.10.7 (A3: o motor tem a própria cópia das linhas, dos loops, do solo e da cena) ----------
test('Motor com linhas próprias: solo não sobra ao trocar de tela (1.7.10.7)', async ({ page }, info) => {
  test.skip(!isMainView(info) || TARGET === 'legacy', 'só na versão nova');
  test.setTimeout(90_000);
  await prepare(page, info);
  await enterHouse(page);
  await page.locator('#session .lane[data-lane="kick"] .solo').click();
  let m = await gs<any>(page, 'measure', 0, 1);
  expect(m.raw.kick).toBeGreaterThan(.1); expect(m.raw.clap).toBe(0);
  // troca de tela e volta: a tela mostra que o solo acabou, e o som tem que acompanhar
  await page.locator('.tab[data-s="free"]').click(); await page.locator('.tab[data-s="main"]').click();
  await expect(page.locator('#session .lane.soloff')).toHaveCount(0);
  m = await gs<any>(page, 'measure', 0, 1);
  expect(m.raw.kick).toBeGreaterThan(.1); expect(m.raw.clap).toBeGreaterThan(.02); expect(m.raw.bass).toBeGreaterThan(.02);
});

test('Motor com linhas próprias: depois de cada ação, a cópia do motor é igual à da tela (1.7.10.7)', async ({ page }, info) => {
  test.skip(!isMainView(info) || TARGET === 'legacy', 'só na versão nova');
  test.setTimeout(120_000);
  await prepare(page, info);
  await page.goto('/');
  await page.locator('#hero').waitFor({ state: 'visible' });
  await page.waitForTimeout(1200);
  const same = async (what: string) => expect(await gs<string[]>(page, 'syncDiff'), what).toEqual([]);
  const clk = (sel: string, n = 0) => page.evaluate(({ sel, n }) => { const e = document.querySelectorAll<HTMLElement>(sel)[n]; if (!e) throw new Error('sem ' + sel); e.click() }, { sel, n });
  const w = (ms = 250) => page.waitForTimeout(ms);
  const last = (s: string) => page.evaluate(s => document.querySelectorAll(s).length - 1, s);
  await same('ao abrir');
  await enterHouse(page); await same('House');
  await page.locator('#session .lane[data-lane="kick"] .solo').click(); await page.locator('#session .lane[data-lane="clap"] .mute').click(); await same('solo e mudo');
  await page.locator('#bp').click(); await same('andamento');
  // loop do usuário tocando: salvar, tocar e apagar pelo editor
  await gs(page, 'setUserPat', 'kick', 0, { name: 'Meu 1', len: 16, data: [0, 3, 8], syn: undefined }); await same('loop do usuário');
  await gs(page, 'playSlot', 4); await w(); await same('tocando o loop do usuário');
  expect((await gs<any>(page, 'state')).lanes.find((l: any) => l.key === 'kick').active).toBe(4);
  await gs(page, 'openClipEditor', 'kick', 4); await w(500); await clk('#ceDel'); await w();
  expect((await gs<any>(page, 'state')).lanes.find((l: any) => l.key === 'kick').active).toBe(-1); await same('loop apagado');
  await clk('#undoBtn'); await w(500); await same('desfazer'); await clk('#redoBtn'); await w(); await same('refazer');
  // cena, parar, pausa
  await clk('#scenes .sc'); await w(2500); await same('cena'); await clk('#stopall'); await w(2500); await same('parar tudo');
  await gs(page, 'stop'); await same('parado');
  // tela Livre: adicionar, tocar, tirar e desfazer
  await clk('.tab[data-s="free"]'); await w(); await same('tela Livre (sem solo)');
  for (const t of [0, 7, 2]) { await page.evaluate(t => { const add = document.querySelector<HTMLElement>('#grid .empty-state button, #grid .addrow'); if (!document.querySelector('#picker.open') && add) add.click(); const b = document.querySelectorAll<HTMLElement>('#pkGrid .pk')[t]; if (!b) throw new Error('sem instrumento'); b.click() }, t); await w(); await same('instrumento ' + t) }
  await clk('#pkDone'); await w();
  await gs(page, 'playSlot', 1); await w(600); await same('Livre tocando'); await gs(page, 'stop');
  await clk('#session .lane .rm', await last('#session .lane .rm')); await w(600); await same('instrumento tirado');
  await clk('#undoBtn'); await w(600); await same('desfazer na Livre');
  await clk('.tab[data-s="main"]'); await w(); await same('volta à principal');
  await gs(page, 'setLane', 'bass', { vol: .3, muted: true }); await same('volume e mudo do Bass');
  await gs(page, 'goHome'); await w(1500); await same('início');
  // Criar novo: linhas, tom, salvar como gênero, abrir, apagar
  await gs(page, 'novoEnter'); await w(1200); await same('Criar novo');
  for (const [t, g] of [['kick', 'techno'], ['bass', 'house'], ['chord', 'deep']] as const) { await gs(page, 'novoAddInst', t, t, g); await w(); await same('linha ' + t) }
  await gs(page, 'playSlot', 0); await w(800); await same('Criar novo tocando');
  await clk('#nvKey'); await w(); await clk('#nvKeyDlg .nkr button', 3); await w(); await same('tom'); await clk('#nvKeyDlg .nkm button', 1); await w(); await same('modo');
  await clk('#nvAuto'); await w(); await same('tom automático desligado'); await clk('#nvAuto'); await w(); await clk('#nvKeyOk'); await same('tom automático ligado');
  await clk('#nvSave'); await w(400); await page.locator('#ugName').fill('Teste'); await clk('#ugOk'); await w(900); await same('salvo como gênero');
  await gs(page, 'goHome'); await w(1500); await same('início de novo');
  const id = (await gs<any[]>(page, 'ugen')).slice(-1)[0].id;
  await gs(page, 'enterUgen', id); await w(1200); await same('gênero do usuário');
  await gs(page, 'setUserPat', id + '_1', 0, { name: 'Meu 1', len: 16, data: [0, 4], syn: undefined }); await same('loop no gênero do usuário');
  await gs(page, 'playSlot', 0); await w(700); await same('gênero do usuário tocando'); await gs(page, 'stop');
  await gs(page, 'goHome'); await w(1500); await gs(page, 'novoEnter'); await w(1200); await same('Criar novo vazio');
  await gs(page, 'goHome'); await w(1500); await gs(page, 'enterGenre', 'cumbia'); await w(1200); await same('Cumbia');
});

// ---------- 1.7.11.1 ----------
test('"+" da tela inicial abre sempre um Criar novo vazio; com sons no rascunho, pergunta antes (1.7.11.1)', async ({ page }, info) => {
  test.skip(!isMainView(info) || TARGET === 'legacy', 'só na versão nova: na 1.7.8.1 o "+" reabria o rascunho');
  test.setTimeout(90_000);
  await prepare(page, info);
  await page.goto('/');
  await page.locator('#hero').waitFor({ state: 'visible' }); await page.waitForTimeout(1200);
  const lanes = () => page.evaluate(() => (window as any).__gs.state().lanes.length as number);
  const inNovo = () => page.waitForFunction(() => document.body.classList.contains('novo'));
  const home = async () => { await gs(page, 'goHome'); await page.locator('#hero').waitFor({ state: 'visible' }); await page.waitForTimeout(900); };
  // rascunho vazio: entra direto, sem pergunta
  await page.locator('#hxNew').click(); await inNovo(); await page.waitForTimeout(600);
  expect(await page.locator('#bkModal.open').count()).toBe(0);
  expect(await lanes()).toBe(0);
  // com dois sons: o "+" pergunta; Cancelar fica na tela inicial
  await gs(page, 'novoAddInst', 'kick', 'Kick', 'house'); await gs(page, 'novoAddInst', 'bass', 'Bass', 'techno'); await page.waitForTimeout(400);
  expect(await lanes()).toBe(2);
  await home();
  await page.locator('#hxNew').click(); await page.locator('#bkModal.open').waitFor();
  await expect(page.locator('#bkBody')).toContainText('ainda não foi salva');
  await page.locator('#bkFoot button', { hasText: 'Cancelar' }).click(); await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.body.classList.contains('in-session'))).toBe(false);
  // Salvar na tela inicial: abre o rascunho com a janela de salvar
  await page.locator('#hxNew').click(); await page.locator('#bkModal.open').waitFor();
  await page.locator('#bkFoot button', { hasText: /^Salvar$/ }).click(); await inNovo();
  await page.locator('#ugDlg.open').waitFor(); expect(await lanes()).toBe(2);
  await page.locator('#ugDlg').evaluate((d: HTMLElement) => d.classList.remove('open'));
  // Descartar (pelo "+" da fileira): página vazia, e o rascunho fica vazio de verdade
  await home();
  await page.locator('.htile.add').click(); await page.locator('#bkModal.open').waitFor();
  await page.locator('#bkFoot button', { hasText: 'Descartar' }).click(); await inNovo(); await page.waitForTimeout(600);
  expect(await lanes()).toBe(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('gstudio_novo') || '{}').lanes.length)).toBe(0);
  await home();
  await page.locator('#hxNew').click(); await inNovo(); await page.waitForTimeout(400);
  expect(await page.locator('#bkModal.open').count()).toBe(0);
});

test('Tela inicial: projetos salvos aparecem em "Seus projetos", acima dos Clássicos, e abrem pelo card (1.7.11.1)', async ({ page }, info) => {
  test.skip(!isMainView(info) || TARGET === 'legacy', 'só na versão nova');
  test.setTimeout(90_000);
  await prepare(page, info);
  await page.goto('/');
  await page.locator('#hero').waitFor({ state: 'visible' }); await page.waitForTimeout(1200);
  const titles = () => page.evaluate(() => [...document.querySelectorAll('#cards .hrow h2')].map(h => h.textContent));
  expect(await titles(), 'sem projetos, a fileira não aparece').not.toContain('Seus projetos');
  const save = async (genre: string, name: string, bpm: number, asNew = false) => {
    await gs(page, 'enterGenre', genre); await page.waitForTimeout(900); await gs(page, 'setBpm', bpm);
    await page.locator('#saveBtn').click(); await page.locator('#xMenu.open button', { hasText: 'Salvar na tela inicial' }).click();
    await page.locator('#psName').fill(name); await page.locator(asNew ? '#psNew' : '#psSave').click(); await page.waitForTimeout(300);
  };
  await save('deep', 'Primeiro', 118); await save('techno', 'Segundo', 131, true);
  await gs(page, 'goHome'); await page.locator('#hero').waitFor({ state: 'visible' }); await page.waitForTimeout(900);
  const t = await titles();
  expect(t.indexOf('Seus projetos'), 'fileira acima dos Clássicos').toBeGreaterThanOrEqual(0);
  expect(t.indexOf('Seus projetos')).toBeLessThan(t.indexOf('Clássicos'));
  const cards = page.locator('.hrow:has(h2:text-is("Seus projetos")) .htile');
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText('Segundo'); await expect(cards.nth(0)).toContainText('131 BPM'); await expect(cards.nth(1)).toContainText('Primeiro');
  // abrir pelo card
  await cards.nth(1).click(); await page.waitForFunction(() => document.body.classList.contains('in-session')); await page.waitForTimeout(800);
  const st = await page.evaluate(() => (window as any).__gs.state());
  expect([st.style, st.bpm]).toEqual(['deep', 118]);
  // apagar pela lista com a tela inicial à vista: a fileira acompanha
  await gs(page, 'goHome'); await page.locator('#hero').waitFor({ state: 'visible' }); await page.waitForTimeout(900);
  await page.locator('#projOpen').click(); await page.locator('#projList.open').waitFor();
  const del = page.locator('#plItems .prow', { hasText: 'Segundo' }).locator('[data-a=del]'); await del.click(); await del.click();
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  await expect(page.locator('.hrow:has(h2:text-is("Seus projetos")) .htile')).toHaveCount(1);
});

test('Lembrar de salvar: voltar para a tela inicial com mudanças pergunta (iPad e site); fechar o app de Mac também (1.7.11.1)', async ({ page }, info) => {
  test.skip(!isMainView(info) || TARGET === 'legacy', 'só na versão nova');
  test.setTimeout(120_000);
  await prepare(page, info);
  await page.goto('/');
  await page.locator('#hero').waitFor({ state: 'visible' }); await page.waitForTimeout(1200);
  const mac = await page.evaluate(() => (window as any).__gs.edition === 'desktop');
  const sheet = page.locator('#bkModal.open'), btn = (t: string | RegExp) => page.locator('#bkFoot button', { hasText: t });
  const atHome = () => page.waitForFunction(() => !document.body.classList.contains('in-session'));
  const enter = async (g: string) => { await gs(page, 'enterGenre', g); await page.waitForTimeout(3000); };
  // sem mudanças (mesmo depois de 3 s na sessão): volta direto
  await enter('house');
  expect(await gs(page, 'dirty')).toBe(false);
  await page.locator('#homeBtn').click(); await atHome(); expect(await sheet.count()).toBe(0);
  // com mudança
  await enter('deep'); await gs(page, 'setBpm', 127);
  expect(await gs(page, 'dirty')).toBe(true);
  // fechar o app de Mac (sem o lado nativo): pede para esperar e pergunta; Cancelar desiste
  await gs(page, 'quitAsk'); await sheet.waitFor();
  await expect(page.locator('#bkBody')).toContainText('antes de fechar o G-STUDIO');
  await btn('Cancelar').click();
  expect(await page.evaluate(() => (window as any).__gsQuit)).toEqual(['gsQuitWait', 'gsQuitCancel']);
  if (mac) { // no app de Mac a casa não pergunta (a pergunta é ao fechar)
    await page.locator('#homeBtn').click(); await atHome(); expect(await sheet.count()).toBe(0); return;
  }
  // casa: Cancelar fica na sessão
  await page.locator('#homeBtn').click(); await sheet.waitFor();
  await expect(page.locator('#bkBody')).toContainText('antes de voltar para a tela inicial');
  await btn('Cancelar').click(); await page.waitForTimeout(400);
  expect(await page.evaluate(() => document.body.classList.contains('in-session'))).toBe(true);
  // Sair sem salvar
  await page.locator('#homeBtn').click(); await sheet.waitFor(); await btn('Sair sem salvar').click(); await atHome();
  expect(await gs(page, 'projects')).toHaveLength(0);
  // Salvar: abre a janela de salvar; salvando, volta sozinho para a tela inicial e o projeto aparece na fileira
  await enter('techno'); await gs(page, 'setBpm', 133);
  await page.locator('#homeBtn').click(); await sheet.waitFor(); await btn(/^Salvar$/).click();
  await page.locator('#projSave.open').waitFor(); await page.locator('#psName').fill('Antes de sair'); await page.locator('#psSave').click();
  await atHome(); await page.waitForTimeout(800);
  expect((await gs(page, 'projects')).map((p: any) => p.name)).toEqual(['Antes de sair']);
  await expect(page.locator('.hrow .htile', { hasText: 'Antes de sair' })).toHaveCount(1);
  // salvo: o app de Mac fecha sem perguntar; abrir pelo card e voltar também não pergunta
  await gs(page, 'quitAsk'); expect(await page.evaluate(() => (window as any).__gsQuit)).toEqual(['gsQuit']);
  await page.locator('.hrow .htile', { hasText: 'Antes de sair' }).click(); await page.waitForFunction(() => document.body.classList.contains('in-session')); await page.waitForTimeout(3000);
  await page.locator('#homeBtn').click(); await atHome(); expect(await sheet.count()).toBe(0);
  // cancelar a janela de salvar não deixa a volta pendente: salvar depois pelo disquete não sai da sessão
  await enter('acid'); await gs(page, 'setBpm', 125);
  await page.locator('#homeBtn').click(); await sheet.waitFor(); await btn(/^Salvar$/).click();
  await page.locator('#projSave.open').waitFor(); await page.locator('#psCancel').click();
  await page.locator('#saveBtn').click(); await page.locator('#xMenu.open button', { hasText: 'Salvar na tela inicial' }).click();
  await page.locator('#psNew').click(); await page.waitForTimeout(800);
  expect(await page.evaluate(() => document.body.classList.contains('in-session'))).toBe(true);
});
