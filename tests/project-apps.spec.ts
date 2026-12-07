// Projeto entre apps (caminho B, parte S3, src/state/project-extras.js): um projeto feito num app abre no outro; o que
// só um app tem vai em "extras"; no app que não tem, aparece um aviso, o resto abre e a parte fica guardada sem mudar,
// voltando ao projeto quando ele é salvo de novo. Sem nenhum recurso de verdade ainda, o teste usa um de mentira
// (__gs.recursoTeste). Roda no site e nas montagens dos apps (tools/testar-apps.mjs).
import { test, expect, type Page, type TestInfo } from '@playwright/test';
import fs from 'node:fs';
import { prepare, gs, isMainView, TARGET } from './helpers';

test.skip(TARGET === 'legacy', 'só na versão nova');

const OUTRA: Record<string, string> = { web: 'desktop', ipad: 'desktop', desktop: 'ipad' };
const NOME_APP: Record<string, string> = { web: 'site', ipad: 'ipad', desktop: 'mac' };

async function abrirHouse(page: Page, info: TestInfo) {
  await prepare(page, info);
  await page.goto('/');
  await page.locator('#projOpen').waitFor({ state: 'visible' }); await page.waitForTimeout(1200);
  await gs(page, 'enterGenre', 'house'); await page.waitForTimeout(600);
}
// monta um .gstudio com o projeto atual e as partes pedidas, e abre pela tela (Projetos > Abrir arquivo)
async function abrirArquivo(page: Page, info: TestInfo, nome: string, extras: Record<string, unknown> | null) {
  const project: any = await gs(page, 'snapshot');
  delete project.app; delete project.extras;
  if (extras) { project.app = 'outro'; project.extras = extras }
  const file = info.outputPath(nome + '.gstudio');
  fs.writeFileSync(file, JSON.stringify({ app: 'G-STUDIO', kind: 'project', v: 1, appVersion: 'x', date: new Date().toISOString(), name: nome, genre: project.style, bpm: project.bpm, project, lib: [], files: {} }));
  await gs(page, 'goHome'); await page.waitForTimeout(600); // Projetos fica na tela inicial
  await page.locator('#projOpen').click(); await page.waitForTimeout(400);
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#plOpenFile').click()]);
  await fc.setFiles(file);
  await page.locator('#pfOpen').click();
  await page.waitForFunction(() => document.body.classList.contains('in-session'));
  await page.waitForTimeout(700); // o aviso sai 400 ms depois de abrir
}

test('Projeto de outro app: aviso, partes guardadas sem mudar e de volta ao salvar (S3)', async ({ page }, info) => {
  test.skip(!isMainView(info) && !info.project.name.includes('mac'), 'no tamanho principal de cada app');
  await abrirHouse(page, info);
  const ed = await page.evaluate(() => (window as any).__gs.edition);
  await gs(page, 'recursoTeste', [OUTRA[ed]], false); // recurso que este app não tem
  const partes = { teste: { pads: [1, 2, 3], nome: 'á' }, futuro: { y: 2 } }; // "futuro": recurso que esta versão nem conhece
  await abrirArquivo(page, info, 'de-outro-app', partes);
  // aviso, com os dois nomes
  await expect(page.getByText('Partes de outro app')).toBeVisible();
  await expect(page.getByText(/Este projeto usa Teste e partes de uma versão mais nova do G-STUDIO, que este app não tem/)).toBeVisible();
  // o resto abriu e as partes ficaram guardadas, iguais
  expect((await gs<any>(page, 'state')).style).toBe('house');
  expect(await gs(page, 'extrasGuardadas')).toEqual(partes);
  const snap: any = await gs(page, 'snapshot');
  expect(snap.extras).toEqual(partes);
  expect(snap.app).toBe(NOME_APP[ed]);
  // continuam depois de reabrir o app (ficam com a sessão, em gstudio_extras)
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem('gstudio_extras') || 'null'))).toEqual(partes);
  await page.reload(); await page.locator('#projOpen').waitFor({ state: 'visible' }); await page.waitForTimeout(1200);
  expect(await gs(page, 'extrasGuardadas')).toEqual(partes);
  // salvar em Projetos leva as partes junto
  await gs(page, 'enterGenre', 'house'); await page.waitForTimeout(600);
  await page.locator('#saveBtn').click();
  await page.locator('#xMenu.open button', { hasText: 'Salvar na tela inicial' }).click();
  await page.locator('#psSave').click();
  const salvos = await page.evaluate(() => JSON.parse(localStorage.getItem('gstudio_projects') || '[]'));
  expect(salvos[0].data.extras).toEqual(partes);
  // abrir um projeto sem partes: nada guardado, sem aviso, e o projeto sai como sempre (sem app nem extras)
  await page.keyboard.press('Escape');
  await abrirArquivo(page, info, 'sem-partes', null);
  await expect(page.getByText('Partes de outro app')).toHaveCount(0);
  expect(await gs(page, 'extrasGuardadas')).toEqual({});
  expect(await page.evaluate(() => localStorage.getItem('gstudio_extras'))).toBeNull();
  const limpo: any = await gs(page, 'snapshot');
  expect('extras' in limpo || 'app' in limpo).toBe(false);
});

test('Projeto com recurso que este app tem: sem aviso, o recurso recebe e devolve a parte dele (S3)', async ({ page }, info) => {
  test.skip(!isMainView(info) && !info.project.name.includes('mac'), 'no tamanho principal de cada app');
  await abrirHouse(page, info);
  const ed = await page.evaluate(() => (window as any).__gs.edition);
  expect(await gs(page, 'recursoTeste', [ed], true)).toBe(true); // recurso deste app, ligado ao salvar/abrir
  await abrirArquivo(page, info, 'com-recurso', { teste: { b: 2 } });
  await expect(page.getByText('Partes de outro app')).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__gsRecurso)).toEqual({ b: 2 });
  expect(await gs(page, 'extrasGuardadas')).toEqual({});
  // o que o recurso tem agora vai para o projeto
  await page.evaluate(() => { (window as any).__gsRecurso = { b: 3 } });
  const snap: any = await gs(page, 'snapshot');
  expect(snap.extras).toEqual({ teste: { b: 3 } });
  expect(snap.app).toBe(NOME_APP[ed]);
  // projeto sem a parte: o recurso recebe "nada" e volta ao vazio
  await abrirArquivo(page, info, 'sem-recurso', null);
  expect(await page.evaluate(() => (window as any).__gsRecurso)).toBeUndefined();
  expect('extras' in (await gs<any>(page, 'snapshot'))).toBe(false);
});
