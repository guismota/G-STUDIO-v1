// Drum & Bass novo, só para o motor em C++ (C3, rodada 5): composições originais, loops de até 64 passos, em duas direções.
// Pegada pedida pelo dono: drum & bass brasileiro e "liquid" (samba, bossa e soul por cima da batida quebrada e do grave), e simples desde o começo.
// Tom de hoje: Mi menor. Bossa: 174 BPM, bateria C (moderna), Rhodes, flauta e voz. Samba: 172 BPM, bateria B (quente), atabaque e pandeiro.
// Congas gravadas nos toms (o atabaque). O gênero do site (src/genres/dnb.js) continua igual.
// Segunda tentativa, a Bossa mais pesada e séria: Noturna (174, bateria C) e Pesada (174, bateria G).
// Uso: node native/engine/data/dnb-novo.mjs bossa|samba|noturna|pesada > arquivo.json
import { genreJson } from '../tools/genre-json.mjs';
import { G, P, TM, NT, CH, FXS, bar, naHora } from './ajudas.mjs';

const rep4 = f => [0, 1, 2, 3].flatMap(k => f(k).map(([s, ...r]) => [k * 16 + s, ...r]));
const cada = f => [0, 1, 2, 3].flatMap(b => bar(b, f(b))); // um compasso por vez (b = número do compasso)
const BOSSA = 'x..x..x...x..x..'; // a batida do violão da bossa nova em 16 passos
// Mi menor. Acordes sem a fundamental (quem toca a raiz é o baixo)
const Em9 = [55, 59, 62, 66], Am9 = [55, 59, 60, 64], Cmaj9 = [52, 55, 59, 62]; // G B D F# / G B C E / E G B D

// ---------------------------------------------------------------- BOSSA: liquid; Mi menor e Lá menor, Rhodes na batida da bossa, flauta que canta, baixo que rola
const PB = [[0, Em9], [32, Am9]], acB = i => naHora(PB, i), RB = [28, 28, 33, 33]; // E1, E1, A1, A1
const bossa = {
  kick: [G('Dois', '8.........8.....', '8.........8.....', '8.........8.....', '8.........8.....'), G('Rola', '8.........8.....', '8.........8..4..', '8.........8.....', '8.........8.4.4.'), G('Meio', '8...............', '8...............', '8...............', '8.......8.......'), G('Sobe', '8...8...8...8...', '8...8...8...8...', '8.8.8.8.8.8.8.8.', '8888888888888888')],
  clap: [G('Junto', '....6.......6...', '....6.......6...', '....6.......6...', '....6.......6...'), G('Raro', '............6...', '............6...', '............6...', '............6...'), G('Eco', '....6.......6...', '....6.......6..3', '....6.......6...', '....6.......6.3.'), G('Virada', '................', '................', '................', '....4...4.5.5678')],
  snare: [G('Back', '....8.......8...', '....8.......8...', '....8.......8...', '....8.......8...'), G('Fantasma', '....8..2.2..8..2', '....8..2.2..8...', '....8..2.2..8..2', '....8..2.2..8.3.'), G('Meio', '........8.......', '........8.......', '........8.......', '........8.....4.'), G('Rufo', '................', '4...4...4...4...', '4.4.4.4.4.4.4.4.', '5555666677778888')],
  hat: [G('8ths', '5.3.5.3.5.3.5.3.', '5.3.5.3.5.3.5.3.', '5.3.5.3.5.3.5.3.', '5.3.5.3.5.3.5.3.'), G('Off', '..5...5...5...5.', '..5...5...5...5.', '..5...5...5...5.', '..5...5...5...5.'), G('Leve', '3.2.3.2.3.2.3.2.', '3.2.3.2.3.2.3.2.', '3.2.3.2.3.2.3.2.', '3.2.3.2.3.2.3.2.'), G('Balanço', '5.35.3.55.35.3.5', '5.35.3.55.35.3.5', '5.35.3.55.35.3.5', '5.35.3.55.35.3.5')],
  ohat: [G('Off', '..........5.....', '..........5.....', '..........5.....', '..........5.....'), G('Ar', '......5.......5.', '......5.......5.', '......5.......5.', '......5.......5.'), G('Tarde', '...............5', '...............5', '...............5', '...............5'), G('Longo', '5...............', '................', '5...............', '................')],
  tom: [TM('Atabaque', '..m..h....m..l..', '..m..h....m..l..', '..m..h....m..l..', '..m..h....m.hml.'), TM('Conversa', '......m.h.......', '......m.h.......', '......m.h.......', '......m.h...m.l.'), TM('Grave', 'l.......l.......', 'l.......l.......', 'l.......l.......', 'l.......l...l.l.'), TM('Virada', '................', '................', '................', '......h.hmm.mll.')],
  perc: [P('Prato', { ride: '6...6...6...6...', shaker: '3.4.3.4.3.4.3.4.' }), P('Chocalho', { shaker: '4646464646464646' }), P('Pandeiro', { tamb: '..8...8...8...8.', shaker: '5.4.5.4.5.4.5.4.' }), P('Aro', { rim: '...6..6....6..6.', shaker: '3.4.3.4.3.4.3.4.' })],
  bass: [
    NT('Rola', 64, 'rolo', cada(b => { const r = RB[b]; return [[0, r, 3, 1], [6, r, 1.5, .8], [10, r + 7, 1.5, .85], [13, b % 2 ? r + 10 : r + 12, 2, .8]] })),
    NT('Longo', 64, 'rolo', cada(b => { const r = RB[b]; return [[0, r, 6, .8], [10, r, 5, .7]] })),
    NT('Anda', 64, 'rolo', cada(b => { const r = RB[b]; return [[0, r, 2, 1], [3, r + 3, 1, .8], [6, r + 7, 2, .85], [10, r + 10, 1, .8], [12, r + 7, 3, .85]] })),
    NT('Pula', 64, 'rolo', cada(b => { const r = RB[b]; return [[0, r, 1, 1], [3, r + 12, .5, .75], [6, r, 1, .9], [10, r, 1, .9], [13, r + 12, .5, .75]] }))],
  sub: [NT('Longo', 64, undefined, [[0, 28, 30], [32, 33, 30]]), NT('Dois', 64, undefined, cada(b => [[0, RB[b], 6], [10, RB[b], 5]])), NT('Pulso', 64, undefined, cada(b => [[0, RB[b], 3], [10, RB[b], 3]])), NT('Segue', 64, undefined, cada(b => [[0, RB[b], 9], [10, RB[b], 5]]))],
  chord: [
    CH('Bossa', 64, 'keys', [...Array(64).keys()].filter(i => BOSSA[i % 16] === 'x').map(i => [i, acB(i), 1.2])),
    CH('Longo', 64, 'keys', [[0, Em9, 14], [16, Em9, 14], [32, Am9, 14], [48, Am9, 14]]),
    CH('Piano', 64, 'piano', [0, 1, 2, 3].flatMap(b => [[b * 16, acB(b * 16), 3], [b * 16 + 3, acB(b * 16), 2], [b * 16 + 6, acB(b * 16), 3], [b * 16 + 10, acB(b * 16), 2], [b * 16 + 13, acB(b * 16), 3]])),
    CH('Toque', 64, 'keys', [0, 1, 2, 3].flatMap(b => [[b * 16 + 6, acB(b * 16), 2]]))],
  pad: [CH('Cordas', 64, 'strings', [[0, [59, 66, 74], 32], [32, [60, 64, 71], 32]]), CH('Quente', 64, 'warm', [[0, Em9, 32], [32, Am9, 32]]), CH('Coro', 64, 'choir', [[0, [55, 62, 71], 32], [32, [57, 64, 72], 32]]), CH('Sobe', 64, 'swell', [[0, Em9, 64]])],
  arp: [
    NT('Gotas', 64, 'pluck', rep4(k => [[3, 83, .4, 1.3], [6, 79, .4, 1], [10, k < 2 ? 78 : 79, .4, 1.15]])),
    NT('Marimba', 64, 'marimba', rep4(k => [[0, 76, .4], [3, 79, .4, .7], [6, k < 2 ? 78 : 76, .4, .85]])),
    NT('Dedilhado', 64, 'balafon', [...Array(64).keys()].filter(i => BOSSA[i % 16] === 'x').map((i, k) => { const c = acB(i); return [i, c[[3, 1, 2, 0, 2][k % 5]] + 12, .3, k % 5 ? .8 : 1.05] })),
    NT('Eco', 64, 'pluck', rep4(k => [[2, 83, .4, 1.3], [5, 83, .4, .9], [8, k < 2 ? 78 : 79, .4, 1.1]]))],
  lead: [
    NT('Flauta', 64, 'soul', [[0, 79, 3, .45], [4, 78, 1, .4], [6, 76, 4, .42], [12, 74, 2, .38], [32, 76, 3, .45], [36, 79, 1, .4], [38, 81, 4, .42], [44, 79, 2, .38]]),
    NT('Voz', 64, 'vchop', [[2, 76, .5], [6, 79, .5], [34, 76, .5], [38, 72, .5]]),
    NT('Coro', 64, 'coro', [[0, 71, 14, 1.35], [0, 74, 14, 1.35], [32, 72, 14, 1.35], [32, 76, 14, 1.35]]),
    NT('Frase', 64, 'soul', rep4(k => [[0, 83, .6, .45], [2, 81, .6, .4], [4, 79, 2, .42]].concat(k === 3 ? [[10, 76, 2, .4]] : [])))],
  fx: [FXS('Riser', 64, 1), FXS('Impact', 64, 3), FXS('Down', 64, 2), FXS('Reverse', 64, 4)]
};
const bossaM = [
  { bars: 8, lanes: { hat: 2, perc: 1, pad: 0, chord: 1 } },
  { bars: 8, lanes: { kick: 2, hat: 2, perc: 1, pad: 0, chord: 0, sub: 0, fx: 0 } },
  { bars: 16, lanes: { kick: 0, snare: 1, clap: 0, hat: 0, perc: 0, tom: 0, bass: 0, sub: 1, chord: 0, lead: 0 } },
  { bars: 8, lanes: { hat: 2, pad: 0, chord: 1, arp: 1, lead: 1, fx: 2 } },
  { bars: 4, lanes: { kick: 3, snare: 3, pad: 3, chord: 0, fx: 0 } },
  { bars: 12, lanes: { kick: 1, snare: 1, clap: 2, hat: 3, ohat: 0, perc: 2, tom: 0, bass: 0, sub: 1, chord: 0, pad: 0, lead: 0, fx: 1 } },
  { bars: 8, lanes: { kick: 0, snare: 0, hat: 1, perc: 1, bass: 1, sub: 0, chord: 1, pad: 1 } }
];

// ---------------------------------------------------------------- SAMBA: mais percussão brasileira; Mi menor e Dó, atabaque e surdo nas congas, pandeiro, baixo que anda
const PS = [[0, Em9], [32, Cmaj9]], acS = i => naHora(PS, i), RS = [28, 28, 36, 36]; // E1, E1, C2, C2
const samba = {
  kick: bossa.kick,
  clap: bossa.clap,
  snare: bossa.snare,
  hat: bossa.hat,
  ohat: bossa.ohat,
  tom: [TM('Surdo', '....l.......L...', '....l.......L...', '....l.......L...', '....l.......L.l.'), TM('Atabaque', 'h..m..h...m.h...', 'h..m..h...m.h...', 'h..m..h...m.h...', 'h..m..h...m.hml.'), TM('Roda', '..m..h.l..m..h..', '..m..h.l..m..h..', '..m..h.l..m..h..', '..m..h.l..m.hmll'), TM('Virada', '................', '................', '................', 'h.hhm.mmm.llllLL')],
  perc: [P('Pandeiro', { tamb: '6979697969796979' }), P('Tamborim', { rim: '5.55.5.55.5.5.55', shaker: '3.4.3.4.3.4.3.4.' }), P('Prato', { ride: '4...4...4...4...', shaker: '3434343434343434' }), P('Tudo', { tamb: '6979697969796979', rim: '7.77.7.7........', ride: '5.......5.......' })],
  bass: [
    NT('Anda', 64, 'rolo', cada(b => { const r = RS[b]; return [[0, r, 2, 1], [3, r + 7, 1, .8], [6, r + 12, 1, .8], [8, r, 1.5, .9], [11, r + 7, 1, .8], [14, r + 10, 1.5, .8]] })),
    NT('Rola', 64, 'rolo', cada(b => { const r = RS[b]; return [[0, r, 3, 1], [6, r, 1.5, .8], [10, r + 7, 1.5, .85], [13, r + 12, 2, .8]] })),
    NT('Longo', 64, 'rolo', cada(b => { const r = RS[b]; return [[0, r, 6, .8], [10, r, 5, .7]] })),
    NT('Pula', 64, 'rolo', cada(b => { const r = RS[b]; return [[0, r, 1, 1], [3, r + 12, .5, .75], [6, r, 1, .9], [10, r, 1, .9], [13, r + 12, .5, .75]] }))],
  sub: [NT('Longo', 64, undefined, [[0, 28, 30], [32, 36, 30]]), NT('Dois', 64, undefined, cada(b => [[0, RS[b], 6], [10, RS[b], 5]])), NT('Pulso', 64, undefined, cada(b => [[0, RS[b], 3], [10, RS[b], 3]])), NT('Segue', 64, undefined, cada(b => [[0, RS[b], 9], [10, RS[b], 5]]))],
  chord: [
    CH('Piano', 64, 'piano', [...Array(64).keys()].filter(i => 'x..x..x...x.x...'[i % 16] === 'x').map(i => [i, acS(i), 1.2])),
    CH('Rhodes', 64, 'keys', [0, 1, 2, 3].flatMap(b => [[b * 16, acS(b * 16), 6], [b * 16 + 10, acS(b * 16), 5]])),
    CH('Bossa', 64, 'keys', [...Array(64).keys()].filter(i => BOSSA[i % 16] === 'x').map(i => [i, acS(i), 1.2])),
    CH('Longo', 64, 'keys', [[0, Em9, 30], [32, Cmaj9, 30]])],
  pad: [CH('Cordas', 64, 'strings', [[0, [59, 66, 74], 32], [32, [59, 64, 71], 32]]), CH('Quente', 64, 'warm', [[0, Em9, 32], [32, Cmaj9, 32]]), CH('Coro', 64, 'choir', [[0, [55, 62, 71], 32], [32, [55, 64, 71], 32]]), CH('Sobe', 64, 'swell', [[0, Em9, 64]])],
  arp: [
    NT('Dedilhado', 64, 'balafon', [...Array(64).keys()].filter(i => 'x.xx.x.xx.x.x.xx'[i % 16] === 'x').map((i, k) => { const c = acS(i); return [i, c[[3, 1, 2, 0, 2, 1][k % 6]] + 12, .3, [1, .6, .8, .6, .7, .6][k % 6]] })),
    NT('Gotas', 64, 'pluck', rep4(k => [[3, 83, .4, 1.3], [6, 79, .4, 1], [10, k < 2 ? 78 : 76, .4, 1.15]])),
    NT('Marimba', 64, 'marimba', rep4(k => [[0, 76, .4], [3, 79, .4, .7], [6, k < 2 ? 78 : 76, .4, .85], [10, 74, .4, .7]])),
    NT('Eco', 64, 'pluck', rep4(k => [[2, 83, .4, 1.3], [5, 83, .4, .9], [8, k < 2 ? 78 : 76, .4, 1.1]]))],
  lead: [
    NT('Flauta', 64, 'soul', rep4(k => [[0, 83, .6, .45], [2, 81, .6, .4], [4, 79, 1, .42], [6, 76, 1, .4], [8, k % 2 ? 74 : 78, 4, .42]])),
    NT('Voz', 64, 'vchop', [[2, 79, .5], [6, 76, .5], [34, 79, .5], [38, 81, .5]]),
    NT('Coro', 64, 'coro', [[0, 71, 14, 1.35], [0, 74, 14, 1.35], [32, 71, 14, 1.35], [32, 76, 14, 1.35]]),
    NT('Pergunta', 64, 'soul', [[0, 79, 3, .45], [4, 81, 1, .4], [6, 83, 4, .42], [32, 81, 3, .45], [36, 79, 1, .4], [38, 76, 6, .42]])],
  fx: bossa.fx
};
const sambaM = [
  { bars: 8, lanes: { tom: 1, perc: 0 } },
  { bars: 8, lanes: { kick: 2, tom: 1, perc: 0, pad: 1, chord: 3, sub: 0, fx: 0 } },
  { bars: 16, lanes: { kick: 1, snare: 1, clap: 0, hat: 0, perc: 1, tom: 0, bass: 0, sub: 1, chord: 0, lead: 0 } },
  { bars: 8, lanes: { tom: 1, perc: 0, pad: 0, chord: 1, arp: 0, lead: 3, fx: 2 } },
  { bars: 4, lanes: { kick: 3, snare: 3, tom: 3, pad: 3, fx: 0 } },
  { bars: 12, lanes: { kick: 1, snare: 1, clap: 2, hat: 3, perc: 3, tom: 1, bass: 0, sub: 1, chord: 0, pad: 0, lead: 0, fx: 1 } },
  { bars: 8, lanes: { kick: 0, snare: 0, hat: 0, perc: 0, tom: 0, bass: 2, sub: 0, chord: 3 } }
];

// ================================================================ segunda tentativa (o dono gostou mais da Bossa e pediu mais pesada e mais séria):
// mesma base, com acordes graves e fechados, baixo sem pulos para cima, sub mais presente, caixa mais firme e menos brilho por cima
const EmL = [50, 55, 59, 66], AmL = [48, 52, 55, 59]; // D G B F# / C E G B: Mi menor e Lá menor com nona, na região grave
const PN = [[0, EmL], [32, AmL]], acN = i => naHora(PN, i);
const firme = {
  snare: [G('Back', '....9.......9...', '....9.......9...', '....9.......9...', '....9.......9...'), G('Fantasma', '....9..3.3..9..3', '..3.9..3.3..9...', '....9..3.3..9..3', '..3.9..3.3..9.4.'), G('Meio', '........9.......', '........9.......', '........9.......', '........9.....5.'), G('Rufo', '................', '4...4...4...4...', '5.5.5.5.5.5.5.5.', '6666777788889999')],
  clap: [G('Junto', '....7.......7...', '....7.......7...', '....7.......7...', '....7.......7...'), G('Raro', '............7...', '............7...', '............7...', '............7...'), G('Eco', '....7.......7...', '....7.......7..3', '....7.......7...', '....7.......7.3.'), G('Virada', '................', '................', '................', '....4...4.5.5678')],
  bass: [
    NT('Rola', 64, 'rolo', cada(b => { const r = RB[b]; return [[0, r, 4, 1], [6, r, 2, .85], [10, r, 2, .9], [13, b % 2 ? r - 2 : r + 3, 2.5, .8]] })),
    NT('Longo', 64, 'rolo', cada(b => { const r = RB[b]; return [[0, r, 8, .85], [10, r, 5, .75]] })),
    NT('Anda', 64, 'rolo', cada(b => { const r = RB[b]; return [[0, r, 3, 1], [4, r + 3, 1.5, .8], [6, r, 2, .9], [10, r + 7, 2, .85], [13, r + 5, 2.5, .8]] })),
    NT('Batida', 64, 'rolo', cada(b => { const r = RB[b]; return [[0, r, 1.5, 1.1], [6, r, 1, .9], [10, r, 1.5, 1], [14, r, 1, .85]] }))],
  sub: [NT('Longo', 64, undefined, [[0, 28, 30], [32, 33, 30]]), NT('Dois', 64, undefined, cada(b => [[0, RB[b], 7], [10, RB[b], 6]])), NT('Pulso', 64, undefined, cada(b => [[0, RB[b], 4], [10, RB[b], 4]])), NT('Segue', 64, undefined, cada(b => [[0, RB[b], 9], [10, RB[b], 5]]))],
  chord: [
    CH('Bossa', 64, 'keys', [...Array(64).keys()].filter(i => BOSSA[i % 16] === 'x').map(i => [i, acN(i), 1.2])),
    CH('Longo', 64, 'keys', [[0, EmL, 14], [16, EmL, 14], [32, AmL, 14], [48, AmL, 14]]),
    CH('Eco', 64, 'dub', [0, 1, 2, 3].flatMap(b => [[b * 16 + 3, acN(b * 16), .9], [b * 16 + 6, acN(b * 16), .6], [b * 16 + 10, acN(b * 16), .9], [b * 16 + 14, acN(b * 16), .6]])),
    CH('Toque', 64, 'keys', [0, 1, 2, 3].flatMap(b => [[b * 16 + 6, acN(b * 16), 2]]))],
  pad: [CH('Cordas', 64, 'strings', [[0, [47, 54, 59, 62], 32], [32, [48, 55, 60, 64], 32]]), CH('Escuro', 64, 'juno', [[0, [40, 50, 55, 59], 32], [32, [45, 48, 55, 59], 32]]), CH('Coro', 64, 'choir', [[0, [43, 47, 55, 62, 66], 32], [32, [45, 48, 57, 64, 67], 32]]), CH('Sobe', 64, 'swell', [[0, EmL, 64]])],
  arp: [
    NT('Gotas', 64, 'pluck', rep4(k => [[3, 71, .4, 1.3], [6, 67, .4, 1], [10, k < 2 ? 66 : 64, .4, 1.15]])),
    NT('Marimba', 64, 'marimba', rep4(k => [[0, 64, .4, 1.2], [3, 67, .4, .9], [6, k < 2 ? 66 : 64, .4, 1]])),
    NT('Dedilhado', 64, 'balafon', [...Array(64).keys()].filter(i => BOSSA[i % 16] === 'x').map((i, k) => { const c = acN(i); return [i, c[[3, 1, 2, 0, 2][k % 5]] + 12, .3, k % 5 ? .9 : 1.15] })),
    NT('Eco', 64, 'pluck', rep4(k => [[2, 71, .4, 1.3], [5, 71, .4, .9], [8, k < 2 ? 66 : 67, .4, 1.1]]))],
  lead: [
    NT('Flauta', 64, 'soul', [[0, 67, 3, .36], [4, 66, 1, .32], [6, 64, 4, .34], [12, 62, 2, .3], [32, 64, 3, .36], [36, 67, 1, .32], [38, 69, 4, .34], [44, 67, 2, .3]]),
    NT('Voz', 64, 'vchop', [[2, 64, .5, .7], [6, 67, .5, .7], [34, 64, .5, .7], [38, 60, .5, .7]]),
    NT('Coro', 64, 'coro', [[0, 59, 14, 1.35], [0, 62, 14, 1.35], [32, 60, 14, 1.35], [32, 64, 14, 1.35]]),
    NT('Frase', 64, 'soul', rep4(k => [[0, 71, .6, .36], [2, 69, .6, .32], [4, 67, 2, .34]].concat(k === 3 ? [[10, 64, 2, .32]] : [])))]
};
// ---------------------------------------------------------------- NOTURNA: a Bossa mais grave e mais séria; mesma bateria, caixa firme, teclas graves, flauta uma oitava abaixo
const noturna = Object.assign({}, bossa, firme, { perc: [bossa.perc[0], bossa.perc[1], P('Pandeiro', { tamb: '..6...6...6...6.', shaker: '4.3.4.3.4.3.4.3.' }), bossa.perc[3]] });
// ---------------------------------------------------------------- PESADA: a Bossa com bateria pesada, bumbo que rola, mais compressão e menos melodia
const pesada = Object.assign({}, noturna, {
  kick: [G('Rola', '9.........9.....', '9.........9..5..', '9.........9.....', '9.........9.5.5.'), G('Dois', '9.........9.....', '9.........9.....', '9.........9.....', '9.........9.....'), G('Meio', '9...............', '9...............', '9...............', '9.......9.......'), G('Sobe', '9...9...9...9...', '9...9...9...9...', '9.9.9.9.9.9.9.9.', '9999999999999999')],
  hat: [G('16ths', '5353535353535353', '5353535353535353', '5353535353535353', '5353535353535355'), G('8ths', '6.4.6.4.6.4.6.4.', '6.4.6.4.6.4.6.4.', '6.4.6.4.6.4.6.4.', '6.4.6.4.6.4.6.4.'), G('Off', '..6...6...6...6.', '..6...6...6...6.', '..6...6...6...6.', '..6...6...6...6.'), G('Balanço', '5.35.3.55.35.3.5', '5.35.3.55.35.3.5', '5.35.3.55.35.3.5', '5.35.3.55.35.3.5')],
  tom: [TM('Grave', 'l.......l.......', 'l.......l.......', 'l.......l.......', 'l.......l...l.l.'), TM('Atabaque', '..m..h....m..l..', '..m..h....m..l..', '..m..h....m..l..', '..m..h....m.hml.'), TM('Surdo', '....l.......L...', '....l.......L...', '....l.......L...', '....l.......L.l.'), TM('Virada', '................', '................', '................', 'h.hhm.mmm.llllLL')]
});
const noturnaM = [
  { bars: 8, lanes: { hat: 2, perc: 1, pad: 1, chord: 1 } },
  { bars: 8, lanes: { kick: 2, hat: 2, perc: 1, pad: 1, chord: 0, sub: 0, fx: 0 } },
  { bars: 16, lanes: { kick: 0, snare: 1, clap: 0, hat: 0, perc: 0, tom: 0, bass: 0, sub: 1, chord: 0, lead: 0 } },
  { bars: 8, lanes: { hat: 2, pad: 0, chord: 1, arp: 1, lead: 2, fx: 2 } },
  { bars: 4, lanes: { kick: 3, snare: 3, pad: 3, chord: 0, fx: 0 } },
  { bars: 12, lanes: { kick: 1, snare: 1, clap: 0, hat: 3, perc: 0, tom: 0, bass: 0, sub: 1, chord: 0, pad: 1, lead: 0, fx: 1 } },
  { bars: 8, lanes: { kick: 0, snare: 0, hat: 1, perc: 1, bass: 1, sub: 0, chord: 1, pad: 1 } }
];
const pesadaM = [
  { bars: 8, lanes: { hat: 2, tom: 0, pad: 1, chord: 2 } },
  { bars: 8, lanes: { kick: 2, hat: 2, tom: 0, pad: 1, chord: 2, sub: 0, fx: 0 } },
  { bars: 16, lanes: { kick: 0, snare: 1, clap: 0, hat: 1, perc: 1, tom: 0, bass: 3, sub: 1, chord: 0 } },
  { bars: 8, lanes: { hat: 2, pad: 1, chord: 1, lead: 2, fx: 2 } },
  { bars: 4, lanes: { kick: 3, snare: 3, tom: 3, pad: 3, fx: 0 } },
  { bars: 12, lanes: { kick: 0, snare: 1, clap: 0, hat: 0, perc: 0, tom: 2, bass: 0, sub: 1, chord: 2, pad: 1, lead: 2, fx: 1 } },
  { bars: 8, lanes: { kick: 1, snare: 0, hat: 1, tom: 0, bass: 3, sub: 0, chord: 1 } }
];
const cenas = m => [m[0].lanes, m[2].lanes, m[3].lanes, m[5].lanes]; // as 4 cenas prontas: começo, groove, break e pico
const DIR = {
  bossa: { p: bossa, bpm: 174, swing: .02, sc: .35, kit: 2, musica: bossaM, snd: { bass: { type: 'rolo' }, chord: { type: 'keys' }, pad: { type: 'strings' }, arp: { type: 'pluck' }, lead: { type: 'soul' } }, mix: { kick: -1.8, clap: 2.9, snare: -5.7, hat: 14.1, ohat: 11.1, tom: 2.7, perc: 9.9, bass: -2, sub: -4.2, chord: 4.9, pad: 3.7, arp: 8.6, lead: 5.8, fx: -3.7 } /* caixa +1,5 dB sobre a conta */ },
  noturna: { p: noturna, bpm: 174, swing: .02, sc: .4, kit: 2, musica: noturnaM, snd: { bass: { type: 'rolo' }, chord: { type: 'keys' }, pad: { type: 'strings' }, arp: { type: 'pluck' }, lead: { type: 'soul' } }, mix: { kick: -.4, clap: 1.5, snare: -5.6, hat: 14.1, ohat: 11.1, tom: 2.7, perc: 9, bass: -2.8, sub: -2.5, chord: 5.1, pad: .2, arp: 7.4, lead: 9.9, fx: -3.7 } /* mais pesada: bumbo +1, caixa +2,5 e sub +2 dB sobre a conta */ },
  pesada: { p: pesada, bpm: 174, swing: 0, sc: .5, kit: 6, musica: pesadaM, snd: { bass: { type: 'rolo' }, chord: { type: 'keys' }, pad: { type: 'juno' }, arp: { type: 'pluck' }, lead: { type: 'coro' } }, mix: { kick: 2.9, clap: 4.4, snare: -6.2, hat: 8.8, ohat: 11.1, tom: 3.7, perc: 9, bass: -.9, sub: -2.5, chord: 6.9, pad: -.3, arp: 7.4, lead: 13.5, fx: -3.7 } /* mais pesada: bumbo +1, caixa +2,5 e sub +2 dB sobre a conta */ },
  samba: { p: samba, bpm: 172, swing: .04, sc: .35, kit: 1, musica: sambaM, snd: { bass: { type: 'rolo' }, chord: { type: 'piano' }, pad: { type: 'strings' }, arp: { type: 'balafon' }, lead: { type: 'soul' } }, mix: { kick: -1.7, clap: 2.2, snare: -3.5, hat: 13.1, ohat: 11.1, tom: 4.5, perc: 11.9, bass: -2.6, sub: -4.7, chord: 7.6, pad: 3.7, arp: 11.3, lead: 6.4, fx: -3.6 } /* caixa +1,5 dB sobre a conta; Ride como na Bossa */ }
};
export async function novo(id) {
  const d = DIR[id], g = await genreJson('dnb'); g.genre = 'dnb-' + id; g.kit = d.kit; g.musica = d.musica; g.mix = d.mix;
  Object.assign(g.style, { bpm: d.bpm, swing: d.swing, p: d.p, scenes: cenas(d.musica) }); g.style.snd.sc = d.sc; g.style.snd.tom = Object.assign({}, g.style.snd.tom, { smp: 1 });
  Object.assign(g.style.snd, d.snd); // timbre de um loop novo, criado do zero no editor
  for (const l in d.p) for (const q of d.p[l]) if (q.syn === undefined) delete q.syn;
  return g;
}
if (process.argv[1] && process.argv[1].endsWith('dnb-novo.mjs')) process.stdout.write(JSON.stringify(await novo(process.argv[2] || 'bossa')) + '\n');
