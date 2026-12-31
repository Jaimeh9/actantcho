// LUMA P1, using the exterior meshes and hinge coordinates of the design model.
// Coordinates in millimetres. The front of the shell faces -Y, with Z up.
import * as T from './lib/three.module.min.js';
import {model,payload} from './lib/luma-p1.js?v=11';

const rad=Math.PI/180, clamp=T.MathUtils.clamp, g=model.geometry;
const rearAngle=148, homeAngle=33, homeElevation=14;
const offColor=0x314150;

// The packed mesh is a local ES module, so it also works with connect-src 'none'.
async function unpack(){
  const input=Uint8Array.from(atob(payload),c=>c.charCodeAt(0));
  const stream=new Blob([input]).stream().pipeThrough(new DecompressionStream('gzip'));
  const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
  let cursor=0;
  function channel(count){
    const out=new Uint16Array(count);
    let last=0;
    for(let i=0;i<count;i++){
      last=(last+bytes[cursor+i]+(bytes[cursor+count+i]<<8))&65535;
      out[i]=last;
    }
    cursor+=count*2;
    return out;
  }
  const parts=[];
  for(const [id,group,mat,count,size] of model.records){
    const position=new Float32Array(3*count),normal=new Int8Array(3*count),color=new Uint8Array(3*count);
    for(let axis=0;axis<3;axis++){
      const v=new Int16Array(channel(count).buffer);
      for(let i=0;i<count;i++)position[i*3+axis]=v[i]/480+(axis===2?65:0);
    }
    for(let axis=0;axis<3;axis++){
      for(let i=0;i<count;i++)normal[i*3+axis]=bytes[cursor++];
    }
    for(let i=0;i<count;i++){
      const a=bytes[cursor++],l=id==='02'?15+.94*a:8+.968*a;
      color[i*3]=color[i*3+1]=color[i*3+2]=Math.min(255,l);
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(position,3));
    geometry.setAttribute('normal',new T.BufferAttribute(normal,3,true));
    geometry.setAttribute('color',new T.BufferAttribute(color,3,true));
    geometry.setIndex(new T.BufferAttribute(channel(size),1));
    parts.push({id,group,mat,geometry});
  }
  if(cursor!==bytes.length)throw Error('Invalid P1 surface data');
  return parts;
}

// Project the floor in world space. Derivatives keep thin lines stable at grazing angles.
function gridFloor(){
  const mat=new T.ShaderMaterial({
    vertexShader:`
      varying vec2 vXY;
      void main(){
        vXY=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 vXY;
      float grid(vec2 p,float width){
        vec2 footprint=max(fwidth(p),vec2(0.00001));
        vec2 d=abs(fract(p+.5)-.5)/footprint;
        vec2 line=(1.-smoothstep(vec2(0.),vec2(width),d))*(1.-smoothstep(vec2(.12),vec2(.41),footprint));
        return max(line.x,line.y);
      }
      void main(){
        float r=length(vXY);
        float strength=1.-smoothstep(70.,480.,r);
        float fine=grid(vXY/15.,1.0);
        float coarse=grid(vXY/75.,1.10);
        vec3 c=mix(vec3(.819,.861,.902),vec3(.692,.754,.819),strength*.57);
        c=mix(c,vec3(.345,.451,.57),strength*max(.258*fine,.455*coarse));
        // Two contact shadows: a soft penumbra and the small gap under the foot.
        float d=length((vXY-vec2(3.,3.))*vec2(1.,1.02));
        float contact=1.-smoothstep(37.,50.,r);
        float shade=.435*(1.-smoothstep(31.,70.,d))+.53*contact;
        c=mix(c,vec3(.052,.094,.139),shade);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(new T.PlaneGeometry(8000,8000),mat);
  mesh.position.z=-.12;
  return mesh;
}

function lampGlow(){
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d'),gradient=ctx.createRadialGradient(64,64,0,64,64,64);
  for(const [pos,alpha] of [[0,.81],[.34,.41],[.5,.18],[.7,.045],[1,0]]){
    gradient.addColorStop(pos,'rgba(255,255,255,'+alpha+')');
  }
  ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  const sprite=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c),depthTest:false,depthWrite:false,transparent:true,blending:T.AdditiveBlending}));
  sprite.scale.set(28,28,1);sprite.position.set(0,-46.87,g.center+4.93);
  return sprite;
}

export async function robot(canvas,reportSide){
  const context=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power'});
  if(!context)throw Error('WebGL2 unavailable');
  const surfaces=await unpack();
  const renderer=new T.WebGLRenderer({canvas,context,alpha:false,antialias:true,powerPreference:'low-power'});
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(27,1,2,4200);
  camera.up.set(0,0,1);
  scene.background=new T.Color().setRGB(.819,.861,.902);
  scene.add(gridFloor());
  function group(parent,x=0,y=0,z=0){
    const obj=new T.Group();obj.position.set(x,y,z);parent.add(obj);return obj;
  }
  const yaw=group(scene),pitch=group(yaw,0,0,g.pitch),orb=group(pitch,0,0,-g.pitch);
  const joints={base:scene,yaw,orb},wings={};
  for(const sign of [-1,1]){
    const side=sign<0?'wingL':'wingR';
    const joint=group(orb,sign*g.px,0,g.pz);
    wings[side]=joint;
    joints[side]=group(joint,-sign*g.px,0,-g.pz);
  }
  const materials={
    porcelain:new T.MeshStandardMaterial({color:0xf4f3ee,vertexColors:true,roughness:.53,metalness:.012}),
    slate:new T.MeshStandardMaterial({color:0x485f73,vertexColors:true,roughness:.48,metalness:.10}),
    light:new T.MeshStandardMaterial({color:0x92dafa,vertexColors:true,roughness:.32,metalness:.04})
  };
  for(const {id,group,mat,geometry} of surfaces){
    const mesh=new T.Mesh(geometry,materials[mat]);mesh.name='P1-'+id;joints[group].add(mesh);
  }
  // Dark recesses behind the vents and port replace the internal electronics.
  const recess=new T.MeshBasicMaterial({color:0x1d2a36});
  const inner=new T.Mesh(new T.SphereGeometry(38,48,32),recess);
  inner.position.z=g.center;orb.add(inner);
  const vent=new T.Mesh(new T.BoxGeometry(28,4,24),recess);
  vent.position.set(0,39.25,g.center);orb.add(vent);
  const insert=new T.Mesh(new T.BoxGeometry(36,9,12),recess);
  insert.position.set(0,38,12.5);scene.add(insert);
  const ring=new T.Mesh(new T.CylinderGeometry(23,23,9,64),recess);
  ring.rotation.x=Math.PI/2;ring.position.z=39;yaw.add(ring);
  const hemi=new T.HemisphereLight(0xeaf4fd,0xc3d1dc,1.52);
  hemi.position.set(0,0,200);scene.add(hemi);
  const target=group(scene,0,0,68);
  function light(color,intensity){
    const m=new T.DirectionalLight(color,intensity);m.target=target;scene.add(m);return m;
  }
  const key=light(0xfff6ec,1.65),fill=light(0xd2e9ff,.54),rim=light(0xe0f2ff,1.22);
  const halo=lampGlow(),glow=new T.PointLight(0x45c7fb,10,19,2);
  orb.add(halo,glow);glow.position.set(0,-49.5,g.center+5);
  const facePoint=new T.Vector3(),faceOut=new T.Vector3(),toViewer=new T.Vector3();

  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let az=homeAngle,el=homeElevation,zoom=1,back=false,move=null;
  let lit=false,facing=1,visible=true,lost=false,dirty=true,frame=0,last=-1000;
  function active(){return visible&&!document.hidden&&!lost&&canvas.clientWidth>0&&canvas.clientHeight>0}
  function request(){
    dirty=true;
    if(!frame&&active())frame=requestAnimationFrame(draw);
  }
  function cameraPose(){
    const a=az*rad,e=el*rad,r=Math.max(383,309/camera.aspect)/zoom;
    const aim=65;
    camera.position.set(Math.sin(a)*Math.cos(e)*r,-Math.cos(a)*Math.cos(e)*r,aim+Math.sin(e)*r);
    camera.lookAt(0,0,aim);
    key.position.set(190*Math.sin(a-.85),-190*Math.cos(a-.85),272);
    fill.position.set(139*Math.sin(a+.68),-139*Math.cos(a+.68),103);
    rim.position.set(185*Math.sin(a+2.38),-185*Math.cos(a+2.38),215);
    if(!move){
      const rear=Math.cos(a)<0;
      if(rear!==back){back=rear;reportSide(back)}
    }
  }
  function draw(t){
    frame=0;if(!active())return;
    if(move){
      const f=motion.matches?1:clamp((t-move.start)/450,0,1),s=f*f*(3-2*f);
      az=move.az+move.step*s;el=move.el+(move.toEl-move.el)*s;zoom=move.zoom+(1-move.zoom)*s;
      if(f===1)move=null;
      cameraPose();dirty=true;
    }
    if(dirty){
      halo.getWorldPosition(facePoint);
      faceOut.set(0,-1,.106).normalize().transformDirection(orb.matrixWorld);
      facing=clamp((faceOut.dot(toViewer.copy(camera.position).sub(facePoint).normalize())-.06)*3.7,0,1);
    }
    const pulse=lit&&facing>0&&!motion.matches;
    if(dirty||(pulse&&t-last>=53)){
      const wave=pulse ? Math.pow(.5+.5*Math.cos(t*Math.PI/2000),1.45) : .65;
      materials.light.emissiveIntensity=lit ? .18+wave*1.05 : 0;
      glow.intensity=lit ? 2+7*wave : 0;
      halo.visible=lit&&facing>0;
      halo.material.opacity=(.13+.34*wave)*facing;
      renderer.render(scene,camera);dirty=false;last=t;
    }
    if(move||pulse)frame=requestAnimationFrame(draw);
  }
  function fit(){
    if(!canvas.clientWidth||!canvas.clientHeight||lost)return;
    const width=canvas.clientWidth,height=canvas.clientHeight;
    renderer.setSize(width,height,false);
    camera.aspect=width/height;camera.updateProjectionMatrix();cameraPose();request();
  }
  function turn(toAz,toEl){
    const step=((toAz-az)%360+540)%360-180;
    move={az,el,zoom,step,toEl,start:performance.now()};
    back=Math.cos(toAz*rad)<0;reportSide(back);
    request();
  }
  function manual(da,de,factor=1){
    move=null;az+=da;el=clamp(el+de,2,73);zoom=clamp(zoom*factor,.72,2.25);
    cameraPose();request();
  }
  const pointers=new Map();
  const separation=()=>{
    const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y);
  };
  canvas.onpointerdown=e=>{
    if(e.button!==0||pointers.size>=2)return;
    canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.classList.add('grab');
  };
  canvas.onpointermove=e=>{
    const p=pointers.get(e.pointerId);if(!p)return;
    const gap=pointers.size===2?separation():0;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(gap>0)manual(0,0,separation()/gap);
    else manual((p.x-e.clientX)*.5,(e.clientY-p.y)*.33);
  };
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
    pointers.delete(e.pointerId);if(!pointers.size)canvas.classList.remove('grab');
  };
  canvas.addEventListener('wheel',e=>{
    if(!e.deltaY)return;
    if(!e.ctrlKey&&((zoom<=.72&&e.deltaY>0)||(zoom>=2.25&&e.deltaY<0)))return;
    e.preventDefault();manual(0,0,Math.exp(-e.deltaY*(e.deltaMode ? .045 : .0015)));
  },{passive:false});
  canvas.onkeydown=e=>{
    const change={ArrowLeft:[12,0],ArrowRight:[-12,0],ArrowUp:[0,6],ArrowDown:[0,-6],'+':[0,0,1.1],'=':[0,0,1.1],'-':[0,0,.91]}[e.key];
    if(change){e.preventDefault();manual(...change)}
    else if(e.key==='Home'){e.preventDefault();turn(homeAngle,homeElevation)}
  };
  new ResizeObserver(fit).observe(canvas);
  if(window.IntersectionObserver)new IntersectionObserver(entries=>{
    visible=entries[0].isIntersecting;if(visible)request();
  }).observe(canvas);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)fit()});
  window.addEventListener('changeview',fit);
  motion.addEventListener?.('change',request);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true});
  canvas.addEventListener('webglcontextrestored',()=>{lost=false;fit()});
  function show(p){
    yaw.rotation.z=p.body*rad;
    pitch.rotation.x=-p.head*rad;
    wings.wingL.rotation.y=clamp(p.left,0,10)*rad;
    wings.wingR.rotation.y=-clamp(p.right,0,10)*rad;
    request();
  }
  function lamp(color){
    lit=color!==offColor;
    materials.light.color.set(color);
    if(lit)materials.light.color.lerp(new T.Color(0xffffff),.34);
    materials.light.emissive.set(color);glow.color.set(color);halo.material.color.set(color);
    request();
  }
  fit();
  return {show,lamp,fit,flip(){turn(back?0:rearAngle,back?10:13)},reset(){turn(homeAngle,homeElevation)}};
}
