import { LN, STYLES, bpm, cols, getPat, sceneOn, scenes, style } from '../app/all.js';
// ---------- Prévia do projeto (1.7.10): a sessão em miniatura, desenhada em canvas ----------
// Vai dentro do arquivo .gstudio (aparece ao abrir o arquivo) e, no app de Mac, vira o ícone do arquivo no Finder.
// Desenha o que está na tela agora: as linhas com os pads que estão tocando acesos, as cenas, o gênero e o BPM.
const TW=640,TH=400;
function rr(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
function fitText(g,t,w){if(g.measureText(t).width<=w)return t;while(t.length>1&&g.measureText(t+'…').width>w)t=t.slice(0,-1);return t+'…'}
// name: nome do projeto (opcional). Devolve o canvas da prévia (640 x 400).
function drawProjectThumb(name){
  const c=document.createElement('canvas');c.width=TW;c.height=TH;const g=c.getContext('2d');
  const acc=(getComputedStyle(document.body).getPropertyValue('--yel')||'#FFE600').trim()||'#FFE600';
  g.fillStyle='#070707';g.fillRect(0,0,TW,TH);
  // cabeçalho: gênero, nome do projeto e BPM
  const S=STYLES[style]||{},gname=(S.name||'G-STUDIO').toUpperCase();
  g.fillStyle='#fff';g.font='800 30px "Big Shoulders Display","Archivo",sans-serif';g.textBaseline='alphabetic';
  g.fillText(fitText(g,gname,360),22,40);
  if(name&&name.toUpperCase()!==gname){g.fillStyle='#8a8a8a';g.font='700 11px "Archivo",sans-serif';g.fillText(fitText(g,name.toUpperCase(),360),22,56)}
  g.textAlign='right';g.fillStyle=acc;g.font='800 26px "Big Shoulders Display","Archivo",sans-serif';g.fillText(String(bpm),TW-62,40);
  g.fillStyle='#777';g.font='800 10px "Archivo",sans-serif';g.fillText('BPM',TW-22,40);g.textAlign='left';
  // grade: uma linha por instrumento, 8 pads (4 do gênero e 4 "Meus"); Drums em cima, Synth embaixo
  const dr=cols.filter(x=>x.kind==='drum'),sy=cols.filter(x=>x.kind!=='drum'),L=dr.concat(sy);
  const top=70,bot=334,gapG=dr.length&&sy.length?8:0,n=Math.max(1,L.length),rh=Math.min(26,(bot-top-gapG)/n),gap=Math.max(1.5,rh*.16);
  const nameW=118,x0=22,cw=(TW-22-x0-nameW-7*5)/8;
  L.forEach((ln,i)=>{
    const y=top+i*rh+(i>=dr.length?gapG:0),h=rh-gap,col=ln.color||'#bbb';
    g.save();g.translate(x0+4,y+h/2);g.rotate(Math.PI/4);g.fillStyle=col;const d=Math.min(6,h*.42);g.fillRect(-d/2,-d/2,d,d);g.restore();
    g.fillStyle='#c9c9c9';g.font='700 '+Math.max(7,Math.min(10,h*.55)).toFixed(1)+'px "Archivo",sans-serif';g.textBaseline='middle';
    g.fillText(fitText(g,String(LN(ln)).toUpperCase(),nameW-20),x0+14,y+h/2);
    for(let s=0;s<8;s++){
      const x=x0+nameW+s*(cw+5),has=!!getPat(ln,s),on=ln.active===s,q=ln.queued===s;
      rr(g,x,y,cw,h,Math.min(3,h/4));
      if(on){g.fillStyle=col;g.fill()}else if(has){g.fillStyle=q?'#3a3a3a':'#1c1c1e';g.fill()}else{g.strokeStyle='#1e1e1e';g.lineWidth=1;g.stroke()}
    }
  });
  g.textBaseline='alphabetic';
  // cenas
  const sw=(TW-44-7*6)/8;
  for(let i=0;i<8;i++){const x=22+i*(sw+6),y=346,h=34;rr(g,x,y,sw,h,4);
    if(sceneOn===i&&scenes[i]){g.fillStyle=acc;g.fill();g.fillStyle='#000'}else if(scenes[i]){g.fillStyle='#161618';g.fill();g.fillStyle='#e8e8e8'}
    else{g.setLineDash([3,3]);g.strokeStyle='#2a2a2a';g.stroke();g.setLineDash([]);g.fillStyle='#3a3a3a'}
    g.font='800 18px "Big Shoulders Display","Archivo",sans-serif';g.fillText(String(i+1),x+10,y+24)}
  return c;
}
// ícone quadrado (512 x 512) para o Finder: a prévia no meio, com cantos arredondados e fundo transparente
function projectIcon(thumb){
  const c=document.createElement('canvas');c.width=512;c.height=512;const g=c.getContext('2d');
  const w=480,h=300,x=16,y=106;
  g.save();g.shadowColor='rgba(0,0,0,.45)';g.shadowBlur=14;g.shadowOffsetY=4;rr(g,x,y,w,h,16);g.fillStyle='#070707';g.fill();g.restore();
  g.save();rr(g,x,y,w,h,16);g.clip();g.drawImage(thumb,x,y,w,h);g.restore();
  rr(g,x+.5,y+.5,w-1,h-1,16);g.strokeStyle='rgba(255,255,255,.14)';g.lineWidth=1;g.stroke();
  return c;
}
export { drawProjectThumb, projectIcon };
