// Protocolo entre as telas e o motor de áudio do G-STUDIO.
//
// As telas nunca mexem no áudio diretamente: só mandam COMANDOS ao motor e recebem EVENTOS dele. Tudo é JSON simples,
// porque este mesmo protocolo vai ligar as telas (HTML/CSS/JS no WebView do JUCE) ao motor em C++. O motor em
// JavaScript (src/engine/) é a implementação de referência; os testes de níveis vão comparar o motor em C++ com ele.
//
// Regras:
//  - comando: { type: 'area.acao', ...dados } — não devolve resposta; o que a tela precisa saber chega por evento;
//  - evento: { type: 'area.acao', ...dados };
//  - linhas são identificadas pela chave (lane: 'kick', 'bass', 'n3'...), padrões pelo slot (0 a 3: do gênero; 4 a 7: do usuário);
//  - valores contínuos (volume, posição nos pads) vão de 0 a 1;
//  - sons e gravações não viajam dentro do JSON: vão por um código (id) e o arquivo é lido pelo outro lado
//    (engine.file(id) devolve um arquivo gerado pelo motor, como a gravação; no app nativo será um arquivo no disco);
//  - pedido que espera resposta leva um código (token) e a resposta chega num evento com o mesmo token
//    (engine.request(comando, tipoDaResposta) faz isso e devolve a resposta).
// Para mudar o protocolo: acrescente aqui, suba PROTOCOL_VERSION e implemente nos dois lados.

export const PROTOCOL_VERSION = 3; // 2 (1.7.10.7): lanes.sync completo, lanes.view com reset e clip.clear; 3 (1.7.10.8): preview.start com as linhas como em lanes.sync, depósito de arquivos

export type LaneKey = string;
export type FxKey = 'rev' | 'dly' | 'ech' | 'dst' | 'flt';
// estado de um efeito: ligado, estilo (0 a 2), parâmetros (0 a 1), linhas ligadas a ele, se vale para a música toda
// (master), modo da janela, se o X-Pad está sendo tocado (xt) e a divisão de tempo escolhida no X-Pad do delay (xb)
export type FxState = { on: boolean; style: number; p: Record<string, number>; links: LaneKey[]; master: boolean; mode: 'knob' | 'xpad'; xt: boolean; xb: number | null };
export type Slot = number;
// uma linha descrita para o motor (a explicação dos campos está em lanes.sync)
export type LaneDef = { key: LaneKey; type: string; kind: string; group: string; name: string; src: string | null; smp: string | null; bars: number | null; lbpm: number | null;
  rows: { f: number | null }[]; base: unknown[] | null; vol: number; muted: boolean; solo: boolean };
// depósito dos arquivos de som do usuário (gravados e importados), pelo mesmo id dos comandos. Não é da tela nem do motor:
// hoje é o IndexedDB, entregue ao motor com engine.useFiles; no app nativo será uma pasta no disco
export interface FileStore { get(id: string): Promise<ArrayBuffer | undefined>; put(id: string, data: ArrayBuffer): Promise<unknown> }

// ---------------------------------------------------------------- comandos (tela -> motor)
export type Command =
  // áudio: o primeiro toque do usuário libera o áudio (no iPad, precisa chegar ao motor dentro do próprio toque)
  | { type: 'audio.unlock' }
  // transporte
  | { type: 'transport.play'; countIn?: boolean; at?: number }
  | { type: 'transport.stop'; keep?: boolean } // keep: pausa mantendo os loops escolhidos para voltar de onde estava
  | { type: 'transport.bpm'; bpm: number; novo?: boolean } // novo: na tela Criar novo (os loops gravados acompanham o andamento)
  | { type: 'transport.metronome'; on: boolean }
  // clipes e cenas
  | { type: 'clip.tap'; lane: LaneKey; slot: Slot } // solta (ou tira) o loop no tempo certo
  | { type: 'clip.stopAll' } // parar tudo no fim do compasso
  | { type: 'clips.set'; lanes: Record<LaneKey, Slot> } // escolhe o loop de cada linha sem fila (com o transporte parado)
  | { type: 'clip.clear'; lane: LaneKey; slot: Slot } // apagaram esse loop: se estava tocando ou na fila, sai
  | { type: 'clip.preview'; lane: LaneKey; pattern: unknown | null } // no editor: o loop em edição toca no lugar do ativo
  | { type: 'scene.launch'; index: number; lanes: Record<LaneKey, Slot> } // slot de cada linha na cena (-1 = desligada)
  // mixer
  | { type: 'mixer.volume'; lane: LaneKey; value: number }
  | { type: 'mixer.mute'; lane: LaneKey; on: boolean }
  | { type: 'mixer.solo'; lane: LaneKey; on: boolean }
  | { type: 'master.volume'; value: number }
  | { type: 'master.filter'; value: number }
  | { type: 'master.pump'; value: number } // sidechain: quanto o resto abaixa a cada kick
  // ajustes que o motor usa: quantização ao soltar (bar, 2bar, beat), swing, limitador, mono, volume das prévias,
  // modo econômico (sem medidores das linhas) e som de entrada nos canais
  | { type: 'settings.set'; cfg: { launch: string; swing: boolean; limit: boolean; mono: boolean; pvol: number; eco: boolean; sting: boolean } }
  // efeitos de linha e da master (reverb, delay, echo, distorção, filtro)
  // o motor guarda a sua cópia do estado de cada efeito: tudo de uma vez (fx.sync: ao abrir o app, ao abrir um projeto,
  // ao desfazer) ou um efeito por vez (fx.set), dizendo o que mudou (action)
  | { type: 'fx.sync'; fx: Record<FxKey, FxState>; rebuild: 'project' | 'undo' | null }
  | { type: 'fx.set'; fx: FxKey; state: FxState; action: 'param' | 'power' | 'route' | 'routeLane' | 'xbeat' | 'style'; param?: string; lane?: LaneKey }
  // Remix FX (só ligado enquanto o painel está aberto)
  | { type: 'remix.open' }
  | { type: 'remix.close' }
  | { type: 'remix.filter'; x: number; y: number; on: boolean } // pad da esquerda: x<0,5 passa-baixa, x>0,5 passa-alta, y ressonância
  | { type: 'remix.gate'; value: number; on: boolean } // slider da esquerda: corte no tempo (1/4 a 1/32)
  | { type: 'remix.pitch'; value: number; on: boolean } // slider da direita: -12 a +12 semitons (0,5 = tom original)
  | { type: 'remix.echo'; x: number; y: number; on: boolean; first?: boolean } // pad da direita: dub echo (x tempo, y feedback)
  | { type: 'remix.reset' } // zera tudo (ao fechar o painel ou no botão de zerar)
  | { type: 'remix.tape'; action: 'rev' | 'scr' | 'stop' | null; on: boolean } // reverse, scratch e tape stop
  // sons avulsos
  | { type: 'oneshot.fire'; index: number; quantize?: boolean; volume: number } // quantize: espera o próximo 1/16 se estiver tocando
  | { type: 'oneshot.volume'; value: number }
  | { type: 'note.play'; lane: LaneKey; note: number; velocity?: number } // audição no editor de notas
  | { type: 'drum.play'; lane: LaneKey; row?: number; velocity?: number } // audição no sequenciador (row: altura do tom)
  // notas tocadas ao vivo no piano roll (teclado da tela, do computador e, no futuro, MIDI): o motor toca, marca a hora e,
  // se estiver gravando, encaixa na grade e avisa com note.recorded
  | { type: 'note.on'; id: string | number; lane: LaneKey; note: number; velocity?: number }
  | { type: 'note.off'; id: string | number; lane: LaneKey | null; record: boolean; len: number }
  // linhas: a lista inteira (as que faltam nela saem), quais estão na tela, desligar uma linha, parar o som gravado dela.
  // kind: drum, note, fx ou loop; group: main, free ou novo; src: gênero de onde veio o som (Criar novo); smp: som gravado,
  // com bars e lbpm nos loops; rows: frequência de cada altura (toms, efeitos); base: os 4 loops de fábrica da linha, já no
  // tom certo (null = os do gênero em uso). reset: trocou de tela (zera os solos e a cena)
  | { type: 'lanes.sync'; lanes: LaneDef[] }
  | { type: 'lanes.view'; screen: string; lanes: LaneKey[]; reset?: boolean }
  | { type: 'lane.remove'; lane: LaneKey; stopSource?: boolean; reset?: boolean }
  | { type: 'lane.stopSource'; lane: LaneKey }
  // gênero e loops do usuário (o motor em C++ guarda a sua cópia)
  | { type: 'genre.set'; genre: string }
  | { type: 'patterns.set'; user: Record<LaneKey, unknown[]> }
  // prévia da tela inicial e som de entrada no canal
  // id: quem pediu (volta no evento preview.state); plan: o que toca em cada compasso ({linha: slot}); lanes: linhas de
  // um gênero criado pelo usuário, como em lanes.sync, mais os 4 loops do usuário de cada uma (user)
  | { type: 'preview.start'; id: string; genre: string; plan?: Record<LaneKey, Slot>[]; bars?: number; end?: boolean; volume?: number; bpm?: number;
      lanes?: (LaneDef & { user: unknown[] })[] }
  | { type: 'preview.stop' }
  | { type: 'preview.volume'; value: number } // volume das prévias (Ajustes)
  | { type: 'sting.play'; genre: string } // som ao entrar num canal (desligado hoje)
  // gravação da saída (com contagem de 3 tempos)
  | { type: 'rec.start'; names?: Record<string, unknown> } // names: nome de cada linha (faixas separadas no motor em C++), '#fx', '#os' e '#ordem'
  | { type: 'rec.stop' }
  | { type: 'rec.cancel' } // durante a contagem
  | { type: 'rec.discard' }
  // microfone (Explorar > Gravar)
  | { type: 'mic.start' }
  | { type: 'mic.stop' }
  | { type: 'mic.clear' }
  | { type: 'mic.save'; id: string; token?: string } // resposta: mic.saved
  | { type: 'mic.play' }
  | { type: 'mic.stopPlay' }
  // sons do usuário (o arquivo fica guardado com esse id; o motor abre, prepara e toca)
  | { type: 'sample.load'; id: string; token?: string } // resposta: sample.loaded
  | { type: 'sample.forget'; id: string }
  | { type: 'sample.audition'; id: string; kind: string; token: string }
  | { type: 'sample.stopAudition' };

// ---------------------------------------------------------------- eventos (motor -> tela)
export type EngineEvent =
  | { type: 'transport.state'; playing: boolean }
  | { type: 'transport.step'; step: number; bar: number } // posição tocando, no quadro em que o som chega na caixa (visor, pads)
  | { type: 'pulse'; value: number } // batida agora (acende as luzes da sessão)
  | { type: 'clips'; scene: number; lanes: Record<LaneKey, { active: Slot; queued: Slot | null }> } // tocando, na fila e cena ativa (-1 = nenhuma)
  | { type: 'scene.fired'; index: number } // a cena entrou de fato (para a animação)
  | { type: 'note.recorded'; lane: LaneKey; note: number; start: number; length: number; velocity: number } // gravando no piano roll: passo e duração na grade
  | { type: 'oneshot.hit'; index: number; inMs: number } // daqui a quanto o som do One Shot entra (para piscar o pad)
  | { type: 'fx.tail'; fx: FxKey; sec: number } // efeito de tempo desligado: o rabo ainda soa por sec segundos (0 = acabou ou foi religado)
  // a cada quadro: picos da saída (l, r) e de cada linha (0 a 1, sem escala de medidor), espectro (0 a 255) e taxa de amostragem
  | { type: 'meters'; l: number; r: number; lanes: Record<LaneKey, number>; spectrum: ArrayLike<number>; sr: number }
  | { type: 'preview.state'; id: string; playing: boolean } // a prévia pedida com esse id terminou sozinha
  | { type: 'rec.state'; on: boolean; count: number; t0: number } // count: contagem antes de gravar (3, 2, 1; 0 = gravando)
  | { type: 'rec.done'; seconds: number; mime: string; wav: { id: string; size: number } | null; m4a: { id: string; size: number } | null; notes?: { id: string; count: number } | null; stems?: { count: number; ready: boolean } | null } // notes: as notas da gravação (JSON), para o .mid; stems: faixas separadas (só no motor em C++), prontas quando chegar rec.stems
  | { type: 'rec.stems'; ok: boolean; size: number; count: number } // o .zip das faixas separadas ficou pronto (o app salva direto do disco)
  | { type: 'mic.state'; on: boolean }
  | { type: 'mic.level'; value: number; t0: number }
  | { type: 'mic.done'; ok: boolean; seconds?: number } // ok=false: não captou som
  | { type: 'mic.saved'; token: string; ok: boolean; duration?: number; size?: number }
  | { type: 'sample.loaded'; token: string; id: string; ok: boolean; duration: number }
  | { type: 'sample.audition'; token: string; ok: false } // o som não está disponível
  | { type: 'sample.auditionEnded'; token: string }
  | { type: 'notice'; code: NoticeCode; kind?: 'toast' }; // aviso para o usuário: a tela escreve o texto no idioma do app (kind toast: balão da biblioteca)

// avisos do motor para o usuário: só o código; o texto fica no dicionário da tela (notice.<código>, src/i18n/session.js)
export type NoticeCode = 'mic.unsupported' | 'mic.denied' | 'rec.countIn' | 'rec.started' | 'rec.cancelled';

export type CommandType = Command['type'];
export type EventType = EngineEvent['type'];
