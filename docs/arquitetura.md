# Arquitetura do G-STUDIO (a partir da 1.7.8.2)

O app é feito de duas partes que só conversam por mensagens: as **telas** (HTML, CSS e JavaScript) e o **motor de áudio**. Hoje o motor é em JavaScript (Web Audio); no app nativo ele será em C++ (JUCE 9), e as telas continuam as mesmas, dentro do WebView.

## Pastas

| Pasta | O que tem |
|---|---|
| `index.html` | Estrutura da página e o script de compatibilidade ES5 (inline, roda antes de tudo, até em navegador antigo). |
| `src/main.js` | Ponto de entrada: carrega `src/app/all.js`. |
| `src/i18n/` | Idiomas: `index.js` (escolha do idioma e a função `tr`) e um dicionário por área (`settings.js`, `welcome.js`, `docs.js`, `home.js`, `explore.js`, `novo.js`, `session.js`, `names.js`, `keyboard.js`), com o português e o inglês lado a lado. |
| `src/app/` | `all.js` (índice de todos os módulos, na ordem de carregamento), `late.js` (ponte para atribuições entre arquivos, da transição) e `core/` (utilidades e estado compartilhado). |
| `src/engine/` | O motor: `protocol.ts` (o contrato), `index.ts` (a porta de entrada), contexto de áudio, limpeza de vozes, relógio, sintetizadores, amostras, efeitos, Remix FX, One Shots, prévia, gravação, microfone, notas, estado próprio (`state.js`), linhas (`lanes.js`) e laço de quadros (posição e medidores). |
| `src/genres/` | Um arquivo por gênero (`house.js`, `cumbia.js`...): andamento, tom, cenas, sons, loops, card, paleta, capa e símbolo. `notation.js` é a "linguagem" para escrever os loops; `styles.js` só monta a lista. |
| `src/ui/` | As telas: início, capas, sessão, cenas, editores, piano roll, efeitos, Remix FX, One Shots, Ajustes, Explorar, Criar novo, termos, boas-vindas, tour. |
| `src/input/` | Entrada de controles: `actions.js` (as ações do usuário), atalhos de teclado, Musical Typing e `midi.js` (MIDI do app nativo: notas no piano roll, Start/Stop e o MIDI Learn). |
| `src/platform/` | `native.js`: diz se a página está dentro do app nativo e faz o que o WebView não faz sozinho (salvar arquivos pela janela do sistema). |
| `src/state/` | Dados salvos: projetos, backup, biblioteca, desfazer. As chaves do localStorage e o IndexedDB são os mesmos de sempre. |
| `src/shared/` | Tabelas e contas sem áudio usadas pelos dois lados (padrões, efeitos, Remix FX, tipos das linhas). |
| `src/styles/` | O CSS, em arquivos numerados na ordem original (a ordem importa). |
| `public/` | Ícones, manifest e amostras `.wav` (com `smp/CREDITOS.txt`). |
| `legacy/` | A 1.7.8.1 intocada, usada como referência pelos testes. |
| `tests/` | Testes Playwright (veja `tests/README.md`). |
| `native/` | App nativo para Mac (JUCE 9): `CMakeLists.txt` e `Source/Main.cpp`. Abre as telas (o build `dist/`, copiado para dentro do app) numa janela WKWebView, servidas pelo próprio app, sem servidor. |
| `tools/` | Ferramentas: `fix-imports.mjs` (manutenção dos imports) e as ferramentas, já usadas, que fizeram a modularização. |

## Idiomas (src/i18n/)

- O app fala português e inglês. A escolha fica em `gstudio_lang` (`auto`, `pt` ou `en`) e não entra no backup.
- `auto` segue o aparelho: português de qualquer país abre em português; os outros idiomas, em inglês. Quem já usava o app antes dos idiomas continua em português.
- No código das telas: `tr('chave')`, ou `tr('chave', { nome: valor })` para preencher `{nome}`. No `index.html`: `data-i18n="chave"` (texto), `data-i18n-html` (texto com marcação) e `data-i18n-attr="title:chave"` (atributos) e `data-i18n-text` (troca só o texto de um botão que também tem ícone, sem mexer no ícone). Em português o HTML fica como está.
- Avisos da sessão (`flash` em `src/app/core/prelude.js`): quem chama diz se é um aviso que aparece no balão (`flash(texto, true)`) ou não (`false`).
- Nomes que vêm dos dados (loops, instrumentos de cada gênero, rótulos dos efeitos): os arquivos dos gêneros continuam com o nome original e a tela traduz na hora de mostrar, com `nm(nome)` (loops), `nm(nome, 'ln')` (instrumentos) e `nm(nome, 'lb')` (rótulos); o dicionário fica em `names.js`, com a chave pelo nome original. Termos regionais ficam como estão. Loops do usuário são salvos como "Meu 1"... e aparecem como "My 1"... em inglês.
- Avisos do motor: o motor manda só um código (`notice` com `code`, lista em `NoticeCode` no `protocol.ts`); a tela escreve o texto (`notice.<código>` no dicionário).
- Números com casa decimal: `fmtNum(valor, casas)` (vírgula em português, ponto em inglês). Datas: `fmtDay`.
- As frases dos gêneros ficam no dicionário (`genre.<gênero>.desc`) e também no arquivo do gênero (`home.desc`), que é comparado com a 1.7.8.1; um teste confere que o português é o mesmo nos dois lugares.
- A troca de idioma vale quando o app reabre (Ajustes oferece reabrir na hora).
- O script de compatibilidade (ES5, inline no `index.html`) não usa o dicionário: tem os seus poucos textos em inglês ao lado do português, porque roda até em navegador antigo, onde o app nem carrega. Ele segue a mesma regra de idioma e lê no `<html>` (`data-i18n-ready`, preenchido pelo build) se o inglês já está liberado.
- A tela de abertura (logo) cobre tudo desde o primeiro quadro, e os textos são traduzidos antes de ela sair: quem abre em inglês não vê português piscar.
- Termos de Uso e Política de Privacidade (`docs.js`): um item por seção, com a marcação HTML junto. O português é o texto original e vale em caso de diferença; a frase que diz isso aparece só no inglês, abaixo do resumo. Se o texto mudar, suba `TERMS.v` em `src/ui/terms.js` (o app pede o aceite de novo) e mude os dois idiomas.
- O inglês está ligado no build final desde a 1.7.9 (`"i18nReady": true` no `package.json`). Com `false`, o build final fica só em português (útil para um idioma novo em andamento); em desenvolvimento e nos testes o inglês sempre aparece.

## Mixer (1.7.10.2, src/ui/mixer.js)

- Tela cheia por cima da sessão (`#mixer`, desenho A2 escolhido pelo dono), com um canal por linha da sessão atual (`cols`), separados em Drums e Synth, e o Master. Cada canal: número, nome, o loop que está tocando (cor do canal), os efeitos ligados a ele (aceso: ligado e efeito ligado; contorno: ligado ao canal com o efeito desligado), "+" para plugins (hoje só o aviso "Plugins: em breve · BETA"), fader com dB (vol é ganho linear; dois toques voltam ao de fábrica), medidor (o mesmo `c.lv` da sessão), mudo e solo. Master: Pump, Filtro, volume geral, medidor e luz de clip. Com mais canais que cabem (Criar novo, Livre), rola para o lado.
- Tudo passa pelas ações da sessão (`lane.volume`, `lane.mute`, `lane.solo`, `master.knob`, `toggleLink`), então mexer num muda o outro; a tela só atualiza o que mudou a cada quadro enquanto está aberta. Nada do motor mudou; o mudo e o solo da sessão agora também usam as ações `lane.mute`/`lane.solo`.
- Abrir: botão "Mixer" na barra da sessão (`#mixBtn`, em todos os aparelhos desde a 1.7.10.3); no iPad, também arrastando da borda direita (`#mixEdge`, faixa invisível de 28 px ao lado da grade e 18 px no resto, para não cobrir o Salvar nem o Parar; só em aparelhos de toque); tecla Tab em qualquer um; Esc ou arrastar o topo para a direita fecha. Sai ao voltar ao início.
- Correções da 1.7.10.4: um medidor por canal (o motor mede um valor por linha; a segunda barra era desenho) e nenhum no Modo economia; canais com a mesma largura nos dois grupos (os 14 cabem a 1024 px) e, quando não cabem, sombra e seta no lado escondido; nomes no maior tamanho em que nenhuma palavra parte (`mxFit`); avisos amarelos no alto à direita (`body.mx-open`); luz `.mxclip` (a classe `.clip` é a dos pads). Abrir e fechar arrastando acompanha o dedo (`swipe`: passar de 22% da largura ou um empurrão rápido termina o movimento; menos que isso volta), e fechar tem animação (a tela só some depois de sair). Os canais são montados logo depois de entrar na sessão (`mixerWarm`). No Mac, Shift+Tab começa a andar pelos botões e o Tab continua, sem abrir o mixer, até o próximo clique.
- Tour: um passo com o botão em todos os aparelhos e, nos de toque, mais um com o gesto da borda (1.7.10.3). Quem já tinha visto o tour recebe um aviso único (`gstudio_tour_mixer`, fora do backup como as outras chaves de tour).

## Arquivo .gstudio e o menu Salvar (1.7.10)

- O disquete da sessão abre um menu com duas escolhas (pedido do dono): "Salvar no computador" (no iPad e tablets, "Salvar em arquivo") e "Salvar na tela inicial". Na tela inicial: no Criar novo vira um gênero com card (o antigo "Salvar como gênero"); nos gêneros, vai para Projetos. Em Projetos, "Abrir arquivo" abre um .gstudio.
- O arquivo `.gstudio` (`src/state/project-file.js`) é um arquivo só, JSON por dentro: `{app:'G-STUDIO', kind:'project', v:1, appVersion, date, name, genre, bpm, thumb, project, lib, files}`. `project` é o mesmo snapshot de Projetos (`src/state/projects.js`); `lib` são os itens da biblioteca dos sons do usuário que o projeto usa (linhas do Criar novo) e `files` o áudio deles em base64, com a mesma chave do IndexedDB. Ao abrir, os sons que faltam entram na biblioteca e o projeto abre como um projeto de Projetos (sem entrar na lista). Arquivo com `v` maior que 1 pede para atualizar o app. Abrir arquivos antigos tem que continuar funcionando: mudanças no formato sobem o `v` e mantêm a leitura do anterior.
- `thumb` é a prévia da sessão (640 x 400), desenhada em canvas por `src/ui/project-thumb.js` com o que está na tela (linhas, pads tocando, cenas, gênero, BPM, cor do tema). Aparece na janela "Abrir projeto".
- No app de Mac: o arquivo salvo ganha a prévia como ícone no Finder (`native/Source/MacFileIcon.mm`, NSWorkspace setIcon; a página manda o ícone quadrado 512 x 512 junto com o arquivo em `gsSaveFile`). O ícone fica no próprio arquivo e se perde quando ele passa por algo que não guarda esses dados (WhatsApp, e-mail); para mostrar a prévia de qualquer .gstudio, inclusive recebido, faltaria uma extensão de miniatura do Quick Look (para depois). O app registra o tipo `.gstudio` (`DOCUMENT_EXTENSIONS`) e abre com dois cliques: o JUCE entrega o caminho em `anotherInstanceStarted`, o lado nativo manda `gsOpenFile` e a página, que avisa que está pronta com `gsFileHello`, mostra "Abrir projeto". A versão de teste do app relata no autoteste quando recebe um arquivo.

## Edições: site, iPad e Mac/PC (1.7.9.9)

- Decisão do dono (2026-11-30): o G-STUDIO terá uma edição para iPad e outra para Mac/PC (Windows depois), saindo do mesmo código. No futuro a de computador será bem mais completa. Caminho A: um código só, com uma "ficha" por edição; telas separadas (caminho B) só quando o computador crescer muito.
- A ficha fica em `src/platform/edition.js`: `EDITION` (`web`, `ipad` ou `desktop`) e `hasFeature('nome')`. Toda função nova que não for igual em todas as edições entra na ficha. Hoje as três são iguais. Correções valem sempre para todas.
- A edição vem do build: `GS_EDITION` (padrão `web`, o site). `npm run build:desktop` monta a edição Mac/PC em `dist-desktop/`; `npm run build:ipad`, a do iPad em `dist-ipad/` (para o futuro app nativo do iPad). O site continua sendo `npm run build` em `dist/`.
- O `<html>` recebe `data-edition`, para o CSS mudar alguma coisa só numa edição (`[data-edition="desktop"] ...`).
- O app de Mac (`npm run app:mac`) usa a edição Mac/PC (`dist-desktop/`); a versão de teste do app, `dist-test-desktop/`.
- Regras: motor, gêneros, sons, MIDI, traduções e formato dos projetos são sempre os mesmos; um projeto de uma edição abre na outra (se usar algo que a outra não tem, avisa em vez de quebrar); o número de versão é um só.

## App nativo (native/)

- Plano aprovado em 2026-11-29 (Opção A): primeiro o app de Mac com as telas e o motor de som atuais dentro da janela; depois MIDI pelo lado nativo, distribuição aos testadores (exige a conta paga de desenvolvedor da Apple), motor em C++ parte por parte (comparado com os testes de níveis e controles), plugins AU/VST3, iPad e, mais tarde, Windows e Android.
- Etapa 1 (1.7.9.4): `npm run app:mac` faz o build do site e monta `native/build/GStudio_artefacts/Release/G-STUDIO.app`. O JUCE 9.0.6 é baixado na primeira montagem e fica em `native/build/` (fora do git). A versão do app vem do `package.json` (`appVersion`).
- As telas são servidas pelo `ResourceProvider` do JUCE (endereço `juce://juce.backend/`); os dados salvos (localStorage e IndexedDB) ficam no armazenamento do próprio app, separados do Safari. Para levar projetos do site para o app, usa-se o backup .json.
- Nesta etapa o motor de som ainda é o de JavaScript, dentro da janela (conferido na versão de teste: House com as 14 faixas tocando e a mesma saída do site).
- Etapa 2 (1.7.9.5): a página sabe que está no app por `IS_NATIVE` (`src/platform/native.js`, verdadeiro quando o JUCE injeta `window.__JUCE__`). No app, as boas-vindas e Configurações não mostram como instalar; backup e gravação são salvos pela janela "Salvar" do Mac (a página manda o evento `gsSaveFile` e o lado nativo responde `gsSaveFileDone`). Importar arquivos usa a janela "Abrir" que o JUCE já oferece. A janela é um contexto seguro, então o microfone pode ser pedido (o Mac pede a permissão na primeira vez).
- Fontes sem internet: `native/fonts/` (geradas por `node tools/fonts-native.mjs`, licença SIL OFL 1.1 em `native/fonts/licencas/`). Ao servir o `index.html`, o app troca o endereço do Google Fonts por `fonts/fonts.css`. O site continua com o Google Fonts.
- Etapa 3 (1.7.9.6), MIDI: o lado nativo abre todos os aparelhos MIDI (e reabre quando um entra ou sai) e manda cada mensagem para a página pelo evento `gsMidi` (nota, CC, Start/Continue/Stop e os comandos MMC de play e stop; o relógio MIDI fica de fora). `src/input/midi.js` liga as mensagens às ações de `src/input/actions.js`: notas tocam e gravam no piano roll, com a força; Start/Stop tocam e param a música na sessão. Configurações mostra, só no app, os aparelhos conectados (`gsMidiDevices`, pedidos com `gsMidiHello`).
- MIDI Learn (1.7.9.7): em Configurações → MIDI → "Ligar controles" → "Começar", a sessão abre com contornos amarelos tracejados nos controles que podem ser ligados; a pessoa toca num deles (fica com contorno cheio) e mexe no botão do aparelho, e a ligação é feita. Sai com "Concluir" ou Esc. Controles que podem ser ligados: pads (`.clip` com `data-slot`, na linha de `data-lane`), cenas, Parar tudo, Play, Gravar, volume de uma linha (o knob com `data-kv`) e os knobs Pump, Filtro e Master. Botões e pads agem quando a nota chega (ou o controle CC passa da metade); knobs seguem o valor do CC (ações `lane.volume` e `master.knob` em `src/input/actions.js`). Cada mensagem (tipo, canal e número) liga a um controle só, e cada controle a uma mensagem só: ligar de novo substitui. As ligações ficam em `gstudio_midi` (`{v:1, map:[{s:'note:1:36', tg:{t:'scene', i:2}}...]}`), entram no backup e podem ser apagadas em Configurações. Na tela inicial, as ligações e o Start/Stop do aparelho não fazem nada.
- Versão de teste do app (`npm run app:mac:teste`, em `native/build-teste/`, nome "G-STUDIO Teste"): usa o build de teste do site, fica muda como os testes e grava um relatório (ambiente e uma medição de som depois de entrar num gênero) em `~/Library/Application Support/G-STUDIO Teste/autoteste.jsonl`. Ela também cria um aparelho MIDI de mentira ("G-STUDIO Teste MIDI") e testa, com o piano roll aberto, uma nota e depois Start e Stop.

## Saída final do som (src/engine/context.js)

- Caminho: mesa → filtro master → volume master (`out`) → proteção contra clip (compressor + trava final `safeGuard`) → ganho final 0,9 (`fin`, onde ficam os medidores e a gravação) → alto-falante.
- A trava final (1.7.9.2) é idêntica ao sinal abaixo do limite e só arredonda os picos que passariam dele (no máximo 0,995 na saída). Com a "Proteção contra clip" desligada em Configurações, o som vai direto do volume master para o ganho final, como sempre.
- As amostras gravadas do app (CC0) são baixadas ao abrir e preparadas quando o áudio liga; quem precisa de uma delas nesse intervalo espera ficar pronta (`smpReady`, até 5 s).

## Remix FX, efeitos, atalhos da sessão e Explorar (1.7.9.8 e 1.7.9.9)

- Eco de dub (pad da direita do Remix FX, `src/engine/remix.js`): a realimentação vai de 20% a 68% pela altura do pad (`dubFb` em `src/shared/remix-params.js`, usado pelo motor e pelo rótulo da tela). Os dois filtros do laço têm ressonância (cerca de +2 dB cada um), então no topo cada repetição volta com uns 85% da anterior e o rabo some em uns 10 s. A saturação dentro do laço tem ganho 1 no som baixo. Até a 1.7.9.7 cada repetição voltava mais forte que a anterior, e o eco crescia sem parar.
- Gater do Remix FX (`rxGate` em `src/engine/remix.js`): ao soltar ou trocar a divisão, desliga o oscilador e também o formador ligado ao volume (`rxGateOff`). Até a 1.7.9.7 o formador ficava ligado sem som entrando; no Safari ele seguia mandando -0,5 para o volume, então cada uso do gater abaixava o som e no 3º uso o som sumia (achado pelo teste de sessão longa).
- Rabo dos efeitos de tempo (1.7.9.9, `retGate` em `src/engine/fx.js`): ao desligar o reverb, o delay ou o echo (botão ou X-Pad solto), o envio para de mandar som novo na hora, mas o retorno fica aberto até o que já está no efeito sumir (no máximo 10 s); os knobs continuam valendo nesse tempo. O motor avisa a tela com o evento `fx.tail` (segundos), e uma linha embaixo da aba do efeito (e do botão de ligar, se ele estiver escolhido) encolhe até acabar (`src/ui/fx-bar.js`).
- Linha entre Drums e Synth (1.7.9.9, `groupResizer` em `src/ui/session.js`): na tela principal, arrastar muda o tamanho de todas as linhas de cada grupo juntas (peso `gw` em `gstudio_layout`, campo novo e opcional); com o peso ligado, o mínimo de cada linha cai para 22 px para funcionar também nos iPads menores. Dois toques voltam ao automático.
- Pads e sliders do Remix FX (`src/ui/remix.js`): sem o Lock, soltar desliga o efeito e o ponto volta ao lugar de descanso (o mesmo do Reset); com o Lock, fica onde foi solto. Se o sistema "perder" o dedo ou o mouse (`lostpointercapture`), conta como soltar.
- Q na barra da sessão (`#qBtn`): abre `#qPop` com "Quando a cena entra" (`CFG.launch`), a mesma opção de Configurações (`src/ui/settings.js`).
- Esc: além de fechar janelas, sai do modo Editar da sessão (`kbEsc` em `src/input/keyboard.js`).
- Explorar (`src/styles/27-computador-e-teclado.css`): a lista nunca fica mais larga que a tela (`minmax(0,1fr)` e `min-width:0`); sem espaço para todos os loops de um instrumento, mostra só os que cabem inteiros. Na 1.7.8.1, no modo "Adicionar sons" do Criar novo, o "+ Adicionar" saía da tela nos iPads de 1180 e 1024 px.

## O protocolo (src/engine/protocol.ts)

- **Comandos** (tela → motor), em JSON: `{ type: 'clip.tap', lane: 'kick', slot: 2 }`, `{ type: 'fx.set', ... }`, `{ type: 'note.on', ... }`.
- **Eventos** (motor → tela): `{ type: 'transport.step', step, bar }`, `{ type: 'meters', ... }`, `{ type: 'clips', ... }`.
- Pedido com resposta leva um código (`token`) e a resposta chega num evento com o mesmo código (`engine.request`).
- Arquivos (gravações, sons) não vão dentro do JSON: vão por um código (`id`).
- No código das telas: `engine.send(comando)` e `engine.on('evento', função)`. As telas não usam nenhuma função nem variável do motor.
- `src/engine/index.ts` trata cada comando; o TypeScript confere que nenhum comando do protocolo ficou sem tratamento (`npm run typecheck`).
- Os comandos são atendidos na mesma hora: no iPad, o áudio só é liberado se o pedido chegar dentro do próprio toque.

### O que muda com o motor em C++

- A ponte troca: em vez do motor em JavaScript, `engine.send` manda a mensagem para o C++ pelo WebView do JUCE, e os eventos voltam pelo mesmo caminho.
- Desde a 1.7.10.8 o motor em JavaScript não usa nada das telas: linhas (`EL`), prévia e arquivos de som chegam por comando ou pelo depósito de arquivos (`engine.useFiles`). Por isso os comandos já levam todos os dados e a tela atualiza o que mostra a partir dos eventos: o motor em C++ vai guardar a sua própria cópia, e as telas não precisam mudar. Os efeitos já têm cópia separada no motor (`FXE`).
- Os testes de níveis e de controles vão servir para comparar o motor em C++ com o motor em JavaScript, que é a referência.

## Arrumação do motor (parte A do plano do motor em C++, aprovado em 2026-11-30)

- Objetivo: o motor em JavaScript para de ler e gravar a memória das telas, sem mudar nada que se veja ou ouça. Tudo o que muda o som passa a chegar por comando, como será com o motor em C++ (motor próprio com JUCE; o Tracktion foi descartado).
- `tools/check-engine.mjs` (`npm run check:engine`, e dentro do `npm test`) lê o código e lista o que ainda liga os dois lados: nomes de fora que o motor usa, variáveis de fora que ele grava pela ponte LATE e lugares das telas que gravam direto no que o motor lê. A lista aceita fica em `tests/fixtures/motor-fronteira.json` e só pode diminuir: algo novo reprova; quando diminui, grava-se de novo com `--update`.
- Retrato da A1 (1.7.10.5): 25 nomes usados, 12 variáveis gravadas e 100 lugares de gravação direta (a maioria já manda o comando ao lado; a lista serve para conferir um por um). Meta no fim da A4: zero nomes e zero variáveis; os lugares de gravação direta que sobrarem são a cópia da própria tela, cada um com o seu comando.
- Mudanças que hoje chegam ao som sem comando (achadas na leitura; corrigir na A2 e na A3): volume e mudo ao abrir um projeto (`restore`; hoje só chegam pelo `fx.sync`); solos zerados ao trocar de tela (`setScreen`); loop ativo tirado ao apagar um loop do usuário (`#ceDel`, `src/ui/editor.js`); loops ao abrir (`novoFill`) e ao apagar (`ugenMenu`) um gênero do usuário; tom do Criar novo (`nvKeyApply` e o interruptor de tom automático); linhas do Criar novo esvaziadas ao salvar como gênero (`saveAsGenreGo`, manda só `lane.stopSource`); linhas da tela ao voltar do Criar novo para o início (`goHome`).
- A2 (1.7.10.6): o motor tem o seu estado em `src/engine/state.js` (`ES`: andamento, transporte, posição, metrônomo, ajustes e knobs), alimentado só por comandos. A tela guarda o que mostra (`bpm`, `playing`, `cur`, `curBar` em `prelude.js`) e zera a posição quando o motor avisa que parou (`transport.state`). `preview.volume` também vale para as próximas prévias; a prévia não mexe mais no andamento que a tela mostra, e um andamento escolhido durante a prévia é o que fica depois dela. Sobraram 12 nomes usados, 2 variáveis gravadas e 94 lugares de gravação direta.
- A3 (1.7.10.7, protocolo 2): o motor tem as suas linhas em `src/engine/lanes.js` (`EL`), os loops do usuário (`ES.user`), o gênero, a tela e a cena. Tudo chega copiado por `lanes.sync` (a lista inteira: tipo, grupo, som, volume, mudo, solo e os 4 loops de fábrica já no tom certo), `patterns.set`, `lanes.view` (`reset` ao trocar de tela: zera solos e cena) e `clip.clear` (loop do usuário apagado). Na tela, `syncLanes()` (`src/state/session.js`) manda os três de uma vez; quem muda linhas chama isto no fim. Linhas que saem da lista são desligadas depois que o rabo acaba. Os casos sem comando listados acima foram corrigidos; com isso sumiu um defeito: depois de um solo, trocar de tela deixava as outras linhas mudas sem nada aceso. `__gs.syncDiff()` (gancho de teste) compara a cópia do motor com a da tela; um teste de `flows.spec.ts` passa por ~40 ações e exige que sejam iguais. Sobraram 6 nomes e 0 variáveis (A4).
- A4 (1.7.10.8, protocolo 3): zero nomes e zero variáveis. O tipo e o volume de fábrica de cada instrumento e as cenas prontas são uma tabela comum (`src/shared/lane-types.js`); a prévia de um gênero do usuário recebe as linhas descritas como em `lanes.sync` (mais os loops do usuário de cada uma, `user`); os arquivos de som são lidos e guardados por um depósito que a tela entrega ao abrir (`engine.useFiles({get, put})`, hoje o IndexedDB; no app nativo, uma pasta no disco). O motor também não lê mais `STYLES.novo`, que a tela grava: para o Criar novo usa `styleOf('novo')`. Os 92 lugares de gravação direta que sobram são a cópia da própria tela. O que continua igual dos dois lados são as tabelas sem estado de `src/shared/` e `src/genres/`.
- Etapas (todas feitas): A1 esta lista; A2 relógio, transporte, andamento e ajustes; A3 linhas, loops, solo e os casos acima; A4 prévia, Criar novo e sons do usuário.

## Motor em C++ (parte B, prova com o House)

Fica em `native/engine/`, em C++ puro (sem JUCE, sem placa de som). Só entra no app de teste; não muda a versão.
- `src/engine.h`: relógio por posição na música, linhas, fila, volume, mudo, solo, Pump, sala, compressor de grupo, saturação e limitador. `process()` não reserva memória; comandos chegam por `push()`.
- `src/drums.h` e `src/kits.h`: as 7 linhas de bateria e as versões para escolher (A clássica, B quente, C moderna, D = A com B, E e F = D com o Kick mais limpo). `src/dsp.h`: filtros, saturação, sala, limitador.
- `src/synths.h` (B2): os 22 timbres das 7 linhas de sintetizador do House, uma voz por nota; conjunto, eco e sala na mesa. A bateria escolhida pelo dono para o House é a E.
- `data/house-novo.mjs`: House novo só do motor em C++ (prova), composições originais em loops de até 64 passos, nas direções Soul e Club. `src/genres/house.js` não muda. Antes de ligar no app, decidir como os pads mostram esses loops e o que o `.gstudio` guarda.
- `firmeza/` (B3): programa JUCE sem janela que roda o motor na placa de som e entrega só silêncio; mede blocos atrasados, silêncios, memória e custo. Também monta para iPad (simulador).
- iPad de verdade (C1): `sh native/engine/firmeza/preparar-ipad.sh` monta o projeto do Xcode em `native/build/firmeza-ipad` (Apple ID gratuito; o dono entra na conta). O programa roda sozinho cerca de 5 minutos, mudo, e mostra o relatório na tela.
- Sessão longa (C2d): o programa de firmeza com `tudo` (no iPad, 15 min sozinho) mexe em efeitos, Remix FX, One Shots, loops e audição; no app de teste, `GS_MOTOR_AUTO=1 GS_MOTOR_LONGA=1` faz 15 min de ações pelas telas. Silêncio contado no relatório com o tape stop segurado é de propósito (a fita parou e o som volta ao soltar).
- No app de teste (B4): `native/Source/MotorTeste.h` (motor na placa de som, sempre em silêncio) e `src/debug-motor.js` (chave Motor: novo/antigo; só entra nos builds de teste). Os comandos vão pelo evento `gsEngine` e os eventos voltam por `gsEngineEvent`. `GS_MOTOR_AUTO=1` roda a medição e grava o relatório em `autoteste.jsonl`; `GS_MOTOR_BLOCO` muda o bloco; `-DGS_SUFIXO=" B4"` monta uma cópia separada. C2a: loops do usuário (M1 a M4) trocados com a música tocando (o motor recebe o loop pronto por `Cmd::Pat` e devolve o velho para ser apagado fora do áudio), editor tocando o loop em edição, piano roll gravando notas, metrônomo e contagem, audição com o timbre do loop. Chave `Som` (só o dono liga; `gs_teste_som`) libera a saída dos dois motores no app de teste. Fora do House na tela Principal, o motor antigo toca. C2b: efeitos da barra e Remix FX em `src/fx.h` (mesmos controles e contas de tempo do motor antigo; reverb por rede de atrasos; volumes calibrados contra o antigo com `tools/fx-atual.mjs` e `motor efeitos`, casos em `tools/fx-casos.json`); os efeitos vão só para o motor que está tocando e o outro recebe o estado inteiro na troca. C2c: One Shots (refeitos no mesmo espírito, volume calibrado contra os de hoje), gravação da saída em WAV com contagem (sem o arquivo m4a), sons importados e audição, microfone e a prévia do House na tela inicial. No app de teste, os arquivos passam entre as telas e o motor em base64 (`gsEngineFile`, `motor.arquivo`); no app de verdade, será uma pasta no disco. Os loops gravados do Criar novo continuam no motor antigo, porque essa tela ainda não usa o novo.
- `tools/genre-json.mjs`: gera o JSON do gênero a partir de `src/genres/` (que continua sendo a fonte). `tools/atual.mjs`: grava em WAV o motor de JavaScript, num contexto de áudio que não usa a placa de som. `tools/motor.cpp`: gera, mede, calibra e confere.
- `sh native/engine/tools/ouvir.sh <pasta>`: faz tudo e deixa os WAVs de comparação na pasta.
- Variação: só na execução (força, hora, timbre); as notas dos loops e o que os pads mostram não mudam. O sorteio é repetível.

## Como rodar

- `npm run dev`: servidor de desenvolvimento (abre também no iPad pela rede Wi-Fi).
- `npm run build`: build final em `dist/`.
- `npm test`: checagem de tipos, build e todos os testes, comparando com a 1.7.8.1.
- A versão fica só em `package.json` (`appVersion`); o build grava no app e no nome do cache do service worker.
