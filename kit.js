/* A .pearl file is UTF-8 data. Nothing in a material is run as code.
   The browser derives a non-exportable key for just the word entered.
   Short demo words are puzzles only. They do not protect private files. */
const enc=new TextEncoder(),dec=new TextDecoder();
const random=n=>crypto.getRandomValues(new Uint8Array(n));
const sizeLimit=32*1024*1024;
const MAX_CARDS=40;
function to64(bytes){
  let s='';
  for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(s);
}
function bytes(s){
  const binary=atob(s),out=new Uint8Array(binary.length);
  for(let i=0;i<out.length;i++)out[i]=binary.charCodeAt(i);
  return out;
}
const normalize=value=>value.normalize('NFKC').trim().toLowerCase();
// Month/day phrases only. Match the whole input, never search a sentence for a number.
const calendarMonths='january february march april may june july august september october november december'.split(' ');
const cardinal='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const ordinal='zeroth first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth'.split(' ');
const monthByName=new Map();
calendarMonths.forEach((name,i)=>{
  for(const n of [name,name.slice(0,3),...(i===8?['sept']:[])])monthByName.set(n,i+1);
});
const monthPattern=Array.from(monthByName.keys()).sort((a,b)=>b.length-a.length).join('|');
const leadMonth=new RegExp('^('+monthPattern+')(?:月)?[.,/ -]*(?:the[ ]*)?(.+)$');
const tailMonth=new RegExp('^(?:the )?(.+?)[.,/ -]*(?:of *)?('+monthPattern+')\\.?$');
const dayWords=new Map();
for(let n=0;n<=31;n++){
  const unit=n%10;
  const ends=n>=11&&n<=13?'th':({1:'st',2:'nd',3:'rd'})[unit]||'th';
  for(const digits of [String(n),String(n).padStart(2,'0')]){
    dayWords.set(digits,n);dayWords.set(digits+ends,n);
  }
  if(n<=20){dayWords.set(cardinal[n],n);dayWords.set(ordinal[n],n)}
  if(n>20&&unit){
    for(const suffix of [cardinal[unit],ordinal[unit],String(unit)]){
      dayWords.set((n<30?'twenty':'thirty')+suffix,n);
      dayWords.set((n<30?'2十':'3十')+suffix,n);
    }
  }
}
dayWords.set('thirty',30);dayWords.set('thirtieth',30);
function partsNumber(s){
  if(/^-|-$|\d\s*-\s*\d/.test(s.trim()))return NaN;
  let v=s.trim().replace(/[\s-]+/g,'');
  if(!v)return NaN;
  if(dayWords.has(v))return dayWords.get(v);
  v=v.replace(/one|two|three|four|five|six|seven|eight|nine|zero/g,p=>String(cardinal.indexOf(p)));
  if(/^(?:\d|[0-3]\d)$/.test(v))return +v;
  const ten=/^([1-3]?)十([1-9]?)$/.exec(v);
  if(ten)return Number(ten[1]||1)*10+Number(ten[2]);
  return NaN;
}
function monthDay(value,compact=true){
  const digits='零一二三四五六七八九';
  let s=normalize(value);
  if(!s||s.length>80)return '';
  s=s.replace(/[〇○Ｏ]/g,'0').replace(/[两兩]/g,'二').replace(/廿/g,'二十')
    .replace(/[零一二三四五六七八九]/g,c=>String(digits.indexOf(c)))
    .replace(/月\s*初(?=[1-9十])/g,'月').replace(/[。．、·点點]/g,'.').replace(/[‐‑–—]/g,'-')
    .replace(/\s+/g,' ').replace(/\s*(?:号|號|日)$/,'').trim();
  let m,d,match;
  const dim=[0,31,29,31,30,31,30,31,31,30,31,30,31];
  if((match=leadMonth.exec(s))){
    m=monthByName.get(match[1]);d=partsNumber(match[2]);
  }else if((match=tailMonth.exec(s))){
    m=monthByName.get(match[2]);d=partsNumber(match[1]);
  }else if((match=/^(.+?)\s*(?:月|[./-]| +)\s*(.+)$/.exec(s))){
    m=partsNumber(match[1]);d=partsNumber(match[2]);
  }else if(compact&&/^(?:\d{2,4})$/.test(s)){
    const at=s.length===4||s.length===3&&s[0]==='0'?2:1;
    m=Number(s.slice(0,at));d=Number(s.slice(at));
  }else return '';
  if(!m||m>12||!(d>=1&&d<=dim[m]))return '';
  return String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');
}

const uid=()=>Array.from(random(16),n=>n.toString(16).padStart(2,'0')).join('');
function blank(){return {format:'actantcho-pearl-1',salt:to64(random(16)),cards:[]}}
const idCheck=s=>typeof s==='string'&&/^[0-9a-f]{32}$/.test(s);
function validSealed(data,limit){
  return data&&typeof data.iv==='string'&&data.iv.length===16&&bytes(data.iv).length===12&&
    typeof data.data==='string'&&data.data.length>21&&data.data.length<=limit&&/^[a-zA-Z0-9+/]+={0,2}$/.test(data.data);
}
function validBundle(pack){
  if(!pack||pack.format!=='actantcho-pearl-1'||typeof pack.salt!=='string'||pack.salt.length!==24||bytes(pack.salt).length!==16||
      !Array.isArray(pack.cards)||!pack.cards.length||pack.cards.length>MAX_CARDS)throw Error('format');
  const ids=new Set();let size=0;
  for(const c of pack.cards){
    if(!c||!idCheck(c.id)||ids.has(c.id)||!validSealed(c.header,65536)||(c.payload&&!validSealed(c.payload,sizeLimit)))throw Error('record');
    if(c.access&&!validAccess(c.access)||c.editor&&!validSealed(c.editor,20000))throw Error('access');
    if(c.publicVoice&&(c.payload||typeof c.publicVoice!=='string'||c.publicVoice.length>64000||!/^[a-zA-Z0-9+/]+={0,2}$/.test(c.publicVoice)))throw Error('voice');
    size+=(c.editor?.data.length||0)+(c.publicVoice?.length||0);
    ids.add(c.id);size+=c.header.data.length+(c.payload?.data.length||0);
  }
  if(size>sizeLimit)throw Error('size');
  return pack;
}
function parsePack(text){
  if(typeof text!=='string'||text.length>sizeLimit)throw Error('size');
  const json=text.trim().replace(/^export default\s+/,'').replace(/;$/,'');
  return validBundle(JSON.parse(json));
}
async function loadPack(file){
  if(file.size>sizeLimit)throw Error('size');
  return parsePack(await file.text());
}
async function derive(code,salt){
  const normalized=normalize(code);
  if(!normalized||normalized.length>133)throw Error('word');
  const input=await crypto.subtle.importKey('raw',enc.encode(normalized),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:bytes(salt),iterations:600000},input,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
function params(iv,label){return {name:'AES-GCM',iv,additionalData:enc.encode('actantcho.pearl.v1/'+label)}}
async function seal(key,label,contents){
  const iv=random(12);
  const data=await crypto.subtle.encrypt(params(iv,label),key,contents);
  return {iv:to64(iv),data:to64(new Uint8Array(data))};
}
async function unpack(key,label,record){
  return new Uint8Array(await crypto.subtle.decrypt(params(bytes(record.iv),label),key,bytes(record.data)));
}
const sealText=(key,label,obj)=>seal(key,label,enc.encode(JSON.stringify(obj)));
const readText=async(key,label,record)=>JSON.parse(dec.decode(await unpack(key,label,record)));
async function findCard(pack,key){
  for(const card of pack.cards){
    let meta;
    try{meta=await readText(key,card.id+'/header',card.header)}
    catch(e){if(e.name==='OperationError')continue;throw e}
    if(!meta||typeof meta.title!=='string'||meta.title.length>120||typeof meta.text!=='string'||meta.text.length>12000)throw Error('metadata');
    return {key,id:card.id,meta,card};
  }
  return null;
}
async function newCard(key,meta,file,id=uid()){
  const header=await sealText(key,id+'/header',meta);
  const card={id,header};
  if(file)card.payload=await seal(key,id+'/media',file);
  return card;
}
async function getFile(found){
  if(found.card.publicVoice&&found.meta.voice==='wyang-cmn')return bytes(found.card.publicVoice);
  if(!found.card.payload)return null;
  return unpack(found.key,found.id+'/media',found.card.payload);
}
const mediaTypes={
 'audio/mpeg':'audio','audio/wav':'audio','audio/x-wav':'audio','audio/mp4':'audio','audio/x-m4a':'audio','audio/aac':'audio','audio/ogg':'audio','audio/webm':'audio','audio/flac':'audio',
 'video/mp4':'video','video/webm':'video','video/ogg':'video','video/quicktime':'video',
 'image/jpeg':'image','image/png':'image','image/avif':'image','image/gif':'image','image/webp':'image'
};
function usableType(rawType){
  return typeof rawType==='string'&&Object.hasOwn(mediaTypes,rawType)?rawType:'application/octet-stream';
}
function mediaKind(mime){return mediaTypes[usableType(mime)]||'file'}
function filename(s){
  return String(s||'Actantcho').replace(/[\x00-\x1f\x7f\\/:*?"<>|\u202A-\u202E\u2066-\u2069]/g,'_').replace(/^\.+/,'').slice(0,150)||'Actantcho';
}
function download(name,file){
  const anchor=document.createElement('a'),url=URL.createObjectURL(file);
  anchor.href=url;anchor.download=filename(name);
  document.body.append(anchor);anchor.click();anchor.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
// A group has one media item and one content key. Each accepted answer opens that
// key. The editor's encrypted list of answers is stripped from the web export.
const MAX_ANSWERS=16;
function answersFor(primary,extra=''){
  const result=[],seen=new Set();
  for(const word of [primary,...extra.split(/[\n,，;；、]+/)]){
    const value=word.trim();
    if(!value)continue;
    if(normalize(value).length>128)throw Error('word');
    const day=monthDay(value,false);
    const label=day?'date/'+day:'word/'+normalize(value);
    if(!seen.has(label)){seen.add(label);result.push(value)}
  }
  if(!result.length||result.length>MAX_ANSWERS)throw Error('answers');
  return result;
}
const innerKey=raw=>crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt']);
const door=(value,dates)=>dates&&monthDay(value)?'date/'+monthDay(value):'word/'+normalize(value);
function validAccess(a){
  return a&&idCheck(a.id)&&typeof a.dates==='boolean'&&Array.isArray(a.slots)&&
    a.slots.length>0&&a.slots.length<=MAX_ANSWERS&&a.slots.every(s=>validSealed(s,64)&&s.data.length===64);
}
function safeAccess(a){
  if(!validAccess(a))throw Error('access');
  return {id:a.id,dates:a.dates,slots:a.slots.map(({iv,data})=>({iv,data}))};
}
async function openFor(pack,word){
  const memo=new Map();
  function lookup(s){
    if(!memo.has(s))memo.set(s,derive(s,pack.salt));
    return memo.get(s);
  }
  if(!normalize(word)||normalize(word).length>128)throw Error('word');
  // Old single-code records keep their original key, identity and exact spelling rules.
  const singles=pack.cards.filter(c=>!c.access);
  if(singles.length){
    const one=await findCard({cards:singles},await lookup(normalize(word)));
    if(one)return one;
  }
  for(const c of pack.cards){
    if(!c.access)continue;
    const a=c.access,pass=await lookup(door(word,a.dates));
    for(const slot of a.slots){
      let raw;
      try{raw=await unpack(pass,a.id+'/access',slot)}
      catch(e){if(e.name==='OperationError')continue;throw e}
      const key=await innerKey(raw);raw.fill(0);
      const found=await findCard({cards:[c]},key);
      if(!found)throw Error('record');
      return found;
    }
  }
  return null;
}
async function makeGroup(salt,words,meta,file){
  const dates=words.some(w=>!!monthDay(w,false)),keys=[...new Set(words.map(w=>door(w,dates)))];
  if(!keys.length||keys.length>MAX_ANSWERS)throw Error('answers');
  const raw=random(32),key=await innerKey(raw),access={id:uid(),dates,slots:[]};
  try{
    for(const d of keys)access.slots.push(await seal(await derive(d,salt),access.id+'/access',raw));
  }finally{raw.fill(0)}
  const c=await newCard(key,meta,file);
  c.access=access;
  c.editor=await sealText(key,c.id+'/editor',words);
  return c;
}
async function editGroup(found,meta,file){
  const c=await newCard(found.key,meta,file,found.id);
  if(found.card.access)c.access=safeAccess(found.card.access);
  if(found.card.editor)c.editor=found.card.editor;
  return c;
}
function webPack(bundle){
  return {format:bundle.format,salt:bundle.salt,cards:bundle.cards.map(({editor,...card})=>card)};
}

export {monthDay,openFor,makeGroup,answersFor,editGroup,safeAccess,webPack,sizeLimit,MAX_CARDS,normalize,uid,blank,validBundle,loadPack,parsePack,derive,sealText,readText,findCard,newCard,getFile,usableType,mediaKind,filename,download};
