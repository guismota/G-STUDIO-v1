// Cumbia nova, só para o motor em C++ (C3, rodada 7): composições originais, loops de até 64 passos, em duas direções.
// Vertente escolhida pelo dono: cumbia villera (Argentina). Sons próprios do gênero, feitos no motor: güiro, campana e timbales (Perc),
// teclado solo com vibrato e "bend" de rodinha (Lead, timbre "cumbia"), órgão no contratempo, baixo em tumbao e congas gravadas.
// Cadência andaluza: Lá menor, Sol, Fá, Mi (um compasso cada). Barrio: 98 BPM, bateria B. Bailanta: 102 BPM, bateria C, mais pesada.
// Uso: node native/engine/data/cumbia-novo.mjs barrio|bailanta > arquivo.json
import { genreJson } from '../tools/genre-json.mjs';
import { G, P, TM, NT, CH, FXS, bar } from './ajudas.mjs';

const cada = f => [0, 1, 2, 3].flatMap(b => bar(b, f(b))); // um compasso por vez (b = número do compasso)
const AC = [[57, 60, 64], [55, 59, 62], [53, 57, 60], [52, 56, 59]]; // Am, G, F, E
const R = [33, 31, 29, 28], Q = [40, 38, 36, 35]; // raiz (A1 G1 F1 E1) e quinta
const acordes = (pos, dur, oit = 0) => cada(b => pos.map(s => [s, AC[b].map(n => n + oit), dur])).map(([s, c, d]) => [s, c, d]);

// ---------------------------------------------------------------- BARRIO: a villera clássica; güiro e campana conduzem, órgão no contratempo, teclado que canta e dobra a nota
const barrio = {
  kick: [G('Bombo', '8.......8.......', '8.......8.......', '8.......8.......', '8.......8.......'), G('Pique', '8.....5.8.......', '8.....5.8.......', '8.....5.8.......', '8.....5.8...5...'), G('Reto', '8...8...8...8...', '8...8...8...8...', '8...8...8...8...', '8...8...8...8...'), G('Dobrado', '8..5....8..5....', '8..5....8..5....', '8..5....8..5....', '8..5....8..5.5..')],
  clap: [G('Contra', '..6...6...6...6.', '..6...6...6...6.', '..6...6...6...6.', '..6...6...6...6.'), G('2 e 4', '....7.......7...', '....7.......7...', '....7.......7...', '....7.......7...'), G('Raro', '............7...', '............7...', '............7...', '............7...'), G('Virada', '................', '................', '................', '....5...5.6.6789')],
  snare: [G('Contra', '..5...5...5...5.', '..5...5...5...5.', '..5...5...5...5.', '..5...5...5...5.'), G('Back', '....6.......6...', '....6.......6...', '....6.......6...', '....6.......6...'), G('Raro', '..............5.', '..............5.', '..............5.', '..........5...5.'), G('Rufo', '................', '4...4...4...4...', '5.5.5.5.5.5.5.5.', '6666777788889999')],
  hat: [G('Leve', '..4...4...4...4.', '..4...4...4...4.', '..4...4...4...4.', '..4...4...4...4.'), G('8ths', '4.3.4.3.4.3.4.3.', '4.3.4.3.4.3.4.3.', '4.3.4.3.4.3.4.3.', '4.3.4.3.4.3.4.3.'), G('Tique', '.4...4...4...4..', '.4...4...4...4..', '.4...4...4...4..', '.4...4...4...4..'), G('Pouco', '..4.............', '..4.............', '..4.............', '..4.......4.....')],
  ohat: [G('Contra', '..5...5...5...5.', '..5...5...5...5.', '..5...5...5...5.', '..5...5...5...5.'), G('Tarde', '......5.......5.', '......5.......5.', '......5.......5.', '......5.......5.'), G('Um', '5...............', '................', '5...............', '................'), G('Sobe', '..5...5...5...55', '..5...5...5...55', '..5...5...5...55', '..5...5...5...55')],
  tom: [TM('Tumbao', 'm..mh.l.m..mh.l.', 'm..mh.l.m..mh.l.', 'm..mh.l.m..mh.l.', 'm..mh.l.m..mh.lm'), TM('Marcha', '..h...hh..h...hh', '..h...hh..h...hh', '..h...hh..h...hh', '..h...hh..h.hhml'), TM('Aberto', 'h.m.l.m.h.m.l.m.', 'h.m.l.m.h.m.l.m.', 'h.m.l.m.h.m.l.m.', 'h.m.l.m.h.m.l.m.'), TM('Repique', '................', '................', '................', 'hhmmhhmmllmmhhLL')],
  perc: [
    P('Güiro', { gu: '9.669.669.669.66' }),
    P('Campana', { gu: '9.669.669.669.66', camp: '8...6...8...6...' }),
    P('Timbal', { gu: '9.669.669.669.66', th: ['................', '..............7.', '................', '....7.7.8.8.9999'], tl: ['................', '...............7', '................', '........7.7.....'] }),
    P('Tudo', { gu: '9.669.669.669.66', camp: '8.6.8.6.8.6.8.6.', th: '..............7.' })],
  bass: [
    NT('Tumbao', 64, 'rolo', cada(b => [[0, R[b], 2.5, 1], [3, R[b], .8, .8], [4, Q[b], 2.5, .95], [8, R[b], 2.5, 1], [11, R[b], .8, .8], [12, Q[b], 2.5, .95]])),
    NT('Passo', 64, 'rolo', cada(b => [[0, R[b], 1.6, 1], [4, Q[b], 1.6, .9], [8, R[b] + 12, 1.6, .9], [12, Q[b], 1.6, .9]])),
    NT('Villero', 64, 'rolo', cada(b => [[0, R[b], 2.6, 1.05], [3, R[b], .7, .8], [6, Q[b], 1.5, .95], [8, R[b], 2.6, 1], [11, R[b], .7, .8], [14, b === 3 ? 32 : Q[b], 1.5, .95]])),
    NT('Longo', 64, 'rolo', cada(b => [[0, R[b], 7, 1], [8, Q[b], 7, .9]]))],
  sub: [NT('Raiz', 64, undefined, cada(b => [[0, R[b], 15]])), NT('Pulso', 64, undefined, cada(b => [[0, R[b], 3], [8, R[b], 3]])), NT('Quinta', 64, undefined, cada(b => [[0, R[b], 7], [8, Q[b], 7]])), NT('Bumbo', 64, undefined, cada(b => [[0, R[b], 2], [8, R[b], 2]]))],
  chord: [
    CH('Chucu', 64, 'orgl', acordes([2, 6, 10, 14], .9)),
    CH('Contra', 64, 'orgl', acordes([2, 3, 6, 10, 11, 14], .5)),
    CH('Piano', 64, 'piano', acordes([0, 3, 6, 8, 11, 14], 1)),
    CH('Longo', 64, 'orgl', acordes([0, 8], 7))],
  pad: [CH('Cordas', 64, 'strings', acordes([0], 15)), CH('Quente', 64, 'warm', acordes([0], 15)), CH('Coro', 64, 'choir', acordes([0], 15)), CH('Sobe', 64, 'swell', acordes([0], 15))],
  arp: [
    NT('Viola', 64, 'pluck', cada(b => [0, 2, 3, 6, 8, 10, 11, 14].map((s, k) => [s, AC[b][[0, 1, 2, 1, 0, 1, 2, 1][k]] + 12, .5, k % 2 ? .75 : 1]))),
    NT('Arpejo', 64, 'pluck', cada(b => [0, 4, 8, 12].map((s, k) => [s, AC[b][k % 3] + 12, 1.5, .9]))),
    NT('Marimba', 64, 'marimba', cada(b => [2, 6, 10, 14].map((s, k) => [s, AC[b][(k + 1) % 3] + 12, .4, 1]))),
    NT('Gotas', 64, 'pluck', cada(b => [[3, AC[b][2] + 12, .5, 1], [11, AC[b][1] + 12, .5, .8]]))],
  lead: [
    NT('Solo', 64, 'cumbia', [
      [0, 81, 3, 1.1], [3, 79, .5], [4, 77, .5], [5, 76, 1.5], [8, 74, .5], [9, 76, .5], [10, 77, 1], [12, 76, 3],
      [16, 74, 3, 1.1], [19, 72, .5], [20, 71, .5], [21, 74, 1.5], [24, 79, .5], [25, 77, .5], [26, 76, 1], [28, 74, 3],
      [32, 72, 3, 1.1], [35, 74, .5], [36, 76, .5], [37, 77, 1.5], [40, 76, .5], [41, 74, .5], [42, 72, 1], [44, 69, 3],
      [48, 68, 2, 1.1], [50, 69, .5], [51, 71, 1], [53, 72, 1], [54, 71, .5], [55, 69, .5], [56, 68, 4, 1.1], [60, 64, 3]]),
    NT('Resposta', 64, 'cumbia', cada(b => [[0, AC[b][2] + 12, 1.5, 1.1], [2, AC[b][1] + 12, .5], [3, AC[b][0] + 12, 2], [8, AC[b][1] + 12, 1, 1.1], [10, AC[b][0] + 12, 3]])),
    NT('Trino', 64, 'cumbia', cada(b => [[0, AC[b][2] + 12, .25], [1, AC[b][2] + 13, .25], [2, AC[b][2] + 12, .25], [3, AC[b][2] + 13, .25], [4, AC[b][2] + 12, 2, 1.1], [8, AC[b][1] + 12, .5], [10, AC[b][0] + 12, 3, 1.1]])),
    NT('Longo', 64, 'cumbia', cada(b => [[0, AC[b][2] + 12, 6, 1.1], [8, AC[b][1] + 12, 6, 1, 1]]))],
  fx: [FXS('Riser', 64, 1), FXS('Impact', 64, 3), FXS('Down', 64, 2), FXS('Reverse', 64, 4)]
};
const barrioM = [
  { bars: 4, lanes: { tom: 0, perc: 1 } },
  { bars: 8, lanes: { kick: 0, clap: 0, tom: 0, perc: 1, bass: 0, chord: 0 } },
  { bars: 8, lanes: { kick: 0, clap: 0, hat: 0, tom: 0, perc: 1, bass: 0, chord: 0, lead: 0 } },
  { bars: 4, lanes: { tom: 2, perc: 0, pad: 0, arp: 0, lead: 1, fx: 2 } },
  { bars: 8, lanes: { kick: 1, clap: 0, hat: 0, tom: 0, perc: 2, bass: 2, chord: 1, lead: 0, fx: 1 } },
  { bars: 4, lanes: { kick: 0, tom: 0, perc: 0, bass: 0, chord: 0, lead: 3 } }
];

// ---------------------------------------------------------------- BAILANTA: a villera mais pesada e eletrônica dos anos 2000; bumbo reto, teclado agudo e insistente, timbales
const bailanta = Object.assign({}, barrio, {
  kick: [G('Reto', '9...9...9...9...', '9...9...9...9...', '9...9...9...9...', '9...9...9...9...'), G('Bombo', '9.......9.......', '9.......9.......', '9.......9.......', '9.......9.......'), G('Pique', '9.....6.9.......', '9.....6.9.......', '9.....6.9.......', '9.....6.9...6...'), G('Sobe', '9...9...9...9...', '9...9...9...9...', '9.9.9.9.9.9.9.9.', '9999999999999999')],
  bass: [
    NT('Villero', 64, 'rolo', cada(b => [[0, R[b], 2.6, 1.05], [3, R[b], .7, .8], [6, Q[b], 1.5, .95], [8, R[b], 2.6, 1], [11, R[b], .7, .8], [14, b === 3 ? 32 : Q[b], 1.5, .95]])),
    NT('Tumbao', 64, 'rolo', cada(b => [[0, R[b], 2.5, 1], [3, R[b], .8, .8], [4, Q[b], 2.5, .95], [8, R[b], 2.5, 1], [11, R[b], .8, .8], [12, Q[b], 2.5, .95]])),
    NT('Oitavas', 64, 'rolo', cada(b => [[0, R[b], 1.5, 1], [2, R[b] + 12, 1, .8], [4, R[b], 1.5, 1], [6, R[b] + 12, 1, .8], [8, R[b], 1.5, 1], [10, R[b] + 12, 1, .8], [12, Q[b], 1.5, .95], [14, R[b] + 12, 1, .8]])),
    NT('Longo', 64, 'rolo', cada(b => [[0, R[b], 7, 1], [8, Q[b], 7, .9]]))],
  chord: [
    CH('Stab', 64, 'super', acordes([2, 6, 10, 14], .4)),
    CH('Chucu', 64, 'orgl', acordes([2, 6, 10, 14], .9)),
    CH('Contra', 64, 'super', acordes([2, 3, 6, 10, 11, 14], .3)),
    CH('Longo', 64, 'orgl', acordes([0, 8], 7))],
  lead: [
    NT('Grito', 64, 'cumbia', cada(b => [[0, AC[b][0] + 24, 1, 1.1], [2, AC[b][0] + 24, .5], [3, AC[b][2] + 12, .5], [4, AC[b][0] + 24, 2, 1.1], [8, AC[b][1] + 24, 1, 1.1], [10, AC[b][0] + 24, .5], [11, AC[b][2] + 12, 3]])),
    NT('Solo', 64, 'cumbia', barrio.lead[0].data.map(([s, n, d, v, sl]) => [s, n, d, v, sl])),
    NT('Trino', 64, 'cumbia', cada(b => [[0, AC[b][2] + 12, .25], [1, AC[b][2] + 13, .25], [2, AC[b][2] + 12, .25], [3, AC[b][2] + 13, .25], [4, AC[b][2] + 12, 2, 1.1], [8, AC[b][1] + 12, .5], [10, AC[b][0] + 12, 3, 1.1]])),
    NT('Sirene', 64, 'cumbia', [[0, 88, 6, 1.1], [8, 89, 6, 1, 1], [16, 88, 14, 1, 1], [32, 88, 6, 1.1], [40, 86, 6, 1, 1], [48, 88, 14, 1, 1]])]
});
const bailantaM = [
  { bars: 4, lanes: { perc: 2, lead: 3 } },
  { bars: 8, lanes: { kick: 1, clap: 0, tom: 0, perc: 1, bass: 0, chord: 1 } },
  { bars: 8, lanes: { kick: 0, clap: 0, hat: 0, tom: 0, perc: 3, bass: 0, chord: 0, lead: 0 } },
  { bars: 4, lanes: { tom: 1, perc: 2, pad: 0, lead: 2, fx: 2 } },
  { bars: 8, lanes: { kick: 0, clap: 1, hat: 1, tom: 0, perc: 3, bass: 2, chord: 0, lead: 1, fx: 1 } },
  { bars: 4, lanes: { kick: 2, tom: 0, perc: 1, bass: 0, chord: 1, lead: 0 } }
];

const cenas = m => [m[1].lanes, m[2].lanes, m[3].lanes, m[4].lanes]; // as 4 cenas prontas: começo, groove, break e pico
const DIR = {
  barrio: { p: barrio, bpm: 98, swing: .06, sc: .1, kit: 1, musica: barrioM, snd: { bass: { type: 'rolo' }, chord: { type: 'orgl' }, pad: { type: 'strings' }, arp: { type: 'pluck' }, lead: { type: 'cumbia' } }, mix: { kick: .7, clap: 2.2, snare: -5.5, hat: 17.2, ohat: 10, tom: 5, perc: -.5, bass: -4.3, sub: -4, chord: 5.2, pad: 4.1, arp: 11.7, lead: -.8, fx: -6.6 } /* teclado solo +1,5 e güiro +1 dB sobre a conta; Caixa, Open hat e Sub (fora da música) por estimativa */ },
  bailanta: { p: bailanta, bpm: 102, swing: .04, sc: .15, kit: 2, musica: bailantaM, snd: { bass: { type: 'rolo' }, chord: { type: 'super' }, pad: { type: 'strings' }, arp: { type: 'pluck' }, lead: { type: 'cumbia' } }, mix: { kick: .2, clap: 2.4, snare: -5.5, hat: 16.9, ohat: 10, tom: 2.6, perc: -.9, bass: -2.4, sub: -4, chord: 4.7, pad: 4.2, arp: 11.7, lead: -.9, fx: -6.5 } /* mais pesada: bumbo +1 e baixo +1 sobre a conta; teclado +1,5 e güiro +1; Caixa, Open hat, Sub e Arp por estimativa */ }
};
export async function novo(id) {
  const d = DIR[id], g = await genreJson('cumbia'); g.genre = 'cumbia-' + id; g.kit = d.kit; g.musica = d.musica; g.mix = d.mix;
  Object.assign(g.style, { bpm: d.bpm, swing: d.swing, p: d.p, scenes: cenas(d.musica) }); g.style.snd.sc = d.sc; g.style.snd.tom = Object.assign({}, g.style.snd.tom, { smp: 1 });
  Object.assign(g.style.snd, d.snd); // timbre de um loop novo, criado do zero no editor
  for (const l in d.p) for (const q of d.p[l]) if (q.syn === undefined) delete q.syn;
  return g;
}
if (process.argv[1] && process.argv[1].endsWith('cumbia-novo.mjs')) process.stdout.write(JSON.stringify(await novo(process.argv[2] || 'barrio')) + '\n');
