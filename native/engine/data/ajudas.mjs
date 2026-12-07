// Ajudas para escrever os gêneros do motor novo em loops de até 64 passos (4 compassos). Só dados, sem som.
// bateria: um número por 1/16, de 1 (quase nada) a 9 (acento); ponto = silêncio
export const G = (name, ...b) => { const s = b.join('').replace(/\s/g, ''), data = []; [...s].forEach((c, i) => { if (c !== '.') data.push([i, +(+c / 7.5).toFixed(3)]) }); return chk({ name, len: s.length, data }) };
// percussão com vários instrumentos no mesmo loop: { instrumento: [compassos] }
export const PC = { ride: 0, shaker: 1, tamb: 2, rim: 3, ch: 4, cm: 5, cl: 6, bh: 7, bl: 8, cx: 9, log: 10, gu: 11, camp: 12, th: 13, tl: 14 }; // gu, camp, th, tl: güiro, campana e timbales (Cumbia), sintetizados
export const P = (name, o) => { const data = []; let len = 0; for (const k in o) { const s = [].concat(o[k]).join('').replace(/\s/g, ''); len = Math.max(len, s.length); } for (const k in o) { const s = [].concat(o[k]).join('').replace(/\s/g, ''); for (let i = 0; i < len; i++) { const c = s[i % s.length]; if (c !== '.') data.push([i, +(+c / 7.5).toFixed(3), PC[k]]) } } data.sort((a, b) => a[0] - b[0]); return chk({ name, len, data, syn: 'ride909' }) };
export const TM = (name, ...b) => { const s = b.join('').replace(/\s/g, ''), F = { h: 200, m: 150, l: 110 }, data = []; [...s].forEach((c, i) => { const f = F[c.toLowerCase()]; if (f) data.push([i, f, c === c.toLowerCase() ? .8 : 1.15]) }); return chk({ name, len: s.length, data }) };
export const NT = (name, len, syn, n) => chk({ name, len, syn, data: n.map(x => [x[0], x[1], x[2], x[3] ?? 1, x[4] ?? 0]) }); // [passo, nota, duração, força, desliza]
export const CH = (name, len, syn, n) => chk({ name, len, syn, data: n.map(x => [x[0], x[1], x[2], false]) });
export const FXS = (name, len, code, at = 0) => chk({ name, len, data: [[at, code]] });
export function chk(p) { if (![16, 32, 64].includes(p.len)) throw new Error(p.name + ': tamanho ' + p.len); for (const d of p.data) if (d[0] < 0 || d[0] >= p.len) throw new Error(p.name + ': passo ' + d[0]); return p }
export const riff = (bars, list) => bars.flatMap(b => list.map(([s, ...r]) => [b * 16 + s, ...r]));

export const bar = (b, l) => l.map(([s, ...r]) => [b * 16 + s, ...r]);
// um acorde por compasso (ou meio), a partir de uma lista [passo, acorde]: devolve o acorde que vale no passo i
export const naHora = (lista, i) => { let c = lista[0][1]; for (const [p, a] of lista) if (p <= i) c = a; return c };
