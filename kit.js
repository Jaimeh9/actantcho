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
  if(!normalized||normalized.length>128)throw Error('word');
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
export {sizeLimit,MAX_CARDS,normalize,uid,blank,validBundle,loadPack,parsePack,derive,sealText,readText,findCard,newCard,getFile,usableType,mediaKind,filename,download};
