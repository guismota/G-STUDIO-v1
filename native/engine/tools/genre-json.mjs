// Gera os dados de um gênero (src/genres/<nome>.js, que continua sendo a fonte) em JSON, para o motor em C++.
// Uso: node native/engine/tools/genre-json.mjs house > arquivo.json
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export async function genreJson(name) {
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gsgen-'));
  try {
    // os arquivos de gênero só usam as ajudas de escrita (notation.js): nada de tela nem de áudio
    fs.writeFileSync(path.join(tmp, 'g.mjs'), read(`src/genres/${name}.js`).replace(/'\.\.\/app\/all\.js'/, "'" + pathToFileURL(path.join(ROOT, 'src/genres/notation.js')) + "'"));
    const m = await import(pathToFileURL(path.join(tmp, 'g.mjs'))), t = await import(pathToFileURL(path.join(ROOT, 'src/shared/lane-types.js')));
    const { style } = Object.values(m)[0];
    return { genre: name, style, lanes: t.LANE_T };
  } finally { fs.rmSync(tmp, { recursive: true }) }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.stdout.write(JSON.stringify(await genreJson(process.argv[2] || 'house'), null, 1) + '\n');
