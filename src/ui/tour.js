import { $, DEV, XS, screen, tr } from '../app/all.js';
// ===================== TOUR RÁPIDO (primeiro uso, pode pular) =====================
const TOURS={
 home:[
  {sel:'#hero',t:tr('tour.h1'),d:tr('tour.h1.d')},
  {sel:'#hero .hprev',t:tr('tour.h2'),d:tr('tour.h2.d')},
  {sel:'.hrow .htile',t:tr('tour.h3'),d:tr('tour.h3.d')},
  {sel:'#expOpen',t:tr('tour.h4'),d:tr('tour.h4.d')},
  {sel:'#hxNew',t:tr('tour.h5'),d:tr('tour.h5.d')}],
 sess:[
  {sel:'#session .lane .clip',t:tr('tour.s1'),d:tr('tour.s1.d')},
  {sel:'#scenes .sc',t:tr('tour.s2'),d:tr('tour.s2.d')},
  {sel:'.fxc',t:tr('tour.s3'),d:tr('tour.s3.d')},
  {sel:'#recBtn',t:tr('tour.s4'),d:tr('tour.s4.d')},
  {sel:'#editTog',t:tr('tour.s5'),d:tr('tour.s5.d')},
  // mixer: o botão (em todos) e, nos aparelhos de toque, mais um passo com o gesto da borda (1.7.10.3)
  {sel:'#mixBtn',t:tr('tour.s6'),d:tr(DEV.kind==='desktop'?'tour.s6.d':'tour.s6.dTouch')},
  ...(DEV.kind==='desktop'?[]:[{sel:'#mixEdge',cut:[145,45],t:tr('tour.s7'),d:tr('tour.s7.d')}])]
};
var TOUR={on:false,k:null,i:0};
function tourDone(k){try{return localStorage.getItem('gstudio_tour_'+k)==='1'}catch(e){return true}}
function maybeTour(k){
  if(TOUR.on||tourDone(k))return;
  if(k==='home'&&(document.body.classList.contains('in-session')||XS.open||$('#onb').classList.contains('show')||$('#terms').classList.contains('show')))return;
  if(k==='sess'&&(!document.body.classList.contains('in-session')||screen!=='main'))return;
  startTour(k);
}
function startTour(k){TOUR.on=true;TOUR.k=k;TOUR.i=0;$('#tour').classList.add('on');showTourStep()}
function endTour(){try{localStorage.setItem('gstudio_tour_'+TOUR.k,'1');if(TOUR.k==='sess')localStorage.setItem('gstudio_tour_mixer','1')}catch(e){}TOUR.on=false;$('#tour').classList.remove('on')}
function showTourStep(){
  const L=TOURS[TOUR.k],st=L[TOUR.i];if(!st){endTour();return}
  const el=document.querySelector(st.sel);
  if(!el||!el.getBoundingClientRect().width){TOUR.i++;showTourStep();return}
  if(TOUR.k==='home'){const r0=el.getBoundingClientRect();if(r0.top<60||r0.bottom>innerHeight-40)el.scrollIntoView({block:'center',behavior:'auto'})}
  const T=$('#tour'),card=T.querySelector('.tcard');
  T.querySelector('.tn').textContent=tr('tour.count',{i:TOUR.i+1,n:L.length});
  T.querySelector('.tt').textContent=st.t;T.querySelector('.td').textContent=st.d;
  T.querySelector('.tgo').textContent=TOUR.i===L.length-1?tr('tour.start'):tr('tour.next');
  T.querySelector('.tdots').innerHTML=L.map((_,j)=>'<i'+(j===TOUR.i?' class="on"':'')+'></i>').join('');
  placeTour(el,st);
  card.classList.remove('pop');void card.offsetWidth;card.classList.add('pop');
}
// cut: tira um pedaço de cima e de baixo da área acesa (a borda do mixer é mais estreita perto do Salvar e do Parar)
function placeTour(el,st){
  const T=$('#tour'),h=T.querySelector('.thole'),card=T.querySelector('.tcard'),b=el.getBoundingClientRect(),k=st.cut||[0,0],p=8;
  const r={left:b.left,width:b.width,top:b.top+k[0],bottom:b.bottom-k[1],height:b.height-k[0]-k[1]};
  h.style.left=(r.left-p)+'px';h.style.top=(r.top-p)+'px';h.style.width=(r.width+p*2)+'px';h.style.height=(r.height+p*2)+'px';
  const cw=Math.min(340,innerWidth*.9),ch=card.offsetHeight||170;
  let x=Math.min(innerWidth-cw-12,Math.max(12,r.left+r.width/2-cw/2)),y=r.bottom+p+14,up=false;
  if(y+ch>innerHeight-12){y=r.top-p-14-ch;up=true}
  if(y<12)y=Math.min(innerHeight-ch-12,Math.max(12,r.top+r.height/2-ch/2));
  card.style.width=cw+'px';card.style.left=x+'px';card.style.top=y+'px';card.classList.toggle('up',up);
  card.style.setProperty('--ax',Math.max(16,Math.min(cw-16,r.left+r.width/2-x))+'px');
}
(()=>{
  const T=$('#tour');
  T.querySelector('.tgo').onclick=()=>{TOUR.i++;showTourStep()};
  T.querySelector('.tskip').onclick=endTour;
  window.addEventListener('resize',()=>{if(TOUR.on){const st=TOURS[TOUR.k][TOUR.i];const el=st&&document.querySelector(st.sel);if(el)placeTour(el,st)}});
  const again=$('#tourAgain');if(again)again.onclick=()=>{try{localStorage.removeItem('gstudio_tour_home');localStorage.removeItem('gstudio_tour_sess')}catch(e){}startTour('home')};
})();

export { TOUR, maybeTour, startTour };
