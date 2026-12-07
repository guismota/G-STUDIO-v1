// ---------- edição: G-STUDIO para iPad, para Mac/PC ou o site (1.7.9.9) ----------
// Desde 2026-12-07 o dono escolheu o caminho B: base comum e uma pasta de telas por app (src/apps/ipad, src/apps/mac;
// tools/telas-por-app.mjs). Esta "ficha" continua para diferenças pequenas (mostrar ou esconder uma linha), consultadas
// com hasFeature('nome'); tela de cara diferente vai para a pasta do app. Correções valem sempre para todas.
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
