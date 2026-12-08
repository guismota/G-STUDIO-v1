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
// nome do idioma no botão de escolha e termos regionais que ficam como estão (regra aprovada pelo dono)
const PT_ALLOW = ['Português', 'Tamborzão', 'Pancadão', 'Mandelão', 'Cáscara'];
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
// elementos cujo texto passa da largura da caixa, dentro de uma tela (pela posição, que é igual nos dois idiomas)
const overflowing = (page: Page, root = '#cfgModal') => page.evaluate(root => [...document.querySelectorAll(root + ' *')].map((el, i) => {
  const e = el as HTMLElement, cs = getComputedStyle(e);
  if (cs.display === 'inline' || cs.display === 'none' || e.clientWidth === 0) return -1;
  return e.scrollWidth > e.clientWidth + 1 ? i : -1;
}).filter(i => i >= 0), root);
// confere uma tela em inglês: nada de português e nenhum texto saindo da caixa além dos que já saem em português
async function checkEnglish(page: Page, root: string, ptOver: number[]) {
  expect(leftovers(await page.locator(root).innerText()), `português sobrando em ${root}`).toEqual([]);
  expect((await overflowing(page, root)).filter(i => !ptOver.includes(i)), `texto saindo da caixa em ${root}`).toEqual([]);
}
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const UA_INSTAGRAM = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15 Instagram 300.0';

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
      document.querySelectorAll('[data-i18n-text]').forEach(el => { const k = (el as HTMLElement).dataset.i18nText!, n = [...el.childNodes].find(c => c.nodeType === 3 && c.textContent!.trim()); if (!d[k]) out.push(`${k}: falta no dicionário`); else if (!n || n.textContent!.trim() !== d[k].pt) out.push(`${k}: "${n && n.textContent}" no HTML`) });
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

  test('frases dos gêneros: o português do dicionário é igual ao do arquivo do gênero', async ({ page }, info) => {
    test.skip(!isMainView(info) || browserOf(info) !== 'chromium', 'basta uma vez');
    await prepare(page, info);
    await page.goto('/');
    await ready(page);
    const d = await gs<Record<string, { pt: string; en: string }>>(page, 'dict');
    const g = await gs<any>(page, 'genreData');
    expect(g.genres.length).toBe(11);
    for (const x of g.genres) expect(d['genre.' + x.k + '.desc']?.pt, x.k).toBe(x.desc);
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

  test('primeira vez em inglês: Antes de começar e boas-vindas', async ({ page }, info) => {
    await openFrozen(page, info, { onboarded: false, terms: false });
    await expect(page.locator('#terms')).toHaveClass(/show/);
    const ptTerms = await overflowing(page, '#terms');
    await page.locator('#tgOk').check();
    await page.locator('#tgGo').click();
    await page.clock.runFor(800);
    await expect(page.locator('#onb')).toHaveClass(/show/);
    const ptOnb = await overflowing(page, '#onb');
    await page.evaluate(() => { localStorage.removeItem('gstudio_terms'); localStorage.removeItem('gstudio_onboarded'); localStorage.setItem('gstudio_lang', 'en') });
    await page.reload();
    await page.clock.runFor(4000);
    await expect(page.locator('#terms')).toHaveClass(/show/);
    await expect(page.locator('#tgH')).toHaveText('Before you start');
    await shot(page, 'en-termos.png');
    await checkEnglish(page, '#terms', ptTerms);
    await page.locator('#tgOk').check();
    await page.locator('#tgGo').click();
    await page.clock.runFor(800);
    await expect(page.locator('#onb')).toHaveClass(/show/);
    await shot(page, 'en-boas-vindas.png');
    await checkEnglish(page, '#onb', ptOnb);
  });

  test('Termos de Uso e Política de Privacidade em inglês', async ({ page }, info) => {
    await openFrozen(page, info, { onboarded: false, terms: false });
    const openDoc = async (k: string) => { await page.locator(`#terms [data-doc="${k}"]`).click(); await page.clock.runFor(600) };
    const closeDoc = async () => { await page.locator('#dvX').click(); await page.clock.runFor(400) };
    await openDoc('terms');
    const ptTerms = await overflowing(page, '#docv');
    await closeDoc();
    await openDoc('privacy');
    const ptPriv = await overflowing(page, '#docv');
    await page.evaluate(() => localStorage.setItem('gstudio_lang', 'en'));
    await page.reload();
    await page.clock.runFor(4000);
    await expect(page.locator('#terms')).toHaveClass(/show/);
    await openDoc('terms');
    await expect(page.locator('#dvT')).toHaveText('Terms of Use');
    await expect(page.locator('#dvB .dvm').first()).toHaveText('Version 1.0 · Nov 25, 2026 · test version');
    await expect(page.locator('#dvB')).toContainText('the Portuguese version prevails');
    await expect(page.locator('#dvB')).toContainText('laws of the Federative Republic of Brazil');
    await expect(page.locator('#dvB h4')).toHaveCount(13);
    await shot(page, 'en-termos-texto.png');
    await checkEnglish(page, '#docv', ptTerms);
    await closeDoc();
    await openDoc('privacy');
    await expect(page.locator('#dvT')).toHaveText('Privacy Policy');
    await expect(page.locator('#dvB')).toContainText('the Portuguese version prevails');
    await expect(page.locator('#dvB h4')).toHaveCount(10);
    await shot(page, 'en-privacidade-texto.png');
    await checkEnglish(page, '#docv', ptPriv);
  });

  test('tela inicial em inglês: sem português, nada saindo da caixa e capturas', async ({ page }, info) => {
    await openFrozen(page, info);
    const ks = await gs<string[]>(page, 'genres');
    // o destaque mostra o último gênero tocado: passa por todos, para conferir as 11 frases
    const heroOf = async (k: string) => { await page.evaluate(k => localStorage.setItem('gstudio_last', k), k); await gs(page, 'goHome'); await page.clock.runFor(600) };
    const ptHome = await overflowing(page, '#home');
    const ptHero: Record<string, number[]> = {};
    const GK = ks.filter(k => k !== 'novo');
    for (const k of GK) { await heroOf(k); ptHero[k] = await overflowing(page, '#hero') }
    await page.evaluate(() => { localStorage.removeItem('gstudio_last'); localStorage.setItem('gstudio_lang', 'en') });
    await page.reload();
    await page.clock.runFor(4000);
    expect(await gs(page, 'lang')).toBe('en');
    await expect(page.locator('#hero .hchip')).toContainText('Start here');
    await shot(page, 'en-inicio.png');
    await checkEnglish(page, '#home', ptHome);
    const d = await gs<Record<string, { pt: string; en: string }>>(page, 'dict');
    for (const k of GK) {
      await heroOf(k);
      await expect(page.locator('#hero .hdesc')).toHaveText(d['genre.' + k + '.desc'].en);
      await checkEnglish(page, '#hero', ptHero[k]);
    }
    await shot(page, 'en-destaque.png', page.locator('#hero'));
  });

  test('Explorar em inglês: sem português, nada saindo da caixa e capturas', async ({ page }, info) => {
    await openFrozen(page, info);
    const side = (t: string) => page.locator('#xSide .xsi', { hasText: t });
    // passa pelas partes do Explorar e devolve, de cada uma, o que sai da caixa
    const walk = async (en: boolean) => {
      const o: Record<string, number[]> = {};
      await page.locator('#expOpen').click();
      await page.clock.runFor(900);
      await expect(page.locator('#explore')).toHaveClass(/open/);
      if (en) { await expect(page.locator('#xTitle')).toHaveText('Explore'); await shot(page, 'en-explorar.png') }
      o.main = await overflowing(page, '#explore');
      if (en) {
        expect(leftovers(await page.locator('#explore').innerText()), 'português sobrando no Explorar').toEqual([]);
      }
      await side(en ? 'My sounds' : 'Meus sons').click();
      await page.clock.runFor(300);
      if (en) { await shot(page, 'en-explorar-meus-sons.png'); expect(leftovers(await page.locator('#explore').innerText())).toEqual([]) }
      o.mine = await overflowing(page, '#explore');
      await side(en ? 'Favorites' : 'Favoritos').click();
      await page.clock.runFor(300);
      o.fav = await overflowing(page, '#explore');
      if (en) expect(leftovers(await page.locator('#explore').innerText())).toEqual([]);
      await side(en ? 'All' : 'Tudo').first().click();
      await page.clock.runFor(300);
      await page.locator('#xList .xrow .xmore').first().dispatchEvent('click');
      await page.clock.runFor(300);
      o.menu = await overflowing(page, '#xMenu');
      if (en) expect(leftovers(await page.locator('#xMenu').innerText())).toEqual([]);
      await page.mouse.click(5, 5);
      await page.locator('#xSide .xnew').click();
      await page.clock.runFor(300);
      o.ask = await overflowing(page, '#xAsk');
      if (en) expect(leftovers(await page.locator('#xAsk').innerText())).toEqual([]);
      await page.locator('#xAsk .no').click();
      await page.locator('#xRecBtn').click();
      await page.clock.runFor(400);
      await expect(page.locator('#xRec')).toHaveClass(/open/);
      o.rec = await overflowing(page, '#xRec');
      if (en) { await shot(page, 'en-gravar-som.png'); expect(leftovers(await page.locator('#xRec').innerText())).toEqual([]) }
      await page.locator('#xRecX').click();
      await page.clock.runFor(300);
      return o;
    };
    const pt = await walk(false);
    await page.evaluate(() => localStorage.setItem('gstudio_lang', 'en'));
    await page.reload();
    await page.clock.runFor(4000);
    expect(await gs(page, 'lang')).toBe('en');
    const en = await walk(true);
    for (const k of Object.keys(pt)) expect(en[k].filter(i => !pt[k].includes(i)), `texto saindo da caixa (${k})`).toEqual([]);
  });

  // passa por várias partes de uma tela, em português e depois em inglês: em inglês, nada de português e nenhum texto
  // saindo da caixa além dos que já saem em português (o que sai em português, em qualquer passo, fica fora da conta)
  type Step = (en: boolean) => Promise<void>;
  async function bothLangs(page: Page, info: any, walk: (check: (root: string, shotName?: string, key?: string) => Promise<void>, en: boolean) => Promise<void>, seed = {}) {
    await openFrozen(page, info, seed);
    const ptOver: Record<string, Set<number>> = {};
    await walk(async (root, _shot, key = root) => { const s = ptOver[key] || (ptOver[key] = new Set()); (await overflowing(page, root)).forEach(i => s.add(i)) }, false);
    await page.evaluate(() => localStorage.setItem('gstudio_lang', 'en'));
    await page.reload();
    await page.clock.runFor(4000);
    expect(await gs(page, 'lang')).toBe('en');
    await walk(async (root, shotName, key = root) => {
      if (shotName) await shot(page, shotName);
      expect(leftovers(await page.locator(root).innerText()), `português sobrando em ${root}`).toEqual([]);
      const s = ptOver[key] || new Set();
      const bad = (await overflowing(page, root)).filter(i => !s.has(i));
      const what = await page.evaluate(({ root, bad }) => { const els = [...document.querySelectorAll(root + ' *')]; return bad.map(i => (els[i] as HTMLElement).className + ': ' + (els[i] as HTMLElement).innerText) }, { root, bad });
      expect(what, `texto saindo da caixa em ${key}`).toEqual([]);
    }, true);
  }

  test('Mixer em inglês: sem português, nada saindo da caixa e capturas (1.7.10.2)', async ({ page }, info) => {
    await bothLangs(page, info, async (check, en) => {
      await gs(page, 'enterGenre', 'house');
      await page.clock.runFor(1500);
      await page.keyboard.press('Tab');
      await page.clock.runFor(600);
      await expect(page.locator('#mixer')).toHaveClass(/open/);
      await check('#mixer', en ? 'en-mixer.png' : undefined);
      await page.keyboard.press('Escape');
      await page.clock.runFor(600);
    });
  });

  test('Projetos e backup em inglês: sem português, nada saindo da caixa e capturas', async ({ page }, info) => {
    await bothLangs(page, info, async (check, en) => {
      const sheet = '#bkModal', foot = (t: string) => page.locator('#bkFoot button', { hasText: t });
      // lista de projetos (vazia na primeira volta)
      await page.locator('#projOpen').click();
      await page.clock.runFor(500);
      await check('#projList');
      await page.locator('#plClose').click();
      // salvar um projeto pela sessão
      await gs(page, 'enterGenre', 'house');
      await page.clock.runFor(1500);
      // desde a 1.7.10 o disquete abre um menu: "Salvar no computador" (ou "em arquivo", no iPad) e "Salvar na tela inicial"
      await page.locator('#saveBtn').click();
      await page.clock.runFor(400);
      await check('#xMenu');
      await page.locator('#xMenu button').nth(1).click();
      await page.clock.runFor(400);
      await expect(page.locator('#projSave')).toHaveClass(/open/);
      await check('#projSave', en ? 'en-salvar-projeto.png' : undefined);
      await page.locator('#psSave').click();
      await page.clock.runFor(400);
      await gs(page, 'goHome');
      await page.clock.runFor(1500);
      await page.locator('#projOpen').click();
      await page.clock.runFor(500);
      await expect(page.locator('#plItems .prow')).not.toHaveCount(0);
      await check('#projList', en ? 'en-projetos.png' : undefined);
      // apagar pede confirmação
      await page.locator('#plItems .prow [data-a="del"]').first().click();
      await expect(page.locator('#plItems .prow [data-a="del"]').first()).toHaveText(en ? 'Sure?' : 'Certeza?');
      await check('#projList');
      await page.clock.runFor(3000);
      // exportar backup
      await page.locator('#bkExport').click();
      await expect(page.locator('#bkTitle')).toHaveText(en ? 'Backup ready' : 'Backup pronto');
      await check(sheet);
      await foot(en ? 'Close' : 'Fechar').click();
      // restaurar: arquivo certo (com a confirmação de substituir) e arquivo errado
      await page.setInputFiles('#bkFile', 'tests/fixtures/backup-1.7.8.1.json');
      await expect(page.locator('#bkRep')).toBeVisible();
      await page.locator('#bkRep').click();
      await expect(page.locator('#bkRep')).toHaveClass(/armed/);
      await check(sheet, en ? 'en-restaurar-backup.png' : undefined);
      await foot(en ? 'Cancel' : 'Cancelar').click();
      await page.setInputFiles('#bkFile', 'tests/fixtures/som-usuario.wav');
      await expect(page.locator('#bkTitle')).toHaveText(en ? 'Restore backup' : 'Restaurar backup');
      await check(sheet);
      await page.locator('#bkFoot button').last().click();
      await page.locator('#plClose').click();
    });
  });

  test('Criar novo em inglês: sem português, nada saindo da caixa e capturas', async ({ page }, info) => {
    await bothLangs(page, info, async (check, en) => {
      await gs(page, 'novoEnter');
      await page.clock.runFor(1500);
      // página em branco
      await expect(page.locator('#grid .empty-state')).toBeVisible();
      await check('#grid .empty-state', en ? 'en-criar-novo.png' : undefined);
      // tom da página
      await page.locator('#nvKey').dispatchEvent('click');
      await page.clock.runFor(300);
      await expect(page.locator('#nvKeyDlg')).toHaveClass(/open/);
      await check('#nvKeyDlg', en ? 'en-tom-da-pagina.png' : undefined);
      if (en) await expect(page.locator('#nvKeyDlg .nkr button').first()).toHaveText('C');
      await page.locator('#nvKeyOk').click();
      // adicionar um som curto pelo Explorar: ganha os padrões prontos
      await page.locator('#grid .empty-state button').click();
      await page.clock.runFor(900);
      await expect(page.locator('#explore')).toHaveClass(/pick/);
      await page.locator('#xList .xrow .xadd1').first().dispatchEvent('click');
      await page.clock.runFor(300);
      await check('#xToast');
      await page.locator('#xDone').click();
      await page.clock.runFor(900);
      await expect(page.locator('#grid')).toContainText(en ? '1 per cycle' : '1 por ciclo');
      await check('#grid .addrow');
      await check('#grid .gl');
      // salvar como gênero: menu do disquete e a janela
      await page.locator('#saveBtn').click();
      await page.clock.runFor(300);
      await check('#xMenu');
      await page.locator('#xMenu button').nth(1).click();
      await page.clock.runFor(300);
      await expect(page.locator('#ugDlg')).toHaveClass(/open/);
      await check('#ugDlg', en ? 'en-salvar-genero.png' : undefined);
      await page.locator('#ugName').fill(en ? 'Test EN' : 'Teste PT');
      await page.locator('#ugOk').click();
      await page.clock.runFor(300);
      await check('#xToast');
      // menu do gênero criado
      const ug = await gs<any[]>(page, 'ugen');
      await gs(page, 'enterUgen', ug[ug.length - 1].id);
      await page.clock.runFor(1500);
      await page.locator('#ugMenuBtn').dispatchEvent('click');
      await page.clock.runFor(300);
      await check('#xMenu');
      await page.mouse.click(5, 5);
      await gs(page, 'goHome');
      await page.clock.runFor(1500);
    });
  });

  test('Sessão em inglês: os 11 gêneros, janelas e editores sem português, nada saindo da caixa e capturas', async ({ page }, info) => {
    test.setTimeout(240_000);
    await bothLangs(page, info, async (check, en) => {
      const ks = (await gs<string[]>(page, 'genres')).filter(k => k !== 'novo');
      // todos os gêneros: nomes das linhas e dos loops
      for (const k of ks) {
        await gs(page, 'enterGenre', k);
        await page.clock.runFor(1500);
        await check('#session', en && (k === 'house' || k === 'funk' || k === 'cumbia') ? `en-sessao-${k}.png` : undefined, `#session/${k}`);
      }
      await gs(page, 'enterGenre', 'house');
      await page.clock.runFor(1500);
      await check('.top');
      await check('.tabs');
      await check('#scenes');
      if (en) { await expect(page.locator('#session .lh b').nth(7)).toHaveText('Organ'); await expect(page.locator('#session')).not.toContainText(/M1 (Riff|Stab|Organ)/) } // nome trocado pelo dono (opção D)
      // Remix FX e tamanho dos loops
      await page.locator('#rmxBtn').click();
      await page.clock.runFor(800);
      await check('#rmx', en ? 'en-remix-fx.png' : undefined);
      await page.locator('#rmxBtn').click();
      await page.clock.runFor(800);
      await page.locator('#sizeBtn').click();
      await page.clock.runFor(400);
      await check('#szPop');
      await page.locator('#sizeBtn').click();
      await page.clock.runFor(400);
      // janelas dos efeitos (o segundo toque na aba abre a janela) e a lista de Link
      for (const fx of ['dly', 'dst']) {
        await page.locator(`.fxtab[data-fx="${fx}"]`).click();
        await page.locator(`.fxtab[data-fx="${fx}"]`).click();
        await page.clock.runFor(500);
        await page.locator(`#plug-${fx} .lk`).click();
        await page.clock.runFor(300);
        await check(`#plug-${fx}`, en && fx === 'dly' ? 'en-efeito.png' : undefined);
        await page.locator(`#plug-${fx} .px`).click();
        await page.clock.runFor(300);
      }
      if (en) await expect(page.locator('#fxStN')).not.toHaveText(/Eco/);
      // One Shots
      await page.locator('#osBtn').dispatchEvent('click'); // em alguns tamanhos o botão fica escondido
      await page.clock.runFor(500);
      await check('#plug-os');
      await page.locator('#plug-os .px').click();
      await page.clock.runFor(300);
      // editor de loops e piano roll
      await gs(page, 'openClipEditor', 'kick', 0);
      await page.clock.runFor(800);
      await check('#clipEd', en ? 'en-editor.png' : undefined);
      await page.locator('#ceCancel').click();
      await page.clock.runFor(500);
      await gs(page, 'openClipEditor', 'bass', 0);
      await page.clock.runFor(1200);
      await check('#roll', en ? 'en-piano-roll.png' : undefined);
      await page.locator('#rlClose').click();
      await page.clock.runFor(500);
      // editor de cena (uma cena vazia abre o editor)
      await page.locator('#scenes .sc').nth(6).dispatchEvent('pointerdown');
      await page.locator('#scenes .sc').nth(6).dispatchEvent('pointerup'); // desde a 1.7.11.3 a cena vazia abre ao soltar
      await page.clock.runFor(400);
      await expect(page.locator('#sceneEd')).toHaveClass(/open/);
      await check('#sceneEd');
      await page.locator('#mcancel').click();
      await page.clock.runFor(300);
      // janela de gravação pronta (só os textos fixos)
      await page.evaluate(() => document.getElementById('recDone')!.classList.add('open'));
      await check('#recDone');
      await page.evaluate(() => document.getElementById('recDone')!.classList.remove('open'));
      // Tela livre: vazia, escolher instrumento, uma linha, tirar a linha
      await page.locator('.tabs .tab[data-s="free"]').click();
      await page.clock.runFor(800);
      await expect(page.locator('#grid .empty-state')).toBeVisible();
      await check('#grid .empty-state', en ? 'en-tela-livre.png' : undefined);
      await page.locator('#grid .empty-state button').click();
      await page.clock.runFor(400);
      await check('#picker');
      await page.locator('#pkGrid .pk').first().click();
      await page.clock.runFor(300);
      await check('#picker');
      await page.locator('#pkDone').click();
      await page.clock.runFor(300);
      await check('#grid .addrow');
      await page.locator('#grid .lane .rm').first().dispatchEvent('click'); // o botão só aparece no modo editar
      await page.clock.runFor(300);
      await page.locator('.tabs .tab[data-s="main"]').click();
      await page.clock.runFor(800);
      await gs(page, 'goHome');
      await page.clock.runFor(1500);
    });
  });

  test('nomes dos loops e dos instrumentos: nenhum em português no inglês (fora os termos regionais)', async ({ page }, info) => {
    test.skip(!isMainView(info) || browserOf(info) !== 'chromium', 'basta uma vez');
    await prepare(page, info, { extra: { gstudio_lang: 'en' } });
    await page.goto('/');
    await ready(page);
    const names = await page.evaluate(() => {
      const g = (window as any).__gs, data = g.genreData(), out: string[] = [];
      for (const [k, S] of Object.entries<any>(data.styles)) {
        for (const [t, n] of Object.entries<any>(S.names || {})) out.push(`${k}/${t}: ${g.nm(n, 'ln')}`);
        for (const [t, pats] of Object.entries<any>(S.p || {})) (pats || []).forEach((p: any) => { if (p && p.name) out.push(`${k}/${t}: ${g.nm(p.name)}`) });
      }
      return out;
    });
    expect(names.length).toBeGreaterThan(300);
    expect(names.filter(l => leftovers(l.split(': ')[1]).length || /\b(e)\b/.test(l.split(': ')[1]))).toEqual([]);
  });

  test('atalhos de teclado em inglês: janela e dicas dos botões', async ({ page }, info) => {
    test.skip(!isMainView(info) && info.project.name !== 'webkit-mac-1440x900', 'no tamanho principal e no Mac');
    await bothLangs(page, info, async (check, en) => {
      await page.locator('#cfgOpen').click();
      await page.clock.runFor(800);
      await page.locator('#cfgKb').click();
      await page.clock.runFor(400);
      await expect(page.locator('#bkModal')).toHaveClass(/kbm/);
      await check('#bkModal', en ? 'en-atalhos.png' : undefined);
      await page.locator('#bkFoot button').last().click();
      await page.locator('#cfgClose').click();
      await page.clock.runFor(400);
      if (en) {
        const mod = await page.evaluate(() => /Mac|iPhone|iPad/.test(navigator.platform) || /Macintosh/.test(navigator.userAgent) ? '⌘' : 'Ctrl');
        await expect(page.locator('#expOpen')).toHaveAttribute('title', 'Explore (E)');
        await expect(page.locator('#cfgOpen')).toHaveAttribute('title', new RegExp('^Settings \\(.+ ,\\)$'));
        await expect(page.locator('#hxNew')).toHaveAttribute('title', 'Create new (N)');
        expect(mod).toBeTruthy();
      }
    });
  });

  // varredura final: com o app em inglês, nenhum texto em português em toda a página, nem escondido nem nos rótulos de
  // acessibilidade (aria-label, title, placeholder), na tela inicial, no Explorar e na sessão de cada gênero
  test('varredura: nenhum português escondido na página em inglês', async ({ page }, info) => {
    test.skip(!isMainView(info), 'roda no tamanho principal');
    test.setTimeout(120_000);
    await openFrozen(page, info, { extra: { gstudio_lang: 'en' } });
    const scan = (where: string) => page.evaluate(where => {
      const out: string[] = [], skip = (n: Node | null) => { for (let e = n as HTMLElement | null; e; e = e.parentElement) if (e.tagName === 'SCRIPT' || e.tagName === 'STYLE' || e.id === 'obCompat') return true; return false };
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) { const t = (n.textContent || '').trim(); if (t && !skip(n)) out.push(where + ' · ' + (n.parentElement!.id || n.parentElement!.className || n.parentElement!.tagName) + ': ' + t) }
      document.querySelectorAll('[aria-label],[title],[placeholder]').forEach(e => ['aria-label', 'title', 'placeholder'].forEach(a => { const v = e.getAttribute(a); if (v && !skip(e)) out.push(where + ' · ' + (e.id || e.className) + ' [' + a + ']: ' + v) }));
      return out;
    }, where);
    const bad: string[] = [];
    const take = async (where: string) => (await scan(where)).forEach(l => { const t = l.slice(l.indexOf(': ') + 2); if (leftovers(t).length) bad.push(l) });
    await take('início');
    await page.locator('#expOpen').click();
    await page.clock.runFor(900);
    await take('Explorar');
    await page.locator('#xBack').click();
    await page.clock.runFor(900);
    for (const k of (await gs<string[]>(page, 'genres')).filter(k => k !== 'novo')) {
      await gs(page, 'enterGenre', k);
      await page.clock.runFor(1200);
      await take('sessão ' + k);
    }
    expect([...new Set(bad)]).toEqual([]);
  });

  // a tela de abertura (logo) cobre tudo desde o primeiro quadro; quando ela sai, os textos já estão traduzidos
  test('sem piscar português ao abrir em inglês', async ({ page }, info) => {
    test.skip(!isMainView(info), 'roda no tamanho principal');
    await prepare(page, info, { onboarded: false, terms: false, extra: { gstudio_lang: 'en' } });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const st = await page.evaluate(() => {
      const w = document.getElementById('welcome')!, r = w.getBoundingClientRect(), cs = getComputedStyle(w);
      return { cover: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width >= innerWidth && r.height >= innerHeight,
        hello: document.querySelector('#onb .obh .l1')!.textContent, h: document.getElementById('tgH')!.textContent };
    });
    expect(st).toEqual({ cover: true, hello: 'Welcome', h: 'Before you start' });
  });

  test('tour em inglês: tela inicial e sessão', async ({ page }, info) => {
    test.skip(!isMainView(info) && info.project.name !== 'webkit-mac-1440x900', 'no tamanho principal e no Mac');
    await openFrozen(page, info, { tours: false, extra: { gstudio_lang: 'en' } });
    await page.clock.runFor(2000);
    // a entrada da tela inicial é uma animação de CSS, que corre no tempo real (o relógio parado do teste não a controla):
    // conforme a carga do computador, o tour mede o destaque no meio dela e o cartão sai alguns pixels fora do lugar.
    // Espera a animação terminar e pede ao tour que recalcule a posição (o app faz isso quando a janela muda de tamanho).
    await page.evaluate(() => Promise.all(document.getAnimations().filter(a => isFinite(Number(a.effect?.getComputedTiming().endTime))).map(a => a.finished.catch(() => null))));
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await page.clock.runFor(100);
    const tour = page.locator('#tour');
    await expect(tour).toHaveClass(/on/);
    await shot(page, 'en-tour.png');
    for (let i = 0; i < 5 && await tour.evaluate(e => e.classList.contains('on')); i++) {
      await checkEnglish(page, '#tour .tcard', []);
      await page.locator('#tour .tgo').click();
      await page.clock.runFor(400);
    }
    await expect(tour).not.toHaveClass(/on/);
    await gs(page, 'enterGenre', 'house');
    await page.clock.runFor(2500);
    await expect(tour).toHaveClass(/on/);
    for (let i = 0; i < 7 && await tour.evaluate(e => e.classList.contains('on')); i++) { // mixer: 6 passos no Mac e 7 no iPad (1.7.10.3)
      await checkEnglish(page, '#tour .tcard', []);
      await page.locator('#tour .tgo').click();
      await page.clock.runFor(400);
    }
    await expect(tour).not.toHaveClass(/on/);
  });

  test.describe('aparelho incompatível em inglês', () => {
    test.use({ userAgent: UA_IPHONE, locale: 'en-US' });

    test('tela de compatibilidade bloqueada', async ({ page }, info) => {
      await openFrozen(page, info, { onboarded: false, terms: false, tours: false, iphone: true });
      await expect(page.locator('#onb')).toHaveClass(/bloq/);
      await expect(page.locator('#obCompat')).toContainText('This device is not compatible');
      await shot(page, 'en-compat-bloqueada.png');
      expect(leftovers(await page.locator('#onb').innerText())).toEqual([]);
    });

    test('navegador antigo, sem o app carregar: o aviso sai em inglês', async ({ page }, info) => {
      test.skip(!isMainView(info), 'roda no tamanho principal');
      await prepare(page, info, { onboarded: false, terms: false, tours: false, iphone: true });
      await page.route('**/assets/*.js', r => r.abort()); // só o script de compatibilidade roda
      await page.goto('/');
      await expect(page.locator('#onb')).toHaveClass(/bloq/);
      const text = await page.locator('#onb').innerText();
      expect(text).toContain('iPhone is not supported');
      expect(text.toLowerCase()).toContain('welcome');
      expect(leftovers(text)).toEqual([]);
      expect(text).toContain('Made for iPad and computers.'); // antes da 1.7.9.1 dizia "Also works on iPhone", logo abaixo do aviso de que o iPhone não é compatível
    });
  });

  test.describe('iPhone em português', () => {
    test.use({ userAgent: UA_IPHONE });
    test('navegador antigo, sem o app carregar: a nota não diz mais que funciona no iPhone', async ({ page }, info) => {
      test.skip(!isMainView(info), 'roda no tamanho principal');
      await prepare(page, info, { onboarded: false, terms: false, tours: false, iphone: true });
      await page.route('**/assets/*.js', r => r.abort()); // só o script de compatibilidade roda
      await page.goto('/');
      await expect(page.locator('#onb')).toHaveClass(/bloq/);
      const text = await page.locator('#onb').innerText();
      expect(text).toContain('O iPhone não é suportado');
      expect(text).toContain('Desenvolvido para iPad e computador.'); // antes da 1.7.9.1: "Também funciona no iPhone"
      expect(text).not.toContain('Também funciona no iPhone');
    });
  });

  test.describe('navegador dentro de outro app', () => {
    test.use({ userAgent: UA_INSTAGRAM });
    test('aviso de limitações em inglês', async ({ page }, info) => {
      test.skip(!isMainView(info), 'roda no tamanho principal');
      await openFrozen(page, info, { onboarded: false, extra: { gstudio_lang: 'en' } });
      await expect(page.locator('#onb')).toHaveClass(/lim/);
      await expect(page.locator('#obCompat')).toContainText('Works, with limitations');
      await expect(page.locator('#obCompat')).toContainText('inside another app');
      expect(leftovers(await page.locator('#onb').innerText())).toEqual([]);
    });
  });
});
