import {normalize,validBundle,parsePack,monthDay,openFor,getFile,usableType,mediaKind,filename} from './kit.js?v=7';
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
  show('greeting',true);show('voiceCredit',!!card.publicVoice&&meta.voice==='wyang-cmn');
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
    current=found.card;input.value='';
    present(found.meta,file);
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
  const label=narration?'本机合成语音':({audio:'录音',video:'短片',image:'图片',file:'附件',letter:'文字'})[kind];
  show('kind',true);$('tideTitle').removeAttribute('lang');
  text('kind',(meta.demo&&!mailPack?'示例 · ':'')+label);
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
