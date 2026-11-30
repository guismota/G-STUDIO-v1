// MIDI (só na versão nova). O aparelho de verdade só existe no app nativo; aqui as mensagens MIDI são simuladas e
// conferem a lógica, que é a mesma: MIDI Learn (escolher um controle do app e ligar a uma nota ou a um controle do
// aparelho), o uso das ligações, que elas ficam salvas e entram no backup, e as notas no piano roll.
import { test, expect } from '@playwright/test';
import { prepare, gs, isMainView, TARGET } from './helpers';

test.skip(TARGET === 'legacy', 'o MIDI só existe na versão nova');

test('MIDI Learn: ligar cena, volume e pad; usar; salvar; backup', async ({ page }, info) => {
  test.skip(!isMainView(info), 'roda no tamanho principal');
  await prepare(page, info);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__gs);
  await page.waitForTimeout(1500);
  await gs(page, 'enterGenre', 'house');
  await page.waitForTimeout(1500);
  await gs(page, 'midiLearn', true);
  await expect(page.locator('#midiLearn')).toBeVisible();
  await expect(page.locator('body')).toHaveClass(/midi-learn/);
  // cena 3 <- nota 36
  await page.locator('#scenes .sc').nth(2).dispatchEvent('pointerdown');
  await expect(page.locator('#midiLearn span')).toContainText('Cena 3');
  await gs(page, 'midiIn', { k: 'on', n: 36, v: 100, ch: 1 });
  await expect(page.locator('#midiLearn span')).not.toContainText('Cena 3');
  // volume do Kick <- controle 7
  await page.locator('#session .lane').first().locator('[data-kv]').dispatchEvent('pointerdown');
  await gs(page, 'midiIn', { k: 'cc', c: 7, v: 100, ch: 1 });
  // pad: Hi-hat, loop 2 <- nota 40
  await page.locator('#session .lane').nth(3).locator('.clip').nth(1).dispatchEvent('pointerdown');
  await gs(page, 'midiIn', { k: 'on', n: 40, v: 100, ch: 1 });
  // enquanto liga, nada toca
  expect((await gs<any>(page, 'state')).playing).toBe(false);
  await page.keyboard.press('Escape');
  await expect(page.locator('#midiLearn')).toHaveCount(0);
  expect(await gs<any[]>(page, 'midiMap')).toEqual([
    { s: 'note:1:36', tg: { t: 'scene', i: 2 } },
    { s: 'cc:1:7', tg: { t: 'vol', lane: 'kick' } },
    { s: 'note:1:40', tg: { t: 'pad', lane: 'hat', slot: 1 } },
  ]);
  // usar: o controle 7 em 0 zera o volume do Kick; a nota 36 solta a cena 3; a nota 40 solta o loop 2 do Hi-hat
  await gs(page, 'midiIn', { k: 'cc', c: 7, v: 0, ch: 1 });
  expect((await gs<any>(page, 'state')).lanes.find((l: any) => l.key === 'kick').vol).toBe(0);
  await gs(page, 'midiIn', { k: 'on', n: 36, v: 100, ch: 1 });
  await expect(page.locator('#scenes .sc').nth(2)).toHaveClass(/\b(on|held)\b/, { timeout: 4000 });
  await gs(page, 'midiIn', { k: 'on', n: 40, v: 100, ch: 1 });
  await expect.poll(async () => (await gs<any>(page, 'state')).lanes.find((l: any) => l.key === 'hat')).toMatchObject({});
  await expect.poll(async () => { const h = (await gs<any>(page, 'state')).lanes.find((l: any) => l.key === 'hat'); return h.active === 1 || h.queued === 1 }, { timeout: 4000 }).toBe(true);
  // ficam salvas e entram no backup
  expect(await gs<string[]>(page, 'bkKeys')).toContain('gstudio_midi');
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__gs);
  expect((await gs<any[]>(page, 'midiMap')).length).toBe(3);
});

test('MIDI: notas no piano roll e Start/Stop na sessão', async ({ page }, info) => {
  test.skip(!isMainView(info), 'roda no tamanho principal');
  await prepare(page, info);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__gs);
  await page.waitForTimeout(1500);
  await gs(page, 'enterGenre', 'house');
  await page.waitForTimeout(1500);
  await gs(page, 'openClipEditor', 'bass', 0);
  await page.waitForTimeout(1200);
  await gs(page, 'midiIn', { k: 'on', n: 60, v: 100, ch: 1 });
  await expect(page.locator('#rlKb [data-m="60"]')).toHaveClass(/\bdn\b/);
  await gs(page, 'midiIn', { k: 'off', n: 60, ch: 1 });
  await expect(page.locator('#rlKb [data-m="60"]')).not.toHaveClass(/\bdn\b/);
  await page.locator('#rlClose').click();
  await page.waitForTimeout(500);
  await gs(page, 'midiIn', { k: 'start', ch: 1 });
  await expect.poll(async () => (await gs<any>(page, 'state')).playing).toBe(true);
  await gs(page, 'midiIn', { k: 'stop', ch: 1 });
  await expect.poll(async () => (await gs<any>(page, 'state')).playing).toBe(false);
});
