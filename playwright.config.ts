import { defineConfig } from '@playwright/test';

// Qual versão os testes abrem:
//   legacy -> a cópia intocada da 1.7.8.1 (referência)
//   build  -> o build de teste da versão nova (dist-test/, gerado por npm run build:test): o site
//   app-ipad / app-mac -> o build de teste da edição de um app (dist-test-ipad/, dist-test-desktop/), só nos tamanhos
//             daquele app (caminho B: telas por app). Rodar com node tools/testar-apps.mjs, que monta e escolhe os testes.
const TARGET = process.env.GS_TARGET || 'legacy';
const PORTS: Record<string, number> = { legacy: 4173, build: 4174, 'app-ipad': 4176, 'app-mac': 4177 };
const PORT = PORTS[TARGET];
if (!PORT) throw new Error('GS_TARGET inválido: ' + TARGET + ' (use legacy, build, app-ipad ou app-mac)');
const APP = TARGET.startsWith('app-') ? TARGET.slice(4) : null;

// iPad real (iPadOS 13+) se apresenta como Mac com tela de toque; o app reconhece o iPad assim.
const UA_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const UA_CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const VIEWS = [
  { name: 'ipad-1180x820', width: 1180, height: 820, ipad: true },
  { name: 'ipad-1024x768', width: 1024, height: 768, ipad: true },
  { name: 'ipad-1366x1024', width: 1366, height: 1024, ipad: true },
  { name: 'mac-1440x900', width: 1440, height: 900, ipad: false },
];
const BROWSERS = ['chromium', 'webkit'] as const;
// cada app só nos seus tamanhos: o de iPad nos 3 iPads, o de Mac em 1440x900
const VIEWS_DO_ALVO = VIEWS.filter(v => !APP || v.ipad === (APP === 'ipad'));

export default defineConfig({
  testDir: 'tests',
  // as capturas de referência dos apps ficam em pastas próprias (baseline/screens-ipad, screens-mac), começadas como
  // cópia das comuns por tools/testar-apps.mjs: quando uma tela de um app mudar com aprovação, só a dele é regravada
  snapshotPathTemplate: '{testDir}/baseline/screens' + (APP ? '-' + APP : '') + '/{projectName}/{arg}{ext}',
  timeout: 120_000,
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  expect: {
    // tolerância mínima: só serrilhado de borda (cor parecida e no máximo 0,1% dos pontos)
    toHaveScreenshot: { animations: 'disabled', caret: 'hide', scale: 'device', threshold: 0.2, maxDiffPixelRatio: 0.001 },
  },
  use: {
    baseURL: `http://localhost:${PORT}/`,
    deviceScaleFactor: 2,
    // navegador em português do Brasil, como o aparelho de quem já usa o app (a versão nova segue o idioma do aparelho)
    locale: 'pt-BR',
    serviceWorkers: 'block',
    actionTimeout: 15_000,
    launchOptions: {},
  },
  projects: BROWSERS.flatMap(b => VIEWS_DO_ALVO.map(v => ({
    name: `${b}-${v.name}`,
    use: {
      browserName: b,
      viewport: { width: v.width, height: v.height },
      hasTouch: v.ipad,
      userAgent: v.ipad || b === 'webkit' ? UA_SAFARI : UA_CHROME,
      ...(b === 'chromium' ? { launchOptions: { args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } } : {}),
    },
    metadata: { ipad: v.ipad },
  }))),
  webServer: {
    command: TARGET === 'legacy' ? `GS_HOOK=1 node tests/serve.mjs legacy ${PORT}` : `node tests/serve.mjs ${TARGET} ${PORT}`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: true,
  },
});
