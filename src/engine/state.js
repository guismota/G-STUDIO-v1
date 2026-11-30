// ---------- estado do motor (parte A2 do motor em C++, 1.7.10.6) ----------
// A cópia que é só do motor: andamento, transporte, ajustes e knobs da saída. As telas nunca leem nem gravam aqui;
// o que muda chega por comando (engine/index.ts) e o que a tela precisa saber sai por evento (transport.state,
// transport.step...). Os valores de partida são os mesmos da tela (app/core/prelude.js), que manda os seus ao abrir.
const ES={
  bpm:124,playing:false,
  step:0,bar:0,barOff:0, // próximo 1/16, compasso e quantos compassos de contagem vieram antes
  nextTime:0,tT0:0,timer:null, // hora do próximo 1/16, hora em que a música começou e o relógio do agendador
  uiQ:[], // posições já agendadas, para avisar a tela na hora em que o som chega
  met:false, // metrônomo do piano roll
  genre:'house',screen:'main',scene:-1, // gênero em uso, tela da sessão (main, free, novo) e cena ativa
  files:null, // depósito dos arquivos de som, entregue pela tela (engine.useFiles)
  user:{}, // loops do usuário de cada linha (patterns.set)
  cfg:{launch:'bar',swing:true,limit:true,mono:false,pvol:1,eco:false,sting:true}, // settings.set
  k:{mv:.8,fv:1,sc:.5}, // volume geral, filtro e Pump
};
export { ES };
