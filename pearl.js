import {normalize,validBundle,parsePack,openFor,getFile,usableType,mediaKind,filename} from './kit.js?v=7';
const $=id=>document.getElementById(id);
const tide=$('tide'),input=$('digits'),gate=$('gate'),media=$('material');
const text=(id,s)=>$(id).textContent=s;
const show=(id,v)=>$(id).hidden=!v;
const focus=el=>el.focus({preventScroll:true});
let epoch=0,current=null,mailPack=null,busy=false,url='',speech=null;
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
function clearMedia(){
  tide.classList.remove('birthday');
  stopVoice();
  for(const el of media.querySelectorAll('audio,video')){el.pause();el.removeAttribute('src');el.load()}
  media.replaceChildren();
  if(url){URL.revokeObjectURL(url);url=''}
}
function lock(){
  epoch++;current=null;clearMedia();
  $('tideTitle').lang='en';text('tideTitle',gateTitle);
  show('kind',false);text('kind','');input.removeAttribute('aria-invalid');
  text('letter','');text('answer','');text('voiceInfo','');
  show('gift',false);show('gate',true);show('relock',false);
  input.value='';
  setBusy(false);tide.scrollTop=0;tide.classList.remove('opened');
  if(tide.open)focus(input);
}
function closeNow(){
  mailPack=null;lock();if(tide.open)tide.close();
}
$('dismiss').onclick=closeNow;
$('relock').onclick=()=>{mailPack=null;lock()};
tide.addEventListener('cancel',e=>{e.preventDefault();closeNow()});
tide.addEventListener('click',e=>{
  if(e.target!==tide)return;
  const r=tide.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeNow();
});
function enter(pack=null){
  if(tide.open||$('landing').hidden)return;
  mailPack=pack;lock();
  tide.showModal();focus(input);
}
$('pearl').onclick=()=>enter();
window.addEventListener('changeview',()=>{if($('landing').hidden&&tide.open)closeNow()});
window.addEventListener('pagehide',()=>{if(tide.open)closeNow()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopVoice();media.querySelector('audio,video')?.pause()}});
input.oninput=()=>{if(!busy){text('answer','');input.removeAttribute('aria-invalid')}};
function retry(note){
  setBusy(false);input.setAttribute('aria-invalid','true');text('answer',note);focus(input);input.select();
}
gate.addEventListener('submit',async e=>{
  e.preventDefault();if(busy||!tide.open||current)return;
  if(!normalize(input.value))return retry('Enter a code.');
  if(!window.crypto?.subtle){text('answer','Open this page over HTTPS in a supported browser.');return}
  const token=++epoch,phrase=input.value;
  setBusy(true);text('answer','');
  try{
    const pack=mailPack||validBundle((await import('./library.js?v=12')).default);
    if(token!==epoch)return;
    const found=await openFor(pack,phrase);
    if(token!==epoch)return;
    if(!found)return retry('Incorrect code. Try again.');
    // Both birthday dates open the same title, even with an older cached library.
    const birthday=!mailPack&&found.meta.birthday===true&&!found.card.payload;
    const file=birthday?null:await getFile(found);
    if(token!==epoch)return;
    current=found.card;input.value='';
    present(found.meta,file,birthday);
  }catch(e){
    if(token!==epoch)return;
    if(current)lock();
    if(e.message==='word')return retry('Try a shorter code.');
    text('answer',mailPack?'This link is incomplete.':'Could not open the message. Please try again.');
    setBusy(false);
  }
});
function present(meta,file,birthday){
  setBusy(false);show('gate',false);show('gift',!birthday);show('relock',true);
  tide.classList.add('opened');
  tide.classList.toggle('birthday',birthday);
  $('tideTitle').removeAttribute('lang');
  text('tideTitle',meta.title);
  if(birthday){
    show('kind',false);
    tide.scrollTop=0;focus($('tideTitle'));
    return;
  }
  const kind=file?mediaKind(meta.mime):'letter';
  const narration=!mailPack&&meta.demo==='voice';
  const label=narration?'本机合成语音':({audio:'录音',video:'短片',image:'图片',file:'附件',letter:'文字'})[kind];
  show('kind',true);
  text('kind',(meta.demo&&!mailPack?'示例 · ':'')+label);
  text('letter',meta.text);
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
      el.addEventListener('error',()=>{if(el.isConnected){el.hidden=true;a.textContent='浏览器无法预览，下载文件'}});
      el.src=url;media.append(el);
      if(meta.auto&&!mailPack&&!document.hidden&&(kind==='audio'||kind==='video')){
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

// Previously shared text links remain readable. The viewer never saves or sends messages.
const mailPrefix='#pearl=';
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
