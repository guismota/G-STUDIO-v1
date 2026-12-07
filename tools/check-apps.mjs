// Conferência das telas por app (caminho B, parte S2). Roda no npm test (npm run check:apps).
// Confere:
//   1. a base comum (tudo em src/ fora de src/apps/, e o index.html) nunca usa nada da pasta de um app;
//   2. cada pasta de app só tem telas (ui/<arquivo>.js que substitui um de src/ui/, styles/app.css, html/<parte>.html, LEIA-ME.md);
//   3. a tela de um app oferece exatamente os mesmos nomes (exports) que a comum que ela substitui, porque as outras
//      telas e o índice (src/app/all.js) contam com eles;
//   4. a tela de um app só importa do que a comum importa (normalmente '../app/all.js'), só pede ao índice nomes que
//      existem, e não usa nome que não importou nem declarou (o tools/fix-imports.mjs acerta isso nas comuns, não nas
//      dos apps);
//   5. cada html/<parte>.html tem a marca <!--gs:parte parte--> no index.html.
// Sai com erro e a lista dos problemas se algo estiver fora do lugar.
import fs from 'node:fs';
import path from 'node:path';
import { parse } from '@babel/parser';
import traverseMod from '@babel/traverse';
const traverse = traverseMod.default || traverseMod;

const problems = [];
const lista = d => !fs.existsSync(d) ? [] : fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? lista(path.join(d, e.name)) : [path.join(d, e.name)]);
const posix = f => f.split(path.sep).join('/');

// 1. base comum sem nada de src/apps
const IMPORTA_APP = /(?:from\s*|import\s*\(\s*|@import\s*(?:url\()?\s*)['"][^'"]*\/apps\//;
for (const f of lista('src').map(posix).filter(f => !f.startsWith('src/apps/') && /\.(js|ts|css)$/.test(f)))
  if (IMPORTA_APP.test(fs.readFileSync(f, 'utf8'))) problems.push(`${f}: a base comum não pode usar nada de src/apps/`);
const html = fs.readFileSync('index.html', 'utf8');
if (/src\/apps\//.test(html)) problems.push('index.html: a página comum não pode apontar para src/apps/ (o build põe o estilo do app sozinho)');

// nomes oferecidos e usados por um arquivo
const ler = f => {
  const ast = parse(fs.readFileSync(f, 'utf8'), { sourceType: 'module', plugins: f.endsWith('.ts') ? ['typescript'] : [] });
  const exp = new Set(), imp = [], fontes = new Set(), livres = new Set();
  for (const n of ast.program.body) {
    if (n.type === 'ExportNamedDeclaration') {
      for (const s of n.specifiers || []) exp.add(s.exported.name);
      const d = n.declaration;
      if (d?.id) exp.add(d.id.name);
      if (d?.declarations) for (const v of d.declarations) if (v.id.type === 'Identifier') exp.add(v.id.name);
    }
    if (n.type === 'ExportDefaultDeclaration') exp.add('default');
    if (n.type === 'ImportDeclaration') { fontes.add(n.source.value); for (const s of n.specifiers) imp.push({ nome: s.imported?.name ?? s.local.name, de: n.source.value }) }
  }
  traverse(ast, { ReferencedIdentifier(p) { if (p.parentPath.isExportSpecifier()) return; if (!p.scope.getBinding(p.node.name)) livres.add(p.node.name) } });
  return { exp, imp, fontes, livres };
};

// nomes que o índice oferece (as telas comuns, já que as dos apps oferecem os mesmos) e os nomes globais do navegador
// aceitos pelo tools/fix-imports.mjs (lidos de lá, para a lista ser uma só)
const INDICE = 'src/app/all.js';
const modulos = [...fs.readFileSync(INDICE, 'utf8').matchAll(/^export \* from '([^']+)';$/gm)].map(m => path.join(path.dirname(INDICE), m[1]));
const doIndice = new Set(modulos.flatMap(f => [...ler(f).exp]));
const gl = fs.readFileSync('tools/fix-imports.mjs', 'utf8').match(/const GLOBALS = new Set\(\[([^\]]*)\]\)/);
if (!gl) { console.error('check-apps: não achei a lista GLOBALS em tools/fix-imports.mjs'); process.exit(1) }
const GLOBAIS = new Set([...gl[1].matchAll(/'([^']+)'/g)].map(m => m[1]));

const PERMITIDO = [/^ui\/[\w.-]+\.js$/, /^styles\/app\.css$/, /^html\/[\w-]+\.html$/, /^LEIA-ME\.md$/];
const apps = fs.existsSync('src/apps') ? fs.readdirSync('src/apps', { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name) : [];
let telas = 0;
for (const app of apps) {
  const pasta = path.join('src/apps', app);
  for (const f of lista(pasta).map(f => posix(path.relative(pasta, f)))) {
    const nome = `src/apps/${app}/${f}`;
    if (f.endsWith('.DS_Store')) continue;
    // 2. só telas
    if (!PERMITIDO.some(r => r.test(f))) { problems.push(`${nome}: só telas podem ser de um app (ui/, styles/app.css, html/, LEIA-ME.md)`); continue }
    if (f.startsWith('html/')) {
      // 5. marca no index.html
      const parte = path.basename(f, '.html');
      if (!html.includes(`<!--gs:parte ${parte}-->`) || !html.includes(`<!--/gs:parte ${parte}-->`)) problems.push(`${nome}: falta a marca <!--gs:parte ${parte}--> ... <!--/gs:parte ${parte}--> no index.html`);
      continue;
    }
    if (!f.startsWith('ui/')) continue;
    const comum = path.join('src', f);
    if (!fs.existsSync(comum)) { problems.push(`${nome}: não existe ${posix(comum)} para substituir`); continue }
    telas++;
    let a, c;
    try { a = ler(path.join(pasta, f)); c = ler(comum) } catch (e) { problems.push(`${nome}: não deu para ler (${e.message})`); continue }
    // 3. mesmos nomes oferecidos
    const faltam = [...c.exp].filter(n => !a.exp.has(n)), sobram = [...a.exp].filter(n => !c.exp.has(n));
    if (faltam.length) problems.push(`${nome}: não oferece ${faltam.join(', ')} (a comum oferece; outras telas contam com isso)`);
    if (sobram.length) problems.push(`${nome}: oferece ${sobram.join(', ')}, que a comum não oferece (nome novo: declare só dentro do arquivo ou crie na comum)`);
    // 4. imports
    for (const fonte of a.fontes) if (!c.fontes.has(fonte) && fonte !== '../app/all.js') problems.push(`${nome}: importa de '${fonte}', que a comum não usa`);
    for (const i of a.imp) if (i.de === '../app/all.js' && !doIndice.has(i.nome)) problems.push(`${nome}: pede '${i.nome}' ao índice, e nenhum módulo oferece`);
    const soltos = [...a.livres].filter(n => !GLOBAIS.has(n));
    if (soltos.length) problems.push(`${nome}: usa ${soltos.join(', ')} sem importar nem declarar`);
  }
}

if (problems.length) { console.error('check-apps: ' + problems.length + ' problema(s)\n  ' + problems.join('\n  ')); process.exit(1) }
console.log(`ok: telas por app em ordem (${apps.length} app(s), ${telas} tela(s) própria(s))`);
