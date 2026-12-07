// Testes das montagens dos apps (caminho B, parte S2): monta a edição de teste de cada app e roda os testes de tela
// nela, só nos tamanhos daquele app (iPad: 1180x820, 1024x768 e 1366x1024; Mac: 1440x900), sempre mudos.
// Uso: node tools/testar-apps.mjs            só os apps que têm telas próprias em src/apps/<app>/ (é o que o npm test roda)
//      node tools/testar-apps.mjs todos      os dois apps (npm run test:apps)
//      node tools/testar-apps.mjs ipad|mac   um app
// Os testes de som (níveis, controles), de gêneros e de modo offline não rodam aqui: motor, gêneros e dados são a
// base comum e já são testados no site pelo npm test.
// As capturas de referência de cada app ficam em tests/baseline/screens-<app>/; se a pasta de um tamanho não existir,
// ela começa como cópia da comum (tests/baseline/screens/). Quando uma tela de um app mudar com aprovação do dono,
// regrave só a dela: GS_TARGET=app-<app> npx playwright test tests/screens.spec.ts --update-snapshots (depois de
// node tools/testar-apps.mjs <app> ter montado a edição), e olhe as imagens uma a uma.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const EDICAO = { ipad: 'ipad', mac: 'desktop' };
const SPECS = ['screens', 'flows', 'i18n', 'console', 'data', 'midi', 'project-apps'].map(s => `tests/${s}.spec.ts`);
const arg = process.argv[2];
const temTelas = app => fs.existsSync(`src/apps/${app}`) && fs.readdirSync(`src/apps/${app}`).some(f => f !== 'LEIA-ME.md' && f !== '.DS_Store');
const apps = arg === 'todos' ? Object.keys(EDICAO) : arg ? [arg] : Object.keys(EDICAO).filter(temTelas);
for (const a of apps) if (!EDICAO[a]) { console.error('app desconhecido: ' + a + ' (use ipad, mac ou todos)'); process.exit(1) }
if (!apps.length) { console.log('testar-apps: nenhum app tem telas próprias ainda; as montagens dos apps usam as telas comuns, já testadas no site'); process.exit(0) }

const roda = (cmd, args, env = {}) => {
  const r = spawnSync(cmd, args, { stdio: 'inherit', env: { ...process.env, ...env } });
  if (r.status !== 0) { console.error(`testar-apps: falhou (${[cmd, ...args].join(' ')})`); process.exit(r.status || 1) }
};
const copia = (de, para) => { fs.mkdirSync(para, { recursive: true }); for (const e of fs.readdirSync(de, { withFileTypes: true })) e.isDirectory() ? copia(path.join(de, e.name), path.join(para, e.name)) : fs.copyFileSync(path.join(de, e.name), path.join(para, e.name)) };

for (const app of apps) {
  console.log(`\n== app ${app}: montagem de teste (edição ${EDICAO[app]}) ==`);
  roda('npx', ['vite', 'build', '--mode', 'test'], { GS_EDITION: EDICAO[app] });
  // referências: cada tamanho do app começa com a cópia da comum
  const BASE = 'tests/baseline/screens';
  if (fs.existsSync(BASE)) for (const p of fs.readdirSync(BASE)) {
    if (!(app === 'ipad' ? p.includes('-ipad-') : p.includes('-mac-'))) continue;
    const dest = `${BASE}-${app}/${p}`;
    if (!fs.existsSync(dest)) copia(path.join(BASE, p), dest);
  }
  console.log(`== app ${app}: testes ==`);
  roda('npx', ['playwright', 'test', ...SPECS], { GS_TARGET: 'app-' + app });
}
console.log('\ntestar-apps: ok (' + apps.join(', ') + ')');
