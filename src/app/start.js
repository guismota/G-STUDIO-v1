import { buildScenes, render, setPlayUI, setScreen, setStyle, syncLanes } from './all.js';
syncLanes(); // o motor recebe as linhas, os loops do usuário e o que está na tela
buildScenes();
setStyle('house');
setScreen('main');
setPlayUI();
render();
