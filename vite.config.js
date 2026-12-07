// Build do G-STUDIO (Vite).
//   npm run dev         servidor de desenvolvimento (também na rede Wi-Fi, para abrir no iPad)
//   npm run build       build final em dist/ (o que vai para o site)
//   npm run build:test  build de teste em dist-test/ (igual ao final, mais o gancho de teste window.__gs)
//   npm run build:desktop / build:ipad  as edições nativas (Mac/PC e iPad) em dist-desktop/ e dist-ipad/
import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { telasPorApp } from './tools/telas-por-app.mjs';

// a versão fica num lugar só: package.json, campo appVersion (formato x.y.z.w)
const PKG = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const VERSION = PKG.appVersion;
// inglês pronto (package.json "i18nReady"): ligado desde a 1.7.9. Com false, o build final fica só em português
// (serve para um idioma novo em andamento); em desenvolvimento e nos testes o inglês sempre aparece
const I18N_READY = PKG.i18nReady === true;
if (!/^\d+\.\d+\.\d+(\.\d+)?$/.test(VERSION)) throw new Error('appVersion inválida no package.json: ' + VERSION);
// edição (1.7.9.9): GS_EDITION=web (o site, padrão), ipad ou desktop (Mac/PC). Mesmo código; a ficha fica em
// src/platform/edition.js. As edições nativas saem em outra pasta: dist-desktop, dist-ipad (e dist-test-desktop no teste)
const EDITION = process.env.GS_EDITION || 'web';
if (!['web', 'ipad', 'desktop'].includes(EDITION)) throw new Error('GS_EDITION inválida: ' + EDITION + ' (use web, ipad ou desktop)');

const DEBUG_ID = 'virtual:gstudio-debug', DEBUG_RID = '\0gstudio-debug';

// arquivos de public/ que o service worker guarda para o modo offline (os mesmos de antes da modularização)
const SW_PUBLIC = /^(manifest\.webmanifest|logo-\d+\.png|logo\.svg|favicon-64\.png|smp\/[^/]+\.wav)$/;
const walk = (d, base = d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name), base) : [path.relative(base, path.join(d, e.name)).split(path.sep).join('/')]);

function gstudio(mode) {
  const withHook = mode === 'development' || mode === 'test'; // o gancho de teste nunca entra no build final
  return {
    name: 'gstudio',
    // gancho de teste window.__gs (src/debug.js): entra em desenvolvimento e teste; no build final vira um módulo vazio
    resolveId(id) { if (id === DEBUG_ID) return withHook ? path.resolve('src/debug.js') : DEBUG_RID },
    // o script de compatibilidade (ES5, inline) não passa pelo Vite: ele lê no <html> se o inglês já está liberado
    transformIndexHtml(html) {
      const h = I18N_READY || mode !== 'production' ? html.replace('<html lang="pt-BR" data-i18n-ready="0">', '<html lang="pt-BR" data-i18n-ready="1">') : html;
      return h.replace(/<html ([^>]*)>/, '<html $1 data-edition="' + EDITION + '">'); // a edição, para o CSS e os testes
    },
    load(id) { if (id === DEBUG_RID) return 'export {};' },
    configureServer(server) {
      // em desenvolvimento não há cache offline: este service worker só se desinstala
      server.middlewares.use('/sw.js', (req, res) => {
        res.setHeader('Content-Type', 'text/javascript');
        res.end("self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(self.registration.unregister()));");
      });
    },
    // service worker do build: o modelo src/sw.template.js com a versão e a lista de arquivos
    generateBundle(_, bundle) {
      const files = ['./', './index.html',
        ...walk('public').filter(f => SW_PUBLIC.test(f)).sort().map(f => './' + f),
        ...Object.keys(bundle).filter(f => f.startsWith('assets/')).sort().map(f => './' + f)];
      const sw = fs.readFileSync('src/sw.template.js', 'utf8')
        .replace('__CACHE__', JSON.stringify('gstudio-v' + VERSION))
        .replace('__CORE__', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: sw });
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './', // caminhos relativos: o site fica em /G-STUDIO-v1/, não na raiz do domínio
  define: { __APP_VERSION__: JSON.stringify(VERSION), __I18N_READY__: JSON.stringify(I18N_READY || mode !== 'production'), __GS_EDITION__: JSON.stringify(EDITION) },
  plugins: [telasPorApp(EDITION), gstudio(mode)], // telas por app: src/apps/<app>/ (tools/telas-por-app.mjs)
  build: {
    outDir: (mode === 'test' ? 'dist-test' : 'dist') + (EDITION === 'web' ? '' : '-' + EDITION),
    emptyOutDir: true,
    target: 'es2020', // nunca exige navegador mais novo que o da 1.7.8.1 (a tela de compatibilidade testa ?. e ??)
    cssMinify: false, // o CSS sai como está: a ordem e as regras não mudam
    modulePreload: { polyfill: false },
  },
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4175 },
}));
