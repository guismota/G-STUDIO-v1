// Tabelas das linhas sem tela e sem áudio, usadas pelos dois lados (1.7.10.8): o motor precisa do tipo e do volume de
// fábrica de cada instrumento e das cenas prontas (prévia dos gêneros); a tela acrescenta nome, cor e alturas
// (TYPES, em state/session.js). kind: drum quando não diz nada.
const LANE_T={
 kick:{vol:.9},
 clap:{vol:.55},
 snare:{vol:.5},
 hat:{vol:.42},
 ohat:{vol:.34},
 tom:{vol:.5},
 perc:{vol:.38},
 bass:{vol:.8,kind:'note'},
 sub:{vol:.72,kind:'note'},
 chord:{vol:.5,kind:'note'},
 pad:{vol:.42,kind:'note'},
 arp:{vol:.42,kind:'note'},
 lead:{vol:.4,kind:'note'},
 fx:{vol:.38,kind:'fx'},
 smp:{vol:.8},
 loopa:{vol:.8,kind:'loop'}
};
// cenas prontas: intro, groove, pico e break
const DEF_SCENES=[
 {kick:0,hat:0,perc:0,sub:0,pad:0},
 {kick:0,clap:0,hat:1,ohat:0,perc:1,bass:0,sub:0,chord:0,arp:0},
 {kick:1,clap:1,snare:1,hat:2,ohat:1,tom:0,perc:2,bass:1,sub:0,chord:1,pad:1,arp:1,lead:0},
 {sub:2,chord:3,pad:2,arp:2,lead:2,fx:0}];
export { DEF_SCENES, LANE_T };
