// Afterparty novo (chave solomun), só para o motor em C++ (C3, rodada 3): composições originais, loops de até 64 passos, em duas direções.
// Tom de hoje: Fá sustenido menor. Amanhecer: 122 BPM, bateria B (quente). Pista: 124 BPM, bateria E. Congas gravadas nos toms, como hoje.
// O gênero do site (src/genres/solomun.js) continua igual.
// Uso: node native/engine/data/solomun-novo.mjs amanhecer|pista > arquivo.json
import { genreJson } from '../tools/genre-json.mjs';
import { G, P, TM, NT, CH, FXS, bar, naHora } from './ajudas.mjs';

const rep4 = f => [0, 1, 2, 3].flatMap(k => f(k).map(([s, ...r]) => [k * 16 + s, ...r]));
// Fá# menor: F# G# A B C# D E. Acordes sem a fundamental (quem toca a raiz é o baixo)
const Fm9 = [57, 61, 64, 68], Dmaj9 = [54, 57, 61, 64], Bm9 = [57, 61, 62, 66], Cm7 = [56, 59, 61, 64], Esus = [52, 57, 59, 64], Fm = [54, 57, 61], D = [54, 57, 62], E = [56, 59, 64];

// ---------------------------------------------------------------- AMANHECER: emotivo, | F#m9 | Dmaj9 | Bm9 | C#m7 |, baixo rolando, sino que chove, melodia longa
const PA = [[0, Fm9], [16, Dmaj9], [32, Bm9], [48, Cm7]], acA = i => naHora(PA, i), RA = [30, 26, 35, 37]; // raízes: F#1, D1, B1, C#2
const rolA = (k, r) => [[2, r, .45, 1], [3, r + 12, .4, .6], [6, r, .45, .9], [7, r, .4, .55], [10, r, .45, 1], [11, r + 7, .4, .6], [14, r, .45, .9], [15, r + 12, .4, k === 3 ? .8 : .55]];
const am = {
  kick: [G('4x4', '8...8...8...8...', '8...8...8...8...', '8...8...8...8...', '8...8...8...8...'), G('Rola', '8...8...8...8...', '8...8...8...8.3.', '8...8...8...8...', '8...8...8..38.3.'), G('Meio', '8.......8.......', '8.......8.......', '8.......8.......', '8.......8...8.5.'), G('Sobe', '8...8...8...8...', '8...8...8...8...', '8...8...8.8.8.8.', '8.8.8.8.88888888')],
  clap: [G('Tarde', '....7........7..', '....7........7..', '....7........7..', '....7........7.4'), G('2 & 4', '....7.......7...', '....7.......7...', '....7.......7...', '....7.......7..3'), G('Empurra', '....7...3...7...', '....7...3...7...', '....7...3...7...', '....7...3.3.7.4.'), G('Virada', '................', '................', '................', '....5...4.5.5678')],
  snare: [G('Estalo', '......5.......5.', '......5.......5.', '......5.......5.', '......5.....3.5.'), G('Fantasma', '..2...5...2...5.', '..2...5...2...5.', '..2...5...2...5.', '..2...5...2.3.5.'), G('Raro', '............5...', '............5...', '............5...', '............5.3.'), G('Rufo', '................', '2...2...2...2...', '3.3.3.3.3.3.3.3.', '4444555566667777')],
  hat: [G('Balanço', '3.6.3.663.6.3.63', '3.6.3.663.6.3.63', '3.6.3.663.6.3.63', '3.6.3.663.6.3.64'), G('Off', '..6...6...6...6.', '..6...6...6...6.', '..6...6...6...6.', '..6...6...6...65'), G('16ths', '3636363636363636', '3636363636363636', '3636363636363636', '3636363636363747'), G('Ar', '..5.......5.....', '..5.......5.....', '..5.......5.....', '..5.......5...4.')],
  ohat: [G('Off', '..6...6...6...6.', '..6...6...6...6.', '..6...6...6...6.', '..6...6...6...6.'), G('Respira', '......6.......6.', '......6.......6.', '......6.......6.', '......6.......6.'), G('Tarde', '...............6', '...............6', '...............6', '.......5.......6'), G('Lavagem', '6...............', '6...............', '6...............', '6.......5.......')],
  tom: [TM('Tribal', '..h.m..h..m.h.l.', '..h.m..h..m.h.l.', '..h.m..h..m.h.l.', '..h.m..h.hm.hml.'), TM('Conga', 'h.m.h..m.h.m..l.', 'h.m.h..m.h.m..l.', 'h.m.h..m.h.m..l.', 'h.m.h..m.hhm.ml.'), TM('Grave', 'm.....l...m...l.', 'm.....l...m...l.', 'm.....l...m...l.', 'm.....l...m.l.l.'), TM('Virada', '................', '................', '................', '......h.hmm.mll.')],
  perc: [P('Chocalho', { shaker: '4646464646464646', rim: '..........6.....' }), P('Condução', { ride: '5.3.5.3.5.3.5.3.', shaker: '3.4.3.4.3.4.3.4.' }), P('Aro', { rim: '..7..7....7..7..', shaker: '4.5.4.5.4.5.4.5.' }), P('Bongô', { bh: ['..4..4....4..4..', '..4..4..2.4..4..'], bl: '.......5......5.', shaker: '2.3.2.3.2.3.2.3.' })],
  bass: [
    NT('Rolante', 64, 'moog', [0, 1, 2, 3].flatMap(b => bar(b, rolA(b, RA[b])))),
    NT('Segue', 64, 'moog', [0, 1, 2, 3].flatMap(b => bar(b, [[0, RA[b], 1.5, 1], [3, RA[b], .5, .7], [6, RA[b] + 12, .5, .8], [8, RA[b], 1, .9], [11, RA[b] + 7, .5, .7], [14, RA[b], .5, .8]]))),
    NT('Funk', 64, 'moog', [0, 1, 2, 3].flatMap(b => bar(b, [[0, RA[b], 1, 1.1], [3, RA[b] + 12, .5, .8], [4, RA[b], .5, .7], [6, RA[b] + 3, 1, .9], [8, RA[b] + 7, .5, .8], [10, RA[b], 1, 1], [11, RA[b] + 10, .5, .7], [14, RA[b] + 7, 1, .9]]))),
    NT('Longo', 64, 'moog', [0, 1, 2, 3].flatMap(b => bar(b, [[0, RA[b], 6, 1], [6, RA[b], 2, .7], [10, RA[b], 4, .9]])))],
  sub: [NT('Contra', 64, undefined, [0, 1, 2, 3].flatMap(b => bar(b, [[2, RA[b], 1.5], [6, RA[b], 1.5], [10, RA[b], 1.5], [14, RA[b], 1.5]]))), NT('Longo', 64, undefined, [0, 1, 2, 3].flatMap(b => bar(b, [[0, RA[b], 15]]))), NT('Pulso', 64, undefined, [0, 1, 2, 3].flatMap(b => bar(b, [[2, RA[b], 1], [3, RA[b], .5], [6, RA[b], 1], [7, RA[b], .5], [10, RA[b], 1], [11, RA[b], .5], [14, RA[b], 1], [15, RA[b], .5]]))), NT('Segue', 64, undefined, [0, 1, 2, 3].flatMap(b => bar(b, [[0, RA[b], 3], [6, RA[b], 2], [10, RA[b], 2]])))],
  chord: [
    CH('Teclas', 64, 'keys', [0, 1, 2, 3].flatMap(b => [[b * 16, acA(b * 16), 3], [b * 16 + 6, acA(b * 16), 1.5], [b * 16 + 10, acA(b * 16), 4]])),
    CH('Eco', 64, 'dub', [0, 1, 2, 3].flatMap(b => [[b * 16 + 3, acA(b * 16), .9], [b * 16 + 8, acA(b * 16), .5], [b * 16 + 11, acA(b * 16), .9]])),
    CH('Piano', 64, 'piano', [0, 1, 2, 3].flatMap(b => [[b * 16, acA(b * 16), 6], [b * 16 + 7, acA(b * 16), 2], [b * 16 + 10, acA(b * 16), 5]])),
    CH('Stab', 64, 'super', [0, 1, 2, 3].flatMap(b => [[b * 16, acA(b * 16).slice(0, 3), .4], [b * 16 + 3, acA(b * 16).slice(0, 3), .4], [b * 16 + 6, acA(b * 16).slice(0, 3), .9]]))],
  pad: [CH('Amanhecer', 64, 'juno', [0, 1, 2, 3].map(b => [b * 16, [RA[b] + 12, ...acA(b * 16)], 16])), CH('Ar', 64, 'warm', [[0, Fm9, 16], [16, Dmaj9, 16], [32, Bm9, 16], [48, Cm7, 16]]), CH('Cordas', 64, 'strings', [[0, Fm, 16], [16, D, 16], [32, [54, 59, 62], 16], [48, [56, 61, 64], 16]]), CH('Sobe', 64, 'swell', [[0, Fm9, 32], [32, Bm9, 32]])],
  arp: [
    NT('Chuva', 64, 'bell', [...Array(32).keys()].filter(i => 'x..x..x.x..x..x.'[i % 16] === 'x' || i >= 16 && 'x..x..x.x..x..x.'[(i + 3) % 16] === 'x').map((i, k) => { const s = i * 2, c = acA(s); return [s, c[(k * 2) % 4] + 12, .5, k % 3 ? .7 : 1] })),
    NT('Corrente', 64, 'pluck', [...Array(64).keys()].map((i, k) => { const c = acA(i); return [i, [c[0], c[1], c[2], c[3], c[2], c[1], c[3], c[2]][k % 8] + 12, .45, [1, .55, .75, .55][k % 4]] })),
    NT('Sobe', 64, 'pluck', [...Array(32).keys()].map(i => { const c = acA(i * 2); return [i * 2, c[i % 4] + 12 * (1 + (i >> 2) % 2), 1.4, i % 4 ? .7 : 1] })),
    NT('Gotas', 64, 'bell', [[2, 85, .4], [7, 80, .4, .7], [18, 81, .4], [23, 78, .4, .7], [34, 83, .4], [39, 78, .4, .7], [50, 80, .4], [55, 85, .4, .7]])],
  lead: [
    NT('Canto', 64, 'soul', [[0, 73, 6], [6, 76, 2], [8, 73, 6], [16, 74, 10], [26, 73, 4], [32, 71, 6], [38, 74, 2], [40, 73, 6], [48, 68, 6], [54, 71, 2], [56, 73, 7]]),
    NT('Metal', 64, 'fm', rep4(k => [[0, 73, .5], [2, 76, .5, .8], [3, 78, 1], [6, 73, .5, .8], [8, k % 2 ? 74 : 69, .5], [10, 71, 1, .9], [14, k === 3 ? 76 : 73, .5, .8]])),
    NT('Voz', 64, 'vchop', [[2, 73, .5], [10, 76, .5], [18, 74, .5], [34, 73, .5], [42, 71, .5], [50, 68, .5], [58, 73, .5]]),
    NT('Sino', 64, 'fm', rep4(k => [[0, 78, .6, 1.2], [3, 76, .6, 1], [6, 73, .6, 1.1], [10, [76, 74, 74, 76][k], .6, 1], [13, 73, .6, .9]]))],
  fx: [FXS('Riser', 64, 1), FXS('Impact', 64, 3), FXS('Down', 64, 2), FXS('Reverse', 64, 4)]
};
const amM = [
  { bars: 4, lanes: { kick: 0, hat: 3, perc: 0, pad: 1 } },
  { bars: 4, lanes: { kick: 0, hat: 0, ohat: 0, perc: 0, bass: 0, pad: 1 } },
  { bars: 8, lanes: { kick: 1, clap: 0, snare: 0, hat: 0, ohat: 0, tom: 0, perc: 2, bass: 0, sub: 0, chord: 1, arp: 0 } },
  { bars: 8, lanes: { kick: 1, clap: 0, snare: 1, hat: 0, ohat: 0, tom: 1, perc: 3, bass: 0, sub: 0, chord: 0, pad: 1, arp: 1 } },
  { bars: 4, lanes: { perc: 0, pad: 0, chord: 2, arp: 3, lead: 0, fx: 2 } },
  { bars: 4, lanes: { kick: 2, snare: 3, pad: 3, chord: 2, arp: 1, lead: 0, fx: 0 } },
  { bars: 8, lanes: { kick: 1, clap: 2, snare: 1, hat: 0, ohat: 1, tom: 1, perc: 1, bass: 0, sub: 0, chord: 0, pad: 0, arp: 1, lead: 1, fx: 1 } },
  { bars: 4, lanes: { kick: 1, clap: 0, snare: 0, hat: 2, ohat: 0, tom: 0, perc: 3, bass: 2, sub: 2, chord: 1, pad: 1, arp: 0, lead: 3 } },
  { bars: 4, lanes: { kick: 0, hat: 3, perc: 0, pad: 1, arp: 3 } }
];

// ---------------------------------------------------------------- PISTA: escuro e hipnótico, riff metálico, congas tribais, baixo de serra que rola
const PP = [[0, Fm9], [32, Dmaj9], [48, Esus]], acP = i => naHora(PP, i), RP = [30, 30, 26, 28]; // F#1, F#1, D1, E1
const pis = {
  kick: [G('4x4', '9...9...9...9...', '9...9...9...9...', '9...9...9...9...', '9...9...9...9...'), G('Rola', '9...9...9...9.3.', '9...9...9...9...', '9...9...9...9.3.', '9...9...9..39.4.'), G('Meio', '9.......9.......', '9.......9.......', '9.......9.......', '9.......9...9.6.'), G('Some', '9...............', '................', '9...............', '9...9...9.9.9999')],
  clap: [G('Tarde', '....8........8..', '....8........8..', '....8........8..', '....8........8.5'), G('2 & 4', '....8.......8...', '....8.......8...', '....8.......8...', '....8.......8..4'), G('Empurra', '....8...4...8...', '....8...4...8...', '....8...4...8...', '....8...4.4.8.5.'), G('Virada', '................', '................', '........4...5...', '6.6.7.7.88889999')],
  snare: [G('Estalo', '......6.......6.', '......6.......6.', '......6.......6.', '......6.....4.6.'), G('Fantasma', '..4..5....4..5..', '..4..5....4..5..', '..4..5....4..5..', '..4..5....4.5.67'), G('Raro', '..............6.', '..............6.', '..............6.', '..........4...6.'), G('Rufo', '3...3...3...3...', '3.3.3.3.3.3.3.3.', '4444444444444444', '5555666677778899')],
  hat: [G('Groove', '3.6.3.663.6.3.64', '3.6.3.663.6.3.64', '3.6.3.663.6.3.64', '3.6.3.663.6.3.75'), G('Off', '..7...7...7...7.', '..7...7...7...7.', '..7...7...7...7.', '..7...7...7...77'), G('16ths', '4637463746374637', '4637463746374637', '4637463746374637', '4637463746374758'), G('Tique', '.7...7...7...7..', '.7...7...7...7..', '.7...7...7...7..', '.7...7...7..7.7.')],
  ohat: [G('Off', '..7...7...7...7.', '..7...7...7...7.', '..7...7...7...7.', '..7...7...7...7.'), G('Longo', '......7.......7.', '......7.......7.', '......7.......7.', '......7...5...7.'), G('Sinc', '...6.......6....', '...6.......6....', '...6.......6....', '...6...6...6.6..'), G('Lavagem', '..7...7...7...77', '..7...7...7...77', '..7...7...7...77', '..7...7...7.7.77')],
  tom: [TM('Tribal', '..h..m.h..h..m..', '..h..m.h..h.lm..', '..h..m.h..h..m..', '..h..m.hh.h.lml.'), TM('Três', '..m..l..m..l..m.', '.l..m..l..m..l..', 'm..l..m..l..m..l', '..m..l..m..l.mll'), TM('Conga', 'h.m.h..m.h.m..l.', 'h.m.h..m.h.m..l.', 'h.m.h..m.h.m..l.', 'h.m.h..mhh.m.ml.'), TM('Virada', '................', '................', '................', 'h.hhm.mmm.llllLL')],
  perc: [P('Condução', { ride: '6.4.6.4.6.4.6.4.', shaker: '3434343434343434' }), P('Aro', { rim: '..8..8....8..8..', shaker: '4.6.4.6.4.6.4.6.' }), P('Três', { rim: '8..8..8..8..8..8', tamb: '....8.......8...', shaker: '..4...4...4...4.' }), P('Tudo', { ride: '6.4.6.4.6.4.6.4.', rim: '...4......4..4..', cm: '.......5......5.', ch: '..4.......4.....' })],
  bass: [
    NT('Rolante', 64, 'saw', [0, 1, 2, 3].flatMap(b => { const r = RP[b]; return bar(b, [[1, r, .4, .7], [2, r, .45, 1], [3, r + 12, .4, .7], [5, r, .4, .7], [6, r, .45, .95], [7, r + 12, .4, .65], [9, r, .4, .7], [10, r, .45, 1], [11, r + 10, .4, .7], [13, r, .4, .7], [14, r, .45, .95], [15, b === 3 ? r + 2 : r + 7, .4, .75]]) })),
    NT('Stab', 64, 'saw', [0, 1, 2, 3].flatMap(b => { const r = RP[b]; return bar(b, [[3, r, .5, 1.1], [6, r + 7, .3, .8], [7, r, .5, .9], [11, r - 2, .5, 1.1], [14, r + 12, .3, .8]]) })),
    NT('Grave', 64, 'moog', [[0, 30, 3], [3, 30, 1], [6, 33, 2], [10, 37, 2], [14, 30, 1], [16, 30, 3], [19, 30, 1], [22, 33, 2], [26, 37, 2], [30, 28, 1], [32, 26, 3], [35, 26, 1], [38, 33, 2], [42, 38, 2], [46, 26, 1], [48, 28, 3], [51, 28, 1], [54, 35, 2], [58, 32, 2], [62, 28, 1]]),
    NT('Pulso', 64, 'saw', [0, 1, 2, 3].flatMap(b => { const r = RP[b]; return bar(b, [[2, r, .45, 1], [3, r, .4, .6], [6, r, .45, 1], [7, r, .4, .6], [10, r, .45, 1], [11, r, .4, .6], [14, r, .45, 1], [15, r + 12, .4, .7]]) }))],
  sub: [NT('Contra', 64, undefined, [0, 1, 2, 3].flatMap(b => bar(b, [[2, RP[b], 1.5], [6, RP[b], 1.5], [10, RP[b], 1.5], [14, RP[b], 1.5]]))), NT('Longo', 64, undefined, [[0, 30, 30], [32, 26, 14], [48, 28, 14]]), NT('Pulso', 64, undefined, [0, 1, 2, 3].flatMap(b => bar(b, [[0, RP[b], 2], [8, RP[b], 2]]))), NT('Ronco', 64, undefined, [0, 1, 2, 3].flatMap(b => bar(b, [[2, RP[b], 1], [3, RP[b], .5], [6, RP[b], 1], [7, RP[b], .5], [10, RP[b], 1], [11, RP[b], .5], [14, RP[b], 1], [15, RP[b], .5]])))],
  chord: [
    CH('Eco', 64, 'dub', [[3, Fm9, .9], [8, Fm9, .5], [11, Fm9, .8], [19, Fm9, .9], [24, Fm9, .5], [27, Fm9, .8], [35, Dmaj9, .9], [40, Dmaj9, .5], [43, Dmaj9, .8], [51, Esus, .9], [56, Esus, .5], [59, Esus, .8]]),
    CH('Stab', 64, 'super', [0, 1, 2, 3].flatMap(b => { const c = acP(b * 16).slice(0, 3); return [[b * 16, c, .4], [b * 16 + 3, c, .4], [b * 16 + 6, c, .9]] })),
    CH('Órgão', 64, 'orgl', [0, 1, 2, 3].flatMap(b => [[b * 16 + 2, acP(b * 16), .5], [b * 16 + 6, acP(b * 16), .5], [b * 16 + 10, acP(b * 16), .5], [b * 16 + 13, acP(b * 16), .5]])),
    CH('Teclas', 64, 'keys', [[0, Fm9, 6], [7, Fm9, 2], [10, Fm9, 5], [16, Fm9, 6], [23, Fm9, 2], [26, Fm9, 5], [32, Dmaj9, 6], [39, Dmaj9, 2], [42, Dmaj9, 5], [48, Esus, 6], [55, Esus, 2], [58, Esus, 5]])],
  pad: [CH('Escuro', 64, 'juno', [[0, [42, 54, 57, 61], 30], [32, [38, 54, 57, 62], 16], [48, [40, 52, 57, 59], 16]]), CH('Ar', 64, 'warm', [[0, Fm9, 32], [32, Dmaj9, 16], [48, Esus, 16]]), CH('Coro', 64, 'choir', [[0, [54, 61, 69], 64]]), CH('Sobe', 64, 'swell', [[0, Fm9, 64]])],
  arp: [
    NT('Hipno', 64, 'pluck', [...Array(64).keys()].filter(i => 'x.xx.x.xx.x.x.xx'[i % 16] === 'x').map((i, k) => [i, [66, 69, 73, 69, 76][k % 5], .4, [1, .6, .8, .6, .7][k % 5]])),
    NT('Chuva', 64, 'bell', [...Array(64).keys()].filter(i => 'x...x..x..x...x.'[i % 16] === 'x').map((i, k) => { const c = acP(i); return [i, c[(k * 3) % 4] + 24, .5, k % 2 ? .7 : 1] })),
    NT('Baixo', 64, 'pluck', [...Array(64).keys()].filter(i => 'x..x..x.x..x..x.'[i % 16] === 'x').map((i, k) => { const c = acP(i); return [i, [c[0], c[1], c[2], c[1]][k % 4], .5, k % 2 ? .75 : 1] })),
    NT('Gira', 64, 'pluck', [...Array(64).keys()].map((i, k) => { const c = acP(i); return [i, [c[0], c[2], c[3]][k % 3] + 12, .45, [1, .5, .7][k % 3]] }))],
  lead: [
    NT('Metal', 64, 'fm', [[0, 73, .5], [2, 76, .5, .8], [3, 78, 1], [6, 73, .5, .8], [8, 69, .5], [10, 71, 1], [14, 73, .5, .8], [16, 74, .5], [18, 78, .5, .8], [19, 81, 1], [22, 78, .5, .8], [24, 76, .5], [26, 73, 1], [30, 71, .5, .8], [32, 73, .5], [34, 76, .5, .8], [35, 78, 1], [38, 73, .5, .8], [40, 69, .5], [42, 71, 1], [46, 73, .5, .8], [48, 74, .5], [50, 76, .5, .8], [51, 78, 1], [54, 76, .5, .8], [56, 73, .5], [58, 71, 1], [62, 68, .5, .8]]),
    NT('Hipno', 64, 'fm', rep4(k => [[0, 66, .5], [3, 73, .5, .8], [6, 66, .5], [10, k === 3 ? 76 : 64, .5, .9], [13, 73, .5, .8]])),
    NT('Sirene', 64, 'super', [[0, 66, 14], [16, 64, 14], [32, 66, 14], [48, 68, 12]]),
    NT('Voz', 64, 'vchop', [[0, 73, .5], [6, 73, .5], [16, 76, .5], [32, 73, .5], [38, 73, .5], [48, 71, .5]])],
  fx: am.fx
};
const pisM = [
  { bars: 4, lanes: { kick: 0, hat: 3, perc: 1, sub: 0 } },
  { bars: 4, lanes: { kick: 0, hat: 0, ohat: 0, tom: 0, perc: 1, bass: 0, sub: 0 } },
  { bars: 8, lanes: { kick: 1, clap: 0, snare: 0, hat: 0, ohat: 0, tom: 0, perc: 0, bass: 0, sub: 0, chord: 0 } },
  { bars: 8, lanes: { kick: 1, clap: 0, snare: 1, hat: 0, ohat: 0, tom: 2, perc: 3, bass: 0, sub: 0, chord: 0, arp: 0, lead: 1 } },
  { bars: 4, lanes: { perc: 1, pad: 0, chord: 0, arp: 1, lead: 0, fx: 2 } },
  { bars: 4, lanes: { kick: 3, snare: 3, pad: 3, chord: 0, arp: 1, lead: 0, fx: 0 } },
  { bars: 8, lanes: { kick: 1, clap: 2, snare: 1, hat: 2, ohat: 1, tom: 1, perc: 0, bass: 0, sub: 0, chord: 1, pad: 0, arp: 0, lead: 0, fx: 1 } },
  { bars: 4, lanes: { kick: 0, clap: 1, snare: 0, hat: 0, ohat: 3, tom: 0, perc: 3, bass: 1, sub: 3, chord: 3, arp: 3, lead: 2 } },
  { bars: 4, lanes: { kick: 0, hat: 3, perc: 1, sub: 0 } }
];
const cenas = m => [m[0].lanes, m[2].lanes, m[4].lanes, m[6].lanes]; // as 4 cenas prontas: começo, groove, break e pico
const DIR = {
  amanhecer: { p: am, bpm: 122, swing: .05, sc: .45, kit: 1, musica: amM, snd: { bass: { type: 'moog' }, chord: { type: 'keys' }, pad: { type: 'juno' }, arp: { type: 'bell' }, lead: { type: 'soul' } }, mix: { kick: -2.7, clap: 1.7, snare: -.1, hat: 12, ohat: 9.5, tom: 4.7, perc: 10.1, bass: 1.4, sub: -1.4, chord: 9.2, pad: 1.3, arp: 9.8, lead: 2.2, fx: -6 } },
  pista: { p: pis, rolo: true, bpm: 124, swing: .05, sc: .5, kit: 4, musica: pisM, snd: { bass: { type: 'rolo' }, chord: { type: 'dub' }, pad: { type: 'juno' }, arp: { type: 'pluck' }, lead: { type: 'fm' } }, mix: { kick: -1.7, clap: 2.4, snare: -1.1, hat: 11.8, ohat: 8.3, tom: 3.9, perc: 8.1, bass: .1, sub: -.1, chord: 8.7, pad: .8, arp: 9.9, lead: 7.9, fx: -5.8 } },
};
export async function novo(id) {
  const d = DIR[id], g = await genreJson('solomun'); g.genre = 'solomun-' + id; g.kit = d.kit; g.musica = d.musica; g.mix = d.mix;
  Object.assign(g.style, { bpm: d.bpm, swing: d.swing, p: d.p, scenes: cenas(d.musica) }); g.style.snd.sc = d.sc; g.style.snd.tom = Object.assign({}, g.style.snd.tom, { smp: 1 });
  Object.assign(g.style.snd, d.snd); // timbre de um loop novo, criado do zero no editor
  if (d.rolo) for (const q of d.p.bass) q.syn = 'rolo'; // baixo macio (escolha do dono: o anterior era áspero demais)
  for (const l in d.p) for (const q of d.p[l]) if (q.syn === undefined) delete q.syn;
  return g;
}
if (process.argv[1] && process.argv[1].endsWith('solomun-novo.mjs')) process.stdout.write(JSON.stringify(await novo(process.argv[2] || 'amanhecer')) + '\n');
