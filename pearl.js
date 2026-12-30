import {normalize,uid,validBundle,parsePack,monthDay,openFor,sealText,readText,newCard,getFile,usableType,mediaKind,filename,download} from './kit.js?v=7';
const $=id=>document.getElementById(id);
const tide=$('tide'),input=$('digits'),message=$('message'),gate=$('gate'),gift=$('gift'),media=$('material');
const text=(id,s)=>$(id).textContent=s;
const show=(id,v)=>$(id).hidden=!v;
const focus=el=>el.focus({preventScroll:true});
let epoch=0,current=null,mailPack=null,busy=false,url='',speech=null,dirtyAction=null;
let editing=null,saving=false,items=[],listing=0,shareId='';
const gateTitle=$('tideTitle').textContent;
function setBusy(v){
  busy=v;input.readOnly=v;
  $('unlock').disabled=v;
  $('unlock').setAttribute('aria-label',v?'Opening message':'Open message');
  gate.setAttribute('aria-busy',String(v));
}
function stopVoice(){
  if(!speech)return;
  speech.onend=speech.onerror=null;
  speech=null;window.speechSynthesis?.cancel();
  $('readAloud').querySelector('span').textContent='本机朗读';
}
// A date can be a voice greeting. Resume inside the submit gesture, before any
// asynchronous decryption. The context stays silent unless a matching card opens.
let audioContext=null,clipSource=null,activeAudio=null,playToken=0;
function primeAudio(){
  const Context=window.AudioContext||window.webkitAudioContext;
  if(!Context||audioContext)return;
  try{
    audioContext=new Context({latencyHint:'interactive'});
    audioContext.resume().catch(()=>{});
  }catch{audioContext=null}
}
function releaseAudio(){
  const ctx=audioContext;audioContext=null;
  if(ctx)ctx.close().catch(()=>{});
}
function endClip(){
  playToken++;
  if(clipSource){clipSource.onended=null;try{clipSource.stop()}catch{}clipSource.disconnect();clipSource=null}
  if(activeAudio){
    activeAudio.onended=activeAudio.onerror=activeAudio.onpause=null;
    activeAudio.pause();activeAudio=null;
  }
  $('playVoice').onclick=null;show('greeting',false);
  releaseAudio();tide.classList.remove('birthday');
}
function voiceState(s){
  const b=$('playVoice');
  b.dataset.state=s;b.disabled=s==='loading';
  b.setAttribute('aria-label',s==='playing'?'Stop':s==='done'?'Replay':'Play');
  text('playLabel',s==='playing'?'Stop':s==='done'?'Replay':s==='loading'?'Opening…':'Play');
}
function mountGreeting(el,content,meta){
  const card=current;
  const b=$('playVoice');
  activeAudio=el;el.hidden=true;el.controls=false;
  show('greeting',true);show('voiceCredit',!!card.card.publicVoice&&meta.voice==='wyang-cmn');
  show('material',false);show('kind',false);tide.classList.add('birthday');
  $('voiceSave').href=url;$('voiceSave').download=filename(meta.file);
  text('playNotice','');
  function isLive(n){return n===playToken&&card===current&&tide.open&&!document.hidden}
  function finish(n){
    if(n!==playToken||card!==current)return;
    if(clipSource){clipSource.onended=null;clipSource.disconnect();clipSource=null}
    voiceState('done');releaseAudio();
  }
  function stop(){
    playToken++;el.pause();
    if(clipSource){clipSource.onended=null;try{clipSource.stop()}catch{}clipSource.disconnect();clipSource=null}
    voiceState('done');releaseAudio();
  }
  async function play(){
    const n=++playToken;
    if(!isLive(n)){voiceState('ready');return}
    voiceState('loading');text('playNotice','');
    // Decode short voice clips in the already activated audio context. Always
    // leave a direct, user-initiated HTML media playback option if needed.
    const ctx=audioContext;
    if(ctx&&ctx.state==='running'&&content.length<1500000){
      try{
        const buffer=await ctx.decodeAudioData(content.slice().buffer);
        if(!isLive(n))return;
        if(ctx.state==='running'){
          const src=ctx.createBufferSource();src.buffer=buffer;src.connect(ctx.destination);
          src.onended=()=>finish(n);clipSource=src;src.start();voiceState('playing');return;
        }
      }catch{if(!isLive(n))return}
    }
    releaseAudio();
    el.onended=()=>finish(n);
    el.onpause=()=>{if(!el.ended)finish(n)};
    el.onerror=()=>{if(isLive(n)){voiceState('ready');text('playNotice','Audio unavailable.')}};
    try{
      el.currentTime=0;
      await el.play();
      if(isLive(n)&&!el.paused&&!el.ended)voiceState('playing');
      else if(n===playToken)finish(n);
    }catch(e){
      if(!isLive(n))return;
      voiceState('ready');
      if(e.name!=='NotAllowedError')text('playNotice','Tap to try again.');
    }
  }
  b.onclick=()=>b.dataset.state==='playing'?stop():play();
  if(meta.auto!==false&&!document.hidden)play();
  else{voiceState('ready');releaseAudio()}
}
function pauseOnHide(){
  if(clipSource||activeAudio){
    playToken++;
    if(clipSource){clipSource.onended=null;try{clipSource.stop()}catch{}clipSource.disconnect();clipSource=null}
    activeAudio?.pause();voiceState('done');
  }
  releaseAudio();
}

function clearMedia(){
  endClip();show('voiceCredit',false);$('voiceSave').removeAttribute('href');
  stopVoice();
  for(const el of media.querySelectorAll('audio,video')){el.pause();el.removeAttribute('src');el.load()}
  media.replaceChildren();
  if(url){URL.revokeObjectURL(url);url=''}
}
function endShare(){
  shareId='';$('mailLink').value='';show('sharePanel',false);text('shareResult','');
}
function count(){text('replyCount',message.value.length+' / 2000')}
function abandon(){
  editing=null;message.value='';count();text('saveReply','保存回信');
  show('cancelEdit',false);text('replyStatus','');
}
function lock(){
  epoch++;listing++;saving=false;message.readOnly=false;$("saveReply").disabled=false;
  current=null;items=[];dirtyAction=null;endShare();clearMedia();abandon();
  $('tideTitle').lang='en';text('tideTitle',gateTitle);
  show('kind',false);text('kind','');input.removeAttribute('aria-invalid');
  text('letter','');text('answer','');text('voiceInfo','');
  show('gift',false);show('gate',true);show('discard',false);show('relock',false);
  show('responses',false);show('writeBack',true);
  $('replyList').replaceChildren();input.value='';
  setBusy(false);tide.scrollTop=0;tide.classList.remove('opened');
  if(tide.open)focus(input);
}
function closeNow(){
  mailPack=null;lock();if(tide.open)tide.close();
}
function unsaved(){
  return message.value.trim()!==(editing?.body||'');
}
function guard(action){
  if(saving){text('replyStatus','正在保存，请稍候。');return}
  if(!unsaved())return action();
  dirtyAction=action;show('discard',true);show('gift',false);show('relock',false);tide.scrollTop=0;
  focus($('discardNo'));
}
function resume(){
  dirtyAction=null;show('discard',false);show('gift',true);show('relock',true);
  message.focus();
}
$('discardNo').onclick=resume;
$('discardYes').onclick=()=>{const fn=dirtyAction;resume();abandon();fn?.()};
function dismiss(){if(dirtyAction)resume();else guard(closeNow)}
$('dismiss').onclick=dismiss;
$('relock').onclick=()=>guard(lock);
tide.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
tide.addEventListener('click',e=>{
  if(e.target!==tide)return;
  const r=tide.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss();
});
function enter(pack=null){
  if(tide.open||$('landing').hidden)return;
  mailPack=pack;lock();
  tide.showModal();focus(input);
}
$('pearl').onclick=()=>enter();
window.addEventListener('changeview',()=>{if($('landing').hidden&&tide.open)closeNow()});
window.addEventListener('pagehide',()=>{if(tide.open)closeNow()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){pauseOnHide();stopVoice();media.querySelector('audio,video')?.pause()}});
input.oninput=()=>{if(!busy){text('answer','');input.removeAttribute('aria-invalid')}};
function retry(note){
  setBusy(false);input.setAttribute('aria-invalid','true');text('answer',note);focus(input);input.select();
}
gate.addEventListener('submit',async e=>{
  e.preventDefault();if(busy||!tide.open||current)return;
  if(!normalize(input.value))return retry('Enter a code.');
  if(!window.crypto?.subtle){text('answer','Open this page over HTTPS in a supported browser.');return}
  const token=++epoch,phrase=input.value;
  if(!mailPack&&monthDay(phrase))primeAudio();
  setBusy(true);text('answer','');
  try{
    const pack=mailPack||validBundle((await import('./library.js?v=7')).default);
    if(token!==epoch)return;
    const found=await openFor(pack,phrase);
    if(token!==epoch)return;
    if(!found){
      releaseAudio();
      return retry('Incorrect code. Try again.');
    }
    const file=await getFile(found);
    if(token!==epoch)return;
    current={...found,salt:pack.salt,token};input.value='';
    present(found.meta,file);
    await listReplies();
  }catch(e){
    if(token!==epoch)return;
    releaseAudio();if(current)lock();
    if(e.message==='word')return retry('Try a shorter code.');
    text('answer',mailPack?'This link is incomplete.':'Could not open the message. Please try again.');
    setBusy(false);
  }
});
function present(meta,file){
  setBusy(false);show('gate',false);show('gift',true);show('relock',true);
  tide.classList.add('opened');
  const kind=file?mediaKind(meta.mime):'letter';
  const narration=!mailPack&&meta.demo==='voice';
  const birthday=!mailPack&&meta.birthday===true&&kind==='audio';
  if(!birthday)releaseAudio();
  const label=narration?'本机合成语音':({audio:'录音',video:'短片',image:'图片',file:'附件',letter:'来信'})[kind];
  show('kind',true);$('tideTitle').removeAttribute('lang');
  text('kind',meta.reply?'海底回信':(meta.demo?'示例 · ':'')+label);
  text('tideTitle',meta.title);text('letter',meta.text);
  show('letter',!!meta.text);show('material',!!file);show('listenRow',narration);
  if(narration)window.speechSynthesis?.getVoices();
  if(file){
    const type=usableType(meta.mime);
    url=URL.createObjectURL(new Blob([file],{type}));
    const a=document.createElement('a');
    a.href=url;a.download=filename(meta.file);a.className='savefile';
    a.textContent=kind==='file'?'下载附件 · '+a.download:'下载原文件';
    if(kind!=='file'){
      const el=document.createElement(kind==='image'?'img':kind);
      if(kind==='image')el.alt=meta.title;
      else{el.controls=true;el.playsInline=true;el.preload='metadata';el.setAttribute('aria-label',meta.title)}
      if(!birthday)el.addEventListener('error',()=>{if(el.isConnected){el.hidden=true;a.textContent='浏览器无法预览，下载文件'}});
      el.src=url;media.append(el);
      if(birthday)mountGreeting(el,file,meta);
      else if(meta.auto&&!mailPack&&!document.hidden&&(kind==='audio'||kind==='video')){
        el.play().catch(()=>{}); // Native controls remain available if the browser declines.
      }
    }
    media.append(a);
  }
  tide.scrollTop=0;focus($('tideTitle'));
}
$('readAloud').onclick=()=>{
  if(speech){stopVoice();return}
  text('voiceInfo','');
  const player=window.speechSynthesis;
  const voice=player?.getVoices().find(x=>x.localService&&/^zh[-_](CN|Hans)/i.test(x.lang));
  if(!voice){text('voiceInfo','这台设备没有可用的本地中文语音，可阅读上方文字。');return}
  const s=new SpeechSynthesisUtterance($('letter').textContent);
  speech=s;s.voice=voice;s.lang=voice.lang;s.rate=.94;s.volume=.64;
  $('readAloud').querySelector('span').textContent='停止朗读';
  s.onend=s.onerror=e=>{
    if(speech!==s)return;
    speech=null;$('readAloud').querySelector('span').textContent='本机朗读';
    if(e.type==='error')text('voiceInfo','朗读暂不可用，可以先看文字。');
  };
  player.speak(s);
};

// Each saved reply is independent. Other tabs can append without replacing this list.
const prefix=c=>'actantcho.reply.v1.'+c.id+'.';
const context=(c,id)=>c.id+'/reply/'+id;
function button(label,action){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.className='under';b.onclick=action;return b;
}
async function listReplies(){
  const c=current,run=++listing;if(!c)return;
  const list=[];let skipped=0;
  try{
    const ids=Object.keys(localStorage).filter(k=>k.startsWith(prefix(c)));
    for(const name of ids){
      if(c!==current||listing!==run)return;
      const id=name.slice(prefix(c).length);
      if(!/^[0-9a-f]{32}$/.test(id))continue;
      try{
        const raw=localStorage.getItem(name);
        if(!raw||raw.length>30000)continue;
        const data=await readText(c.key,context(c,id),JSON.parse(raw));
        if(typeof data.body==='string'&&data.body.length<=2000&&Number.isSafeInteger(data.time))list.push({...data,id,raw});
      }catch{skipped++}
    }
  }catch{
    if(c===current)text('replyStatus','浏览器限制了本地保存，请保留文字副本。');
  }
  if(c!==current||listing!==run)return;
  if(skipped)text('replyStatus','有回信暂时无法读取，原记录已保留。');
  items=list.sort((a,b)=>b.time-a.time);
  const area=$('replyList');area.replaceChildren();
  text('writeBack',items.length?'查看回信 · '+items.length:'写回信');
  for(const item of items){
    const box=document.createElement('article'),time=document.createElement('time'),body=document.createElement('p'),actions=document.createElement('div');
    time.textContent=new Date(item.time).toLocaleString('zh-CN',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
    body.textContent=item.body;
    const controls=()=>actions.replaceChildren(
      button('分享',()=>share(item,c)),
      button('导出文本',()=>download('Actantcho-回信.txt',new Blob([item.body],{type:'text/plain;charset=utf-8'}))),
      button('编辑',()=>guard(()=>{abandon();endShare();editing=item;message.value=item.body;count();show('cancelEdit',true);text('saveReply','保存修改');message.focus()})),
      button('删除',()=>actions.replaceChildren(button('取消',controls),button('确认删除',()=>{
        if(c!==current||saving)return;
        if(editing?.id===item.id){text('replyStatus','请先完成编辑。');return}
        try{
          if(localStorage.getItem(prefix(c)+item.id)!==item.raw){text('replyStatus','这封回信刚有变动，请重新查看。');listReplies();return}
          localStorage.removeItem(prefix(c)+item.id);
          if(shareId===item.id)endShare();
          text('replyStatus','已从此浏览器删除。');listReplies();
        }catch{text('replyStatus','删除未成功，请检查浏览器设置。')}
      })))
    );
    controls();box.append(time,body,actions);area.append(box);
  }
}
$('writeBack').onclick=()=>{
  show('responses',true);show('writeBack',false);
  if(items.length)$('responses').scrollIntoView({block:'nearest'});
  else message.focus();
};
message.oninput=count;
$('cancelEdit').onclick=()=>guard(abandon);
$('replyForm').onsubmit=async e=>{
  e.preventDefault();
  const c=current,body=message.value.trim();
  if(!c||saving)return;
  if(!body){text('replyStatus','先写一点想说的话吧。');message.focus();return}
  const id=editing?.id||uid(),name=prefix(c)+id;
  saving=true;$('saveReply').disabled=true;message.readOnly=true;
  try{
    const data=await sealText(c.key,context(c,id),{body,time:Date.now()});
    if(c!==current)return;
    if(editing&&localStorage.getItem(name)!==editing.raw){
      editing=null;show('cancelEdit',false);text('saveReply','另存回信');
      text('replyStatus','另一页已修改这封回信。你的文字还在，请另存。');await listReplies();return;
    }
    localStorage.setItem(name,JSON.stringify(data));
    abandon();endShare();await listReplies();
    if(c===current)text('replyStatus','已保存在此浏览器。');
  }catch{
    if(c===current)text('replyStatus','未能保存，文字还在。请先复制，再检查浏览器的存储空间和权限。');
  }finally{
    if(c===current){saving=false;message.readOnly=false;$("saveReply").disabled=false}
  }
};
window.addEventListener('storage',e=>{
  if(current&&(!e.key||e.key.startsWith(prefix(current)))){endShare();listReplies()}
});

// The sender explicitly shares a link, and the recipient enters the same code.
// A fragment never contains the word, decoded title or clear text of a reply.
const mailPrefix='#pearl=';
function makeLink(pack){
  const fragment=btoa(JSON.stringify(pack)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  return 'https://actantcho.com/'+mailPrefix+fragment;
}
async function share(item,c){
  if(c!==current)return;
  endShare();shareId=item.id;
  try{
    const card=await newCard(c.key,{title:'给你的回信',text:item.body,reply:true},null);
    if(c.card.access)card.access=c.card.access;
    if(c!==current||shareId!==item.id)return;
    const link=makeLink({format:'actantcho-pearl-1',salt:c.salt,cards:[card]});
    $('mailLink').value=link;
    show('nativeShare',typeof navigator.share==='function'&&(!navigator.canShare||navigator.canShare({url:link})));
    text('shareInfo',link.length<=2000?'把链接发给对方，用相同的 Code 阅读。简单口令只适合试玩。':'链接较长，请完整复制给对方，使用相同的 Code 阅读。');
    show('sharePanel',true);$('sharePanel').scrollIntoView({block:'nearest'});focus($('sharePanel').querySelector('h3'));
  }catch{if(c===current)text('replyStatus','分享暂不可用，可以导出文本。')}
}
$('endShare').onclick=endShare;
$('copyLink').onclick=async()=>{
  const field=$('mailLink'),link=field.value;
  if(!link)return;
  try{await navigator.clipboard.writeText(link);if(field.value===link)text('shareResult','已复制。把链接发给对方即可。')}
  catch{if(field.value===link){field.focus();field.select();text('shareResult','链接已选中，请手动复制。')}}
};
$('nativeShare').onclick=async()=>{
  const link=$('mailLink').value;
  if(!link)return;
  try{await navigator.share({title:'Actantcho · 海底的回信',url:link})}
  catch(e){if(e.name!=='AbortError'&&link===$('mailLink').value)text('shareResult','未能打开分享菜单，可复制链接。')}
};
function openMail(){
  if(!location.hash.startsWith(mailPrefix)||$('landing').hidden||tide.open)return;
  const data=location.hash.slice(mailPrefix.length);
  history.replaceState(null,'',location.pathname+location.search);
  window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if($('landing').hidden||tide.open)return;
    try{
      if(!/^[a-zA-Z0-9_-]{1,16384}$/.test(data))throw Error('mail');
      const p=parsePack(atob(data.replace(/-/g,'+').replace(/_/g,'/')));
      if(p.cards.length!==1||p.cards[0].payload||p.cards[0].publicVoice||p.cards[0].editor)throw Error('mail');
      enter(p);
    }catch{enter();text('answer','This link is incomplete.')}
  }));
}
window.addEventListener('hashchange',openMail);
if(document.readyState==='complete')openMail();else window.addEventListener('load',openMail,{once:true});
