// Afrohouse novo, só para o motor em C++ (C3, rodada 4): composições originais, loops de até 64 passos, em duas direções.
// Tom de hoje: Lá menor. Fogueira: 121 BPM, bateria B (quente). Horizonte: 122 BPM, bateria F (bumbo bem limpo).
// Congas gravadas nos toms e tambor de madeira gravado (logdrum) na percussão, como hoje. O gênero do site (src/genres/afro.js) continua igual.
// Uso: node native/engine/data/afro-novo.mjs fogueira|horizonte > arquivo.json
import { genreJson } from '../tools/genre-json.mjs';
import { G, P, TM, NT, CH, FXS, bar, naHora } from './ajudas.mjs';

const rep4 = f => [0, 1, 2, 3].flatMap(k => f(k).map(([s, ...r]) => [k * 16 + s, ...r]));
// Lá menor: A B C D E F G. Acordes sem a fundamental (quem toca a raiz é o baixo)
const Am9 = [60, 64, 67, 71], Fmaj9 = [57, 60, 64, 67], Dm9 = [53, 57, 60, 64], Em7 = [55, 59, 62, 64], Cmaj9 = [52, 55, 59, 62], Gadd9 = [57, 59, 62, 67];

// ---------------------------------------------------------------- FOGUEIRA: a percussão conduz; congas, madeira, coro, kalimba e baixo redondo
const PF = [[0, Am9], [16, Fmaj9], [32, Dm9], [48, Em7]], acF = i => naHora(PF, i), RF = [33, 29, 38, 28]; // A1, F1, D2, E1
const fog = {
  kick: [G('4x4', '7...7...7...7...', '7...7...7...7...', '7...7...7...7...', '7...7...7...7...'), G('Fundo', '7...7...7...7...', '7...7...7...7.3.', '7...7...7...7...', '7...7...7..37.3.'), G('Meio', '7.......7.......', '7.......7.......', '7.......7.......', '7.......7...7.4.'), G('Sobe', '7...7...7...7...', '7...7...7...7...', '7...7...7.7.7.7.', '7.7.7.7.77777777')],
  clap: [G('Leve', '....6.......6...', '....6.......6...', '....6.......6...', '....6.......6..3'), G('Shuffle', '....6..3....6.3.', '....6..3....6.3.', '....6..3....6.3.', '....6..3..3.6.4.'), G('Raro', '............6...', '............6...', '............6...', '............6.3.'), G('Virada', '................', '................', '................', '....4...4.5.5678')],
  snare: [G('Snap', '......4.......6.', '......4.......6.', '......4.......6.', '......4.....3.6.'), G('Clave', '6..6..6...6.6...', '6..6..6...6.6...', '6..6..6...6.6...', '6..6..6...6.6.4.'), G('Rumba', '6..6...6..6.6...', '6..6...6..6.6...', '6..6...6..6.6...', '6..6...6..6.6.55'), G('Rufo', '................', '3...3...3...3...', '4.4.4.4.4.4.4.4.', '5555666677778888')],
  hat: [G('Swing', '3.5.3.553.5.3.53', '3.5.3.553.5.3.53', '3.5.3.553.5.3.53', '3.5.3.553.5.3.64'), G('16ths', '3535353535353535', '3535353535353535', '3535353535353535', '3535353535353646'), G('Off', '..6...6...6...6.', '..6...6...6...6.', '..6...6...6...6.', '..6...6...6...65'), G('Tique', '5.3.5.3.5.3.5.3.', '5.3.5.3.5.3.5.3.', '5.3.5.3.5.3.5.3.', '5.3.5.3.5.3.5.4.')],
  ohat: [G('Ar', '......6.......6.', '......6.......6.', '......6.......6.', '......6.......6.'), G('Off', '..6...6...6...6.', '..6...6...6...6.', '..6...6...6...6.', '..6...6...6...6.'), G('Tarde', '...5.......5....', '...5.......5....', '...5.......5....', '...5...5...5.5..'), G('Lavagem', '6...............', '6...............', '6...............', '6.......5.......')],
  tom: [TM('Tumba', '..m.m.l...m.H.l.', '..m.m.l...m.h.l.', '..m.m.l...m.H.l.', '..m.m.l.m.m.hml.'), TM('Bongô', 'h.hm..h.h.hm..h.', 'h.hm..h.h.hm..h.', 'h.hm..h.h.hm..h.', 'h.hm..h.hhhm.mh.'), TM('Fala', 'm..l..m...l..m..', 'm..l..m...l..m..', 'm..l..m...l..m..', 'm..l..m...l.mml.'), TM('Virada', '................', '................', '................', '......h.hmm.mll.')],
  perc: [P('Madeira', { log: '..6..6....6..6..', shaker: '2.4.2.4.2.4.2.4.' }), P('Chocalho', { shaker: '5775577557755775', tamb: '....7.......7...' }), P('Bongô', { bh: '6.4..6.46.4..6.4', bl: '...6......6..6..', shaker: '2.3.2.3.2.3.2.3.' }), P('Tudo', { log: ['...6......6..6..', '...6......6..6..', '...6......6..6..', '...6..6...6.66..'], bh: '..5..5....5..5..', shaker: '2424242424242424', cx: '.......5......5.' })],
  bass: [
    NT('Redondo', 64, 'rolo', [0, 1, 2, 3].flatMap(b => { const r = RF[b]; return bar(b, [[2, r, 1.5, 1], [6, r, .5, .7], [7, r + 3, 1, .85], [10, r, 1.5, 1], [14, b === 3 ? r + 2 : r + 7, 1, .8]]) })),
    NT('Rolando', 64, 'rolo', [0, 1, 2, 3].flatMap(b => { const r = RF[b]; return bar(b, [[2, r, .5, 1], [3, r, .5, .6], [6, r, .5, .9], [7, r + 3, .5, .7], [10, r, .5, 1], [11, r + 7, .5, .7], [14, r, .5, .9], [15, r + 12, .5, .6]]) })),
    NT('Longo', 64, 'rolo', [0, 1, 2, 3].flatMap(b => { const r = RF[b]; return bar(b, [[0, r, 6, 1], [7, r + 3, 2, .8], [10, r + 7, 4, .9]]) })),
    NT('Swing', 64, 'rolo', [0, 1, 2, 3].flatMap(b => { const r = RF[b]; return bar(b, [[0, r, .5, 1.1], [3, r, .5, .8], [6, r + 3, .5, .9], [8, r, .3, .7], [10, r - 2, .5, .9], [12, r + 7, .3, .7], [14, r + 5, .5, .8]]) }))],
  sub: [NT('Contra', 64, undefined, [0, 1, 2, 3].flatMap(b => bar(b, [[2, RF[b], 1.5], [6, RF[b], 1.5], [10, RF[b], 1.5], [14, RF[b], 1.5]]))), NT('Longo', 64, undefined, [0, 1, 2, 3].flatMap(b => bar(b, [[0, RF[b], 15]]))), NT('Pulso', 64, undefined, [0, 1, 2, 3].flatMap(b => bar(b, [[2, RF[b], 1], [6, RF[b], 1], [10, RF[b], 1], [14, RF[b], 1]]))), NT('Segue', 64, undefined, [0, 1, 2, 3].flatMap(b => bar(b, [[0, RF[b], 3], [6, RF[b], 2], [10, RF[b], 2]])))],
  chord: [
    CH('Keys', 64, 'keys', [0, 1, 2, 3].flatMap(b => [[b * 16 + 3, acF(b * 16), 2], [b * 16 + 6, acF(b * 16), 2], [b * 16 + 11, acF(b * 16), 3]])),
    CH('Rhodes', 64, 'keys', [0, 1, 2, 3].flatMap(b => [[b * 16 + 2, acF(b * 16), .8], [b * 16 + 7, acF(b * 16), .8], [b * 16 + 10, acF(b * 16), .8], [b * 16 + 15, acF(b * 16), .8]])),
    CH('Piano', 64, 'piano', [0, 1, 2, 3].flatMap(b => [[b * 16, acF(b * 16), 6], [b * 16 + 7, acF(b * 16), 2], [b * 16 + 10, acF(b * 16), 5]])),
    CH('Órgão', 64, 'orgl', [[0, Am9, 14], [16, Fmaj9, 14], [32, Dm9, 14], [48, Em7, 14]])],
  pad: [CH('Coro', 64, 'choir', [[0, [57, 64, 72], 16], [16, [57, 65, 72], 16], [32, [57, 65, 69], 16], [48, [55, 64, 71], 16]]), CH('Quente', 64, 'warm', [[0, Am9, 16], [16, Fmaj9, 16], [32, Dm9, 16], [48, Em7, 16]]), CH('Juno', 64, 'juno', [0, 1, 2, 3].map(b => [b * 16, [RF[b] + 12, ...acF(b * 16)], 16])), CH('Sobe', 64, 'swell', [[0, Am9, 32], [32, Dm9, 32]])],
  arp: [
    NT('Kalimba', 64, 'bell', [...Array(64).keys()].filter(i => 'x..x..x...x..x..'[i % 16] === 'x').map((i, k) => { const c = acF(i); return [i, c[[0, 2, 1, 3, 2][k % 5]] + 12, .4, k % 3 ? .75 : 1] })),
    NT('Gotas', 64, 'bell', [[2, 84, .4], [6, 79, .4, .7], [9, 76, .4, .8], [18, 84, .4], [22, 81, .4, .7], [25, 77, .4, .8], [34, 81, .4], [38, 77, .4, .7], [41, 76, .4, .8], [50, 83, .4], [54, 79, .4, .7], [57, 76, .4, .8]]),
    NT('Marimba', 64, 'pluck', [...Array(64).keys()].filter(i => 'x.xx.x.x..x.x.x.'[i % 16] === 'x').map((i, k) => { const c = acF(i); return [i, [c[0], c[1], c[2], c[3], c[2], c[1]][k % 6] + 12, .45, [1, .6, .8, .6][k % 4]] })),
    NT('Sino', 64, 'bell', [0, 1, 2, 3].flatMap(b => { const c = acF(b * 16); return bar(b, [[0, c[3] + 12, .5, 1], [8, c[2] + 12, .5, .8]]) }))],
  lead: [
    NT('Canto', 64, 'vchop', [[0, 76, .5], [3, 74, .5], [4, 72, .5], [8, 69, .5], [16, 76, .5], [19, 79, .5], [20, 76, .5], [24, 74, .5], [32, 76, .5], [35, 74, .5], [36, 72, .5], [40, 69, .5], [48, 74, .5], [51, 72, .5], [52, 71, .5], [56, 69, .5]]),
    NT('Flauta', 64, 'soul', [[0, 81, 1], [2, 84, .5], [3, 86, 1], [6, 88, 2], [10, 86, .5], [11, 84, .5], [12, 81, 3], [16, 79, 1], [18, 81, 1], [20, 84, 2], [24, 81, 6], [32, 81, 1], [34, 84, .5], [35, 86, 1], [38, 88, 2], [42, 86, .5], [43, 84, .5], [44, 81, 3], [48, 79, 1], [50, 76, 1], [52, 79, 2], [56, 81, 6]]),
    NT('Eco', 64, 'vchop', rep4(k => [[2, 69, .5], [6, 72, .5], [10, 76, .5], [14, k === 3 ? 71 : 74, .5]])),
    NT('Hook', 64, 'fm', rep4(k => [[0, 69, .8, 1.3], [3, 72, .8, 1.1], [6, 76, .8, 1.3], [8, 74, .8, 1.1], [11, 72, .8, 1.1], [14, k === 3 ? 71 : 69, .8, 1.2]]))],
  fx: [FXS('Riser', 64, 1), FXS('Impact', 64, 3), FXS('Down', 64, 2), FXS('Reverse', 64, 4)]
};
const fogM = [
  { bars: 4, lanes: { kick: 0, hat: 3, tom: 0, perc: 1 } },
  { bars: 4, lanes: { kick: 0, hat: 0, tom: 0, perc: 0, sub: 0, pad: 0 } },
  { bars: 8, lanes: { kick: 1, clap: 0, snare: 1, hat: 0, ohat: 0, tom: 0, perc: 0, bass: 0, pad: 0, arp: 0 } },
  { bars: 8, lanes: { kick: 1, clap: 1, snare: 1, hat: 1, ohat: 1, tom: 1, perc: 3, bass: 1, chord: 0, pad: 0, arp: 0, lead: 0 } },
  { bars: 4, lanes: { tom: 2, perc: 0, pad: 0, chord: 3, arp: 1, lead: 1, fx: 2 } },
  { bars: 4, lanes: { kick: 3, snare: 3, tom: 2, pad: 3, arp: 3, lead: 1, fx: 0 } },
  { bars: 8, lanes: { kick: 1, clap: 1, snare: 2, hat: 0, ohat: 1, tom: 0, perc: 3, bass: 0, sub: 1, chord: 1, pad: 0, arp: 0, lead: 1, fx: 1 } },
  { bars: 4, lanes: { kick: 0, clap: 0, snare: 1, hat: 1, ohat: 0, tom: 1, perc: 2, bass: 3, sub: 0, chord: 0, pad: 1, arp: 2, lead: 2 } },
  { bars: 4, lanes: { kick: 0, hat: 3, tom: 0, perc: 1, pad: 0 } }
];

// ---------------------------------------------------------------- HORIZONTE: melódico; piano que respira, cordas, flauta que canta, baixo que rola
const PH = [[0, Am9], [16, Cmaj9], [32, Gadd9], [48, Fmaj9]], acH = i => naHora(PH, i), RH = [33, 36, 31, 29]; // A1, C2, G1, F1
const hor = {
  kick: [G('4x4', '8...8...8...8...', '8...8...8...8...', '8...8...8...8...', '8...8...8...8...'), G('Fundo', '8...8...8...8...', '8...8...8..38...', '8...8...8...8...', '8...8...8..38.3.'), G('Meio', '8.......8.......', '8.......8.......', '8.......8.......', '8.......8...8.5.'), G('Some', '8...............', '................', '8...............', '8...8...8.8.8888')],
  clap: [G('2 & 4', '....6.......6...', '....6.......6...', '....6.......6...', '....6.......6..3'), G('Tarde', '....6........6..', '....6........6..', '....6........6..', '....6........6.3'), G('Empurra', '....6...3...6...', '....6...3...6...', '....6...3...6...', '....6...3.3.6.4.'), G('Virada', '................', '................', '................', '....4...4.5.5678')],
  snare: [G('Clave', '5..5..5...5.5...', '5..5..5...5.5...', '5..5..5...5.5...', '5..5..5...5.5.4.'), G('Snap', '......5.......5.', '......5.......5.', '......5.......5.', '......5.....3.5.'), G('Raro', '............5...', '............5...', '............5...', '............5.3.'), G('Rufo', '................', '3...3...3...3...', '4.4.4.4.4.4.4.4.', '5555666677778888')],
  hat: [G('Balanço', '3.5.3.553.5.3.53', '3.5.3.553.5.3.53', '3.5.3.553.5.3.53', '3.5.3.553.5.3.64'), G('Off', '..6...6...6...6.', '..6...6...6...6.', '..6...6...6...6.', '..6...6...6...65'), G('16ths', '3535353535353535', '3535353535353535', '3535353535353535', '3535353535353646'), G('Ar', '..5.......5.....', '..5.......5.....', '..5.......5.....', '..5.......5...4.')],
  ohat: [G('Off', '..6...6...6...6.', '..6...6...6...6.', '..6...6...6...6.', '..6...6...6...6.'), G('Ar', '......6.......6.', '......6.......6.', '......6.......6.', '......6.......6.'), G('Tarde', '...............6', '...............6', '...............6', '.......5.......6'), G('Lavagem', '6...............', '6...............', '6...............', '6.......5.......')],
  tom: [TM('Conga', 'h.m.h..m.h.m..l.', 'h.m.h..m.h.m..l.', 'h.m.h..m.h.m..l.', 'h.m.h..m.hhm.ml.'), TM('Tumba', '..m.m.l...m.h.l.', '..m.m.l...m.h.l.', '..m.m.l...m.h.l.', '..m.m.l.m.m.hml.'), TM('Grave', 'm.....l...m...l.', 'm.....l...m...l.', 'm.....l...m...l.', 'm.....l...m.l.l.'), TM('Virada', '................', '................', '................', '......h.hmm.mll.')],
  perc: [P('Chocalho', { shaker: '4664466446644664', tamb: '....5.......5...' }), P('Condução', { ride: '5.3.5.3.5.3.5.3.', shaker: '3.4.3.4.3.4.3.4.' }), P('Madeira', { log: '...6......6..6..', shaker: '2.4.2.4.2.4.2.4.' }), P('Bongô', { bh: ['..5..5....5..5..', '..5..5..3.5..5..'], bl: '.......6......6.', shaker: '2.3.2.3.2.3.2.3.' })],
  bass: [
    NT('Rola', 64, 'rolo', [0, 1, 2, 3].flatMap(b => { const r = RH[b]; return bar(b, [[2, r, .45, 1], [3, r + 12, .4, .6], [6, r, .45, .9], [7, r, .4, .55], [10, r, .45, 1], [11, r + 7, .4, .6], [14, r, .45, .9], [15, r + 12, .4, b === 3 ? .8 : .55]]) })),
    NT('Segue', 64, 'rolo', [0, 1, 2, 3].flatMap(b => { const r = RH[b]; return bar(b, [[0, r, 1.5, 1], [3, r, .5, .7], [6, r + 12, .5, .8], [8, r, 1, .9], [11, r + 7, .5, .7], [14, r, .5, .8]]) })),
    NT('Longo', 64, 'rolo', [0, 1, 2, 3].flatMap(b => { const r = RH[b]; return bar(b, [[0, r, 6, 1], [6, r, 2, .7], [10, r, 4, .9]]) })),
    NT('Funk', 64, 'rolo', [0, 1, 2, 3].flatMap(b => { const r = RH[b]; return bar(b, [[0, r, 1, 1.1], [3, r + 12, .5, .8], [4, r, .5, .7], [6, r + 3, 1, .9], [8, r + 7, .5, .8], [10, r, 1, 1], [11, r + 10, .5, .7], [14, r + 7, 1, .9]]) }))],
  sub: [NT('Contra', 64, undefined, [0, 1, 2, 3].flatMap(b => bar(b, [[2, RH[b], 1.5], [6, RH[b], 1.5], [10, RH[b], 1.5], [14, RH[b], 1.5]]))), NT('Longo', 64, undefined, [0, 1, 2, 3].flatMap(b => bar(b, [[0, RH[b], 15]]))), NT('Pulso', 64, undefined, [0, 1, 2, 3].flatMap(b => bar(b, [[2, RH[b], 1], [3, RH[b], .5], [6, RH[b], 1], [7, RH[b], .5], [10, RH[b], 1], [11, RH[b], .5], [14, RH[b], 1], [15, RH[b], .5]]))), NT('Segue', 64, undefined, [0, 1, 2, 3].flatMap(b => bar(b, [[0, RH[b], 3], [6, RH[b], 2], [10, RH[b], 2]])))],
  chord: [
    CH('Piano', 64, 'piano', [0, 1, 2, 3].flatMap(b => [[b * 16, acH(b * 16), 6], [b * 16 + 7, acH(b * 16), 2], [b * 16 + 10, acH(b * 16), 5]])),
    CH('Keys', 64, 'keys', [0, 1, 2, 3].flatMap(b => [[b * 16, acH(b * 16), 3], [b * 16 + 6, acH(b * 16), 1.5], [b * 16 + 10, acH(b * 16), 4]])),
    CH('Eco', 64, 'dub', [0, 1, 2, 3].flatMap(b => [[b * 16 + 3, acH(b * 16), .9], [b * 16 + 8, acH(b * 16), .5], [b * 16 + 11, acH(b * 16), .9]])),
    CH('Toque', 64, 'piano', [0, 1, 2, 3].flatMap(b => [[b * 16 + 2, acH(b * 16), 1], [b * 16 + 5, acH(b * 16), 1], [b * 16 + 10, acH(b * 16), 2]]))],
  pad: [CH('Cordas', 64, 'strings', [[0, [57, 64, 72], 16], [16, [55, 64, 71], 16], [32, [55, 62, 71], 16], [48, [57, 64, 69], 16]]), CH('Coro', 64, 'choir', [[0, [57, 64, 72], 32], [32, [55, 62, 71], 32]]), CH('Ar', 64, 'warm', [[0, Am9, 16], [16, Cmaj9, 16], [32, Gadd9, 16], [48, Fmaj9, 16]]), CH('Sobe', 64, 'swell', [[0, Am9, 32], [32, Gadd9, 32]])],
  arp: [
    NT('Corrente', 64, 'pluck', [...Array(64).keys()].map((i, k) => { const c = acH(i); return [i, [c[0], c[1], c[2], c[3], c[2], c[1], c[3], c[2]][k % 8] + 12, .45, [1, .55, .75, .55][k % 4]] })),
    NT('Kalimba', 64, 'bell', [...Array(64).keys()].filter(i => 'x..x..x.x..x..x.'[i % 16] === 'x').map((i, k) => { const c = acH(i); return [i, c[(k * 2 + (k >> 2)) % 4] + 12, .4, k % 3 ? .75 : 1] })),
    NT('Sobe', 64, 'pluck', [...Array(32).keys()].map(i => { const c = acH(i * 2); return [i * 2, c[i % 4] + 12 * (1 + (i >> 2) % 2), 1.4, i % 4 ? .7 : 1] })),
    NT('Gotas', 64, 'bell', [[2, 84, .4], [7, 79, .4, .7], [18, 83, .4], [23, 79, .4, .7], [34, 83, .4], [39, 81, .4, .7], [50, 81, .4], [55, 76, .4, .7]])],
  lead: [
    NT('Flauta', 64, 'soul', [[0, 76, 6], [6, 79, 2], [8, 76, 6], [16, 79, 6], [22, 81, 2], [24, 79, 6], [32, 74, 6], [38, 76, 2], [40, 74, 6], [48, 72, 6], [54, 74, 2], [56, 76, 7]]),
    NT('Voz', 64, 'vchop', [[2, 76, .5], [10, 79, .5], [18, 76, .5], [26, 74, .5], [34, 74, .5], [42, 71, .5], [50, 72, .5], [58, 76, .5]]),
    NT('Hook', 64, 'fm', rep4(k => [[0, 76, .8, 1.3], [3, 74, .8, 1.1], [6, 72, .8, 1.3], [8, 74, .8, 1], [10, [71, 71, 74, 72][k], .8, 1.2], [13, 69, .8, 1.1]])),
    NT('Canto', 64, 'vchop', rep4(k => [[0, 69, .5], [3, 72, .5], [6, 76, .5], [8, k % 2 ? 74 : 72, .5], [11, 69, .5]]))],
  fx: fog.fx
};
const horM = [
  { bars: 4, lanes: { kick: 0, hat: 3, perc: 0, pad: 2 } },
  { bars: 4, lanes: { kick: 0, hat: 0, ohat: 0, tom: 0, perc: 0, bass: 0, pad: 2 } },
  { bars: 8, lanes: { kick: 1, clap: 0, snare: 0, hat: 0, ohat: 0, tom: 0, perc: 1, bass: 0, sub: 0, chord: 0, arp: 1 } },
  { bars: 8, lanes: { kick: 1, clap: 1, snare: 0, hat: 0, ohat: 0, tom: 1, perc: 3, bass: 0, sub: 0, chord: 1, pad: 0, arp: 0, lead: 0 } },
  { bars: 4, lanes: { perc: 0, pad: 1, chord: 3, arp: 3, lead: 0, fx: 2 } },
  { bars: 4, lanes: { kick: 2, snare: 3, pad: 3, chord: 0, arp: 2, lead: 0, fx: 0 } },
  { bars: 8, lanes: { kick: 1, clap: 2, snare: 0, hat: 2, ohat: 0, tom: 0, perc: 2, bass: 3, sub: 0, chord: 0, pad: 0, arp: 0, lead: 0, fx: 1 } },
  { bars: 4, lanes: { kick: 1, clap: 0, snare: 1, hat: 0, ohat: 1, tom: 2, perc: 3, bass: 1, sub: 2, chord: 1, pad: 2, arp: 1, lead: 2 } },
  { bars: 4, lanes: { kick: 0, hat: 3, perc: 0, pad: 2, arp: 3 } }
];
const cenas = m => [m[0].lanes, m[2].lanes, m[4].lanes, m[6].lanes]; // as 4 cenas prontas: começo, groove, break e pico
const DIR = {
  fogueira: { p: fog, bpm: 121, swing: .12, sc: .3, kit: 1, musica: fogM, snd: { bass: { type: 'rolo' }, chord: { type: 'keys' }, pad: { type: 'choir' }, arp: { type: 'bell' }, lead: { type: 'vchop' } }, mix: { kick: -3.2, clap: 2.7, snare: -3.9, hat: 13.4, ohat: 9.4, tom: 6.7, perc: 6.7, bass: .4, sub: -3.8, chord: 4.6, pad: 5.2, arp: 9.2, lead: -.7, fx: -5.7 } /* afro: percussão +2 dB, bumbo -1,5 dB sobre a conta */ },
  horizonte: { p: hor, bpm: 122, swing: .1, sc: .35, kit: 5, musica: horM, snd: { bass: { type: 'rolo' }, chord: { type: 'piano' }, pad: { type: 'strings' }, arp: { type: 'pluck' }, lead: { type: 'soul' } }, mix: { kick: -1.3, clap: 5.6, snare: -.2, hat: 14.8, ohat: 10.9, tom: 6.4, perc: 11.5, bass: .7, sub: -1.6, chord: 9.4, pad: 4.1, arp: 9, lead: -1.3, fx: -5.6 } /* afro: percussão +2 dB, bumbo -1,5 dB sobre a conta */ },
};
export async function novo(id) {
  const d = DIR[id], g = await genreJson('afro'); g.genre = 'afro-' + id; g.kit = d.kit; g.musica = d.musica; g.mix = d.mix;
  Object.assign(g.style, { bpm: d.bpm, swing: d.swing, p: d.p, scenes: cenas(d.musica) }); g.style.snd.sc = d.sc; g.style.snd.tom = Object.assign({}, g.style.snd.tom, { smp: 1 });
  Object.assign(g.style.snd, d.snd); // timbre de um loop novo, criado do zero no editor
  for (const l in d.p) for (const q of d.p[l]) if (q.syn === undefined) delete q.syn;
  return g;
}
if (process.argv[1] && process.argv[1].endsWith('afro-novo.mjs')) process.stdout.write(JSON.stringify(await novo(process.argv[2] || 'fogueira')) + '\n');
