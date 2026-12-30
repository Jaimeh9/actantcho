// Public browser transport. Only a user gesture can open a filtered port.
// The serial stream stays in this tab. Never persist, display or log raw lines.
const encoder=new TextEncoder();
const decoder=new TextDecoder('utf-8',{fatal:true});
const fields=['head','body','volume','moving','speaking','pwm','wifi','rssi','saved','auto','lamp','storedVolume','storedLamp','storage','uptime','version'];
const limits=[[-7,7],[-18,18],[0,100],[0,1],[0,1],[0,1],[0,7],[-128,10],[0,1],[0,1],[-1,4],[0,100],[0,4],[0,1],[0,4294967295],[100,100]];
const accepted=new Set(['READY','OK','DONE','CANCEL','ERR']);
const failure=msg=>new Error(msg);
const interrupted=()=>failure('已停止');
function parse(row){
  if(row.length>178||!row.startsWith('ACT2 '))return;
  const [,id,kind,...a]=row.split(' ');
  if(!/^\d{1,6}$/.test(id))return;
  if(kind==='AP'){
    if(a.length!==3|| !/^-?\d{1,3}$/.test(a[0])|| !/^\d{1,2}$/.test(a[1])|| !/^(?:[a-f\d]{2}){1,32}$/.test(a[2]))return;
    try{
      const name=decoder.decode(Uint8Array.from(a[2].match(/../g),v=>parseInt(v,16)));
      if(!name||/[\u0000-\u001f\u007f]/.test(name))return;
      return {id:+id,kind,ap:{name,auth:+a[1],rssi:+a[0]}};
    }catch{return}
  }
  if(!accepted.has(kind)||a.length!==fields.length||!a.every((v,i)=>/^-?\d{1,10}$/.test(v)&&+v>=limits[i][0]&&+v<=limits[i][1]))return;
  return {id:+id,kind,state:Object.fromEntries(fields.map((f,i)=>[f,+a[i]]))};
}
function choiceError(e){
  return failure(({
    NotFoundError:'没有选择设备。请接好 USB 数据线，再点连接。',
    SecurityError:'请在电脑上直接打开网站，允许访问串口。',
    NetworkError:'串口可能已被占用。请先断开其他控制台，再试一次。',
    InvalidStateError:'设备被其他页面使用，请先断开连接。',
    NotAllowedError:'浏览器未授权访问此设备。'
  })[e?.name]||'连接失败。请检查数据线，并关闭其他串口工具。');
}
export function serialAvailable(){
  return window.top===window.self&&window.isSecureContext&&!!navigator.serial?.requestPort;
}
export function stationCommand(name,pass,remember){
  const ssid=encoder.encode(name),secret=encoder.encode(pass);
  const hex=a=>Array.from(a,x=>x.toString(16).padStart(2,'0')).join('');
  if(!ssid.length||ssid.length>32||/[\u0000-\u001f]/.test(name))throw failure('网络名需要 1 到 32 个字节。');
  if((secret.length&&secret.length<8)||secret.length>63||pass.includes('\0'))throw failure('Wi-Fi 密码需要 8 到 63 个字节。');
  const cmd='JOIN '+hex(ssid)+' '+(secret.length?hex(secret):'-')+' '+Number(remember);
  secret.fill(0);
  return cmd;
}
export class RobotPort{
  constructor(onState,onLost){
    this.onState=onState;this.onLost=onLost;
    this.pending=new Map();
    this.seq=Math.floor(10000+Math.random()*880000);
    this.active=false;this.closing=false;
  }
  async connect(){
    if(!serialAvailable())throw failure('请在电脑上使用新版 Chrome 或 Edge，通过 USB 连接机器人。');
    try{
      this.port=await navigator.serial.requestPort({filters:[{usbVendorId:0x303a,usbProductId:0x1001}]});
      const info=this.port.getInfo();
      if(info.usbVendorId!==0x303a || info.usbProductId!==0x1001)throw new Error();
      await this.port.open({baudRate:115200,bufferSize:8192,flowControl:'none'});
      this.reader=this.port.readable.getReader();
      this.writer=this.port.writable.getWriter();
    }catch(e){await this.close(false);throw choiceError(e)}
    try{
      // Passive identification first. No DTR, RTS, reset, shell or flash access.
      await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(failure('没有识别到 Actantcho 固件。请检查选中的设备及其供电。')),5500);
        this.identify=ok=>{clearTimeout(timer);this.identify=null;ok?resolve():reject(failure('USB 已断开。'))};
        this.reading=this.read();
      });
      if(this.closing)throw failure('USB 已断开。');
      this.handshake=true;
      const {state}=await this.command('PING',{timeout:2400});
      this.handshake=false;this.active=true;this.last=performance.now();this.state=state;
      this.timer=setInterval(()=>{
        if(!this.active||this.closing||this.pinging)return;
        if(performance.now()-this.last>4800)return this.fail('机器人未回应，已停止同步。');
        this.pinging=true;
        this.command('PING',{timeout:2600}).catch(()=>this.fail('连接中断，请重新连接。')).finally(()=>this.pinging=false);
      },550);
      return state;
    }catch(e){await this.close(false);throw e}
  }
  async read(){
    const dec=new TextDecoder();
    let tail='';
    try{
      while(!this.closing){
        const {value,done}=await this.reader.read();
        if(done)break;
        const lines=(tail+dec.decode(value,{stream:true})).split('\n');
        tail=lines.pop().slice(-200);
        for(const raw of lines){
          const p=parse(raw.trim());
          if(!p)continue;
          if(this.identify&&p.id===0&&p.kind==='READY')this.identify(true);
          const ticket=this.pending.get(p.id);
          if(p.kind==='AP'){
            if(ticket?.aps&&!ticket.aps.has(p.ap.name))ticket.aps.set(p.ap.name,p.ap);
            continue;
          }
          if(this.active && !this.closing){
            if(p.state.uptime+1<this.state.uptime){this.fail('机器人已重新启动，请重新连接。');return;}
            this.last=performance.now();
            this.state=p.state;
            this.onState(p.state);
            if(!p.id&&p.kind==='ERR'){this.fail('动作已中止，请检查供电后重连。');return;}
          }
          if(!ticket)continue;
          if(p.kind==='ERR')ticket.finish(failure('设备未接受本次操作，请检查状态后重试。'));
          else if(p.kind==='CANCEL')ticket.finish(interrupted());
          else if(p.kind===(ticket.wait?'DONE':'OK'))ticket.finish(null,{state:p.state,aps:ticket.aps?[...ticket.aps.values()]:[]});
        }
      }
    }catch{}finally{
      try{this.reader.releaseLock()}catch{}
      this.identify?.(false);
      if(!this.closing)this.fail('USB 连接已断开。');
    }
  }
  command(op,{wait=false,timeout=2400}={}){
    if(!this.writer||(!this.active&&!(this.handshake&&op==='PING'))||this.closing)return Promise.reject(failure('请先连接机器人。'));
    if(!/^[A-Z0-9a-f -]{2,215}$/.test(op))return Promise.reject(failure('指令格式错误。'));
    if(++this.seq>999999)this.seq=1;
    const id=this.seq;
    return new Promise((resolve,reject)=>{
      const finish=(error,value)=>{
        if(!this.pending.delete(id))return;
        clearTimeout(timer);
        error?reject(error):resolve(value);
      };
      const timer=setTimeout(()=>finish(failure('设备响应超时，请检查 USB 连接。')),timeout);
      this.pending.set(id,{wait,finish,aps:op==='SCAN'?new Map():null});
      const bytes=encoder.encode('ACT2 '+id+' '+op+'\n');
      this.writer.write(bytes).catch(()=>finish(failure('无法发送，USB 已断开。'))).finally(()=>bytes.fill(0));
    });
  }
  fail(reason){
    if(this.closing)return;
    const notify=this.active;
    this.close(false);
    if(notify)this.onLost(reason);
  }
  async close(stop=true){
    if(this.closing)return this.finished;
    this.closing=true;clearInterval(this.timer);
    const release=this.active&&stop;
    this.active=false;
    this.finished=(async()=>{
      this.identify?.(false);
      for(const t of this.pending.values())t.finish(interrupted());
      if(release&&this.writer){
        const data=encoder.encode('ACT2 999999 STOP\n');
        try{await Promise.race([this.writer.write(data),new Promise(r=>setTimeout(r,250))])}catch{}
      }
      try{await this.reader?.cancel()}catch{}
      try{await this.reading}catch{}
      try{this.writer?.releaseLock()}catch{}
      try{await this.port?.close()}catch{}
      this.writer=this.reader=this.port=null;
    })();
    return this.finished;
  }
}
