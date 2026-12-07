// Ponto de entrada do G-STUDIO.
import './app/all.js'; // todos os módulos do app, na ordem original
import 'virtual:gstudio-debug'; // gancho de teste window.__gs (só em desenvolvimento e teste)
import { IS_NATIVE } from './platform/native.js';
// app de Mac (edição Mac/PC dentro do app nativo): o motor em C++ toca, e o de JavaScript fica calado (C4d). No app de
// teste, a chave Motor: antigo (src/debug-motor.js) ainda deixa comparar com o motor antigo.
// (__GS_EDITION__ direto: no build do site a condição vira falsa já na montagem e este arquivo nem entra)
if(typeof __GS_EDITION__!=='undefined'&&__GS_EDITION__==='desktop'&&IS_NATIVE&&!(import.meta.env.MODE!=='production'&&localStorage.getItem('gs_teste_motor')==='antigo'&&window.GS_MOTOR_AUTO!==1))
  import('./platform/motor-nativo.js').then(m=>m.iniciarMotorNativo()).catch(e=>{console.error('motor em C++ não ligou',e)});

