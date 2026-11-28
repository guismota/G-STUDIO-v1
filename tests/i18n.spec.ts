// Idiomas (português e inglês). Só existem na versão nova: na 1.7.8.1 estes testes são pulados.
// Conferem o dicionário, a escolha do idioma (aparelho, quem já usa, troca em Ajustes), que o idioma não entra no
// backup e, em inglês, que não sobra português na tela e que nenhum texto sai da caixa.
// As capturas em inglês são referência própria (não há inglês na 1.7.8.1): geradas a partir da versão aprovada com
// npm run test:baseline:en e guardadas em tests/baseline/screens/<tamanho>/en-*.png.
import { test, expect, type Page } from '@playwright/test';
import { prepare, openFrozen, gs, shot, isMainView, browserOf, TARGET } from './helpers';

test.skip(TARGET === 'legacy', 'a 1.7.8.1 só tem português');

// sinais de português num texto que deveria estar em inglês
const PT_CHARS = /[ãõçáéíóúâêôà]/i;
const PT_WORDS = /\b(de|da|das|dos|para|com|não|você|seus|suas|uma|pelo|pela|também|quando|isso|aparelho|tela|sons?|ou|em|nenhum)\b/i;
const PT_ALLOW = ['Português']; // nome do idioma no botão de escolha
const leftovers = (text: string) => text.split('\n').map(l => l.trim()).filter(Boolean)
  .filter(l => { const x = PT_ALLOW.reduce((s, a) => s.replace(new RegExp(a, 'gi'), ''), l); return PT_CHARS.test(x) || PT_WORDS.test(x) }); // a tela pode mostrar em maiúsculas

const ready = (page: Page) => page.waitForFunction(() => !!(window as any).__gs);
const stored = (page: Page) => page.evaluate(() => localStorage.getItem('gstudio_lang'));

// abre Ajustes com os blocos de Privacidade e Créditos abertos
async function openSettings(page: Page) {
  await page.locator('#cfgOpen').click();
  await page.clock.runFor(800);
  await page.evaluate(() => document.querySelectorAll('#cfgModal details').forEach(d => (d as HTMLDetailsElement).open = true));
  await page.clock.runFor(300);
}
// elementos de Ajustes cujo texto passa da largura da caixa (pela posição na tela, que é igual nos dois idiomas)
const overflowing = (page: Page) => page.evaluate(() => [...document.querySelectorAll('#cfgModal *')].map((el, i) => {
  const e = el as HTMLElement, cs = getComputedStyle(e);
  if (cs.display === 'inline' || cs.display === 'none' || e.clientWidth === 0) return -1;
  return e.scrollWidth > e.clientWidth + 1 ? i : -1;
}).filter(i => i >= 0));

test.describe('idiomas', () => {
  test('dicionário: todo texto tem português e inglês', async ({ page }, info) => {
    test.skip(!isMainView(info) || browserOf(info) !== 'chromium', 'basta uma vez');
    await prepare(page, info);
    await page.goto('/');
    await ready(page);
    const d = await gs<Record<string, { pt: string; en: string }>>(page, 'dict');
    const ph = (s: string) => (s.match(/\{\w+\}/g) || []).sort().join();
    const bad: string[] = [];
    for (const [k, e] of Object.entries(d)) {
      if (typeof e.pt !== 'string' || !e.pt.trim()) bad.push(`${k}: sem português`);
      if (typeof e.en !== 'string' || !e.en.trim()) { bad.push(`${k}: sem inglês`); continue }
      if (ph(e.pt) !== ph(e.en)) bad.push(`${k}: campos {…} diferentes nos dois idiomas`);
      if (PT_CHARS.test(e.en)) bad.push(`${k}: acento no texto em inglês`);
    }
    expect(bad).toEqual([]);
    expect(Object.keys(d).length).toBeGreaterThan(50);
  });

  test('português: o que está no HTML é igual ao dicionário', async ({ page }, info) => {
    test.skip(!isMainView(info), 'roda no tamanho principal');
    await prepare(page, info);
    await page.goto('/');
    await ready(page);
    const bad = await page.evaluate(() => {
      const d = (window as any).__gs.dict(), out: string[] = [];
      document.querySelectorAll('[data-i18n]').forEach(el => { const k = (el as HTMLElement).dataset.i18n!; if (!d[k]) out.push(`${k}: falta no dicionário`); else if (el.textContent !== d[k].pt) out.push(`${k}: "${el.textContent}" no HTML`) });
      document.querySelectorAll('[data-i18n-html]').forEach(el => { const k = (el as HTMLElement).dataset.i18nHtml!; if (!d[k]) out.push(`${k}: falta no dicionário`); else if (el.innerHTML !== d[k].pt) out.push(`${k}: marcação diferente no HTML`) });
      document.querySelectorAll('[data-i18n-attr]').forEach(el => (el as HTMLElement).dataset.i18nAttr!.split(',').forEach(p => { const [a, k] = p.split(':').map(x => x.trim()); if (!d[k]) out.push(`${k}: falta no dicionário`); else if (el.getAttribute(a) !== d[k].pt) out.push(`${k}: atributo ${a} diferente no HTML`) }));
      return out;
    });
    expect(bad).toEqual([]);
    expect(await gs(page, 'lang')).toBe('pt');
  });

  test.describe('aparelho em inglês', () => {
    test.use({ locale: 'en-US' });

    test('quem já usa o app continua em português', async ({ page }, info) => {
      test.skip(!isMainView(info), 'roda no tamanho principal');
      await prepare(page, info); // já viu as boas-vindas e aceitou os termos
      await page.goto('/');
      await ready(page);
      expect(await gs(page, 'lang')).toBe('pt');
      expect(await stored(page)).toBe('pt');
    });

    test('quem chega agora abre em inglês', async ({ page }, info) => {
      test.skip(!isMainView(info), 'roda no tamanho principal');
      await prepare(page, info, { onboarded: false, terms: false, tours: false });
      await page.goto('/');
      await ready(page);
      expect(await gs(page, 'lang')).toBe('en');
      expect(await stored(page)).toBe('auto');
      expect(await page.evaluate(() => document.documentElement.lang)).toBe('en');
    });
  });

  test('aparelho em português: quem chega agora abre em português', async ({ page }, info) => {
    test.skip(!isMainView(info), 'roda no tamanho principal');
    await prepare(page, info, { onboarded: false, terms: false, tours: false });
    await page.goto('/');
    await ready(page);
    expect(await gs(page, 'lang')).toBe('pt');
    expect(await stored(page)).toBe('auto');
  });

  test('o idioma não entra no backup', async ({ page }, info) => {
    test.skip(!isMainView(info), 'roda no tamanho principal');
    await prepare(page, info, { extra: { gstudio_lang: 'en', gstudio_cfg: '{"swing":false}' } });
    await page.goto('/');
    await ready(page);
    const keys = await gs<string[]>(page, 'bkKeys');
    expect(keys).toContain('gstudio_cfg');
    expect(keys).not.toContain('gstudio_lang');
  });

  test('trocar o idioma em Ajustes', async ({ page }, info) => {
    test.skip(!isMainView(info), 'roda no tamanho principal');
    await prepare(page, info);
    await page.goto('/');
    await page.locator('#cfgOpen').waitFor({ state: 'visible' });
    await page.waitForTimeout(1500);
    await page.locator('#cfgOpen').click();
    const seg = page.locator('#cfgLang .seg button');
    await expect(seg).toHaveText(['Automático', 'Português', 'English']);
    await expect(seg.nth(1)).toHaveClass(/on/);
    await seg.nth(2).click();
    await expect(page.locator('#bkModal')).toHaveClass(/open/);
    await expect(page.locator('#bkBody')).toContainText('English');
    await page.locator('#bkFoot button', { hasText: 'Reabrir agora' }).click();
    await page.waitForEvent('load');
    await page.locator('#cfgOpen').waitFor({ state: 'visible' });
    expect(await gs(page, 'lang')).toBe('en');
    expect(await stored(page)).toBe('en');
    await page.waitForTimeout(1500);
    await page.locator('#cfgOpen').click();
    await expect(page.locator('#cfgModal .sh-title span')).toHaveText('Settings');
    await expect(page.locator('#cfgLang .seg button')).toHaveText(['Automatic', 'Português', 'English']);
    await expect(page.locator('#cfgLang .seg button').nth(2)).toHaveClass(/on/);
  });

  test('Ajustes em inglês: sem português, nada saindo da caixa e capturas', async ({ page }, info) => {
    await openFrozen(page, info);
    await openSettings(page);
    const ptOver = await overflowing(page);
    await page.evaluate(() => localStorage.setItem('gstudio_lang', 'en'));
    await page.reload();
    await page.clock.runFor(4000);
    expect(await gs(page, 'lang')).toBe('en');
    await page.locator('#cfgOpen').click();
    await page.clock.runFor(800);
    await shot(page, 'en-ajustes.png');
    await page.evaluate(() => document.querySelectorAll('#cfgModal details').forEach(d => (d as HTMLDetailsElement).open = true));
    await page.clock.runFor(300);
    expect(leftovers(await page.locator('#cfgModal').innerText())).toEqual([]);
    const enOver = await overflowing(page);
    expect(enOver.filter(i => !ptOver.includes(i))).toEqual([]);
    await page.evaluate(() => { const b = document.querySelector('#cfgBody')!; b.scrollTop = b.scrollHeight });
    await page.clock.runFor(300);
    await shot(page, 'en-ajustes-fim.png');
  });
});
