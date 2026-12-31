import {RobotPort,serialAvailable,stationCommand} from './usb.js?v=3';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const svg=(name)=>'<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>';

const localKey='actantcho.usb.profile.v3',previousKey='actantcho.usb.profile.v2';
const modal=$('#modal');
const neutral=()=>({head:0,body:0,left:0,right:0});
let stage=null, pose=neutral(), displayed=neutral(), chosen='nod', list=[], volume=30, beforeMute=30;
let frame=0, preview='', partIndex=-1, toastClock=0;
let port=null, state=null, connecting=false, task='', stopEpoch=0, followTimer, following=false, nextTarget=null;
let volumeTimer=0, sound=null, requestedLamp=1, stagePromise=null;
let networkList=[], networkJob='', volumePending=false;
const lightColors=[0x314150,0x45c7fb,0xff963e,0x3ddf8d,0xbb81ff];
const lampNames=['已关闭','海蓝','日落','薄荷','暮紫'];
const voiceText=['你好呀，我在这里。','我听着呢。','走吧，一起去看海。','今天也辛苦啦。','在海底，有一颗发光的珍珠。点一下，输入暗号。零，二，零，零。'];
const connected=()=>!!port?.active&&!!state;
const live=()=>connected()&&$('#live').checked;
const angle=n=>(n>0?'+':'')+n+'°';
const text=(id,v)=>{const el=$(id);if(el.textContent!==v)el.textContent=v;};
const axis=[['head','抬头',-7,7,'°'],['body','转身',-18,18,'°'],['left','左翼',0,10,'°'],['right','右翼',0,10,'°']];
const presets={
 nod:{name:'点头',parts:[{head:4},{head:-7},{}],icon:'M7 8a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 15v6m-3-3 3 3 3-3'},
 up:{name:'抬头',parts:[{head:7},{}],icon:'M7 16a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 9V3m-3 3 3-3 3 3'},
 wave:{name:'挥翼',parts:[{right:10,head:4},{right:3},{right:10,head:3},{}],icon:'M5 19c3-9 6-12 16-15-1 7-5 14-12 14m-5 3L15 10M9 6 8 3M6 9 3 8'},
 left:{name:'向左看',parts:[{body:17,head:2},{}],icon:'M20 12c0 7-15 7-15 1 0-4 6-5 12-4M8 4 3 9l5 5'},
 right:{name:'向右看',parts:[{body:-17,head:2},{}],icon:'M4 12c0 7 15 7 15 1 0-4-6-5-12-4M16 4l5 5-5 5'},
 stretch:{name:'展翼',parts:[{head:5,right:10,left:10},{head:3,right:5,left:5},{}],icon:'M11 17C5 17 3 11 2 5c7 2 9 5 9 12Zm2 0c6 0 8-6 9-12-7 2-9 5-9 12ZM12 16v4'}
};
function tell(text){
  const node=$('#toast');node.textContent=text;node.hidden=false;clearTimeout(toastClock);
  toastClock=setTimeout(()=>node.hidden=true,3500);
}

function showPose(p){
  displayed={...p};
  stage?.show(displayed);
}
function labelRange(id,label,low,high,unit,parent,change){
  const row=document.createElement('div');row.className='slider';
  row.innerHTML='<label for="'+id+'">'+label+'</label><input id="'+id+'" type="range" min="'+low+'" max="'+high+'" step="1" aria-label="'+label+'"><output for="'+id+'"></output>';
  const field=row.querySelector('input'), readout=row.querySelector('output');
  const set=x=>{
    field.value=x;
    const t=(x-low)/(high-low)*100,zero=(0-low)/(high-low)*100,from=Math.min(t,zero),to=Math.max(t,zero);
    field.style.setProperty('--fill','linear-gradient(to right,#dfe7ee '+from+'%,#42779d '+from+'% '+to+'%,#dfe7ee '+to+'%)');
    readout.textContent=(x>0&&low<0?'+':'')+x+unit;
    field.setAttribute('aria-valuetext',readout.textContent);
  };
  field.oninput=()=>{const n=Number(field.value);set(n);change(n);};
  parent.append(row);
  return set;
}
const sliders={};
for(const [k,label,min,max,unit] of axis){
  sliders[k]=labelRange(k,label,min,max,unit,$('#joints'),x=>{
    endPreview();pose[k]=x;chosen='custom';mark();unsaved();
    if(live()&&(k==='head'||k==='body'))scheduleFollow();
    else showPose(pose);
    syncDevice();
  });
}
const volumeSet=labelRange('gain','音量',0,100,'%',$('#volumeRow'),x=>{updateVolume(x);unsaved();queueVolume();});
function updateVolume(x){
  volume=x;if(x)beforeMute=x;
  volumeSet(x);$('#percent').textContent=x+'%';
  $('#mute').textContent=x?'静音':'恢复音量';
  if(!x)stopMac();
  syncDevice();
}
function selectPose(p){
  pose=Object.fromEntries(axis.map(([k])=>[k,p[k]]));for(const [id] of axis)sliders[id](pose[id]);
  showPose(pose);mark();
}
function mark(){
  $$('#presets button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.name===chosen)));
}
function unsaved(){ $('#saveLabel').textContent='';}
function current(){return {name:chosen,ms:Number($('#pace').value),pose:{...pose}};}
function describe(item){return presets[item.name]?.name||'自定姿势';}
function framesFor(item){
  const parts=item.name==='custom'?[item.pose]:presets[item.name].parts;
  return parts.map(p=>({...neutral(),...p,ms:item.ms}));
}
function framesOf(items){
  const steps=items.flatMap(framesFor);
  const last=steps.at(-1);
  if(last&&axis.some(([k])=>last[k]!==0))steps.push({...neutral(),ms:950});
  return steps;
}
function usesWings(items){return framesOf(items).some(x=>x.left||x.right);}
function load(item,animate=false){
  if(animate&&live())endLive();
  endPreview();chosen=item.name;$('#pace').value=item.ms;
  selectPose(chosen==='custom'?item.pose:neutral());
  if(animate)startPreview('single');
  syncDevice();
}
for (const [name,v] of Object.entries(presets)){
  const b=document.createElement('button');b.type='button';b.dataset.name=name;
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+v.icon+'"/></svg>'+v.name;
  b.onclick=()=>{load({name,ms:Number($('#pace').value)},true);unsaved();};
  $('#presets').append(b);
}
function updatePlayButtons(){
  for (const [id,what,title] of [['#play','single','预览动作'],['#playSequence','sequence','预览序列']]){
    const btn=$(id),active=preview===what;
    btn.innerHTML=svg(active?'stop':'play')+'<span>'+(active?'停止预览':title)+'</span>';
  }
  $('#previewCaption').hidden=!preview;
}
function endPreview(reset=true){
  cancelAnimationFrame(frame);frame=0;
  if(preview){preview='';partIndex=-1;updatePlayButtons();
    $$('.chip').forEach(e=>e.classList.remove('current'));
    if(reset)showPose(chosen==='custom'?pose:neutral());
  }
}
function startPreview(mode){
  if(task)return;
  if(live())endLive();
  if(preview===mode){endPreview();return;}
  endPreview(false);
  const sequence=mode==='sequence'?list:[current()];
  if(!sequence.length)return;
  const steps=sequence.flatMap((item,i)=>framesFor(item).map(p=>({p,i})));
  if(steps.at(-1)&&axis.some(([k])=>steps.at(-1).p[k]!==0))steps.push({p:{...neutral(),ms:950},i:sequence.length-1});
  preview=mode;updatePlayButtons();
  let j=0,t0=performance.now(),from=mode==='single'&&chosen==='custom'?neutral():{...displayed};
  function draw(t){
    if(!preview)return;
    const {p,i}=steps[j];
    if (partIndex!==i){
      partIndex=i;
      const wings=usesWings([sequence[i]]);
      $('#previewCaption').textContent=(mode==='sequence'? (i+1)+' / '+sequence.length+' · ':'')+describe(sequence[i])+(wings?' · 仅模型':'');
      $$('.chip').forEach((c,index)=>c.classList.toggle('current',mode==='sequence'&&index===i));
    }
    const f=Math.max(0,Math.min(1,(t-t0)/p.ms)),w=f*f*(3-2*f);
    showPose(Object.fromEntries(axis.map(([k])=>[k,from[k]+(p[k]-from[k])*w])));
    if(f>=1){
      from=p;t0=t;j++;
      if(j>=steps.length){endPreview(mode==='single');return;}
    }
    frame=requestAnimationFrame(draw);
  }
  // Show the first pose and its caption together, before the next paint.
  draw(t0);
}
$('#play').onclick=()=>startPreview('single');
$('#playSequence').onclick=()=>startPreview('sequence');
$('#neutral').onclick=()=>{endPreview();chosen='custom';selectPose(neutral());unsaved();if(live())scheduleFollow();syncDevice();};
$('#view').onclick=()=>stage?.reset();
$('#pace').onchange=()=>{endPreview();unsaved();};
function renderSteps(){
  const box=$('#steps');box.replaceChildren();
  $('#count').textContent=list.length+' / 8';
  $('#clear').disabled=$('#playSequence').disabled=!list.length;$('#add').disabled=list.length>=8;
  if(!list.length)box.innerHTML='<div class="empty">选一个动作，点击「加入序列」</div>';
  list.forEach((item,i)=>{
    const chip=document.createElement('div');chip.className='chip';
    const choose=document.createElement('button');choose.title='载入第 '+(i+1)+' 个动作，'+item.ms+' 毫秒一段';
    choose.innerHTML='<b>'+String(i+1).padStart(2,'0')+'</b>'+describe(item);
    choose.onclick=()=>load(item,true);
    const remove=document.createElement('button');remove.className='remove';
    remove.setAttribute('aria-label','移除第 '+(i+1)+' 个动作');remove.innerHTML=svg('x');
    remove.onclick=()=>{endPreview();list.splice(i,1);renderSteps();unsaved();};
    chip.append(choose,remove);box.append(chip);
  });syncDevice();
}
$('#add').onclick=()=>{
  if(list.length>=8)return;
  endPreview();list.push(current());renderSteps();unsaved();
  $('#steps').scrollLeft=$('#steps').scrollWidth;
};
$('#clear').onclick=()=>{endPreview();list=[];renderSteps();unsaved();};
function validItem(a){
  return a&&typeof a.name==='string'&&[700,1050,1600].includes(a.ms)&&(a.name==='custom'||Object.hasOwn(presets,a.name))&&axis.every(([id,,lo,hi])=>Number.isInteger(a.pose?.[id])&&a.pose[id]>=lo&&a.pose[id]<=hi);
}
$('#save').onclick=()=>{
  try{
    localStorage.setItem(localKey,JSON.stringify({list,volume,selected:current()}));
    $('#saveLabel').textContent='已保存';tell('动作序列和预览音量已保存在这个浏览器。');
  }catch{tell('未能保存，请允许浏览器使用本机存储。');}
};
// Preserve older sequences without overwriting the original 0–55° arm profile.
function adaptProfile(data){
  if(!Array.isArray(data?.list)||data.list.length>8)return null;
  function adapt(item){
    if(!item?.pose)return null;
    const pose={...item.pose};
    for(const side of ['left','right']){
      const degree=pose[side];
      if(!Number.isInteger(degree)||degree<0||degree>55)return null;
      // A raised wing must stay preview-only even after rounding.
      pose[side]=degree===0?0:Math.max(1,Math.round(degree*10/55));
    }
    return {...item,pose};
  }
  return {...data,list:data.list.map(adapt),selected:adapt(data.selected)};
}
function restoreLocal(){
  try{
    const currentData=localStorage.getItem(localKey);
    const data=currentData===null?adaptProfile(JSON.parse(localStorage.getItem(previousKey))):JSON.parse(currentData);
    if(Array.isArray(data?.list)&&data.list.length<=8&&data.list.every(validItem)&&validItem(data.selected)
        &&Number.isInteger(data.volume)&&data.volume>=0&&data.volume<=100){
      list=data.list.map(x=>({name:x.name,ms:x.ms,pose:Object.fromEntries(axis.map(([k])=>[k,x.pose[k]]))}));volume=data.volume;load(data.selected);
      $('#saveLabel').textContent='已载入';
    }
  }catch{}
  mark();updateVolume(volume);selectPose(pose);renderSteps();
}
function switchPanel(id){
  if(live()&&id!=='pose')endLive();
  endPreview();stopMac();
  for(const btn of $$('nav button')){
    const on=btn.dataset.panel===id;
    btn.setAttribute('aria-selected',String(on));btn.tabIndex=on?0:-1;
    $('#'+btn.dataset.panel).hidden=!on;
  }
  syncDevice();
}
$$('nav button').forEach((btn,n)=>{
  btn.onclick=()=>switchPanel(btn.dataset.panel);
  btn.onkeydown=e=>{
    if(['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();const b=$$('nav button')[(n+(e.key==='ArrowRight'?1:2))%3];
      b.focus();b.click();
    }
  };
});

function reportSide(back){
  const btn=$('#flipView');
  btn.textContent=back?'看正面':'看背面';
  btn.setAttribute('aria-label',back?'切换到正面':'切换到背面');
}
$('#flipView').onclick=()=>stage?.flip();
function fallback(canvas){
  canvas.hidden=true;
  const alt=$('#alt'),face=alt.querySelector('.face'),orb=alt.querySelector('.orb');
  alt.removeAttribute('hidden');
  text('#previewMode','LUMA P1 · 2D');
  $('#drag').hidden=true;
  let back=false,position=neutral();
  function render(){
    const p=position;
    for(const el of alt.querySelectorAll('.rear'))el.toggleAttribute('hidden',!back);
    face.toggleAttribute('hidden',back);
    for(const edge of orb.querySelectorAll(':scope > .wingL,:scope > .wingR'))edge.toggleAttribute('hidden',back);
    orb.setAttribute('transform','translate('+p.body*.16+' '+(back?1:-1)*p.head*.42+')');
    face.setAttribute('transform','translate('+p.body*1.4+' '+(-p.head*1.4)+')');
    for(const side of ['L','R']){
      const angle=side==='L'?p.left:p.right;
      const sign=(side==='L'?-1:1)*(back?-1:1);
      for(const el of alt.querySelectorAll('.wing'+side)){
        el.setAttribute('transform','rotate('+(-sign*angle)+' '+(160+sign*52)+' 68)');
      }
    }
    reportSide(back);
  }
  return {
    show(p){position=p;render()},
    lamp(color){$('#p1-led').setAttribute('fill','#'+color.toString(16).padStart(6,'0'))},
    flip(){back=!back;render()},reset(){back=false;render()}
  };
}
function stageReady(){
  if(stagePromise)return;
  const canvas=$('#robot'),alt=$('#alt');
  stage=fallback(canvas);
  stage.show(displayed);stage.lamp(lightColors[requestedLamp]);
  text('#previewMode','载入 LUMA P1');
  $('#flipView').disabled=$('#view').disabled=true;
  stagePromise=import('./stage.js?v=11').then(async mod=>{
    const next=await mod.robot(canvas,reportSide);
    canvas.hidden=false;
    stage=next;
    stage.fit();stage.show(displayed);stage.lamp(lightColors[requestedLamp]);
    alt.setAttribute('hidden','');$('#drag').hidden=false;
    text('#previewMode','LUMA P1 · 3D');
  }).catch(()=>{
    stage=fallback(canvas);stage.show(displayed);stage.lamp(lightColors[requestedLamp]);
    tell('当前使用平面预览，可切换正面和背面。');
  }).finally(()=>{$('#flipView').disabled=$('#view').disabled=false});
}
// Two views share one document. Web Serial grants stay with this tab.
const connectionHint=()=>serialAvailable()?'':'实机连接请用电脑上的 Chrome 或 Edge 浏览器。';
function route(control){
  if(!control&&port?.active){disconnect();return;}
  if(!control&&connecting){return;}
  $('#desk').hidden=!control;$('#landing').hidden=control;
  document.title=control?'Actantcho · 机器人控制台':'Actantcho · Coming soon';
  window.scrollTo({top:0,behavior:'instant'});
  window.dispatchEvent(new Event('changeview'));
  if(control){
    $('meta[name=theme-color]').content='#f3f6f9';
    $('#deviceTitle').focus({preventScroll:true});
    stageReady();
  }else{
    endPreview();stopMac();clearNetwork();$('#toast').hidden=true;$('#connectHint').textContent=connectionHint();
  }
  syncDevice();
}
function goControl(){
  if(location.hash!=='#control')history.pushState(null,'','#control');
  route(true);
}
function toSea(){
  if(location.hash)history.replaceState(null,'',location.pathname+location.search);
  route(false);
}
window.addEventListener('popstate',()=>route(location.hash==='#control'));
$('#explore').onclick=goControl;
$('#home').onclick=()=>connected()?disconnect():toSea();
$('#connect').onclick=connect;
$('#usb').onclick=()=>connected()?disconnect():connect();
function linkStatus(s){
  if(!$('#landing').hidden)$('#connectHint').textContent=s;
  else tell(s);
}
async function connect(){
  if(connecting||connected())return;
  if(!serialAvailable())return linkStatus(connectionHint());
  connecting=true;stopMac();endPreview();syncDevice();
  if(!$('#landing').hidden)$('#connectHint').textContent='请在浏览器中选择连接机器人的 USB 串口。';
  const candidate=new RobotPort(s=>{if(port===candidate)readDevice(s);},why=>{
    if(port!==candidate)return;
    resetDevice();tell(why);
  });
  try{
    const s=await candidate.connect();
    if(!candidate.active)throw Error('连接已断开。');
    port=candidate;state=s;requestedLamp=Math.max(0,s.lamp);
    updateVolume(s.volume);
    if(s.head||s.body){chosen='custom';selectPose({...neutral(),head:s.head,body:s.body});}
    stage?.lamp(lightColors[requestedLamp]);
    goControl();tell('已连接 Actantcho。开启实时同步后可拖动关节。');
  }catch(e){await candidate.close();linkStatus(e.message);}
  finally{connecting=false;syncDevice();}
}
function resetDevice(){
  ++stopEpoch;clearTimeout(volumeTimer);volumePending=false;
  discardFollow();task='';networkJob='';state=null;port=null;
  $('#live').checked=false;$('#previewCaption').hidden=true;
  clearNetwork();stopMac();endPreview();
  if(modal.open)modal.close();
  showPose(pose);syncDevice();
}
async function disconnect(){
  if(connecting)return;
  const old=port;
  connecting=true;resetDevice();
  try{await old?.close()}finally{connecting=false;toSea();}
}
window.addEventListener('pagehide',()=>{
  const previous=port;resetDevice();previous?.close();
});
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)return;
  if(live()||task||state?.moving||state?.speaking||state?.pwm)stop(true);
  stopMac();endPreview();
});
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'){endPreview();stopMac();if(connected()&&(task||live()||state.moving||state.pwm||state.speaking))stop();}
});

function readDevice(s){
  const prior=state;state=s;
  if(prior&&Object.keys(prior).every(k=>k==='uptime'||s[k]===prior[k]))return;
  if(!volumePending&&!volumeTimer&&volume!==s.volume)updateVolume(s.volume);
  if(s.lamp>=0&&s.lamp!==requestedLamp){
    requestedLamp=s.lamp;
    stage?.lamp(lightColors[requestedLamp]);
  }
  if((live()||task==='motion')&&!preview&&(displayed.head!==s.head||displayed.body!==s.body))
    showPose({...neutral(),head:s.head,body:s.body});
  if(prior&&s.wifi!==prior.wifi){
    if(s.wifi===3)tell(s.auto?'网络已连接，开机将自动连接。':'网络已连接。');
    if(s.wifi===4)tell('连接没有成功，请检查网络、密码和信号。');
    if(s.wifi===7)tell('网络已连通，但设备未能保存设置。');
  }
  syncDevice();
}
function syncDevice(){
  const online=connected(),active=live(),s=state;
  const radioBusy=!!networkJob||s?.wifi===1||s?.wifi===2;
  const busy=!!task||!!s?.speaking;
  const locked=busy||connecting;
  const safe=online&&!locked&&!radioBusy&&!s.moving;
  $('#desk').toggleAttribute('data-connected',online);
  $('#desk').toggleAttribute('data-live',active);
  document.documentElement.dataset.usb=online?'connected':'';
  text('#usbLabel',online?'USB 已连接':'预览模式');
  text('#usb span',connecting?'连接中…':online?'断开':'连接 USB');
  text('#connect span',connecting?'正在连接…':'连接机器人');
  $('#usb').disabled=$('#connect').disabled=$('#explore').disabled=connecting;
  $('#stopDevice').hidden=!online;
  $('#stopDevice').disabled=!(task||s?.speaking||s?.moving||s?.pwm||active);
  $('#readback').hidden=!online;
  if(online){
    text('#deviceHead',angle(s.head));text('#deviceBody',angle(s.body));
    text('#actState',s.speaking?'播放中':s.moving?'运动中':s.pwm?'保持姿势':active?'同步中':'待机');
  }
  $('#live').disabled=!online||locked||radioBusy;
  $('#syncLine').title=online?'只同步抬头和转身滑杆。点击预览会退出同步。':'请先连接机器人。';
  for(const [k] of axis)$('#'+k).disabled=locked||(active&&['left','right'].includes(k));
  for(const item of $$('#presets button,.chip button,#neutral,#pace,#play'))item.disabled=locked;
  $('#add').disabled=locked||list.length>=8;
  $('#clear').disabled=$('#playSequence').disabled=locked||!list.length;
  $('#motionActions').hidden=!online;
  $('#sendPose').disabled=!safe||usesWings([current()]);
  $('#sendSequence').disabled=!safe||!list.length||usesWings(list);
  text('#motionInfo',!online?'预览不会驱动实机。连接 USB 后可以同步抬头和转身。':
      task==='motion'?'机器人正在执行。按 Esc 或点上方停止。':
      active?'抬头和转身会实时同步。选择预览会退出同步。':
      usesWings([current()])?'当前动作含翼片，仅支持模型预览。':
      list.length&&usesWings(list)?'序列含翼片动作，仅支持模型预览。':'抬头和转身可在实机执行，翼片仅供预览。');
  text('#deviceMsg',online?'Actantcho 1.0.0  ·  USB':'Actantcho  ·  预览模式');
  text('#tip',online?'角度为设备输出指令，无位置传感器反馈。':'预览和编排都在本机完成。');
  text('#soundMode',online?'机器人 · '+s.volume+'%':'本机预览');
  $('#gain').disabled=$('#mute').disabled=$('#clip').disabled=busy||connecting;
  $('#testSound').disabled=online?(!safe&&task!=='sound'||!volume):(!volume||connecting);
  const playing=!!sound||task==='sound';
  if($('#testSound').dataset.playing!==String(playing)){
    $('#testSound').innerHTML=svg(playing?'stop':'play')+'<span></span>';
    $('#testSound').dataset.playing=String(playing);
  }
  text('#testSound span',playing?'停止播放':online?'机器人试听':'本机试听');
  const lampOK=!online||s.lamp>=0;
  for(const b of $$('#lamps button')){
    b.disabled=locked||!lampOK;
    b.setAttribute('aria-pressed',String(+b.dataset.lamp===requestedLamp));
  }
  text('#colorName',lampOK?lampNames[requestedLamp]:'灯光不可用');
  const stored=online&&s.storedVolume===volume&&s.storedLamp===requestedLamp;
  text('#deviceProfile',!online?'连接 USB 后可以调整机器人音量和指示灯。':!s.storage?'设备存储不可用，本次调整仅在当前开机期间有效。':
    '当前开机设置为音量 '+s.storedVolume+'% · '+lampNames[s.storedLamp]+'。');
  $('#saveProfile').disabled=!safe||!s.storage||!lampOK||stored||volumePending||!!volumeTimer;
  text('#saveProfile',stored?'已是开机设置':'保存为开机设置');
  networkUI(online,radioBusy,locked);
}

// Send only the newest target. No backlog when a slider is moved faster than USB.
function discardFollow(){
  clearTimeout(followTimer);followTimer=0;nextTarget=null;
}
function scheduleFollow(){
  if(!live()||task)return;
  nextTarget=[pose.head,pose.body];
  if(!following&&!followTimer)followTimer=setTimeout(flushFollow,20);
}
async function flushFollow(){
  followTimer=0;
  if(!nextTarget||!live()||following||task)return;
  const target=nextTarget;nextTarget=null;following=true;
  const run=stopEpoch;
  try{await port.command('FOLLOW '+target.join(' '),{timeout:1250});}
  catch(e){if(run===stopEpoch){stop(true);tell(e.message);}}
  finally{
    following=false;
    if(nextTarget&&live()&&!followTimer)followTimer=setTimeout(flushFollow,42);
  }
}
function endLive(){
  if(!$('#live').checked)return;
  $('#live').checked=false;discardFollow();
  if(connected())port.command('STOP').catch(()=>{});
  syncDevice();
}
$('#live').onchange=()=>{
  if(!live()){stop(true);return;}
  endPreview();chosen='custom';selectPose({...neutral(),head:state.head,body:state.body});
  syncDevice();tell('实时同步已开。拖动抬头或转身即可控制机器人。');
};
async function stop(quiet=false){
  ++stopEpoch;discardFollow();task='';$('#live').checked=false;$('#previewCaption').hidden=true;
  stopMac();endPreview();syncDevice();
  const old=port;
  if(!old?.active)return;
  try{
    const {state:s}=await old.command('STOP',{timeout:1200});
    if(old!==port)return;
    if(!quiet){chosen='custom';selectPose({...neutral(),head:s.head,body:s.body});tell('已停止输出。');}
  }catch{if(!quiet)tell('设备未确认，请检查连接。');}
  syncDevice();
}
$('#stopDevice').onclick=()=>stop();
async function execute(items){
  if(!connected()||task||!items.length||usesWings(items)||state.moving||state.speaking)return;
  endPreview();endLive();stopMac();
  const run=++stopEpoch,device=port;
  task='motion';syncDevice();
  const frames=framesOf(items);
  try{
    for(const [i,p] of frames.entries()){
      if(run!==stopEpoch||device!==port||document.hidden)return;
      text('#previewCaption','实机动作  ·  '+(i+1)+' / '+frames.length);
      $('#previewCaption').hidden=false;
      const {state:s}=await device.command('MOVE '+[p.head,p.body,p.ms].join(' '),{wait:true,timeout:p.ms+2200});
      if(s.head!==p.head||s.body!==p.body)throw Error('设备回读与预期不一致，已停止。');
    }
    if(run===stopEpoch)tell('设备已完成动作序列。');
  }catch(e){if(run===stopEpoch){stop(true);tell(e.message);}}
  finally{if(run===stopEpoch){task='';$('#previewCaption').hidden=true;syncDevice();}}
}
$('#sendPose').onclick=()=>execute([current()]);
$('#sendSequence').onclick=()=>execute([...list]);

// Speaker and light controls.
function stopMac(){
  if(!sound)return;
  sound.onend=sound.onerror=null;sound=null;
  window.speechSynthesis?.cancel();syncDevice();
}
function queueVolume(){
  clearTimeout(volumeTimer);volumeTimer=0;
  if(connected())volumeTimer=setTimeout(()=>applyVolume().catch(e=>tell(e.message)),100);
}
async function applyVolume(){
  clearTimeout(volumeTimer);volumeTimer=0;
  if(!connected())return;
  const gain=volume,device=port;
  volumePending=true;syncDevice();
  try{await device.command('VOL '+gain);}
  finally{
    if(device===port){
      volumePending=false;
      if(gain===volume&&state.volume!==gain)updateVolume(state.volume);
      syncDevice();
    }
  }
}
$('#mute').onclick=()=>{updateVolume(volume?0:beforeMute);unsaved();queueVolume();};
$('#testSound').onclick=async()=>{
  if(task==='sound'){stop();return;}
  if(sound){stopMac();return;}
  if(task||!volume)return;
  const clip=$('#clip').value==='random'?Math.floor(Math.random()*4):+$('#clip').value;
  if(!connected()){
    const synth=window.speechSynthesis;
    const local=synth?.getVoices().find(x=>x.localService&&/^zh[-_](CN|Hans)/i.test(x.lang));
    if(!local)return tell('电脑没有可用的本地中文语音。连接机器人后可直接试听。');
    const phrase=new SpeechSynthesisUtterance(voiceText[clip]);phrase.voice=local;
    phrase.volume=volume/100;phrase.rate=.94;phrase.lang=local.lang;sound=phrase;
    phrase.onend=phrase.onerror=()=>{if(sound===phrase){sound=null;syncDevice();}};
    synth.speak(phrase);syncDevice();return;
  }
  const run=++stopEpoch,device=port;
  task='sound';syncDevice();
  try{
    if(volumeTimer||volumePending||state.volume!==volume)await applyVolume();
    if(run!==stopEpoch||device!==port)return;
    await device.command('SAY '+clip,{wait:true,timeout:13000});
    if(run===stopEpoch)tell('示例语音播放完成。');
  }catch(e){if(run===stopEpoch){stop(true);tell(e.message);}}
  finally{if(run===stopEpoch){task='';syncDevice();}}
};
for(const btn of $$('#lamps button'))btn.onclick=async()=>{
  const value=+btn.dataset.lamp;
  if(connected()){
    try{await port.command('LED '+value);}catch(e){tell(e.message);}
  }else{requestedLamp=value;stage?.lamp(lightColors[value]);syncDevice();}
};
$('#saveProfile').onclick=async()=>{
  if(!connected())return;
  try{
    const {state:s}=await port.command('SAVE');
    if(s.storedVolume===volume&&s.storedLamp===requestedLamp)tell('已保存开机音量和灯光。');
    else tell('设备设置有变化，请核对后再保存。');
  }catch(e){tell(e.message);}
};

// Only access point names and signal strengths are shown in the current tab.
// Keep names and credentials out of URL, logs, browser storage and GitHub.
const wifiNames=['已关闭','扫描中','正在连接','已连接','未连接','待机','无线不可用','已连接'];
const wifiText=[
  '扫描附近的 2.4 GHz 网络，或手动输入网络名称。设置网络不影响 USB 控制。',
  '机器人正在查找附近的 2.4 GHz 网络。','正在等待机器人获取网络地址，最多需要 20 秒。',
  '机器人已获得网络地址。USB 仍是当前的控制方式。',
  '未连上网络。请检查网络名称和密码，再试一次。','机器人已开启 Wi-Fi。请选择网络。',
  '无线模块未能启动。请断开 USB 后重新上电。','网络已连接，但设备未能保存新的设置。'
];
function clearNetwork(){
  networkList=[];$('#networks').replaceChildren(new Option('手动输入网络名',''));
  $('#ssid').value=$('#password').value='';
  $('#remember').checked=$('#openWifi').checked=false;
}
function networkUI(online,busy,locked){
  const wifi=online?state.wifi:0;
  text('#wifiState',online?wifiNames[wifi]+([3,7].includes(wifi)?' · '+state.rssi+' dBm':''):'未连接 USB');
  text('#wifiSummary',online?wifiText[wifi]:'连接机器人后，可以通过 USB 扫描附近的 2.4 GHz 网络。');
  const disable=!online||busy||locked||!!state?.moving;
  const selected=networkList[+$('#networks').value-1];
  const open=$('#openWifi').checked;
  $('#openRow').hidden=!!selected&&selected.auth!==0;
  $('#scan').disabled=$('#ssid').disabled=disable;
  text('#scan span',wifi===1?'正在扫描…':'扫描网络');
  $('#networks').disabled=disable||!networkList.length;
  $('#openWifi').disabled=disable;
  $('#password').disabled=disable||open;
  $('#remember').disabled=disable||!state?.storage;
  $('#join').disabled=disable||!$('#ssid').value||(!open&&!$('#password').value);
  $('#off').disabled=!online||!!networkJob||locked||!!state?.moving||(wifi===0&&!state?.auto);
  $('#savedNetwork').hidden=!online||!state?.saved;
  $('#rejoin').disabled=$('#forget').disabled=disable;
  text('#join',wifi===2?'连接中…':'连接网络');
}
async function netTask(op){
  if(!connected()||networkJob)return;
  const device=port;
  const kind=op.split(' ',1)[0];
  networkJob=kind;syncDevice();
  try{
    const result=await device.command(op,{wait:kind==='SCAN',timeout:kind==='SCAN'?15500:4500});
    if(device!==port)return;
    if(kind==='SCAN'){
      clearNetwork();networkList=result.aps;
      for(const [i,ap] of networkList.entries()){
        const opt=new Option(ap.name+'  ·  '+ap.rssi+' dBm'+(ap.auth===0?'  ·  开放':''),String(i+1));
        $('#networks').append(opt);
      }
      tell(networkList.length?'已找到 '+networkList.length+' 个网络，请在列表中选择。':'没有发现可用的网络。也可以手动输入。');
    }
    if(kind==='OFF'||kind==='FORGET'){
      clearNetwork();tell(kind==='OFF'?'已关闭 Wi-Fi。':'网络已从 Actantcho 设置中移除。');
    }
  }catch(e){if(device===port)tell(e.message);}
  finally{if(device===port){networkJob='';syncDevice();}}
}
$('#scan').onclick=()=>netTask('SCAN');
$('#off').onclick=()=>netTask('OFF');
$('#networks').onchange=()=>{
  const ap=networkList[+$('#networks').value-1];
  $('#ssid').value=ap?.name||'';$('#password').value='';
  $('#openWifi').checked=false;syncDevice();
  if(ap?.auth===0)tell('这是开放网络。确认后才能无密码连接。');
  if(!ap)$('#ssid').focus();
};
$('#ssid').oninput=()=>{
  $('#networks').value='';$('#password').value='';$('#openWifi').checked=false;syncDevice();
};
$('#openWifi').onchange=()=>{$('#password').value='';syncDevice();};
$('#password').oninput=syncDevice;
$('#join').onclick=()=>{
  if(!connected())return;
  const selected=networkList[+$('#networks').value-1];
  if(selected?.auth===0&&!$('#openWifi').checked)return tell('连接开放网络前，请勾选无密码选项。');
  if(selected&&selected.auth!==0&&$('#openWifi').checked)return tell('请选择正确的网络类型。');
  try{
    const op=stationCommand($('#ssid').value,$('#openWifi').checked?'':$('#password').value,$('#remember').checked);
    $('#password').value='';netTask(op);
  }catch(e){tell(e.message);}
};
$('#rejoin').onclick=()=>netTask('ON');
$('#forget').onclick=()=>dialog('忘记网络','<p>这将关闭 Wi-Fi，并删除 Actantcho 保存的网络名称和密码。</p>','确认忘记',()=>netTask('FORGET'));
function dialog(title,body,label,action){
  text('#modalTitle',title);
  $('#modalBody').innerHTML=body;
  const buttons=$('#modalActions');buttons.replaceChildren();
  if(action){
    const cancel=document.createElement('button');cancel.textContent='取消';cancel.className='pale';cancel.onclick=()=>modal.close();
    const confirm=document.createElement('button');confirm.textContent=label;confirm.className='primary';
    confirm.onclick=()=>{modal.close();action();};buttons.append(cancel,confirm);
  }
  modal.showModal();
}
$('#details').onclick=()=>{
  const info=connected()?
   '<dl><dt>固件</dt><dd>Actantcho 1.0.0</dd><dt>连接方式</dt><dd>USB · ESP32-S3</dd><dt>本次开机</dt><dd>'+state.uptime+' 秒</dd><dt>网络状态</dt><dd>'+wifiNames[state.wifi]+'</dd></dl>':
   '<p>请用 USB 数据线将机器人接到电脑，使用 Chrome 或 Edge 点击连接，选择机器人的 USB 串口。</p>';
  dialog('设备信息',info+'<p>LUMA P1 可预览点头、转身和双翼开合。实机支持抬头和转身，回读显示设备发给舵机的相对角度指令。翼片仅供预览。</p><p>开启实时同步后，拖动滑杆会让机器人运动。按 Esc、停止或切换到其他标签页可停止输出。</p>');
};
$('#close').onclick=()=>modal.close();
modal.onclick=e=>{
  if(e.target!==modal)return;
  const b=modal.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)modal.close();
};
// Local only. Do not touch the speech engine unless the user previews a voice.
$('#tab-voice').addEventListener('click',()=>{if(!connected())window.speechSynthesis?.getVoices();});
restoreLocal();
route(location.hash==='#control');
