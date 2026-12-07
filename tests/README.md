# Testes do G-STUDIO

Os testes comparam a versão nova com a 1.7.8.1, guardada intocada em `legacy/`. Para quem usa o app, nada pode mudar.

Os navegadores de teste rodam **mudos** (nada sai pelos alto-falantes; o som é gerado e medido dentro do app) e com o áudio fixo em **48 kHz**, a taxa do iPad, para as medições não dependerem do aparelho de som ligado no Mac.

## Comandos

| Comando | O que faz |
|---|---|
| `npm test` | Monta o build final e o build de teste e roda todos os testes contra a versão nova, comparando com a 1.7.8.1. |
| `npm run test:apps` | Monta as edições de teste dos apps de iPad e de Mac e roda os testes de tela nelas (iPad nos 3 tamanhos de iPad, Mac em 1440x900). O `npm test` faz isso no fim só para os apps que têm telas próprias em `src/apps/`. Detalhes em `docs/arquitetura.md` (Telas por app). |
| `npm run test:legacy` | Roda os testes contra a própria 1.7.8.1 (para conferir a régua). |
| `npm run test:baseline` | Gera a referência a partir da 1.7.8.1: capturas de tela e níveis de áudio (3 rodadas). |
| `npm run test:fixtures` | Gera de novo os dados salvos de referência (projeto, gênero criado, som importado e backup) na 1.7.8.1. Só é preciso uma vez. |
| `npm run test:baseline:en` | Gera as capturas de referência em inglês a partir da versão nova (só depois de o visual em inglês ser aprovado). |
| `npm run levels:report` | Resumo dos níveis: variação entre rodadas, clipagem, faixas mudas e faixas no topo do medidor. |
| `npm run serve:legacy` | Abre a 1.7.8.1 em http://localhost:4173/ para conferir no navegador. |

## O que cada teste confere

- `screens.spec.ts`: 18 telas (início, destaque, cards, os 11 gêneros, Remix FX, Tamanho, sequenciador, piano roll, Ajustes, termos, texto dos termos, texto da política, boas-vindas e compatibilidade bloqueada) nos 3 tamanhos de iPad e em 1440x900, em Chromium e WebKit. O sorteio é fixo e o relógio da página fica parado, para as capturas saírem idênticas. Tolerância: só serrilhado de borda (no máximo 0,1% dos pontos). Nomes trocados de propósito depois da 1.7.8.1, com aprovação do dono, ficam em `RENAMES` (`tests/helpers.ts`): ao gerar a referência, a tela da 1.7.8.1 recebe os nomes novos antes da captura (hoje: "Órgão M1" virou "Órgão", e os loops "M1 Riff", "M1 Riff 2" e "M1 Stab" viraram "Riff", "Riff 2" e "Stab"). Do mesmo jeito, mudanças de tela aprovadas ficam em `applyApproved` (`tests/helpers.ts`): a tela da 1.7.8.1 recebe a mudança, com o CSS da versão nova, antes da captura (hoje: o botão Q na barra da sessão, desde a 1.7.9.8, e a linha entre Drums e Synth, desde a 1.7.9.9). Os Termos e a Política também são comparados pelo texto inteiro, com a marcação (`termos-doc.html` e `privacidade-doc.html`), não só pelo pedaço que aparece na captura.
- `audio-levels.spec.ts`: para cada gênero e cada um dos 4 padrões, toca todas as linhas por 4 compassos, com o app recém-aberto, e mede o pico de cada faixa no mesmo ponto e na mesma escala do medidor do app (0 a 1). Nenhuma faixa com padrão pode ficar muda; nada pode clipar em lugar nenhum (desde a 1.7.9.2, com a trava final da proteção contra clip; a 1.7.8.1 clipava de leve no Acid House, padrão 3); e cada faixa tem que cair dentro da faixa medida na 1.7.8.1 (3 rodadas), com folga de 0,03. Se uma faixa sair, o padrão é medido de novo até 3 vezes.
- `controls.spec.ts`: controles que mexem no som, acionados pela tela (Remix FX: filtro grave e agudo, eco, gater e pitch; efeitos da barra: reverb, delay, echo, distorção e filtro; mixer: mute e solo do Kick; andamento pela tecla +; audição no sequenciador e no piano roll; One Shots: buzina, riser e crash; na tela inicial: prévia do destaque e audição de instrumento e de som gravado no Explorar). Mede o volume médio, o volume só dos agudos e o pico da saída final; a versão nova tem que ficar a no máximo 0,25 dB (volume médio), 0,5 dB (agudos) e 0,03 (pico) da 1.7.8.1. Exceção aprovada pelo dono: o eco do Remix FX ("remix eco") é comparado com a 1.7.9.8, porque nela o eco de dub foi corrigido (na 1.7.8.1 cada repetição voltava mais forte que a anterior, e o eco crescia sem parar). Se sair da faixa, mede de novo até 3 vezes.
- `flows.spec.ts`: tocando, o visor, os pads, os medidores e as luzes andam (e voltam ao parar); pads, fila, cena e parar tudo pela tela; gravar uma nota no piano roll pelo teclado do computador; fluxos com arquivos: gravar a saída (contagem, gravar, parar e baixar o WAV), importar um som no Explorar (tem que entrar igual ao da 1.7.8.1) e gravar pelo microfone simulado e salvar em Meus sons (só no Chromium). Só na versão nova: o atalho 0, e desde a 1.7.9.8 o eco de dub que some sozinho depois de soltar, o gater que não abaixa nem corta o som depois de vários usos, os pads do Remix FX que voltam ao soltar sem o Lock (iPad e Mac), o Q da sessão com o Esc saindo do Editar e o "+ Adicionar" do Criar novo cabendo na tela em todos os tamanhos. Desde a 1.7.9.9: o rabo do delay que continua soando depois de desligar (com a linha encolhendo na aba, e religar cancela) e a linha entre Drums e Synth (arrastar, ficar salvo e dois toques voltando ao automático). Desde a 1.7.10: o arquivo .gstudio (salvar com a prévia e um som importado e abrir num navegador novo, sem dados, com o som e o projeto voltando) e o menu Salvar no tamanho de Mac. Desde a 1.7.10.1: o Modo economia parando a faixa e os enfeites. Desde a 1.7.10.2: o mixer (abrir pela tecla e pela borda, fechar pelo gesto e pelo Esc, volume, mudo, solo e efeito mudando a sessão, e o botão no Mac). Desde a 1.7.10.3: o botão Mixer também no iPad e a borda maior sem cobrir nenhum controle, nos 3 tamanhos de iPad. Atenção: a tolerância das capturas (0,1% dos pontos, só cores bem diferentes) deixa passar até um botão novo na barra; mudança de tela precisa ser olhada, não basta o teste passar.
- `project-apps.spec.ts` (só na versão nova, também nas montagens dos apps): projeto entre apps (S3). Com um recurso de mentira que este app não tem, abrir um `.gstudio` com partes dele (e com uma parte que a versão nem conhece) mostra o aviso "Partes de outro app" com os nomes, abre o resto, guarda as partes iguais (também depois de reabrir) e as devolve ao salvar em Projetos; abrir um projeto sem partes limpa tudo e o projeto sai sem `app` nem `extras`. Com o recurso neste app: sem aviso, o recurso recebe a parte dele e o que ele tem vai para o projeto.
- `genres.spec.ts`: os dados de todos os gêneros (padrões, sons, card, paleta, capa e símbolo, e a ordem) têm que sair iguais aos da 1.7.8.1 (`fixtures/generos-1.7.8.1.json`).
- `console.spec.ts`: percorre o app inteiro com som tocando e não pode aparecer nenhum erro no console.
- `data.spec.ts`: o projeto, o gênero criado e o som importado feitos na 1.7.8.1 (`fixtures/dados-1.7.8.1.json`) abrem iguais, e o backup exportado por ela (`fixtures/backup-1.7.8.1.json`) restaura igual, tanto em "Juntar" quanto em "Substituir tudo".
- `i18n.spec.ts` (só na versão nova): todo texto do dicionário existe em português e em inglês, com os mesmos campos; o português do HTML é igual ao do dicionário; a frase de cada gênero no dicionário é igual à do arquivo do gênero; nenhum nome de loop ou de instrumento fica em português no inglês (fora os termos regionais); aparelho em inglês abre em inglês para quem chega e continua em português para quem já usava; aparelho em português abre em português; o idioma não entra no backup; a troca em Ajustes reabre o app no idioma escolhido; e, em inglês, as telas já traduzidas (Ajustes, Antes de começar, Termos de Uso, Política de Privacidade, tela inicial com as 11 frases dos gêneros, Explorar com seus menus e a janela de gravar, Projetos, backup (exportar, restaurar, arquivo errado), Criar novo (página em branco, tom, salvar como gênero, menus), Sessão nos 11 gêneros (barra, grade, cenas, Remix FX, tamanho, janelas dos efeitos, One Shots, editor de loops, piano roll, editor de cena, gravação pronta, Tela livre), boas-vindas, tour, aviso de aparelho incompatível, inclusive em navegador antigo onde o app não carrega, e aviso de limitações) não mostram sobra de português, nenhum texto sai da caixa e as capturas batem com a referência em inglês; quem abre em inglês não vê português piscar. A janela de atalhos e as dicas dos botões também saem em inglês, e uma varredura final confere que, em inglês, não sobra nenhum texto em português em toda a página (nem escondido, nem nos rótulos de acessibilidade), na tela inicial, no Explorar e na sessão dos 11 gêneros.
- `midi.spec.ts` (só na versão nova): o MIDI do app nativo, com mensagens simuladas (o navegador de teste não tem o lado nativo). MIDI Learn: liga uma cena a uma nota, o volume do Kick a um controle CC e um pad do Hi-hat a outra nota; confere a lista salva, usa as três ligações, confere que `gstudio_midi` entra no backup e que as ligações continuam depois de reabrir. Também: notas tocam e gravam no piano roll, e Start/Stop do aparelho tocam e param a sessão.
- `long-session.spec.ts` (só quando pedido, fora do `npm test`): sessão longa. Toca o app por muito tempo, mudo, como alguém se apresentando (pads, cenas, efeitos, Remix FX, parar tudo e troca de gênero a cada 15 minutos) e, a cada 30 s, mede a memória, os elementos da página, os nós de áudio vivos (Chromium), as vozes criadas e desligadas, a folga do agendador (nota atrasada), a maior travada da página, a carga do áudio (Chromium) e se ainda sai som. Grava tudo em `sessao-longa.json` na pasta de resultados do teste e reprova se aparecer erro no console, se o som sumir, se o áudio parar ou se alguma nota atrasar. Rodar: `GS_TARGET=build GS_LONG=1 GS_LONG_MIN=60 npx playwright test tests/long-session.spec.ts --project=chromium-ipad-1180x820 --project=webkit-ipad-1180x820 --workers=2` (`GS_LONG_SWITCH_MIN` muda o intervalo da troca de gênero).
- `offline.spec.ts`: depois de abrir com internet (e esperar o service worker guardar as fontes), o app abre, carrega as 5 fontes e toca sem internet. No WebKit pode repetir até 2 vezes, porque o service worker do navegador de teste às vezes demora a guardar (acontece igual na 1.7.8.1).

## Onde ficam as referências

- Todos os testes rodam com o navegador em português do Brasil (`locale: 'pt-BR'`), como o aparelho de quem já usa o app.
- `baseline/screens/`: capturas e textos da 1.7.8.1 e, com o nome `en-*.png`, as capturas de referência em inglês. Não vão para o git, porque são grandes e podem ser geradas de novo a qualquer momento com `npm run test:baseline`, já que a 1.7.8.1 está em `legacy/`.
- `baseline/screens-ipad/` e `baseline/screens-mac/`: capturas de referência das montagens dos apps (fora do git). Começam como cópia das comuns (`tools/testar-apps.mjs`); só mudam quando uma tela daquele app mudar com aprovação.
- `baseline/levels/` e `baseline/controls/`: níveis medidos na 1.7.8.1 (um arquivo por gênero, ou por controle, e por navegador). Vão para o git.
- `fixtures/`: dados salvos e dados dos gêneros de referência. Vão para o git.

## Gancho de teste `window.__gs`

Os testes enxergam o estado interno do app por `window.__gs`.
- Na 1.7.8.1, o servidor de teste (`serve.mjs`) insere o gancho de `legacy-hook.mjs` só no que envia ao navegador; o arquivo continua intocado.
- Na versão nova, o gancho existe só em desenvolvimento e teste, nunca no build final. Ele precisa oferecer exatamente esta interface:

| Função | Para quê |
|---|---|
| `version` | versão do app |
| `genres()`, `genreName(k)` | lista de gêneros |
| `state()` | tela, gênero, tocando, BPM e estado de cada linha |
| `hasPat(linha, i)` | se a linha tem padrão no slot i |
| `levels()` | valores atuais dos medidores |
| `playSlot(i)`, `stop()` | toca todas as linhas no padrão i e para |
| `measure(i, compassos)` | mede os picos tocando o padrão i (usado no teste de níveis) |
| `enterGenre(k)`, `goHome()`, `openClipEditor(linha, i)` | navegação |
| `setBpm`, `setLane`, `setUserPat`, `setScene`, `setFx`, `novoEnter`, `novoAddInst`, `novoAddLib`, `enterUgen` | montar os dados do teste de dados salvos |
| `snapshot()`, `projects()`, `ugen()`, `lib()`, `idbKeys()` | ler os dados para comparar |
| `syncDiff()` | o que a cópia do motor tem de diferente da tela (só na versão nova; lista vazia = iguais) |
| `recursoTeste(apps, ligar)`, `extrasGuardadas()` | projeto entre apps (S3): cria o recurso de mentira "teste" (edições que o têm; com `ligar`, salva e abre `window.__gsRecurso`) e lê as partes de outro app guardadas |
| `voices()`, `audioTime()` | limpeza de vozes e relógio do áudio |
