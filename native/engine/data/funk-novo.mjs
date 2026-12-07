// MPEB novo (funk), só para o motor em C++ (C3, rodada 6): composições originais, loops de até 64 passos, em duas direções.
// Segunda tentativa, do zero (o dono achou a primeira "zero funk"): tudo feito no motor, sem sample novo. Bateria H (funk): bumbo 808 longo
// e estourado, palma de mão, caixa curta tipo "tcha" e chimbal seco. O 808 da linha Bass anda junto com o bumbo. Quase nada por cima:
// voz picotada, tuim e assobio agudo. Nada de piano, coro ou acordes bonitos.
// Mandelão (São Paulo): reto e agressivo. Tamborzão (Rio): o balanço do atabaque (congas gravadas). Os dois a 130 BPM, em Dó frígio.
// Uso: node native/engine/data/funk-novo.mjs mandelao|tamborzao > arquivo.json
import { genreJson } from '../tools/genre-json.mjs';
import { G, P, TM, NT, CH, FXS, bar } from './ajudas.mjs';

const rep4 = f => [0, 1, 2, 3].flatMap(k => f(k).map(([s, ...r]) => [k * 16 + s, ...r]));
const cada = f => [0, 1, 2, 3].flatMap(b => bar(b, f(b))); // um compasso por vez (b = número do compasso)
// o 808 toca nas batidas do bumbo: cada 'x' do desenho vira uma nota (dur = até a próxima batida, no máximo 'max' passos)
const anda = (mask, notas, max = 4, desliza = []) => { const p = [...mask].map((c, i) => c === 'x' ? i : -1).filter(i => i >= 0); return p.map((s, k) => [s, notas[k % notas.length], Math.min(max, (p[k + 1] ?? 16) - s), 1, desliza.includes(k) ? 1 : 0]) };
const kk = (m, d = '9') => m.replace(/x/g, d);
// Dó frígio: C Db Eb F G Ab Bb. No 808: C2 = 36, Db2 = 37, Eb2 = 39, G1 = 31, Bb1 = 34
const C = 36, Db = 37, Eb = 39, G1 = 31, Bb1 = 34;

// ---------------------------------------------------------------- MANDELÃO: bumbo e 808 juntos, palma no 2 e no 4, tss do funk, voz que repete, tuim
const RIT = 'x..x..x...x.x...', MAND = 'x.....x.x.....x.', PANC = 'x..x...xx..x...x';
const mandelao = {
  kick: [G('Ritmado', kk(RIT), kk(RIT), kk(RIT), kk(RIT)), G('Mandela', kk(MAND), kk(MAND), kk(MAND), kk(MAND)), G('Pancada', kk(PANC), kk(PANC), kk(PANC), kk(PANC)), G('Reto', '9...9...9...9...', '9...9...9...9...', '9...9...9...9...', '9.9.9.9.99999999')],
  clap: [G('Palma', '....9.......9...', '....9.......9...', '....9.......9...', '....9.......9...'), G('Dobrada', '....9.......9..6', '....9.......9..6', '....9.......9..6', '....9..6....9.66'), G('Contra', '..7...7...7...7.', '..7...7...7...7.', '..7...7...7...7.', '..7...7...7...77'), G('Virada', '................', '................', '................', '....6...6.7.7899')],
  snare: [G('Tcha', '....8.......8...', '....8.......8...', '....8.......8...', '....8.......8...'), G('Tcha tcha', '....8..5....8...', '....8..5....8...', '....8..5....8...', '....8..5....8.55'), G('Seco', '............8...', '............8...', '............8...', '............8...'), G('Rufo', '................', '5...5...5...5...', '6.6.6.6.6.6.6.6.', '7777888899999999')],
  hat: [G('Tss', '6.56.56.6.56.56.', '6.56.56.6.56.56.', '6.56.56.6.56.56.', '6.56.56.6.56.566'), G('Corre', '6565656565656565', '6565656565656565', '6565656565656565', '6565656565656566'), G('Off', '..7...7...7...7.', '..7...7...7...7.', '..7...7...7...7.', '..7...7...7...7.'), G('Pouco', '..6.......6.....', '..6.......6.....', '..6.......6.....', '..6.......6...6.')],
  ohat: [G('Off', '..5...5...5...5.', '..5...5...5...5.', '..5...5...5...5.', '..5...5...5...5.'), G('Tarde', '......5.......5.', '......5.......5.', '......5.......5.', '......5.......5.'), G('Sobe', '..5...5...5...55', '..5...5...5...55', '..5...5...5...55', '..5...5...5...55'), G('Um', '5...............', '................', '5...............', '................')],
  tom: [TM('Atabaque', '..h.m..h.m..h.lm', '..h.m..h.m..h.lm', '..h.m..h.m..h.lm', '..h.m..h.m.hhmll'), TM('Pouco', '......m.......m.', '......m.......m.', '......m.......m.', '......m...m.l.m.'), TM('Grave', 'l.......l.......', 'l.......l.......', 'l.......l.......', 'l.......l...l.l.'), TM('Virada', '................', '................', '................', 'h.hhm.mmm.llllLL')],
  perc: [P('Chocalho', { shaker: '5757575757575757' }), P('Aro', { rim: '..7.....7.7.....' }), P('Pandeiro', { tamb: '9.999.999.999.99' }), P('Madeira', { log: '..3.....3.3.....' })],
  bass: [
    NT('Ritmado', 64, '808', cada(b => anda(RIT, b === 3 ? [C, C, Db, C, G1] : [C, C, C, Db, C], 4, b === 3 ? [4] : []))),
    NT('Mandela', 64, '808', cada(b => anda(MAND, b % 2 ? [C, Eb, Db, C] : [C, C, Db, C], 6, [2]))),
    NT('Pancada', 64, '808', cada(() => anda(PANC, [C, C, C, Db, C, C, Bb1], 3))),
    NT('Desce', 64, '808', cada(b => [[0, [C, C, Db, G1][b], 15, 1, b ? 1 : 0]]))],
  sub: [NT('Longo', 64, undefined, cada(() => [[0, 24, 15]])), NT('Pulso', 64, undefined, cada(() => [[0, 24, 3], [8, 24, 3]])), NT('Reto', 64, undefined, cada(() => [[0, 24, 2], [4, 24, 2], [8, 24, 2], [12, 24, 2]])), NT('Raro', 64, undefined, [[0, 24, 30]])],
  chord: [
    CH('Orquestra', 64, 'super', [0, 1, 2, 3].flatMap(b => [[b * 16, [60, 63, 67, 72], .3]])),
    CH('Terror', 64, 'super', [0, 1, 2, 3].flatMap(b => [[b * 16, [60, 63, 67], .3], [b * 16 + 3, [61, 65, 68], .3]])),
    CH('Órgão', 64, 'orgl', [[0, [48, 55, 60], 30], [32, [49, 56, 61], 30]]),
    CH('Pancada', 64, 'super', [[0, [60, 63, 67, 72], .3], [32, [61, 65, 68, 73], .3]])],
  pad: [CH('Escuro', 64, 'juno', [[0, [48, 55, 60, 63], 64]]), CH('Coral', 64, 'choir', [[0, [48, 55, 60, 63], 32], [32, [49, 56, 61, 65], 32]]), CH('Sirene', 64, 'swell', [[0, [60, 63, 67], 64]]), CH('Grave', 64, 'warm', [[0, [48, 55, 60], 64]])],
  arp: [
    NT('Tuim', 64, 'tuim', rep4(() => [[2, 79, .2], [8, 79, .2, .8], [10, 79, .2, .9]])),
    NT('Tuim 16', 64, 'tuim', [...Array(64).keys()].filter(i => 'x.xx.x.xx.x.x.xx'[i % 16] === 'x').map((i, k) => [i, 79, .15, [1, .6, .8, .6][k % 4]])),
    NT('Sobe', 64, 'tuim', rep4(k => [[0, 72, .2], [3, 75, .2, .8], [6, 79, .2, .9], [10, k === 3 ? 80 : 79, .2, .9]])),
    NT('Raro', 64, 'tuim', rep4(() => [[2, 79, .2]]))],
  lead: [
    NT('Voz', 64, 'vchop', rep4(k => [[2, 72, .5], [6, 72, .5, .8], [10, k % 2 ? 73 : 72, .5], [14, 72, .5, .8]])),
    NT('Agudo', 64, 'tuim', rep4(k => [[0, 84, .3, .7], [2, 85, .3, .55], [3, 84, .5, .7], [8, 84, .3, .62], [10, 85, .3, .55], [11, k === 3 ? 79 : 84, .5, .7]])),
    NT('Chama', 64, 'go', [[0, 67, .5], [32, 67, .5]]),
    NT('Assobio', 64, 'fm', rep4(k => [[0, 84, .6, 1.2], [4, 85, .6, 1.1], [8, 84, 1.5, 1.2], [14, k % 2 ? 79 : 82, .5, 1]]))],
  fx: [FXS('Riser', 64, 1), FXS('Impact', 64, 3), FXS('Down', 64, 2), FXS('Reverse', 64, 4)]
};
const mandelaoM = [
  { bars: 4, lanes: { lead: 0, hat: 3 } },
  { bars: 8, lanes: { kick: 0, clap: 0, hat: 0, bass: 0, lead: 0 } },
  { bars: 8, lanes: { kick: 0, clap: 0, snare: 0, hat: 0, bass: 0, arp: 0, lead: 1 } },
  { bars: 4, lanes: { hat: 3, clap: 2, pad: 0, lead: 2, fx: 2 } },
  { bars: 4, lanes: { kick: 3, clap: 3, snare: 3, bass: 3, fx: 0 } },
  { bars: 12, lanes: { kick: 1, clap: 1, snare: 1, hat: 0, bass: 1, chord: 0, arp: 1, lead: 0, fx: 1 } },
  { bars: 8, lanes: { kick: 2, clap: 0, hat: 1, bass: 2, lead: 3 } }
];

// ---------------------------------------------------------------- TAMBORZÃO: atabaque no balanço do tamborzão, bumbo e 808 juntos, palma, tuim
const TAMB = 'x..x..x...x..x..', VOLT = 'x.......x.x.....', TRES = 'x..x..x..x..x...';
const tamborzao = {
  kick: [G('Tamborzão', kk(TAMB), kk(TAMB), kk(TAMB), kk(TAMB)), G('Volt', kk(VOLT), kk(VOLT), kk(VOLT), kk(VOLT)), G('Três', kk(TRES), kk(TRES), kk(TRES), kk(TRES)), G('Sobe', '9...9...9...9...', '9...9...9...9...', '9.9.9.9.9.9.9.9.', '9999999999999999')],
  clap: [G('Palma', '....9.......9...', '....9.......9...', '....9.......9...', '....9.......9...'), G('Tamborzão', '....9..5....9..5', '....9..5....9..5', '....9..5....9..5', '....9..5....9.55'), G('Raro', '............9...', '............9...', '............9...', '............9...'), G('Virada', '................', '................', '................', '....6...6.7.7899')],
  snare: mandelao.snare,
  hat: mandelao.hat,
  ohat: mandelao.ohat,
  tom: [TM('Tamborzão', '..h.m..h.m..h.lm', '..h.m..h.m..h.lm', '..h.m..h.m..h.lm', '..h.m..h.m..h.lm'), TM('Atabaque', 'h.hm..h.h.hm..l.', 'h.hm..h.h.hm..l.', 'h.hm..h.h.hm..l.', 'h.hm..h.hhhm.ml.'), TM('Grave', 'l..l..m...l..m..', 'l..l..m...l..m..', 'l..l..m...l..m..', 'l..l..m...l.lml.'), TM('Virada', '................', '................', '................', '......h.hmm.mll.')],
  perc: mandelao.perc,
  bass: [
    NT('Tamborzão', 64, '808', cada(b => anda(TAMB, b === 3 ? [C, C, C, Eb, Db] : [C, C, C, Eb, C], 3))),
    NT('Volt', 64, '808', cada(b => anda(VOLT, b % 2 ? [C, Db, C] : [C, C, Eb], 8, [1]))),
    NT('Três', 64, '808', cada(() => anda(TRES, [C, C, Db, C, C, Bb1], 3))),
    NT('Desce', 64, '808', cada(b => [[0, [C, Bb1, Db, G1][b], 15, 1, b ? 1 : 0]]))],
  sub: mandelao.sub,
  chord: mandelao.chord,
  pad: mandelao.pad,
  arp: [
    NT('Tuim', 64, 'tuim', rep4(() => [[2, 79, .2], [8, 79, .2, .8], [10, 79, .2, .9]])),
    NT('Tuim 16', 64, 'tuim', [...Array(64).keys()].filter(i => 'x.xx.x.xx.x.x.xx'[i % 16] === 'x').map((i, k) => [i, 79, .15, [1, .6, .8, .6][k % 4]])),
    NT('Tambor', 64, 'tuim', [...Array(64).keys()].filter(i => '..x.x..x.x..x.xx'[i % 16] === 'x').map((i, k) => [i, [79, 75, 79, 72, 79, 75, 79][k % 7], .15, [1, .7, .9, .7, 1, .7, .8][k % 7]])),
    NT('Raro', 64, 'tuim', rep4(() => [[2, 79, .2]]))],
  lead: [
    NT('Voz', 64, 'vchop', rep4(k => [[2, 72, .5], [6, 72, .5, .8], [10, k % 2 ? 73 : 72, .5], [14, 72, .5, .8]])),
    NT('Agudo', 64, 'tuim', rep4(k => [[0, 84, .3, .7], [2, 85, .3, .55], [3, 84, .5, .7], [8, 84, .3, .62], [10, 87, .3, .55], [11, k === 3 ? 84 : 85, .5, .7]])),
    NT('Chama', 64, 'go', [[0, 67, .5], [32, 67, .5]]),
    NT('Assobio', 64, 'fm', rep4(k => [[0, 79, .6, 1.2], [3, 84, .4, 1.1], [6, 82, .6, 1.2], [10, k % 2 ? 79 : 80, 1, 1.1]]))],
  fx: mandelao.fx
};
const tamborzaoM = [
  { bars: 4, lanes: { tom: 0, lead: 2 } },
  { bars: 8, lanes: { kick: 0, clap: 0, tom: 0, bass: 0 } },
  { bars: 8, lanes: { kick: 0, clap: 1, hat: 0, tom: 0, perc: 2, bass: 0, arp: 0, lead: 0 } },
  { bars: 4, lanes: { tom: 1, clap: 2, lead: 3, fx: 2 } },
  { bars: 4, lanes: { kick: 3, clap: 3, tom: 3, bass: 3, fx: 0 } },
  { bars: 12, lanes: { kick: 0, clap: 1, hat: 0, tom: 0, perc: 2, bass: 0, arp: 2, lead: 1, fx: 1 } },
  { bars: 8, lanes: { kick: 2, clap: 0, tom: 2, bass: 2, lead: 0 } }
];

const cenas = m => [m[1].lanes, m[2].lanes, m[3].lanes, m[5].lanes]; // as 4 cenas prontas: começo, groove, break e pico
const DIR = {
  mandelao: { p: mandelao, bpm: 130, swing: 0, sc: .15, kit: 7, musica: mandelaoM, snd: { bass: { type: '808' }, chord: { type: 'super' }, pad: { type: 'juno' }, arp: { type: 'tuim' }, lead: { type: 'vchop' } }, mix: { kick: -5.1, clap: 3.7, snare: -6.7, hat: 11.2, ohat: 10, tom: 2.2, perc: 15, bass: -4.8, sub: -3, chord: 5.2, pad: 0, arp: -2.2, lead: 2.6, fx: -6.3 } /* bumbo +1 e 808 +1,5 dB sobre a conta; Ride, Congas, Perc e Sub (fora da música) por estimativa */ },
  tamborzao: { p: tamborzao, bpm: 130, swing: .03, sc: .15, kit: 7, musica: tamborzaoM, snd: { bass: { type: '808' }, chord: { type: 'super' }, pad: { type: 'juno' }, arp: { type: 'tuim' }, lead: { type: 'vchop' } }, mix: { kick: -5.3, clap: 3.9, snare: -6.7, hat: 11.5, ohat: 10, tom: 2.2, perc: 16.1, bass: -4.7, sub: -3, chord: 5.2, pad: 0, arp: -1.3, lead: 2.9, fx: -6.3 } /* bumbo +1 e 808 +1,5 dB sobre a conta; Ride, Caixa, Sub, Chord e Pad (fora da música) por estimativa */ }
};
export async function novo(id) {
  const d = DIR[id], g = await genreJson('funk'); g.genre = 'funk-' + id; g.kit = d.kit; g.musica = d.musica; g.mix = d.mix;
  Object.assign(g.style, { bpm: d.bpm, swing: d.swing, p: d.p, scenes: cenas(d.musica) }); g.style.snd.sc = d.sc; g.style.snd.tom = Object.assign({}, g.style.snd.tom, { smp: 1 });
  Object.assign(g.style.snd, d.snd); // timbre de um loop novo, criado do zero no editor
  for (const l in d.p) for (const q of d.p[l]) if (q.syn === undefined) delete q.syn;
  return g;
}
if (process.argv[1] && process.argv[1].endsWith('funk-novo.mjs')) process.stdout.write(JSON.stringify(await novo(process.argv[2] || 'mandelao')) + '\n');
