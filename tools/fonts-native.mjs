// Baixa as fontes do Google Fonts usadas pelo app (as mesmas do index.html) para native/fonts/, para o app nativo
// funcionar sem internet. Gera native/fonts/fonts.css com endereços locais. Licença das fontes: SIL OFL 1.1
// (os textos ficam em native/fonts/licencas/). Uso: node tools/fonts-native.mjs
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'native', 'fonts');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const cssUrl = (html.match(/href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)"/) || [])[1].replace(/&amp;/g, '&');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
let css = await (await fetch(cssUrl, { headers: { 'User-Agent': UA } })).text();
// só os conjuntos de letras de que o app precisa (português e inglês): latin e latin-ext
const blocks = css.split(/(?=\/\* )/).filter(b => /^\/\* (latin|latin-ext) \*\//.test(b));
let n = 0, out = '/* Fontes do app nativo, baixadas do Google Fonts (SIL OFL 1.1). Gerado por tools/fonts-native.mjs */\n';
for (const b of blocks) {
  const url = (b.match(/url\((https:[^)]+)\)/) || [])[1];
  if (!url) continue;
  const fam = (b.match(/font-family: '([^']+)'/) || [])[1].replace(/\s+/g, '');
  const name = `${fam}-${++n}.woff2`;
  fs.writeFileSync(path.join(OUT, name), Buffer.from(await (await fetch(url)).arrayBuffer()));
  out += b.replace(url, name);
}
fs.writeFileSync(path.join(OUT, 'fonts.css'), out);
// licenças (SIL OFL 1.1), do repositório oficial do Google Fonts
fs.mkdirSync(path.join(OUT, 'licencas'), { recursive: true });
for (const [fam, dir] of [['Archivo', 'archivo'], ['BigShouldersDisplay', 'bigshouldersdisplay'], ['InstrumentSerif', 'instrumentserif'], ['RubikMonoOne', 'rubikmonoone'], ['Rubik', 'rubik']]) {
  const r = await fetch(`https://raw.githubusercontent.com/google/fonts/main/ofl/${dir}/OFL.txt`);
  fs.writeFileSync(path.join(OUT, 'licencas', `${fam}-OFL.txt`), r.ok ? await r.text() : `Licença SIL OFL 1.1: https://openfontlicense.org (ofl/${dir})\n`);
}
console.log(`${n} arquivos de fonte; ${blocks.length} blocos (latin e latin-ext)`);
