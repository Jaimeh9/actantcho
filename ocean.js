/* A small procedural seascape. Everything is drawn locally. */
(() => {
  'use strict';
  const root = document.querySelector('#landing');
  const button = document.querySelector('#motion');
  const theme = document.querySelector('#theme');
  const water = document.querySelector('#water');
  const context = water.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const read = key => { try { return localStorage.getItem('actantcho.'+key) } catch { return null } };
  const write = (key,value) => { try { localStorage.setItem('actantcho.'+key,value) } catch {} };
  let night = (read('sky') || (dark.matches?'night':'day')) === 'night';
  let paused = reduced.matches || read('ocean') === 'still';
  let width=0, height=0, clock=0, previous=0, frame=0;
  const {sin,cos,pow,abs,exp,round,min,max} = Math;
  function label(el, text) {
    el.title = text;
    el.setAttribute('aria-label',text);
  }
  function sync() {
    root.dataset.theme = night ? 'night' : 'day';
    root.dataset.paused = String(paused);
    if(!root.hidden)document.querySelector('meta[name=theme-color]').content = night ? '#071835' : '#d6e6fb';
    label(theme,night?'切换到日景':'切换到夜景');
    label(button,paused?'播放海洋动画':'暂停海洋动画');
  }
  const colors = [
    [[128,158,187],[95,149,186],[68,131,176],[44,104,156],[25,74,131],[13,53,108]],
    [[68,85,124],[48,72,114],[32,58,103],[20,42,81],[13,29,61],[7,21,46]]
  ];
  const mix=(a,b,v)=>a.map((q,i)=>q*(1-v)+b[i]*v);
  function rgb(shade,brightness) {
    return 'rgb('+shade.map(c=>round(c*brightness)).join(',')+')';
  }
  function tone(t) {
    const list=colors[night?1:0], n=min(4.999,t*5);
    return mix(list[n|0],list[1+(n|0)],n%1);
  }
  let seed=17;
  const random=()=>{seed=seed*16807%2147483647;return seed/2147483647};
  const streaks=Array.from({length:1750},()=>[random(),random(),random(),random(),random()]);
  function drawSurface(t) {
    if (!context||!width||!height) return;
    const c=context,w=width,h=height, horizon=.101*h;
    c.clearRect(0,0,w,h);
    const nightsky=night;
    const base = c.createLinearGradient(0,horizon,0,h);
    base.addColorStop(0,nightsky?'#4e597d':'#b2b6c3');
    base.addColorStop(.32,rgb(tone(.4),1));
    base.addColorStop(1,rgb(tone(1),1));
    c.fillStyle=base;
    c.fillRect(0,horizon,w,h);
    const rows=min(142,max(92,round(h*.33))),nx=min(280,max(112,Math.ceil(w/6)));
    const step=w/nx, wide=min(w,2.7*h);
    const crest=new Float32Array(nx+1);
    const rayBase=max(w*.08,66);
    for (let j=0;j<rows;j++){
      const a=j/(rows-1),z=pow(a,1.95);
      const y=horizon+z*(h*1.03);
      const heightScale=(h*.043)*pow(a,1.7)+.21;
      const travel=t*(.56+.36*a), freq=1/(.08+.92*a);
      const direction=.38*sin(26*a);
      const tint=tone(min(1,pow(z,.63)));
      const phase=a*36+1.8*sin(a*39);
      const lightness=1.002+.059*sin(phase+travel)+.049*sin(j*3.47+.39*cos(travel*.7))+.032*cos(17.72*j-travel);
      for (let i=0;i<=nx;i++){
        const x=(step*i-w/2)/wide;
        const f=x*freq;
        crest[i]=y+heightScale*(
          .71*sin(9.3*x+phase*.42+travel*.58)+
          .44*sin(f*13.7+phase-travel*.8+sin(5*x+phase))+
          .18*cos(f*36.5+54.2*a+travel*1.45)+
          .081*sin(68*f+119*a-travel*1.6)+
          .041*cos(138*f+31.8*j+travel*2.33+direction));
      }
      c.beginPath();c.moveTo(0,crest[0]);
      for(let i=1;i<=nx;i++)c.lineTo(i*step,crest[i]);
      const under = min(h+2, y + heightScale*2.2 + .032*h + 2);
      c.lineTo(w,under);c.lineTo(0,under);c.closePath();
      c.fillStyle=rgb(tint,lightness);c.fill();
      const band=rayBase*(.48+1.8*z);
      const center=w*.5+sin(j*7.7+travel)*band*.06;
      const sheen=c.createLinearGradient(center-band,0,center+band,0);
      const glint=(.19+.13*cos(j*5+travel))*(1-.46*z);
      const glow=night?'222,229,250':'255,208,167';
      sheen.addColorStop(0,'rgba('+glow+',0)');
      sheen.addColorStop(.5,'rgba('+glow+','+glint+')');
      sheen.addColorStop(1,'rgba('+glow+',0)');
      c.fillStyle=sheen;c.fill();
      c.beginPath();c.moveTo(0,crest[0]);
      for(let i=1;i<=nx;i++)c.lineTo(step*i,crest[i]);
      c.lineWidth=.48+a*.55;
      c.strokeStyle='rgba(229,247,255,'+(.083+.066*sin(j*7.1+travel))+')';c.stroke();
    }
    const sunpath=c.createRadialGradient(w/2,horizon,0,w/2,horizon,max(w*.27,h*.75));
    const amber=night?'210,219,252':'255,201,158';
    sunpath.addColorStop(0,'rgba('+amber+',.47)');sunpath.addColorStop(.37,'rgba('+amber+',.13)');sunpath.addColorStop(1,'rgba('+amber+',0)');
    c.fillStyle=sunpath;c.fillRect(0,horizon,w,h);
    for(const [r,k,s,v,b] of streaks){
      const z=k*k;
      const lift=1+.15*sin(10*t*v+9.7*s);
      const near=v>.39;
      const drift=t*(.6+z*.4)+38*s;
      const x=near?w/2+(r-.5)*rayBase*(.88+2.8*z)*(.35+b)+sin(drift)*(2+z*6):w*r+cos(drift)*z*18;
      const y=horizon+(h-horizon)*(z+.008*sin(drift)*z);
      const amt=pow(max(0,.5+.5*sin(t*(.65+1.1*b)+190*r+17*k)),4);
      const width=(1.4+11*s*s)*(.25+1.15*k)*(w<560?.62:1);
      const alpha=near?amt*(.97-.24*z)*exp(-abs(x-w/2)/(rayBase*(.68+z))):amt*.37;
      if(alpha<.035)continue;
      c.fillStyle='rgba('+(near&&!night?'255,247,202':'219,242,255')+','+alpha+')';
      c.fillRect(x,y,width*lift,.54+1.08*k);
    }
  }
  const surface=root.querySelector('.surface');
  const column=root.querySelector('.ocean');
  const deep=root.querySelector('#deep');
  const ocean=typeof makeDive==='function'?makeDive(deep):null;
  if(!ocean)root.dataset.fallback='';
  const overlay=root.querySelector('#reveal');
  const entry=root.querySelector('#entry');
  const tide=document.getElementById('tide');
  let firstScreen=0,sectionHeight=0,viewport=0,pan=0;
  function options(show){
    if(entry.hidden===!show)return;
    entry.hidden=!show;
    overlay.setAttribute('aria-expanded',String(show));
    overlay.setAttribute('aria-label',show?'收起机器人选项':'展开机器人连接和预览选项');
  }
  overlay.onclick=()=>options(entry.hidden);
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!root.hidden&&!tide.open&&!entry.hidden){
      options(false);overlay.focus({preventScroll:true});
    }
  });
  root.querySelector('#back').onclick=()=>{
    options(false);
    window.scrollTo({top:0,behavior:paused||reduced.matches?'instant':'smooth'});
    overlay.focus({preventScroll:true});
  };
  function paint(force=false){
    if(root.hidden||!firstScreen||tide.open)return;
    const y=max(0,window.scrollY);
    if(force||(!paused&&y<firstScreen))drawSurface(clock);
    const below=y>firstScreen*.55;
    if(below)options(false);
    if(root.dataset.sea!==String(below))root.dataset.sea=String(below);
    if(ocean&&y+viewport>firstScreen+.01){
      ocean.draw(clock,night,min(max(0,y-firstScreen),max(0,sectionHeight-viewport)));
    }
  }
  function resize(){
    if(root.hidden)return;
    const rect=water.getBoundingClientRect();
    width=rect.width;height=rect.height;
    const scale=min(window.devicePixelRatio||1,2,2400/max(1,width));
    water.width=round(width*scale);water.height=round(height*scale);
    context?.setTransform(scale,0,0,scale,0,0);
    firstScreen=surface.getBoundingClientRect().height;
    sectionHeight=column.offsetHeight;viewport=deep.clientHeight;
    ocean?.resize(sectionHeight);paint(true);
  }
  function tick(time){
    if(paused||document.hidden||root.hidden||tide.open){frame=0;return}
    if(!previous)previous=time;
    const elapsed=time-previous;
    if(elapsed>=42){clock+=min(90,elapsed)/1000;previous=time;if(!pan)paint()}
    frame=requestAnimationFrame(tick);
  }
  function play(){
    cancelAnimationFrame(frame);frame=0;previous=0;
    if(!paused&&!document.hidden&&!root.hidden&&(context||ocean)&&!tide.open)frame=requestAnimationFrame(tick);
  }
  window.addEventListener('scroll',()=>{
    if(root.hidden||tide.open||pan)return;
    pan=requestAnimationFrame(()=>{pan=0;paint()});
  },{passive:true});
  window.addEventListener('changeview',()=>{options(false);sync();resize();play()});
  tide.addEventListener('close',()=>{resize();play()});
  theme.onclick=()=>{night=!night;sync();write('sky',root.dataset.theme);paint(true)};
  button.onclick=()=>{paused=!paused;write('ocean',paused?'still':'moving');sync();play()};
  reduced.addEventListener?.('change',e=>{paused=e.matches||read('ocean')==='still';sync();play()});
  dark.addEventListener?.('change',e=>{if(!read('sky')){night=e.matches;sync();paint(true)}});
  document.addEventListener('visibilitychange',play);
  window.addEventListener('resize',resize);
  window.addEventListener('pageshow',()=>{resize();play()});
  if(!context&&!ocean)button.hidden=true;
  sync();resize();play();
  root.querySelector('.actions').hidden=false;
})();
