import {normalize,uid,validBundle,loadPack,parsePack,derive,sealText,readText,findCard,newCard,getFile,usableType,mediaKind,filename,download} from './kit.js?v=5';
const $=id=>document.getElementById(id);
const tide=$('tide'),input=$('digits'),message=$('message'),gate=$('gate'),gift=$('gift'),media=$('material');
const text=(id,s)=>$(id).textContent=s;
const show=(id,v)=>$(id).hidden=!v;
const focus=el=>el.focus({preventScroll:true});
let epoch=0,current=null,localPack=null,mode='',busy=false,url='',speech=null,sharing=null,dirtyAction=null;
let editing=null,saving=false,items=[],listing=0,shareId='';
const baseTitle=()=>mode==='mail'?'有一封回信':mode==='local'?'文件里的暗号':'海底的暗号';
function setBusy(v){
  busy=v;input.readOnly=v;
  for(const id of ['unlock','useFile','usePublic'])$(id).disabled=v;
  text('unlock',v?'打开中':'解锁');
}
function stopVoice(){
  if(!speech)return;
  speech.onend=speech.onerror=null;
  speech=null;window.speechSynthesis?.cancel();
  $('readAloud').querySelector('span').textContent='本机朗读';
}
function clearMedia(){
  stopVoice();
  for(const el of media.querySelectorAll('audio,video')){el.pause();el.removeAttribute('src');el.load()}
  media.replaceChildren();
  if(url){URL.revokeObjectURL(url);url=''}
}
function endShare(){
  shareId='';sharing=null;$('mailLink').value='';show('sharePanel',false);text('shareResult','');
}
function count(){text('replyCount',message.value.length+' / 2000')}
function abandon(){
  editing=null;message.value='';count();text('saveReply','保存回信');
  show('cancelEdit',false);text('replyStatus','');
}
function lock(){
  epoch++;listing++;saving=false;message.readOnly=false;$("saveReply").disabled=false;
  current=null;items=[];dirtyAction=null;endShare();clearMedia();abandon();
  text('tideTitle',baseTitle());text('kind',mode==='mail'?'A MESSAGE IN RETURN':mode==='local'?'A PEARL FROM YOU':'A SECRET FROM THE SEA');
  text('letter','');text('answer','');text('voiceInfo','');
  show('gift',false);show('gate',true);show('discard',false);show('relock',false);
  show('responses',false);show('writeBack',true);show('usePublic',!!localPack);
  show('useFile',!localPack);show('keepFile',false);
  $('replyList').replaceChildren();$('pearlFile').value='';input.value='';
  setBusy(false);tide.scrollTop=0;tide.classList.remove('opened');
  if(tide.open)focus(input);
}
function closeNow(){
  localPack=null;mode='';lock();if(tide.open)tide.close();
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
function enter(pack=null,source=''){
  if(tide.open||$('landing').hidden)return;
  localPack=pack;mode=source;lock();
  tide.showModal();focus(input);
}
$('pearl').onclick=()=>enter();
$('usePublic').onclick=()=>{localPack=null;mode='';lock()};
$('useFile').onclick=()=>$('pearlFile').click();
$('pearlFile').onchange=async e=>{
  const f=e.target.files[0],token=++epoch;
  if(!f)return;
  setBusy(true);
  try{
    const pack=await loadPack(f);
    if(token!==epoch)return;
    localPack=pack;mode='local';lock();
  }catch(err){
    if(token!==epoch)return;
    text('answer',err.message==='size'?'文件过大，请选择较小的珍珠文件。':'请选择完整的 Actantcho 珍珠文件。');
    setBusy(false);e.target.value='';
  }
};
window.addEventListener('changeview',()=>{if($('landing').hidden&&tide.open)closeNow()});
window.addEventListener('pagehide',()=>{if(tide.open)closeNow()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopVoice();media.querySelector('audio,video')?.pause()}});
input.oninput=()=>{if(!busy)text('answer','')};
gate.addEventListener('submit',async e=>{
  e.preventDefault();if(busy||!tide.open||current)return;
  if(!normalize(input.value)){text('answer','先填一个暗号吧。');focus(input);return}
  if(!window.crypto?.subtle){text('answer','请用支持加密功能的浏览器打开 HTTPS 网站。');return}
  const token=++epoch,phrase=input.value;
  setBusy(true);text('answer','');
  try{
    const pack=localPack||validBundle((await import('./library.js?v=5')).default);
    if(token!==epoch)return;
    const key=await derive(phrase,pack.salt);
    const found=await findCard(pack,key);
    if(token!==epoch)return;
    if(!found){
      setBusy(false);text('answer','暗号不对，再试一次吧。');focus(input);input.select();return;
    }
    const file=await getFile(found);
    if(token!==epoch)return;
    current={...found,salt:pack.salt,token};input.value='';
    present(found.meta,file);
    await listReplies();
  }catch(e){
    if(token!==epoch)return;
    if(current)lock();
    text('answer',e.message==='word'?'请换一个较短的暗号。':localPack?'文件未能打开，请检查是否完整。':'内容暂时无法打开，请检查网络后重试。');
    setBusy(false);
  }
});
function present(meta,file){
  setBusy(false);show('gate',false);show('gift',true);show('relock',true);
  tide.classList.add('opened');
  const kind=file?mediaKind(meta.mime):'letter';
  const narration=!localPack&&meta.demo==='voice';
  const label=narration?'本机合成语音':({audio:'录音',video:'短片',image:'图片',file:'附件',letter:'来信'})[kind];
  text('kind',meta.reply?'海底回信':(localPack?'':'示例 · ')+label);
  text('tideTitle',meta.title);text('letter',meta.text);
  show('letter',!!meta.text);show('material',!!file);show('listenRow',narration);
  show('keepFile',!!localPack&&!!meta.reply);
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
      el.addEventListener('error',()=>{if(el.isConnected){el.hidden=true;a.textContent='浏览器无法预览，下载文件'}});
      el.src=url;media.append(el);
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

// A reply can travel as a file, or in the fragment of an explicitly shared URL.
// A fragment never contains the word, decoded title or clear text of a reply.
const mailPrefix='#pearl=';
function makeLink(pack){
  const fragment=btoa(JSON.stringify(pack)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  return 'https://actantcho.com/'+mailPrefix+fragment;
}
function savePack(pack){
  if(pack)download('Actantcho-回信.pearl',new Blob([JSON.stringify(pack)],{type:'application/octet-stream'}));
}
async function share(item,c){
  if(c!==current)return;
  endShare();shareId=item.id;
  try{
    const card=await newCard(c.key,{title:'给你的回信',text:item.body,reply:true},null);
    if(c!==current||shareId!==item.id)return;
    sharing={format:'actantcho-pearl-1',salt:c.salt,cards:[card]};
    const link=makeLink(sharing),short=link.length<=2000;
    $('mailLink').value=short?link:'';
    show('mailLink',short);show('copyLink',short);
    show('nativeShare',short&&typeof navigator.share==='function'&&(!navigator.canShare||navigator.canShare({url:link})));
    text('shareInfo',short?'把链接发给对方，用相同暗号阅读。简单暗号只适合试玩。':'回信较长，请把文件发给对方。点开珍珠，选择本地文件，输入相同暗号。');
    show('sharePanel',true);$('sharePanel').scrollIntoView({block:'nearest'});focus($('sharePanel').querySelector('h3'));
  }catch{if(c===current)text('replyStatus','分享暂不可用，可以导出文本。')}
}
$('keepFile').onclick=()=>savePack(localPack);
$('downloadMail').onclick=()=>savePack(sharing);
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
      if(!/^[a-zA-Z0-9_-]{1,2000}$/.test(data))throw Error('mail');
      const p=parsePack(atob(data.replace(/-/g,'+').replace(/_/g,'/')));
      if(p.cards.length!==1||p.cards[0].payload)throw Error('mail');
      enter(p,'mail');
    }catch{enter();text('answer','回信链接不完整，请让对方重新分享。')}
  }));
}
window.addEventListener('hashchange',openMail);
if(document.readyState==='complete')openMail();else window.addEventListener('load',openMail,{once:true});
