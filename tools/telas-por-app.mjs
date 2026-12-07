// Telas por app (caminho B, decidido pelo dono em 2026-12-07): base comum + uma pasta de telas para cada app.
//
// A base comum (motor, gêneros, sons, MIDI, traduções, dados salvos, formato do .gstudio) fica em src/ como sempre.
// Cada app tem a sua pasta em src/apps/<app>/, que começa vazia. Ao montar um app, para cada tela o build olha
// primeiro a pasta dele e, se não achar, usa a comum. Ou seja:
//   - tela que não mudou não existe na pasta do app (continua comum, uma correção vale para todos);
//   - para mudar uma tela só no Mac, copia-se o arquivo de src/ui/ para src/apps/mac/ui/ (mesmo nome) e muda-se lá.
//     O arquivo copiado continua escrevendo os imports como se estivesse no lugar original ('../app/all.js').
//
// O que um app pode ter próprio (qualquer outra coisa na pasta reprova o build):
//   ui/<arquivo>.js     substitui src/ui/<arquivo>.js
//   styles/app.css      estilo só deste app, carregado DEPOIS de todo o CSS comum (as regras dele vencem)
//   html/<parte>.html   substitui um pedaço do index.html marcado com <!--gs:parte nome--> ... <!--/gs:parte nome-->
//   LEIA-ME.md
// Diferença pequena (mostrar ou esconder uma linha) continua na ficha da edição (hasFeature, src/platform/edition.js).
import fs from 'node:fs';
import path from 'node:path';

// edição do build -> pasta de telas. O site ('web', dos testadores) segue o app de iPad (decisão do dono, 2026-12-07):
// uma tela só do iPad também vale no site; uma só do Mac, não. A ficha da edição (hasFeature) continua separada.
export const APP_DA_EDICAO = { web: 'ipad', ipad: 'ipad', desktop: 'mac' };

const SRC = path.resolve('src');
const PERMITIDO = [/^ui\/[\w.-]+\.js$/, /^styles\/app\.css$/, /^html\/[\w-]+\.html$/, /^LEIA-ME\.md$/];
const PARTE = /<!--gs:parte ([\w-]+)-->([\s\S]*?)<!--\/gs:parte \1-->/g;
const lista = d => !fs.existsSync(d) ? [] : fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? lista(path.join(d, e.name)) : [path.join(d, e.name)]);

export function telasPorApp(edition) {
  const app = APP_DA_EDICAO[edition];
  const pasta = app ? path.join(SRC, 'apps', app) : null;
  const rel = f => path.relative(pasta, f).split(path.sep).join('/');
  if (pasta) {
    const fora = lista(pasta).map(rel).filter(f => !PERMITIDO.some(r => r.test(f)) && !f.endsWith('.DS_Store'));
    if (fora.length) throw new Error('src/apps/' + app + ': só telas podem ser próprias de um app (ui/, styles/app.css, html/). Fora do lugar: ' + fora.join(', '));
    for (const f of lista(path.join(pasta, 'ui')).map(rel)) if (!fs.existsSync(path.join(SRC, f)))
      throw new Error('src/apps/' + app + '/' + f + ': não existe src/' + f + ' para substituir (tela nova: crie a comum primeiro ou peça um lugar próprio)');
  }
  return {
    name: 'gstudio-telas-por-app',
    enforce: 'pre',
    async resolveId(source, importer, opts) {
      if (!pasta || !importer || !(source.startsWith('.') || source.startsWith('/'))) return null;
      let de = importer.split('?')[0];
      // arquivo de um app: os imports dele valem como se ele estivesse no lugar do original em src/
      if (de.startsWith(pasta + path.sep)) de = path.join(SRC, path.relative(pasta, de));
      const r = await this.resolve(source, de, { ...opts, skipSelf: true });
      if (!r || r.external) return r;
      const arq = r.id.split('?')[0], f = path.relative(SRC, arq).split(path.sep).join('/');
      if (f.startsWith('ui/')) { const alt = path.join(pasta, f); if (fs.existsSync(alt)) return alt + r.id.slice(arq.length) }
      return r;
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const usadas = new Set();
        // pedaços da página: o do app, se houver; as marcas somem da página montada (sem app, ela sai como antes)
        let h = html.replace(PARTE, (m, nome, orig) => {
          usadas.add(nome);
          const f = pasta && path.join(pasta, 'html', nome + '.html');
          return f && fs.existsSync(f) ? fs.readFileSync(f, 'utf8').replace(/\n$/, '') : orig;
        });
        if (pasta) {
          const soltas = lista(path.join(pasta, 'html')).map(f => path.basename(f, '.html')).filter(n => !usadas.has(n));
          if (soltas.length) throw new Error('src/apps/' + app + '/html: falta a marca <!--gs:parte nome--> no index.html para: ' + soltas.join(', '));
          if (fs.existsSync(path.join(pasta, 'styles', 'app.css'))) {
            const link = '<link rel="stylesheet" href="/src/styles/index.css">';
            if (!h.includes(link)) throw new Error('index.html: não achei o link do CSS comum');
            h = h.replace(link, link + '\n<link rel="stylesheet" href="/src/apps/' + app + '/styles/app.css">');
          }
        }
        return h;
      },
    },
  };
}
