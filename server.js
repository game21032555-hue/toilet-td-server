// Toilet TD online relay server V5 (no dependencies). Run: node server.js  (PORT env var, default 10000)
// Rooms hold up to ROOM_CAPACITY players (default 20). Inventories stay on the phones: the server relays
// positions, stage parties, co-op messages, developer boosts, endless ranking and trade offers.
const http=require('http'),crypto=require('crypto');
const PORT=process.env.PORT||10000,CAP=Number(process.env.ROOM_CAPACITY||20),GUID='258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const rooms=new Map();let rid=1,pid=1;
// the developer password lives ONLY here (env DEV_PASSWORD), never in the app
const DEVPW=process.env.DEV_PASSWORD||'',dh=x=>crypto.createHash('sha256').update(String(x)).digest(),ipFail=new Map();
setInterval(()=>ipFail.clear(),10*60*1000).unref();
// boost set by the developer for the whole server; late joiners get the remaining time in the 'room' message
let gBoost=null;
const boostInfo=()=>gBoost&&gBoost.until>Date.now()?{b:gBoost.b,sec:Math.round((gBoost.until-Date.now())/1000)}:null;
const clampN=(v,mx)=>{const n=+v;return isFinite(n)&&n>0?Math.min(n,mx):1};
// endless board: a cycle starts when the first player enters and lasts E_WAIT (5 min). Rank = best wave (earlier entry wins ties).
// Everyone who entered gets a Firework unit when the cycle ends; rank 1 also gets E_BONUS gems. Rewards are claimed with a device token.
const E_BONUS=50000,E_WAIT=Number(process.env.ENDLESS_WAIT_MS)||5*60*1000;
// v6: chicken event end (default 10 h after this server starts), featured endless unit by day (Bangkok time), rank gems, world serial counts
const CHICK_END=process.env.CHICKEN_EVENT_END?Date.parse(process.env.CHICKEN_EVENT_END):Date.now()+Number(process.env.CHICKEN_EVENT_HOURS||10)*3600*1000;
const EP_DAY=['Firework Upgrade Titan Camerama','Upgraded Titan Drill Man'];
const featuredEndless=t=>EP_DAY[Math.floor((t+7*3600000)/86400000)%2];
const E_TIER=r=>r<=3?25000:r<=10?5000:r<=100?1000:0;
const mintCount={};
let eCycles=[],eNext=1;
function eTick(){const n=Date.now();for(const cy of eCycles)if(!cy.closedAt&&n>=cy.startAt+E_WAIT){cy.closedAt=cy.startAt+E_WAIT;cy.final=cy.list.slice().sort((a,b)=>b.wave-a.wave||a.t-b.t).map((r,i)=>({token:r.token,name:r.name,wave:r.wave,rank:i+1,claimed:false}))}}
function eOpen(){const L=eCycles[eCycles.length-1];if(L&&!L.closedAt)return L;const cy={id:eNext++,startAt:Date.now(),closedAt:0,list:[],final:null,unit:featuredEndless(Date.now())};eCycles.push(cy);return cy}
const eTop=l=>l.slice().sort((a,b)=>b.wave-a.wave||a.t-b.t).slice(0,10).map((r,i)=>({rank:i+1,name:r.name,wave:r.wave}));
// trades: one open trade per pair. The server keeps both offers and runs the ready handshake,
// so both phones apply exactly the same offers.
const trades=new Map();
const tkey=(a,b)=>a<b?a+'-'+b:b+'-'+a;
const cleanItems=arr=>(Array.isArray(arr)?arr:[]).filter(x=>x&&typeof x==='object').slice(0,20).map(x=>({id:x.id|0,u:Math.max(0,Math.min(200,x.u|0)),s:x.s?1:0,c:x.c?1:0,k:x.k?1:0,g:x.g?String(x.g).slice(0,16):0}));
const cleanGems=v=>Math.max(0,Math.min(1e9,Math.floor(+v||0)));
function findRoom(){for(const r of rooms.values())if(r.players.size<CAP)return r;const r={id:rid++,players:new Map()};rooms.set(r.id,r);return r}
function frame(str){const b=Buffer.from(str),n=b.length;let h;if(n<126)h=Buffer.from([0x81,n]);else if(n<65536){h=Buffer.alloc(4);h[0]=0x81;h[1]=126;h.writeUInt16BE(n,2)}else{h=Buffer.alloc(10);h[0]=0x81;h[1]=127;h.writeBigUInt64BE(BigInt(n),2)}return Buffer.concat([h,b])}
const send=(c,o)=>{try{if(!c.sock.destroyed)c.sock.write(frame(JSON.stringify(o)))}catch(e){}};
const others=(c,o)=>{if(c.room)for(const p of c.room.players.values())if(p!==c)send(p,o)};
const pub=c=>({id:c.id,name:c.name,x:c.x,z:c.z,r:c.r,pad:c.pad});
function drop(c){if(c.gone)return;c.gone=1;if(c.room){c.room.players.delete(c.id);others(c,{t:'leave',id:c.id});if(c.room.players.size==0&&rooms.size>1)rooms.delete(c.room.id)}try{c.sock.destroy()}catch(e){}}
function msg(c,m){
 if(m.t=='hi'){if(c.room)return;c.name=String(m.name||'player').replace(/[<>&"]/g,'').slice(0,16)||'player';const r=findRoom();c.room=r;r.players.set(c.id,c);send(c,{t:'room',v:1,ce:CHICK_END,bo:boostInfo(),id:r.id,you:c.id,players:[...r.players.values()].map(pub)});others(c,{t:'join',p:pub(c)});return}
 if(!c.room)return;
 if(m.t=='pos'){c.x=+m.x||0;c.z=+m.z||0;c.r=+m.r||0;others(c,{t:'pos',id:c.id,x:c.x,z:c.z,r:c.r})}
 else if(m.t=='pad'){c.pad=m.k|0;others(c,{t:'pad',id:c.id,k:c.pad})}
 else if(m.t=='go'){if(c.pad<0)return;const party=[...c.room.players.values()].filter(p=>p.pad==c.pad).map(p=>p.id);for(const id of party){const p=c.room.players.get(id);p.party=party;if(p!==c)send(p,{t:'go',from:c.id,st:m.st|0,party})}}
 else if(m.t=='stat'){for(const id of(c.party||[])){const p=c.room.players.get(id);if(p&&p!==c)send(p,{t:'stat',id:c.id,w:m.w|0,h:m.h|0})}}
 else if(m.t=='rl'){if(m.to!==undefined){const p=c.room.players.get(m.to|0);if(p)send(p,{t:'rl',from:c.id,d:m.d});return}for(const id of(c.party||[])){if(id===c.id)continue;const p=c.room.players.get(id);if(p)send(p,{t:'rl',from:c.id,d:m.d})}}
 else if(m.t=='boost'){if(!c.dev){send(c,{t:'boostok',ok:0});return}let o;if(m.off){gBoost=null;o={t:'boost',off:1}}else{const sec=Math.max(60,Math.min(86400,Math.round(+m.sec||0))),x=m.b||{};const b={luck:clampN(x.luck,100),chick:clampN(x.chick,1e6),coin:clampN(x.coin,1e6),gem:clampN(x.gem,1e6),clock:clampN(x.clock,1e6),exp:clampN(x.exp,1e6),clover:clampN(x.clover,1e6)};gBoost={b,until:Date.now()+sec*1000};o={t:'boost',b,sec}}for(const r of rooms.values())for(const p of r.players.values())send(p,o);send(c,{t:'boostok',ok:1})}
 else if(m.t=='devauth'){const f=ipFail.get(c.ip)||0;if(!DEVPW||f>=8||(c.devTry||0)>=5){send(c,{t:'dev',ok:false,why:'locked'});return}c.devTry=(c.devTry||0)+1;
  if(crypto.timingSafeEqual(dh(m.pw),dh(DEVPW))){c.dev=true;c.devTry=0;send(c,{t:'dev',ok:true})}else{ipFail.set(c.ip,f+1);send(c,{t:'dev',ok:false})}}
 else if(m.t=='ent'){eTick();const cy=eOpen();let tok=String(m.token||'').slice(0,64);let e=cy.list.find(x=>x.token===tok);
  if(!e){tok=crypto.randomBytes(16).toString('hex');e={token:tok,name:c.name,wave:0,t:Date.now()};cy.list.push(e)}
  send(c,{t:'ent',token:tok,cid:cy.id,n:cy.list.length,ends:cy.startAt+E_WAIT})}
 else if(m.t=='eres'){eTick();const L=eCycles[eCycles.length-1];if(!L||L.closedAt)return;const tok=String(m.token||'').slice(0,64);const e=L.list.find(x=>x.token===tok);if(e){const w=Math.max(0,Math.min(1e9,Math.floor(+m.wave||0)));if(w>e.wave)e.wave=w}}
 else if(m.t=='elist'){eTick();const L=eCycles[eCycles.length-1]||null;const last=eCycles.slice().reverse().find(x=>x.final)||null;
  send(c,{t:'elist',wait:E_WAIT,cur:L&&!L.closedAt?{id:L.id,n:L.list.length,ends:L.startAt+E_WAIT,top:eTop(L.list)}:null,last:last?{id:last.id,rows:last.final.slice(0,10).map(r=>({rank:r.rank,name:r.name,wave:r.wave}))}:null})}
 else if(m.t=='eclaim'){eTick();const tok=String(m.token||'').slice(0,64),out=[];for(const cy of eCycles)if(cy.final){const r=cy.final.find(x=>x.token===tok);if(r&&!r.claimed){r.claimed=true;out.push({cid:cy.id,rank:r.rank,wave:r.wave,unit:cy.unit,gems:E_TIER(r.rank),sg:r.rank<=4?1:0})}}send(c,{t:'eclaim',rewards:out})}
 else if(m.t=='mint'){const n=String(m.u||'').slice(0,60);mintCount[n]=(mintCount[n]||0)+1;send(c,{t:'mintok',u:n,serial:mintCount[n],total:mintCount[n]})}
 else if(m.t=='stats'){send(c,{t:'stats',counts:mintCount})}
 else if(m.t=='tr'){
  const op=String(m.op||'').slice(0,8),to=m.to|0,p=c.room.players.get(to);if(!p)return;const k=tkey(c.id,to);const T=trades.get(k);
  if(op=='req'||op=='no'){send(p,{t:'tr',from:c.id,op});return}
  if(op=='acc'){trades.set(k,{a:c.id,b:to,off:{},rdy:{}});send(p,{t:'tr',from:c.id,op});return}
  if(op=='cancel'){trades.delete(k);send(p,{t:'tr',from:c.id,op});return}
  if(!T)return;
  if(op=='upd'){T.off[c.id]={items:cleanItems(m.items),gems:cleanGems(m.gems)};T.rdy={};send(p,{t:'tr',from:c.id,op:'upd',items:T.off[c.id].items,gems:T.off[c.id].gems});return}
  if(op=='rdy'){T.rdy[c.id]=true;
   if(T.rdy[c.id]&&T.rdy[to]){trades.delete(k);const A=T.off[c.id]||{items:[],gems:0},B=T.off[to]||{items:[],gems:0};send(c,{t:'tr',from:to,op:'exec',mine:A,theirs:B});send(p,{t:'tr',from:c.id,op:'exec',mine:B,theirs:A})}
   else send(p,{t:'tr',from:c.id,op:'rdy'});return}
 }
}
function parse(c){
 for(;;){const b=c.buf;if(b.length<2)return;const op=b[0]&15;let len=b[1]&127,off=2;
  if(len==126){if(b.length<4)return;len=b.readUInt16BE(2);off=4}else if(len==127){if(b.length<10)return;len=Number(b.readBigUInt64BE(2));off=10}
  if(len>65536)return drop(c);const masked=b[1]&128;if(masked)off+=4;if(b.length<off+len)return;
  const pl=Buffer.from(b.subarray(off,off+len));if(masked){const mk=b.subarray(off-4,off);for(let i=0;i<pl.length;i++)pl[i]^=mk[i&3]}
  c.buf=b.subarray(off+len);
  if(op==8)return drop(c);
  if(op==9){try{const h=Buffer.from([0x8a,pl.length]);c.sock.write(Buffer.concat([h,pl]))}catch(e){}}
  else if(op==1){let m;try{m=JSON.parse(pl.toString())}catch(e){continue}msg(c,m)}}}
const srv=http.createServer((q,s)=>{if(q.url==='/health'){s.writeHead(200,{'content-type':'application/json'});return s.end(JSON.stringify({ok:true,rooms:rooms.size,v:7}))}s.writeHead(200);s.end('Toilet TD relay: '+rooms.size+' rooms')});
srv.on('upgrade',(req,sock)=>{const key=req.headers['sec-websocket-key'];if(!key)return sock.destroy();
 sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+crypto.createHash('sha1').update(key+GUID).digest('base64')+'\r\n\r\n');
 const c={ip:String(req.headers['x-forwarded-for']||sock.remoteAddress).split(',')[0].trim(),sock,id:pid++,name:'?',x:0,z:0,r:0,pad:-1,room:null,buf:Buffer.alloc(0)};
 sock.on('data',d=>{c.buf=Buffer.concat([c.buf,d]);parse(c)});sock.on('close',()=>drop(c));sock.on('error',()=>drop(c))});
setInterval(()=>{for(const r of rooms.values())for(const p of r.players.values()){try{p.sock.write(Buffer.from([0x89,0]))}catch(e){}}},25000).unref();
if(require.main===module)srv.listen(PORT,()=>console.log('relay listening on',PORT));
module.exports=srv;
