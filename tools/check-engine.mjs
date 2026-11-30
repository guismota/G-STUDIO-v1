// Fronteira entre o motor e as telas (arrumação do motor, parte A do plano do motor em C++, 1.7.10.5).
// O motor em C++ não vai enxergar a memória das telas: tudo o que muda o som tem que chegar por comando. Esta
// ferramenta lê o código (não roda o app) e lista o que ainda liga os dois lados:
//   imports: nomes que o motor usa e que moram fora dele (fora src/shared/ e src/genres/, que são tabelas sem estado)
//   late:    variáveis de fora que o motor grava pela ponte LATE (src/app/late.js)
//   writes:  lugares fora do motor que gravam direto no que o motor lê (linhas, ajustes CFG, knobs K, e as variáveis
//            de andamento, tela e transporte); cada um precisa ter um comando ao lado, ou o som não muda quando o motor
//            tiver a sua própria cópia
// A lista aceita fica em tests/fixtures/motor-fronteira.json e só pode diminuir.
// Uso: node tools/check-engine.mjs            confere contra a lista (sai com erro se algo novo apareceu)
//      node tools/check-engine.mjs --list     mostra tudo
//      node tools/check-engine.mjs --update   grava a lista de novo (só quando ela diminuiu; recusa se cresceu)
import fs from 'node:fs';
import path from 'node:path';
import { parse } from '@babel/parser';
import traverseMod from '@babel/traverse';
const traverse = traverseMod.default || traverseMod;

const LIST = 'tests/fixtures/motor-fronteira.json', ALL = 'src/app/all.js';
const files = [...fs.readFileSync(ALL, 'utf8').matchAll(/^export \* from '([^']+)';$/gm)].map(m => path.join(path.dirname(ALL), m[1]));
const isEngine = f => f.startsWith('src/engine/'), neutral = f => f.startsWith('src/shared/') || f.startsWith('src/genres/');
const code = Object.fromEntries(files.map(f => [f, fs.readFileSync(f, 'utf8')]));
const ast = Object.fromEntries(files.map(f => [f, parse(code[f], { sourceType: 'module', plugins: f.endsWith('.ts') ? ['typescript'] : [] })]));

// quem oferece cada nome (o que sai pelo índice src/app/all.js: só os exportados)
const owner = {};
for (const f of files) traverse(ast[f], { ExportNamedDeclaration(p) {
  for (const s of p.node.specifiers) if (s.exported) owner[s.exported.name] = f;
  const d = p.node.declaration; if (d) for (const x of d.declarations || [d]) if (x.id && x.id.name) owner[x.id.name] = f;
} });

// 1) o que o motor usa de fora
const imports = new Set(), late = new Set();
for (const f of files.filter(isEngine)) {
  traverse(ast[f], {
    ImportDeclaration(p) {
      if (p.node.importKind === 'type') return;
      for (const s of p.node.specifiers) {
        const n = s.imported ? s.imported.name : s.local.name;
        if (n === 'LATE' || n === 'late' || !owner[n] || isEngine(owner[n]) || neutral(owner[n])) continue;
        imports.add(n + ' <- ' + owner[n]);
      }
    },
    // 2) o que o motor grava pela ponte
    MemberExpression(p) {
      const o = p.node.object; if (o.type !== 'Identifier' || o.name !== 'LATE' || p.node.property.type !== 'Identifier') return;
      const q = p.parent, w = (q.type === 'AssignmentExpression' && q.left === p.node) || (q.type === 'UpdateExpression' && q.argument === p.node);
      if (w && owner[p.node.property.name] && !isEngine(owner[p.node.property.name])) late.add(p.node.property.name);
    },
  });
}

// 3) gravações diretas, fora do motor, no que o motor lê
const LANE = new Set(['vol', 'muted', 'solo', 'active', 'queued', 'preview', 'upats', 'bpats', 'nvk', 'smp', 'src', 'bars', 'lbpm', '_tp']);
const OBJ = new Set(['CFG', 'K', 'NV', 'userPats', 'MET', 'NOVO_STY']);
const VARS = new Set(['bpm', 'playing', 'style', 'screen', 'cols', 'sceneOn', 'step', 'bar', 'barOff', 'nextTime', 'tT0', 'timer']);
const LISTS = new Set(['MAIN', 'FREE', 'NOVO']), MUT = new Set(['push', 'splice', 'unshift', 'pop', 'shift', 'sort', 'reverse', 'fill']);
const writes = {};
const root = n => { while (n && n.type === 'MemberExpression') n = n.object; return n && n.type === 'Identifier' ? n.name : null };
const propName = n => n.type !== 'MemberExpression' ? null : n.computed ? '[]' : n.property.name;
const fnOf = p => { const f = p.findParent(x => x.isFunctionDeclaration()); if (f) return f.node.id.name;
  const v = p.findParent(x => x.isVariableDeclarator() && x.node.id.type === 'Identifier'); return v ? v.node.id.name : '(solto)' };
for (const f of files.filter(f => !isEngine(f) && !neutral(f))) {
  const add = (p, what) => { const k = path.relative('src', f) + ' ' + fnOf(p) + ' ' + what; writes[k] = (writes[k] || 0) + 1 };
  const hit = (p, n) => {
    if (n.type === 'Identifier') { if (VARS.has(n.name) && owner[n.name] === f) add(p, n.name); return }
    if (n.type !== 'MemberExpression') return;
    const r = root(n), q = propName(n);
    if (r === 'LATE') { if (VARS.has(q)) add(p, 'LATE.' + q); return }
    if (OBJ.has(r)) { add(p, r + '.' + (n.object.type === 'Identifier' ? q : propName(n.object) || q)); return }
    if (LISTS.has(r) && q === 'length') { add(p, r + '.length'); return }
    if (LANE.has(q) && /^(c|l|lane|ln|x|o|ci|r|L|s)$/.test(r || '')) add(p, r + '.' + q);
  };
  traverse(ast[f], {
    AssignmentExpression(p) { hit(p, p.node.left) },
    UpdateExpression(p) { hit(p, p.node.argument) },
    UnaryExpression(p) { if (p.node.operator === 'delete') hit(p, p.node.argument) },
    CallExpression(p) {
      const c = p.node.callee;
      if (c.type !== 'MemberExpression' || c.property.type !== 'Identifier') return;
      const r = root(c), q = c.property.name;
      if (r === 'Object' && q === 'assign') { const a = p.node.arguments[0]; const n = a && a.type === 'Identifier' ? a.name : a && a.type === 'MemberExpression' ? root(a) : null; if (OBJ.has(n)) add(p, 'Object.assign ' + n); return }
      if (LISTS.has(r) && c.object.type === 'Identifier' && MUT.has(q)) add(p, r + '.' + q);
      if (r === 'userPats' && MUT.has(q)) add(p, 'userPats.' + q);
    },
  });
}

const now = { imports: [...imports].sort(), late: [...late].sort(), writes: Object.keys(writes).sort() };
const total = `${now.imports.length} nomes usados, ${now.late.length} variáveis gravadas, ${now.writes.length} lugares de gravação direta`;
if (process.argv.includes('--list')) { for (const k in now) console.log(`\n${k} (${now[k].length})\n  ` + now[k].join('\n  ')); console.log('\n' + total); process.exit(0) }
const old = fs.existsSync(LIST) ? JSON.parse(fs.readFileSync(LIST, 'utf8')) : null;
const extra = old ? Object.keys(now).flatMap(k => now[k].filter(x => !old[k].includes(x)).map(x => k + ': ' + x)) : [];
const gone = old ? Object.keys(now).flatMap(k => old[k].filter(x => !now[k].includes(x)).map(x => k + ': ' + x)) : [];
if (extra.length) { console.log('NOVO entre o motor e as telas (use um comando do protocolo):\n  ' + extra.join('\n  ')); process.exit(1) }
if (process.argv.includes('--update') || !old) { fs.writeFileSync(LIST, JSON.stringify(now, null, 1) + '\n'); console.log('lista gravada: ' + total); process.exit(0) }
if (gone.length) { console.log('A lista diminuiu; grave com --update:\n  ' + gone.join('\n  ')); process.exit(1) }
console.log('ok: ' + total);
