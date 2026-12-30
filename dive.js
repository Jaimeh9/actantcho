/* A continuous water column. Coordinates are in CSS pixels, with one scene per layer. */
function makeDive(canvas) {
  'use strict';
  const c=canvas.getContext('2d',{alpha:false});
  if(!c||!window.Path2D)return null;
  const {sin,cos,PI,min,max,abs,pow,exp,sqrt,round,floor}=Math, TAU=PI*2;
  let w,h,u,span,dpr,view,t,dark,lightMap;
  let seed=583;
  function rnd(){seed=seed*16807%2147483647;return seed/2147483647}
  const items=(n,k)=>Array.from({length:n},()=>Array.from({length:k},rnd));
  const dust=items(2200,6), shoal=items(165,6), rays=items(46,5), freckles=items(370,5);
  const clamp=x=>min(1,max(0,x));
  const blend=(a,b,q)=>a+(b-a)*q;
  const ramp=(a,b,x)=>{const y=clamp((x-a)/(b-a));return y*y*(3-2*y)};
  const rgba=(v,a)=>'rgba('+v+','+clamp(a)+')';
  const visible=(z,size)=>z+size>=view&&z-size<=view+h;
  const lin=(x,y,x2,y2,stops)=>{
    const g=c.createLinearGradient(x,y,x2,y2);
    for(const [where,col] of stops)g.addColorStop(where,col);
    return g;
  };
  const paths=new Map();
  function path(s){
    if(typeof s!=='string')return s;
    if(!paths.has(s))paths.set(s,new Path2D(s));
    return paths.get(s);
  }
  function fill(s,ink){c.fillStyle=ink;c.fill(path(s))}
  function line(s,ink,l=1){c.lineWidth=l;c.strokeStyle=ink;c.stroke(path(s))}
  function oval(x,y,a,b,ink,angle=0){
    c.fillStyle=ink;c.beginPath();c.ellipse(x,y,a,b,angle,0,TAU);c.fill();
  }
  function glow(x,y,rx,ry,color,strength) {
    if(strength<=0)return;
    c.save();c.translate(x,y);c.scale(rx,ry);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,rgba(color,strength));
    g.addColorStop(.37,rgba(color,strength*.49));
    g.addColorStop(.7,rgba(color,strength*.13));
    g.addColorStop(1,rgba(color,0));
    c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
  }

  // Refracted skylight. A repeatable, irregular field of ripples seen from below.
  const field=Float32Array.from({length:65536},rnd);
  function noise(x,y){
    const i=floor(x),j=floor(y),p=(i+256*j)&65535;
    const f=x-i,g=y-j,a=f*f*(3-2*f),b=g*g*(3-2*g);
    return blend(blend(field[p],field[(p+1)&65535],a),
                 blend(field[(p+256)&65535],field[(p+257)&65535],a),b);
  }
  function caustics(){
    const m=document.createElement('canvas');
    m.width=min(1440,max(480,round(w*dpr)));
    m.height=min(320,max(128,round(.32*u*dpr)));
    const f=m.getContext('2d'),img=f.createImageData(m.width,m.height),pixels=img.data;
    for(let j=0,k=0;j<m.height;j++) {
      const y=j/m.height;
      const edge=ramp(0,.25,y)*(1-ramp(.22,1,y)), z=1/(.65+y);
      for(let i=0;i<m.width;i++,k+=4) {
        const x=i/m.width-.43, a=x*(w/u)*12*z, b=38*z;
        const warp=noise(a*.67+11,b*.68-3);
        const f1=noise(a+3*warp,b+warp*2);
        const f2=noise(a*2.5+f1*2,b*3.8+warp*4);
        const f3=noise(a*7+f2,b*9);
        const r=.51*f1+.29*f2+.20*f3;
        const line=pow(max(0,1-abs(r-.51)*8),2);
        const shine=clamp((r-.35)*2.7);
        const amp=(.37+.63*exp(-x*x*20));
        const q=clamp(shine*shine+.28*line);
        pixels[k]=16+226*q;pixels[k+1]=69+183*q;pixels[k+2]=119+136*q;
        pixels[k+3]=255*edge*amp*(.12+.53*abs(2*q-1))*min(1,1.4-y);
      }
    }
    f.putImageData(img,0,0);return m;
  }
  function sunlight(){
    const x=w*(.43+.009*sin(t*.15)),y=.052*u;
    glow(x,.29*u,w*.78,u*.86,dark?'75,161,246':'71,230,244',dark?.34:.63);
    glow(x,.17*u,span*.63,u*.38,dark?'156,197,255':'204,255,248',dark?.32:.89);
    if(!lightMap)lightMap=caustics();
    c.save();
    c.globalAlpha=dark?.53:.95;
    c.drawImage(lightMap,-6+4*sin(t*.29),.018*u,w+12,u*.33);
    c.globalAlpha=dark?.17:.28;
    c.drawImage(lightMap,-w*.04-7*sin(t*.14),.029*u,w*1.08,u*.347);
    c.restore();
    // Soft-edged shafts diverge from the moving light at the surface.
    c.save();c.translate(x,y);
    for(const [s,k,l,v,b] of rays) {
      const angle=(s-.5)*1.73+.025*sin(t*.2+b*47);
      const end=u*(1.03+.82*l), radius=(.01+.36*k*k)*span;
      const strength=(.014+.063*v)*(.84+.16*sin(8*s+t*.38))*(dark?.54:1);
      c.save();c.rotate(angle);
      const col=dark?'129,214,255':'207,255,244';
      const top=(b-.5)*.41*span;
      c.translate(top,0);
      const g=lin(0,0,0,end,[[0,rgba(col,0)],[.11,rgba(col,strength)],[.52,rgba(col,strength*.27)],[1,rgba(col,0)]]);
      c.beginPath();c.moveTo(-radius*.09,0);c.lineTo(radius*.09,0);
      c.lineTo(radius,end);c.lineTo(-radius,end);c.closePath();c.fillStyle=g;c.fill();c.restore();
    }
    c.restore();
    glow(x,u*.145,span*.26,u*.12,dark?'160,213,255':'235,255,247',dark?.28:.69);
  }
  function background(){
    const g=lin(0,0,0,u*3,dark?
      [[0,'#061225'],[.035,'#0c2b59'],[.076,'#123d75'],[.20,'#0c325e'],[.44,'#071b3b'],[.68,'#060f29'],[.87,'#060a23'],[1,'#020513']]:
      [[0,'#103864'],[.035,'#19628c'],[.078,'#2a9cbf'],[.23,'#0b6895'],[.42,'#07406b'],[.65,'#061f42'],[.87,'#06102b'],[1,'#020819']]);
    c.fillStyle=g;c.fillRect(0,view,w,h+1);
    if(view<1.89*u)sunlight();
    if(visible(1.43*u,.83*u)){
      glow(.74*w,1.29*u,.65*w,u,'17,141,186',dark?.14:.33);
      glow(.15*w,1.78*u,.62*w,.8*u,'32,57,118',.29);
    }
    if(visible(2.35*u,.94*u)){
      glow(.39*w,2.28*u,.75*w,1.02*u,'19,76,147',dark?.19:.29);
      glow(.85*w,2.72*u,.54*w,.69*u,'69,41,140',dark?.17:.14);
    }
    const edge=lin(0,0,w,0,[[0,'#010e2b45'],[.25,'#010e2b00'],[.7,'#010e2b00'],[1,'#010e2b45']]);
    c.fillStyle=edge;c.fillRect(0,view,w,h+1);
    if(view<.14*u) {
      const base=dark?'6,18,37':'16,56,100';
      c.fillStyle=lin(0,0,0,.14*u,[[0,rgba(base,1)],[.72,rgba(base,.22)],[1,rgba(base,0)]]);
      c.fillRect(0,0,w,.14*u);
    }
  }
  function plankton(front) {
    const amount=round(clamp(w/1450)*1250+760);
    c.beginPath();
    for(let i=0;i<amount;i++) {
      const [s,k,a,b,p,z]=dust[i];
      if((z>.85)!==front)continue;
      const y=((4.1*k+4.1-t*(.0015+.005*a))%4.1+4.1)%4.1*u+
        (z-.5)*.12*(view-u);
      if(y<view-6||y>view+h+6||y<.08*u)continue;
      const x=s*w+cos(t*(.11+.09*z)+p*79)*(.008+.013*z)*span;
      const r=(.25+1.0*a*a)*(front?1.3:.79)*min(1,span/520+.24);
      const opacity=(.17+.59*(.5+.5*sin(18*p+t*(.46+b))))*(.21+.7*b);
      const col=y>1.82*u?'137,224,255':'215,255,253';
      oval(x,y,r,r,rgba(col,opacity));
      if(front&&b>.43)glow(x,y,r*5,r*5,col,opacity*.25);
    }
  }
  const fishPath='M-10 0Q-7-3.1-2-2.4L0-3.4 1.7-2.1Q4-2 6.5-.45L11-3.5 9 0 11 3.2 6.5.55Q-3 5.3-10 0Z';
  function school(cx,cy,rx,ry,n,length,angle,alpha,dir,phase){
    if(!visible(cy,ry*2+.11*u))return;
    const speed=t*.25+phase;
    c.save();c.translate(cx+span*.034*sin(t*.114+phase),cy);
    c.rotate(angle);c.scale(dir,1);
    for(let i=0;i<n;i++){
      const [s,k,a,b,p,z]=shoal[(i+phase*13)%shoal.length];
      const f=s*2-1, q=.21+.76*sqrt(1-f*f);
      const xx=f*rx+6*sin(speed+23*b);
      const yy=(k+a-1)*q*ry+ry*.48*sin(3.7*f+.52*sin(speed))+ry*.08*sin(speed*1.4+11*p);
      const r=(.34+.74*z)*length/20;
      c.save();c.translate(xx,yy);c.rotate(.09*sin(speed+9*p)+.22*cos(3.7*f));
      c.scale(r*(.90+.10*sin(4*t+b*21)),r);
      c.globalAlpha=(.52+.48*a)*alpha;
      fill(fishPath,'#021836');
      line('M-9-.2Q-4.2-4 4.9-1.3',rgba('197,255,251',.58+.28*cos(4*b+t)),.78);
      c.restore();
    }
    c.restore();
  }

  // A humpback pair. The far flipper, pleated throat and near flipper sit on separate planes.
  function whale(x,y,size,angle,alpha,phase){
    if(!visible(y,size*.35))return;
    const beat=t*.64+phase, flex=sin(beat);
    c.save();c.translate(x+size*.035*cos(t*.18+phase),y+size*.014*flex);
    c.rotate(angle+.022*cos(beat*.64));c.scale(size/1000,size/1000);c.translate(-500,-188);
    c.globalAlpha=alpha;
    const outline='M26 147C27 130 50 118 85 111Q137 101 217 92C243 89 251 78 265 79Q282 80 292 77C404 60 490 86 562 107Q607 120 636 124Q670 121 681 131C673 132 666 137 665 142Q671 153 717 166C766 181 804 197 862 190Q895 184 876 201Q876 213 846 219C790 236 716 217 653 220C538 227 484 263 353 267Q197 272 108 227C61 203 22 173 26 147Z';
    // Distant pectoral fin.
    c.save();c.translate(247,214);c.rotate(.10*sin(beat-.3));
    fill('M0 0Q13 87 116 155Q126 160 135 161C117 131 104 64 72 11Z',
      lin(12,26,103,147,[[0,'#031d35'],[.8,'#123e5c'],[1,'#285976']]));
    c.restore();
    c.save();c.translate(824,202);c.rotate(-.17+.18*sin(beat-1.05));
    const tail='M0-11C45-7 37-27 56-56Q76-93 133-114Q140-114 133-106C119-87 130-62 117-36Q107-16 83-5L96 0Q89 2 84 8C113 16 126 30 136 62Q142 82 167 96Q148 105 101 84C56 66 61 34 37 22L1 16Z';
    fill(tail,lin(60,-87,98,89,[[0,'#4687a1'],[.25,'#133d5a'],[.55,'#071f37'],[.83,'#0d304f'],[1,'#518aa3']]));
    line('M21-12C55-24 43-87 133-114M51 35Q83 91 159 97','#9ce5e78a',2.4);
    fill('M79-1Q122 20 126 47Q113 28 92 30Q95 23 66 15L41 11Z','#518e9f38');
    c.restore();
    const skin=lin(303,63,277,272,[[0,'#518aa3'],[.09,'#2c6282'],[.3,'#133959'],[.63,'#051c36'],[.84,'#06223b'],[1,'#164568']]);
    fill(outline,skin);
    c.save();c.clip(path(outline));
    // The sun catches only the upper flank.
    glow(277,48,369,84,'114,211,226',.40);
    glow(659,122,287,54,'40,109,141',.31);
    for(let i=0;i<28;i++) {
      const [s,k,a,b]=freckles[i];
      const xx=28+s*719+9*cos(.36*t+18*k);
      const yy=82+k*80;
      const f=new Path2D();
      f.moveTo(xx,yy-61);f.bezierCurveTo(xx+88*a,yy-9,xx+15,yy-29,xx+118*b,yy+18);
      line(f,rgba('120,208,216',.034+.078*b),1.2+12*a);
    }
    for(let i=0;i<280;i++){
      const [s,k,a,b,z]=freckles[i];
      const xx=26+775*s,yy=74+k*175;
      oval(xx,yy,(.42+2.5*a)*b,.38+.91*a,rgba('130,200,211',.075+.16*z),.18);
    }
    const throat='M20 149Q86 177 216 163Q235 161 246 171Q272 187 316 200C391 226 498 251 654 210Q566 247 274 287L60 283Z';
    fill(throat,lin(81,153,57,255,[[0,'#39708b'],[.18,'#6297ab'],[.64,'#396985'],[1,'#204968']]));
    c.save();c.clip(path(throat));
    for(let i=0;i<17;i++){
      const j=i/16;
      const f=new Path2D();
      f.moveTo(27+176*j,144);
      f.bezierCurveTo(57+180*j,205-25*j,185+192*j,285-49*j,494+124*j,263-27*j);
      line(f,'#7bb5c06b',4.8);line(f,'#0a35569e',2.45);
    }
    c.restore();
    fill('M12 138Q87 166 192 156L222 162Q154 181 27 155Z','#86cbdb65');
    line('M23 146Q82 172 214 163Q237 161 248 172','#03162d',4.8);
    line('M23 151Q104 177 216 166','#d7f6ee99',2.1);
    fill('M207 158Q243 145 278 167Q242 156 222 166Z','#5090a447');
    oval(237,168,9,5.2,'#092034',.18);oval(237,168,4,3.6,'#021529');
    oval(235.5,166.6,1.6,1.4,'#c2f4f8');
    line('M242 177Q278 190 312 186','#77a5b047',1.5);
    for(let i=0;i<66;i++){
      const [s,k,a,b]=freckles[i+93];
      const xx=25+s*s*138,yy=107+50*k-9*s;
      oval(xx,yy,1+3.3*a*b,.6+1.7*a*b,'#00183294',-.1);
      oval(xx,yy-1.4,1+2.7*a*b,.6+1.2*a*b,'#93bcc691',-.1);
    }
    c.restore();
    line('M31 135C80 98 198 106 248 84M276 80C399 57 495 87 563 108Q612 123 642 124','#9ee3e5ad',2.2);
    line('M40 127Q68 114 125 109M297 76Q387 64 473 85','#b6ecf1b5',3.5);
    // The long scalloped near flipper.
    c.save();c.translate(324,178);c.rotate(.052*sin(beat-.75));
    const flipper='M-25 10Q-15-7 21 5C79 27 118 86 166 131Q210 170 264 221Q238 224 192 208Q180 207 170 201Q158 201 149 192Q138 193 124 182Q108 181 96 165Q81 161 73 147Q55 140 47 125Q30 116 24 99Q9 88 4 69Q-8 59-7 40Q-22 27-25 10Z';
    fill(flipper,lin(93,147,166,54,[[0,'#427792'],[.17,'#123653'],[.53,'#041c35'],[1,'#1f516b']]));
    fill('M-10 27Q18 85 75 125Q89 132 112 158L119 155Q158 181 192 191L201 198L213 197L264 221Q238 224 192 208Q180 207 170 201Q158 201 149 192Q138 193 124 182Q108 181 96 165Q81 161 73 147Q55 140 47 125Q30 116 24 99Q9 88 4 69Q-8 59-7 40Z','#8cc7c98a');
    line('M15 4C69 17 118 89 176 140Q205 163 258 217','#659cb350',2.3);
    for(let i=0;i<53;i++){
      const [s,k,a,b]=freckles[i+220];
      const xx=6+216*s,yy=27+145*sqrt(s)+26*s+32*(k-.5);
      oval(xx,yy,1.3+3*a*b,.6+2*a*b,rgba('158,214,219',.19+.52*k),.58);
    }
    c.restore();c.restore();
  }

  // Pelagic rays seen from above. Each fin tip follows the shoulder with a phase delay.
  function manta(x,y,width,turn,opacity,phase){
    if(!visible(y,width*.63))return;
    const a=t*.62+phase;
    c.save();c.translate(x+.038*span*sin(.13*t+phase),y+.012*span*cos(a*.65));
    c.rotate(turn+.056*sin(.6*a));c.scale(width/1000,width/1000);c.globalAlpha=opacity;
    const tail=new Path2D();
    tail.moveTo(-7,82);
    tail.bezierCurveTo(-3,257,60*sin(.88*a),318,77*sin(.88*a-1),542);
    tail.bezierCurveTo(59*sin(.88*a)+5,310,13,253,9,82);
    fill(tail,'#03142e');line(tail,'#46839b5c',1.5);
    for(const dir of [-1,1]){
      c.save();c.scale(dir,1);
      const lift=sin(a+dir*.28);
      const end=462+35*cos(a-.48+dir*.37),yTip=lift*110-52+dir*26;
      const wing=new Path2D();
      wing.moveTo(-4,-140);wing.lineTo(109,-134);
      wing.bezierCurveTo(180,-101,272,-98+lift*21,end-71,yTip-7);
      wing.quadraticCurveTo(end-21,yTip-7,end+7,yTip);
      wing.bezierCurveTo(end-96,yTip+29,318,101+64*lift,173,93+20*lift);
      wing.quadraticCurveTo(88,100,54,148);wing.quadraticCurveTo(44,146,49,122);
      wing.lineTo(0,136);wing.closePath();
      fill(wing,lin(201,-148,232,121,[[0,'#377e9e'],[.24,'#13385a'],[.63,'#061932'],[.95,'#04152e']]));
      c.save();c.clip(wing);
      glow(end,yTip,278,148,'82,185,194',.30+.13*lift);
      for(let i=0;i<94;i++) {
        const [s,k,b,p,q]=freckles[i+(dir+1)*53];
        oval(79+308*s,-103+265*k,1.1+4*b,.9+2.5*q,rgba('154,223,233',.08+p*.17),.25);
      }
      const ridge=new Path2D();
      ridge.moveTo(119,-110);ridge.quadraticCurveTo(335,yTip+22,end+20,yTip);
      line(ridge,'#58a5be20',12);
      c.restore();
      const rim=new Path2D();rim.moveTo(102,-135);
      rim.bezierCurveTo(180,-101,272,-98+lift*21,end-71,yTip-7);rim.quadraticCurveTo(end-21,yTip-7,end+7,yTip);
      line(rim,'#77dbe89e',2.9);
      c.restore();
    }
    const trunk='M0-149Q42-150 67-144C94-167 71-214 88-231Q87-208 112-169L107-145Q132-139 117-113C130-59 95 57 39 110L17 137 0 135-17 137-39 110C-95 57-130-59-117-113Q-132-139-107-145L-112-169Q-87-208-88-231C-71-214-94-167-67-144Q-42-150 0-149Z';
    fill(trunk,lin(-123,0,123,0,[[0,'#0b2b48'],[.27,'#061931'],[.56,'#133455'],[.8,'#081c37'],[1,'#0f2d4a']]));
    for(const dir of [1,-1]){
      c.save();c.scale(dir,1);
      fill('M67-144C94-167 71-214 88-231Q86-205 97-183Q94-149 79-140Z','#74afbb');
      line('M89-226Q87-206 110-169L107-145Q130-138 119-119','#93d0d983',3);
      oval(114,-132,4.5,6,'#030e1c');oval(115,-134,1.9,2.2,'#74cbe0');
      fill('M21-106Q69-126 94-118Q118-96 159-83Q86-94 59-58Q40-49 44-30Q26-49 45-77Q69-102 21-106Z',
        lin(54,-114,67,-25,[[0,'#7dbdcc'],[.61,'#46849e'],[1,'#174064']]));
      fill('M17 67Q36 67 74 40Q42 89 15 108Z','#5497ac3d');
      c.restore();
    }
    line('M-69-145Q0-157 69-145','#a6e8f1aa',3.6);
    fill('M0 60Q30 109 8 148Q5 129-7 119Z','#020f25');
    line('M1 65Q25 110 9 144','#437b9a',2.4);
    c.restore();
  }

  function bubbles(x,y,count,k){
    if(!visible(y,.36*u))return;
    for(let i=0;i<count;i++){
      const [a,b,d,s,p]=freckles[i+k];
      const z=(b+(t*(.024+.025*s)))%1;
      const dx=x+span*((a-.5)*(.04+.099*z)+.011*sin(t*.67+24*p+z*7));
      const dy=y-span*.29*z;
      const radius=(.91+3.3*d*d+.9*z)*min(1,span/600+.28);
      c.save();c.globalAlpha=sin(PI*z)*(.15+.32*a);
      c.beginPath();c.arc(dx,dy,radius,0,TAU);c.strokeStyle='#a3efff';c.lineWidth=.7;c.stroke();
      oval(dx-.33*radius,dy-.45*radius,radius*.33,radius*.19,'#efffff',-.53);
      c.restore();
    }
  }

  // A jelly's long filaments trail the bell. Shorter folded oral arms move at a different rate.
  function jelly(x,y,r,tilt,phase,tint,lum){
    if(!visible(y+r,r*3.35))return;
    const beat=phase+t*.91, pulse=sin(beat+.38*sin(beat));
    const [spec,core,outer,flare]=[
      ['187,251,255','82,213,249','38,113,244','111,242,251'],
      ['234,224,255','160,140,251','83,68,231','208,163,255'],
      ['255,223,204','255,143,159','142,63,178','255,203,155']
    ][tint];
    c.save();c.translate(x+r*.20*sin(t*.23+phase),y+r*(.14*cos(beat)+.18*cos(.43*beat)));
    c.scale(r/100,r/100);c.rotate(tilt+.088*cos(beat*.48));c.globalAlpha=lum;
    glow(0,-28,280,268,outer,.37);glow(0,-34,163,143,core,.42);
    const big=r>45, n=big?27:13;
    for(let j=0;j<n;j++){
      const [a,b,g,d,k]=freckles[j+phase*10];
      const base=cos(j*2.4)*84;
      const l=92+166*b+34*k;
      const strand=new Path2D();
      strand.moveTo(base,-11);
      for(let i=1;i<=32;i++){
        const q=i/32, wiggle=sin(7*q-t*.66+d*7)*14+sin(14*q-t*.76+d*4)*5;
        const xx=base*(1-.30*q)+wiggle*sqrt(q)+q*(30*sin(beat*.59-q*5)+33*(g-.5));
        strand.lineTo(xx,q*l-11);
      }
      const fade=lin(0,0,0,l,[[0,rgba(spec,.62)],[.35,rgba(core,.53)],[.83,rgba(core,.23)],[1,rgba(core,0)]]);
      line(strand,fade,(.55+1.1*a)*(big?1:2.05));
    }
    for(let j=0;j<5;j++){
      const [a,b,d]=freckles[j+phase*5];
      const l=132+53*d, points=big?55:33;
      const left=[],right=[];
      for(let i=0;i<=points;i++) {
        const s=i/points, bend=s*(34+11*b)-1.28*t+13*a;
        const dx=(j-2)*16+13*sin(11*s-1.02*beat+b*6)+3.3*sin(bend);
        const drift=20*s*sin(6*s+3*j-.91*t);
        const width=(5+13*a)*(1-s*.84)*(.62+.38*cos(bend+2*sin(bend)));
        left.push([dx+drift-width,s*l-9]);right.push([dx+drift+width,s*l-8]);
      }
      const arm=new Path2D();for(const v of [...left,...right.reverse()])arm.lineTo(...v);arm.closePath();
      const jellyLight=lin(0,-10,0,l,[[0,rgba(spec,.50)],[.25,rgba(flare,.33)],[.73,rgba(outer,.16)],[1,rgba(spec,0)]]);
      fill(arm,jellyLight);line(arm,rgba(flare,.17),big?.85:1.6);
    }
    c.scale(1+.065*pulse,1-.088*pulse);
    oval(0,1,98,21,rgba(outer,.48));
    glow(0,2,105,33,spec,.43);
    for(let j=0;j<10;j++){
      const a=TAU*j/10;
      oval(47*cos(a),12*sin(a)-9,19,9,rgba(flare,.35),.37*sin(a));
    }
    const bell=new Path2D();
    bell.moveTo(-99,0);bell.bezierCurveTo(-108,-55,-61,-92,0,-92);
    bell.bezierCurveTo(61,-92,108,-55,99,0);
    for(let i=1;i<=26;i++){
      const q=i*PI/26,p=(i-.5)*PI/26;
      bell.quadraticCurveTo(99*cos(p),32*sin(p)+4,99*cos(q),25*sin(q));
    }
    bell.closePath();
    const shell=lin(0,-92,0,32,[[0,rgba(spec,.96)],[.19,rgba(core,.68)],[.54,rgba(outer,.28)],[.73,rgba(core,.46)],[1,rgba(outer,.26)]]);
    fill(bell,shell);
    c.save();c.clip(bell);
    glow(-32,-69,96,48,spec,.55);
    glow(23,-23,75,60,outer,.32);
    for(let i=-6;i<=6;i++){
      const f=i/6;
      const rib=new Path2D();rib.moveTo(1,-93);
      rib.bezierCurveTo(93*f,-85,110*f,-29,91*f,36);
      line(rib,rgba(core,.15),7);line(rib,rgba(spec,.42),1.25);
    }
    for(let j=0;j<(big?158:60);j++){
      const [a,b,k,p]=freckles[j+phase*5];
      const dx=(a-.5)*194,dy=8-b*b*105;
      oval(dx,dy,.5+1.35*k,.5+1.06*k,rgba(spec,.29+.57*p));
    }
    c.restore();
    line(bell,rgba(core,.26),6);line(bell,rgba(spec,.79),big?1.65:2.9);
    line('M-90-40Q-60-103 30-88',rgba(spec,.69),2.4);
    for(let j=0;j<=26;j++){
      const a=j*PI/26,dx=99*cos(a),dy=25*sin(a);
      oval(dx,dy,1.65,1.86,rgba(spec,.97));if(big)glow(dx,dy,6,6,spec,.42);
    }
    c.restore();
  }

  // The distant ridges and sea fans are static. Draw them once, at the visitor's resolution.
  let bed;
  function seabed(){
    const pic=document.createElement('canvas');
    const k=min(dpr,1.45);
    pic.width=round(w*k);pic.height=round(1.30*u*k);
    const g=pic.getContext('2d');g.scale(k,k);g.translate(0,-2.70*u);
    let salt=9713;
    const s=()=>{salt=salt*16807%2147483647;return salt/2147483647};
    function reef(y,edge,amp,top,bottom,grain){
      const q=new Path2D();
      for(let i=0;i<=500;i++){
        const a=i/500,b=abs(a-.5)*2;
        const n=noise(7.8*a,grain)+.41*noise(29*a,grain)+.17*noise(107*a,grain)+.078*noise(277*a,grain);
        const height=(y-edge*pow(b,2.25)-amp*(n-.79)*(.16+.84*b))*u;
        q.lineTo(w*a,height);
      }
      q.lineTo(w,u*4+1);q.lineTo(0,u*4+1);q.closePath();
      const fill=g.createLinearGradient(0,(y-edge)*u,0,(y+.13)*u);
      fill.addColorStop(0,top);fill.addColorStop(1,bottom);
      g.fillStyle=fill;g.fill(q);
    }
    function coral(x,y,height,twist,color,glint,levels){
      g.save();g.translate(x,y);g.scale(height/100,height/100);g.rotate(twist);
      g.lineCap='round';
      function branch(px,py,a,len,r,n){
        const tailX=px+sin(a)*len,tailY=py-cos(a)*len;
        const dir=(s()-.5)*.49;
        g.strokeStyle=color;g.lineWidth=r;
        g.beginPath();g.moveTo(px,py);
        g.quadraticCurveTo(px+sin(a+dir)*len*.55,py-cos(a+dir)*len*.55,tailX,tailY);g.stroke();
        if(n){
          branch(tailX,tailY,a+dir*.55,len*(.66+.23*s()),r*.78,n-1);
          branch(tailX,tailY,a+(s()>.5?1:-1)*(.38+.72*s()),len*(.42+.53*s()),r*.66,n-1);
          if(n>3)branch(tailX,tailY,a-.87+1.5*s(),len*.78,r*.66,n-2);
        }else{
          g.fillStyle=glint;g.beginPath();g.arc(tailX,tailY,r*(.45+s()),0,TAU);g.fill();
        }
      }
      for(let j=0;j<5;j++)branch(0,0,(j-2)*.38,20+s()*13,1.8+2*s(),levels);
      g.restore();
    }
    function fronds(x,y,size,ink,lean){
      g.save();g.translate(x,y);g.rotate(lean);
      for(let j=0;j<27;j++) {
        const width=(.017+s()*.039)*size,ht=(.26+s()*.79)*size,dx=(s()-.5)*size;
        const sway=(s()-.48)*size*.4,bend=(s()-.5)*.4*size;
        g.fillStyle=ink;g.beginPath();g.moveTo(0,0);
        g.bezierCurveTo(dx+sway,-ht*.24,dx-bend,-ht*.72,dx,-ht);
        g.bezierCurveTo(dx+width-bend,-ht*.68,dx+width*2+sway,-ht*.22,width*.15,0);
        g.fill();
      }
      g.restore();
    }
    const a=min(.29*u,.20*w);
    reef(3.44,.32,.20,'#12447580','#0a2149',7.6);
    reef(3.50,.255,.19,'#154271','#061731',8.1);
    for(let j=0;j<20;j++){
      const d=s(),side=s()<.5;
      fronds(w*(side?.26*d:1-.26*d),u*(3.47+.12*d),a*(.20+s()*.35),'#061933',side?.18:-.16);
    }
    reef(3.535,.19,.143,'#0b2a50','#040f28',17.3);
    coral(.104*w,3.56*u,a*1.08,.27,'#104774','#247c9f',6);
    coral(.81*w,3.57*u,a*.63,-.35,'#133462','#455d9d',6);
    coral(.94*w,3.48*u,a*.88,-.09,'#0b365b','#1f6892',6);
    reef(3.595,.114,.16,'#0d365c','#06132b',1.12);
    const seaFloor=g.createLinearGradient(0,3.54*u,0,4*u);
    seaFloor.addColorStop(0,'#175082');seaFloor.addColorStop(.32,'#0c2a54');
    seaFloor.addColorStop(.72,'#051633');seaFloor.addColorStop(1,'#030b1d');
    g.fillStyle=seaFloor;g.beginPath();g.moveTo(0,4*u);
    g.lineTo(0,3.58*u);g.bezierCurveTo(.39*w,3.60*u,.54*w,3.50*u,w,3.62*u);
    g.lineTo(w,4*u);g.closePath();g.fill();
    g.save();g.clip();
    for(let i=0;i<123;i++){
      const f=i/123;
      g.beginPath();
      for(let j=0;j<=144;j++){
        const q=j/144;
        const v=3.54+.48*f+(.016+.032*f)*sin(q*7.34+8*f)+.018*noise(q*14,f*31);
        g.lineTo(w*q,u*v);
      }
      g.lineWidth=1+4*s();g.strokeStyle=i%2?'#81e9ff0d':'#041a430e';g.stroke();
    }
    for(let i=0;i<6200;i++){
      const q=s(),p=s(),size=.32+s()*1.18;
      g.fillStyle=i%4===0?rgba('140,210,249',.18*s()):rgba('0,11,34',.43*s());
      g.fillRect(q*w,(3.54+p*.46)*u,size*1.9,size);
    }
    g.restore();
    for(let j=0;j<36;j++){
      const s1=s(),side=s()<.5,len=side?.28:.265;
      fronds(w*(side?len*s1:1-len*s1),u*(3.57+.12*s1),a*(.2+s()*.55)*(1.2-.69*s1),j%3?'#051833':'#0a2a4e',side?.14:-.17);
    }
    reef(3.855,.274,.13,'#071b38','#020a1d',55.55);
    coral(.207*w,3.77*u,a*.58,.32,'#284977','#5da7b4',6);
    coral(.086*w,3.68*u,a*.73,.22,'#0c3461','#1e6380',5);
    coral(.917*w,3.70*u,a*.94,-.38,'#284065','#9671a7',6);
    coral(.821*w,3.79*u,a*.54,-.04,'#123769','#498fb7',6);
    for(let j=0;j<46;j++){
      const q=s(),side=s()<.5;
      fronds(w*(side?.32*q:1-.32*q),u*(3.71+.209*q),a*(.14+s()*.35),'#020d20',side?.25:-.28);
    }
    reef(3.969,.246,.18,'#020e24','#010616',24.8);
    return pic;
  }

  function pearl() {
    if(!visible(3.46*u,.84*u))return;
    const x=w/2,y=3.59*u,scale=min(.112*u,.154*w);
    glow(x,y-u*.03,w*.66,u*.69,'21,132,194',dark?.32:.49);
    if(!bed)bed=seabed();
    c.save();c.globalAlpha=dark?.68:1;
    c.drawImage(bed,0,u*2.7,w,1.30*u);c.restore();
    const pulse=.5+.5*sin(t*1.37);
    c.save();c.translate(x,y);c.scale(scale/100,scale/100);
    glow(0,45,308,70,'68,197,233',.31);
    glow(0,48,199,38,'134,221,245',.45);
    glow(0,7,270,231,'40,172,249',.29+.12*pulse);
    for(let i=0;i<78;i++){
      const [s,k,a,b,v]=freckles[i+108];
      const q=(k+t*(.036+.012*b))%1;
      const dx=(s-.5)*(127+q*302)+13*sin(i+q*9),dy=39-319*q;
      const light=sin(q*PI)*(.24+.73*pow(cos(i+2.2*t),2));
      glow(dx,dy,10*a,10*a,'98,222,255',light*.32);
      oval(dx,dy,.42+1.46*a,.42+1.46*a,rgba(i%4?'160,235,254':'255,220,175',light));
    }
    glow(0,59,113,18,'0,10,35',.88);
    const shell='M0 49Q-55 32-97-9Q-109-26-94-31Q-93-53-76-51Q-72-71-53-67Q-43-88-23-77Q0-96 23-77Q43-88 53-67Q72-71 76-51Q93-53 94-31Q109-26 97-9Q55 32 0 49Z';
    fill(shell,lin(0,-85,0,48,[[0,'#b7e9ff'],[.27,'#6290bc'],[.75,'#383d79'],[1,'#172450']]));
    c.save();c.clip(path(shell));
    for(let j=-12;j<12;j++){
      const a=j*.109,b=a+.09;
      const px=sin(a)*202,py=47-cos(a)*196,qx=sin(b)*202,qy=47-cos(b)*196;
      const rib=new Path2D();rib.moveTo(0,47);rib.lineTo(px,py);rib.lineTo(qx,qy);rib.closePath();
      fill(rib,lin(px*.51,py*.51+21,qx*.51,qy*.51+21,[[0,'#13175963'],[.38,'#d2ccff42'],[1,'#94e4ff36']]));
    }
    glow(0,10,102,103,'248,190,214',.92);c.restore();
    line(shell,'#a4e3ffd9',1.45);
    const lip='M-107 9Q-90 1-70 10Q-21 5 0 10Q62 3 80 13Q102 4 108 10Q55 55 0 56Q-58 56-107 9Z';
    fill(lip,lin(0,9,0,55,[[0,'#e6d0ec'],[.51,'#9997c0'],[1,'#1f426c']]));
    glow(0,-2,105,115,'255,204,166',.31+.26*pulse);
    glow(0,0,68+16*pulse,68+16*pulse,'255,241,199',.71);
    const stone=c.createRadialGradient(-10,-11,1,0,0,36);
    stone.addColorStop(0,'#ffffff');stone.addColorStop(.44,'#fff9e8');stone.addColorStop(.75,'#ffdda3');
    stone.addColorStop(.91,'#f8c4aa');stone.addColorStop(1,'#fff1d6');
    oval(0,0,35,35,stone);oval(-11,-12,6,5,'#ffffffcd',-.64);
    const lower='M-107 9Q-87 23-67 20Q-53 29-32 25Q-15 31 0 27Q15 31 32 25Q53 29 67 20Q87 23 108 10Q86 35 71 36Q54 49 41 46Q26 60 0 55Q-26 60-41 46Q-54 49-71 36Q-86 35-107 9Z';
    fill(lower,lin(0,21,0,58,[[0,'#86c7e1'],[.32,'#44689a'],[.58,'#2d4a77'],[1,'#112a50']]));
    line('M-107 9Q-87 23-67 20Q-53 29-32 25Q-15 31 0 27Q15 31 32 25Q53 29 67 20Q87 23 108 10','#cdf4fdeb',1.82);
    glow(0,25,103,29,'255,231,197',.34+.25*pulse);
    c.restore();
  }

  function resize(totalHeight){
    w=canvas.clientWidth;h=canvas.clientHeight;
    u=totalHeight/4;span=min(w,u*1.57);
    if(!w||!h)return;
    dpr=min(devicePixelRatio||1,1.8,sqrt(3000000/(w*h)));
    canvas.width=round(w*dpr);canvas.height=round(h*dpr);
    c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    c.lineJoin=c.lineCap='round';
    lightMap=bed=null;
  }
  function draw(seconds,night,offset){
    if(!w||!h)return;
    t=seconds;dark=night;view=offset;
    c.save();c.translate(0,-view);
    background();
    plankton(false);
    const compact=clamp(1.48-w/u);
    const fish=min(29,max(14,span*.021));
    const big=span*(.59+.30*compact);
    school(w*.18,u*.34,w*.23,u*.072,81,fish*.87,-.28,.57,-1,1);
    school(w*.86,u*.45,w*.22,u*.051,66,fish*.51,-.41,.32,1,4);
    whale(w*(.703-.073*compact),u*(.824-.041*compact),big*.395,.23,dark?.50:.58,2);
    whale(w*.485,u*.568,big,.135,dark?.91:.96,0);
    school(w*.26,u*1.02,w*.27,u*.068,42,fish*1.25,.19,.73,1,7);
    bubbles(.32*w,.56*u,17,16);
    school(.77*w,1.16*u,w*.26,u*.073,97,fish*.61,-.48,.39,-1,3);
    manta(.29*w,1.29*u,span*(.18+.16*compact),-.49,.48,2.5);
    manta(.57*w,1.49*u,span*(.397+.27*compact),-.6,.94,0);
    manta(.24*w,1.77*u,span*(.20+.15*compact),-.86,.57,4.1);
    school(.86*w,1.84*u,w*.24,u*.065,76,fish*.83,-.34,.42,-1,2);
    bubbles(.83*w,1.67*u,20,61);
    const bell=min(.152*u,(.098+.095*compact)*span);
    jelly(.16*w,2.14*u,bell*.28,-.28,3,1,.46);
    jelly(.835*w,2.12*u,bell*.32,.34,7,0,.35);
    jelly(.69*w,2.23*u,bell*.57,.20,5,1,.76);
    jelly(.16*w,2.54*u,bell*.43,-.33,2,0,.64);
    jelly(.725*w,2.69*u,bell*.62,.39,1,2,.85);
    jelly(.912*w,2.46*u,bell*.23,.18,8,1,.48);
    jelly(.31*w,2.85*u,bell*.21,-.21,5,1,.37);
    jelly(.414*w,2.39*u,bell,-.23,4,0,1);
    bubbles(.56*w,2.8*u,13,65);
    pearl();

    plankton(true);
    c.restore();
  }
  return {resize,draw};
}
