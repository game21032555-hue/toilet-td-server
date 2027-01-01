// Toilet TD online relay server (no dependencies). Run: node server.js   (PORT env var optional, default 8080)
// Rooms hold up to 20 players; when full a new room is created automatically.
// NOTE: inventories live on each player's phone. This server only relays messages (positions, party start, trades).
const http=require('http'),crypto=require('crypto');
const PORT=process.env.PORT||10000,CAP=Number(process.env.ROOM_CAPACITY||20),GUID='258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const rooms=new Map();let rid=1,pid=1;
// V3: developer boost for the whole server (late joiners get the remaining time in the 'room' message)
let gBoost=null;
const boostInfo=()=>gBoost&&gBoost.until>Date.now()?{b:gBoost.b,sec:Math.round((gBoost.until-Date.now())/1000)}:null;
const clampN=(v,mx)=>{const n=+v;return isFinite(n)&&n>0?Math.min(n,mx):1};
// Developer password lives ONLY here (environment variable DEV_PASSWORD) - never inside the app.
const DEVPW=process.env.DEV_PASSWORD||'',dh=x=>crypto.createHash('sha256').update(String(x)).digest(),ipFail=new Map();
setInterval(()=>ipFail.clear(),10*60*1000);
function findRoom(){for(const r of rooms.values())if(r.players.size<CAP)return r;const r={id:rid++,players:new Map()};rooms.set(r.id,r);return r}
function frame(str){const b=Buffer.from(str),n=b.length;let h;if(n<126)h=Buffer.from([0x81,n]);else if(n<65536){h=Buffer.alloc(4);h[0]=0x81;h[1]=126;h.writeUInt16BE(n,2)}else{h=Buffer.alloc(10);h[0]=0x81;h[1]=127;h.writeBigUInt64BE(BigInt(n),2)}return Buffer.concat([h,b])}
const send=(c,o)=>{try{if(!c.sock.destroyed)c.sock.write(frame(JSON.stringify(o)))}catch(e){}};
const others=(c,o)=>{if(c.room)for(const p of c.room.players.values())if(p!==c)send(p,o)};
const pub=c=>({id:c.id,name:c.name,x:c.x,z:c.z,r:c.r,pad:c.pad});
function drop(c){if(c.gone)return;c.gone=1;if(c.room){c.room.players.delete(c.id);others(c,{t:'leave',id:c.id});if(c.room.players.size==0&&rooms.size>1)rooms.delete(c.room.id)}try{c.sock.destroy()}catch(e){}}
function msg(c,m){
 if(m.t=='hi'){if(c.room)return;c.name=String(m.name||'player').replace(/[<>&"]/g,'').slice(0,16)||'player';const r=findRoom();c.room=r;r.players.set(c.id,c);send(c,{t:'room',v:1,bo:boostInfo(),id:r.id,you:c.id,players:[...r.players.values()].map(pub)});others(c,{t:'join',p:pub(c)});return}
 if(!c.room)return;
 if(m.t=='pos'){c.x=+m.x||0;c.z=+m.z||0;c.r=+m.r||0;others(c,{t:'pos',id:c.id,x:c.x,z:c.z,r:c.r})}
 else if(m.t=='pad'){c.pad=m.k|0;others(c,{t:'pad',id:c.id,k:c.pad})}
 else if(m.t=='go'){if(c.pad<0)return;const party=[...c.room.players.values()].filter(p=>p.pad==c.pad).map(p=>p.id);for(const id of party){const p=c.room.players.get(id);p.party=party;if(p!==c)send(p,{t:'go',from:c.id,st:m.st|0,party})}}
 else if(m.t=='stat'){for(const id of(c.party||[])){const p=c.room.players.get(id);if(p&&p!==c)send(p,{t:'stat',id:c.id,w:m.w|0,h:m.h|0})}}
 else if(m.t=='devauth'){const f=ipFail.get(c.ip)||0;if(!DEVPW||f>=8||(c.devTry||0)>=5){send(c,{t:'dev',ok:false,why:'locked'});return}c.devTry=(c.devTry||0)+1;
  if(crypto.timingSafeEqual(dh(m.pw),dh(DEVPW))){c.dev=true;c.devTry=0;send(c,{t:'dev',ok:true})}else{ipFail.set(c.ip,f+1);send(c,{t:'dev',ok:false})}}
 else if(m.t=='rl'){ // V3 co-op relay: {to} -> one player, otherwise -> everybody in the same stage party
  if(m.to!==undefined){const p=c.room.players.get(m.to|0);if(p)send(p,{t:'rl',from:c.id,d:m.d});return}
  for(const id of(c.party||[])){if(id===c.id)continue;const p=c.room.players.get(id);if(p)send(p,{t:'rl',from:c.id,d:m.d})}}
else if(m.t=='boost'){ // V3: only an authenticated developer can set boosts; they apply to every player on the server
  if(!c.dev){send(c,{t:'boostok',ok:0});return}
  let o;
  if(m.off){gBoost=null;o={t:'boost',off:1}}
  else{const sec=Math.max(60,Math.min(86400,Math.round(+m.sec||0))),x=m.b||{};const b={luck:clampN(x.luck,100),chick:clampN(x.chick,1e6),coin:clampN(x.coin,1e6),gem:clampN(x.gem,1e6),clock:clampN(x.clock,1e6),exp:clampN(x.exp,1e6)};gBoost={b,until:Date.now()+sec*1000};o={t:'boost',b,sec}}
  for(const r of rooms.values())for(const p of r.players.values())send(p,o);
  send(c,{t:'boostok',ok:1})}
else if(m.t=='tr'){const p=c.room.players.get(m.to|0);if(p)send(p,{t:'tr',from:c.id,op:String(m.op).slice(0,8),u:m.u&&{u:m.u.u|0,s:m.u.s?1:0,c:m.u.c?1:0,g:m.u.g?String(m.u.g).slice(0,16):0,id:m.u.id|0}})}
}
function parse(c){
 for(;;){const b=c.buf;if(b.length<2)return;const op=b[0]&15;let len=b[1]&127,off=2;
  if(len==126){if(b.length<4)return;len=b.readUInt16BE(2);off=4}else if(len==127){if(b.length<10)return;len=Number(b.readBigUInt64BE(2));off=10}
  if(len>65536)return drop(c);const masked=b[1]&128;if(masked)off+=4;if(b.length<off+len)return;
  let pl=Buffer.from(b.subarray(off,off+len));if(masked){const mk=b.subarray(off-4,off);for(let i=0;i<pl.length;i++)pl[i]^=mk[i&3]}
  c.buf=b.subarray(off+len);
  if(op==8)return drop(c);
  if(op==9){try{const h=Buffer.from([0x8a,pl.length]);c.sock.write(Buffer.concat([h,pl]))}catch(e){}}
  else if(op==1){let m;try{m=JSON.parse(pl.toString())}catch(e){continue}msg(c,m)}}}
const srv=http.createServer((q,s)=>{if(q.url==='/health'){s.writeHead(200,{'content-type':'application/json'});return s.end(JSON.stringify({ok:true,rooms:rooms.size}))}s.writeHead(200);s.end('Toilet TD relay: '+rooms.size+' rooms')});
srv.on('upgrade',(req,sock)=>{const key=req.headers['sec-websocket-key'];if(!key)return sock.destroy();
 sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+crypto.createHash('sha1').update(key+GUID).digest('base64')+'\r\n\r\n');
 const c={ip:String(req.headers['x-forwarded-for']||sock.remoteAddress).split(',')[0].trim(),sock,id:pid++,name:'?',x:0,z:0,r:0,pad:-1,room:null,buf:Buffer.alloc(0)};
 sock.on('data',d=>{c.buf=Buffer.concat([c.buf,d]);parse(c)});sock.on('close',()=>drop(c));sock.on('error',()=>drop(c))});
setInterval(()=>{for(const r of rooms.values())for(const p of r.players.values()){try{p.sock.write(Buffer.from([0x89,0]))}catch(e){}}},25000).unref();
if(require.main===module)srv.listen(PORT,()=>console.log('relay listening on',PORT));
module.exports=srv;
