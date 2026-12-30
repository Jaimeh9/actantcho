// Original articulated desktop companion, four visible joints. Angles are relative to its virtual rest pose.
import * as T from './lib/three.module.min.js';
import {RoundedBoxGeometry} from './lib/RoundedBoxGeometry.js';
import {RoomEnvironment} from './lib/RoomEnvironment.js';

const rad=Math.PI/180;
function fallback(canvas){
  canvas.hidden=true;
  const alt=document.querySelector('#alt');alt.hidden=false;
  document.querySelector('#previewMode').textContent='平面预览';
  document.querySelector('#drag').hidden=true;
  document.querySelector('#view').disabled=true;
  return {show(p){
    alt.querySelector('.face').setAttribute('transform','translate('+(p.body*.7)+' '+(-p.head*1.55)+')');
    alt.querySelector('.wingL').setAttribute('transform','rotate('+(-p.left)+' 182 177)');
    alt.querySelector('.wingR').setAttribute('transform','rotate('+p.right+' 119 177)');
  },lamp(color){alt.querySelector('circle[cy="188"]').setAttribute("fill","#"+color.toString(16).padStart(6,"0"))},reset(){}};
}
export function robot(canvas){
  let renderer;
  try{
    const context=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true});
    if(!context)return fallback(canvas);
    renderer=new T.WebGLRenderer({canvas,context,antialias:true,alpha:true});
  }catch{return fallback(canvas);}
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.07;
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.75));
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(31,1,.1,45);
  const room=new RoomEnvironment(), generator=new T.PMREMGenerator(renderer);
  scene.environment=generator.fromScene(room,.042).texture;
  scene.environmentIntensity=.81;
  room.dispose();generator.dispose();
  const warm = new T.DirectionalLight(0xffefe2,1.75);
  warm.position.set(-4,6,5);scene.add(warm);
  const edge=new T.DirectionalLight(0xa7daf8,2.0);
  edge.position.set(4,3,-5);scene.add(edge);
  scene.add(new T.HemisphereLight(0xfff9ef,0x547694,1));
  function solid(color,roughness=.34,metalness=.08){
    return new T.MeshStandardMaterial({color,roughness,metalness});
  }
  const porcelain=solid(0xfffaf2,.3,.16);
  const seam=solid(0x94a7b2,.31,.56), alloy=solid(0x728392,.28,.71);
  const petrol=solid(0x16324a,.34,.42), orange=solid(0xff804b,.33,.26);
  const trim=solid(0x344d60,.32,.53);
  const blue=new T.MeshStandardMaterial({color:0x52eee4,emissive:0x1ae5de,emissiveIntensity:.87,roughness:.25});
  const black=new T.MeshStandardMaterial({color:0x061322,metalness:.22,roughness:.24,envMapIntensity:.28});
  const cheek=new T.MeshBasicMaterial({color:0xf59776});
  const pearl=new T.MeshBasicMaterial({color:0xf5ffff});
  function group(parent,x=0,y=0,z=0){
    const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;
  }
  function part(parent,geo,mat,x,y,z){
    const m=new T.Mesh(geo,mat);m.position.set(x,y,z);parent.add(m);return m;
  }
  const box=(parent,w,h,d,r,mat,x=0,y=0,z=0)=>part(parent,new RoundedBoxGeometry(w,h,d,6,r),mat,x,y,z);
  function ball(parent,w,h,d,mat,x,y,z){
    const m=part(parent,new T.SphereGeometry(1,40,24),mat,x,y,z);m.scale.set(w,h,d);return m;
  }
  const cylinder=(parent,r,hh,mat,x=0,y=0,z=0)=>part(parent,new T.CylinderGeometry(r,r,hh,64),mat,x,y,z);
  function shell(parent,points,mat){
    const curve=new T.SplineCurve(points.map(([r,y])=>new T.Vector2(r,y)));
    return part(parent,new T.LatheGeometry(curve.getPoints(50),80),mat,0,0,0);
  }
  function path(parent,coords,thick,material){
    const curve=new T.CatmullRomCurve3(coords.map(v=>new T.Vector3(...v)));
    const stroke=part(parent,new T.TubeGeometry(curve,28,thick,10,false),material,0,0,0);
    [coords[0],coords.at(-1)].forEach(p=>ball(parent,thick,thick,thick,material,...p));
    return stroke;
  }
  function shadow(y,w,d,opacity,parent=scene){
    const c=document.createElement('canvas');c.width=c.height=256;
    const ctx=c.getContext('2d'),g=ctx.createRadialGradient(128,128,0,128,128,128);
    g.addColorStop(0,'#041930f0');g.addColorStop(.42,'#0a2038c0');g.addColorStop(.76,'#0d28453f');g.addColorStop(1,'#0d284500');
    ctx.fillStyle=g;ctx.fillRect(0,0,256,256);
    const m=part(parent,new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,opacity,depthWrite:false}),0,y,0);
    m.rotation.x=-Math.PI/2;
  }
  const rig=group(scene);
  shadow(-.006,4.75,3.35,.6);
  const base=group(rig);
  shell(base,[[0,.005],[.81,.005],[.91,.018],[.985,.06],[.984,.12],[.95,.148],[.02,.148]],petrol);
  shell(base,[[0,.11],[.98,.12],[1.005,.18],[.998,.27],[.944,.335],[.73,.366],[0,.37]],porcelain);
  cylinder(base,.679,.05,alloy,0,.377);
  cylinder(base,.61,.056,petrol,0,.421);
  cylinder(base,.62,.028,blue,0,.433);
  box(base,.39,.045,.025,.012,trim,0,.234,1.001);
  box(base,.24,.024,.028,.011,blue,0,.234,1.011);
  const waist=group(rig,0,.437,0);
  shell(waist,[[0,0],[.44,0],[.52,.034],[.60,.16],[.68,.76],[.665,1.03],[.57,1.255],[.40,1.311],[0,1.32]],porcelain);
  cylinder(waist,.50,.043,trim,0,.066);
  cylinder(waist,.37,.175,alloy,0,1.367);
  cylinder(waist,.40,.063,petrol,0,1.38);
  // Inlaid button, status point and speaker perforations.
  for(let i=-2;i<=2;i++)for(let j=0;j<2;j++){
    if(!j&&Math.abs(i)===2)continue;
    ball(waist,.018,.018,.016,trim,i*.073,.585+j*.058,.66-(i*i)*.004+j*.007);
  }
  ball(waist,.133,.133,.036,seam,0,.981,.655);
  ball(waist,.104,.104,.044,petrol,0,.981,.673);
  const diode=blue.clone();
  ball(waist,.055,.055,.036,diode,0,.981,.699);
  const arms=[];
  for(const side of [-1,1]){
    const hinge=group(waist,side*.637,1.075,0);
    cylinder(hinge,.17,.27,alloy).rotation.z=Math.PI/2;
    const arm=group(hinge,side*.191,0,0);arms.push(arm);
    ball(arm,.224,.231,.238,orange,0,0,0);
    const fin=group(arm,0,-.475,0);
    const outer=shell(fin,[[0,-.58],[.09,-.545],[.155,-.408],[.204,-.08],[.206,.232],[.189,.401],[.122,.486],[0,.514]],porcelain);
    outer.scale.set(.92,1,1.35);
    ball(arm,.064,.065,.063,seam,side*.186,.021,.027);
    ball(arm,.035,.036,.038,orange,side*.216,.021,.027);
  }
  const neck=group(waist,0,1.451,0);
  const head=group(neck,0,.715,0);
  box(head,1.88,1.51,1.396,.47,porcelain);
  box(head,1.87,1.492,1.403,.47,seam,0,0,-.021);
  box(head,1.897,1.524,1.393,.48,porcelain,0,0,.031);
  for (const side of [-1,1]){
    const pad=group(head,.936*side,-.019,-.028);
    pad.rotation.z=Math.PI/2;
    cylinder(pad,.34,.105,trim);
    cylinder(pad,.302,.147,orange);
    cylinder(pad,.23,.158,porcelain);
    cylinder(pad,.083,.166,alloy);
    cylinder(pad,.056,.172,orange);
  }
  // Rounded inset visor, built as a curved-edged extrusion for a soft, polished frame.
  function visor(w,h,r,d,mat,z) {
    const s=new T.Shape(),a=w/2,b=h/2;
    s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);
    s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);s.lineTo(-a+r,b);
    s.quadraticCurveTo(-a,b,-a,b-r);s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);
    return part(head,new T.ExtrudeGeometry(s,{depth:d,bevelSegments:6,bevelSize:.035,bevelThickness:.054,curveSegments:18}),mat,0,-.016,z);
  }
  visor(1.61,1.166,.46,.17,seam,.494);
  visor(1.57,1.126,.443,.153,trim,.546);
  visor(1.503,1.06,.401,.13,black,.607);
  const eyeGroup=group(head,0,.034,.794);
  for(const side of [-1,1]){
    const eye=group(eyeGroup,side*.319,0,0);
    const pill=part(eye,new T.CapsuleGeometry(.067,.131,12,24),blue,0,0,0);
    pill.scale.z=.28;
    ball(eye,.015,.023,.009,pearl,-.023,.07,.018);
    path(head,[[side*.427,-.13,.8],[side*.503,-.13,.8]],.018,cheek);
  }
  path(head,[[-.105,-.134,.796],[-.059,-.174,.798],[0,-.186,.799],[.059,-.174,.798],[.105,-.134,.796]],.018,blue);
  const pole=group(head,-.47,.684,-.05);
  cylinder(pole,.034,.245,alloy,0,.101,0);
  ball(pole,.099,.099,.099,orange,0,.244,0);
  ball(pole,.031,.027,.022,pearl,-.029,.28,.077);
  const media=matchMedia('(prefers-reduced-motion:reduce)');
  let az=-.34,elevation=.146,dirty=true,blink=false;
  const draw=()=>{
    if(!dirty||document.hidden)return;
    dirty=false;renderer.render(scene,camera);
  };
  function orient(){
    const a=camera.aspect;
    const radius=8.55*Math.max(1,.83/Math.max(a,.3));
    camera.position.set(Math.sin(az)*Math.cos(elevation)*radius,1.82+Math.sin(elevation)*radius,Math.cos(az)*Math.cos(elevation)*radius);
    camera.lookAt(0,1.82,0);dirty=true;draw();
  }
  function fit(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();orient();
  }
  let drag;
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,az,elevation};
    canvas.classList.add('grab');
  };
  canvas.onpointermove=e=>{
    if(!drag)return;
    az=drag.az-.009*(e.clientX-drag.x);
    elevation=Math.min(.64,Math.max(-.04,drag.elevation+.004*(e.clientY-drag.y)));
    orient();
  };
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>{drag=null;canvas.classList.remove('grab');};
  canvas.onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();az+=e.key==='ArrowLeft'?.17:-.17;orient();}
  };
  new ResizeObserver(fit).observe(canvas);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)fit();});
  function show(p){
    neck.rotation.x=-p.head*rad;waist.rotation.y=p.body*rad;
    arms[0].rotation.z=-(6+p.right)*rad;arms[1].rotation.z=(6+p.left)*rad;
    dirty=true;draw();
  }
  setInterval(()=>{
    if(media.matches||document.hidden||!canvas.clientWidth||blink||document.querySelector('dialog[open]')||canvas.getBoundingClientRect().bottom<0)return;
    blink=true;eyeGroup.scale.y=.13;dirty=true;draw();
    setTimeout(()=>{blink=false;eyeGroup.scale.y=1;dirty=true;draw();},115);
  },5450);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();});
  canvas.addEventListener('webglcontextrestored',fit);
  fit();show({head:0,body:0,left:0,right:0});
  return {show,lamp(color){
    diode.color.set(color);diode.emissive.set(color);
    diode.emissiveIntensity=color===0x314150?0:.8;
    dirty=true;draw();
  },reset(){az=-.34;elevation=.146;orient();}};
}
