// ---------- edição: G-STUDIO para iPad, para Mac/PC ou o site (1.7.9.9) ----------
// Um código só para todas (decisão do dono: caminho A; telas separadas só quando o computador crescer muito). A "ficha"
// abaixo diz o que cada edição mostra: toda função nova que não for igual em todas entra aqui e é consultada com
// hasFeature('nome'). Hoje as três são iguais. Correções valem sempre para todas.
// A edição vem do build (GS_EDITION=web|ipad|desktop; o site é 'web') e também fica no <html data-edition="...">, para
// o CSS poder mudar alguma coisa só numa edição: [data-edition="desktop"] .algo { ... }
const EDITION=typeof __GS_EDITION__!=='undefined'?__GS_EDITION__:'web';
const FEATURES={
  web:{},     // o site (PWA), no iPad e no computador
  ipad:{midiBluetooth:1}, // app nativo do iPad: parear teclado MIDI por Bluetooth (C5c; no Mac é pelo Configuração de Áudio e MIDI)
  desktop:{}, // app nativo de Mac e, depois, Windows
};
const hasFeature=f=>!!(FEATURES[EDITION]||{})[f];
export { EDITION, hasFeature };
