'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const WebSocket = require('ws');

const PORT = Number(process.env.PORT || 10000);
const ROOM_CAPACITY = Number(process.env.ROOM_CAPACITY || 20);
const MAX_MESSAGE = 16 * 1024;
const rooms = new Map();
const clients = new Map();
let nextPlayerId = 1;
let nextRoomId = 1;

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, {'content-type':'application/json'});
    return res.end(JSON.stringify({ok:true, service:'toilet-td-multiplayer', rooms:rooms.size, players:clients.size}));
  }
  res.writeHead(200, {'content-type':'text/plain; charset=utf-8'});
  res.end('Toilet TD Multiplayer WebSocket Server V1');
});
const wss = new WebSocket.Server({server, maxPayload:MAX_MESSAGE});

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}
function broadcast(room, data, except) {
  for (const p of room.players.values()) if (p.ws !== except) send(p.ws, data);
}
function roomList() {
  return [...rooms.values()].map(r => ({id:r.id, players:r.players.size, capacity:ROOM_CAPACITY}));
}
function chooseRoom() {
  for (const r of rooms.values()) if (r.players.size < ROOM_CAPACITY) return r;
  const r = {id:nextRoomId++, players:new Map()};
  rooms.set(r.id, r);
  return r;
}
function cleanName(v) {
  return String(v || 'Player').replace(/[<>\\u0000-\\u001f]/g,'').trim().slice(0,24) || 'Player';
}
function remove(ws) {
  const p = clients.get(ws);
  if (!p) return;
  clients.delete(ws);
  const r = rooms.get(p.room);
  if (r) {
    r.players.delete(p.id);
    broadcast(r, {t:'leave', id:p.id});
    if (!r.players.size) rooms.delete(r.id);
  }
  if (p.trade) cancelTrade(p);
}
function playerSummary(p) {
  return {id:p.id, name:p.name, x:p.x, z:p.z, r:p.r, pad:p.pad};
}
function cancelTrade(p) {
  const tr=p.trade;
  if (!tr) return;
  const other=clients.get(tr.other);
  if (other) { other.trade=null; send(other.ws,{t:'tr',op:'cancel',from:p.id}); }
  p.trade=null;
}
function handleTrade(p, m) {
  const target=Number(m.to);
  const other=[...clients.values()].find(x=>x.id===target);
  if (!other || other.room!==p.room || other===p) return;
  if (m.op==='req') {
    if (p.trade || other.trade) return send(p.ws,{t:'tr',op:'no',from:other.id});
    p.trade={other:other.id, role:'requester'};
    other.trade={other:p.id, role:'target'};
    send(other.ws,{t:'tr',op:'req',from:p.id});
  } else if (m.op==='acc' || m.op==='no') {
    send(other.ws,{t:'tr',op:m.op,from:p.id});
    if (m.op==='no') {p.trade=null; other.trade=null;}
  } else if (m.op==='offer') {
    if (!p.trade || p.trade.other!==other.id || !m.u || !Number.isInteger(Number(m.u.id))) return;
    // Relay only. V1 client inventory is still local; authoritative item ownership requires V2 account API.
    send(other.ws,{t:'tr',op:'offer',from:p.id,u:m.u});
  } else if (m.op==='ok') {
    if (!p.trade || p.trade.other!==other.id) return;
    send(other.ws,{t:'tr',op:'ok',from:p.id});
  } else if (m.op==='cancel') {
    cancelTrade(p);
  }
}

wss.on('connection', ws => {
  ws.isAlive=true;
  ws.on('pong',()=>ws.isAlive=true);
  ws.on('message', raw => {
    let m;
    try { m=JSON.parse(raw.toString()); } catch { return; }
    if (!m || typeof m.t!=='string') return;
    let p=clients.get(ws);
    if (m.t==='hi' && !p) {
      const room=chooseRoom();
      p={id:nextPlayerId++, ws, room:room.id, name:cleanName(m.name), x:0,z:0,r:0,pad:-1,trade:null};
      clients.set(ws,p); room.players.set(p.id,p);
      send(ws,{t:'room',you:p.id,id:room.id,players:[...room.players.values()].filter(x=>x!==p).map(playerSummary),rooms:roomList()});
      broadcast(room,{t:'join',p:playerSummary(p)},ws);
      return;
    }
    if (!p) return;
    const room=rooms.get(p.room);
    if (m.t==='pos') {
      p.x=Number(m.x)||0; p.z=Number(m.z)||0; p.r=Number(m.r)||0;
      broadcast(room,{t:'pos',id:p.id,x:p.x,z:p.z,r:p.r},ws);
    } else if (m.t==='pad') {
      p.pad=Number.isInteger(m.k)?m.k:-1;
      broadcast(room,{t:'pad',id:p.id,k:p.pad},ws);
    } else if (m.t==='go') {
      if (Number.isInteger(m.st)) broadcast(room,{t:'go',st:m.st},ws);
    } else if (m.t==='stat') {
      broadcast(room,{t:'stat',id:p.id,w:Number(m.w)||0,h:Number(m.h)||0},ws);
    } else if (m.t==='tr') handleTrade(p,m);
    else if (m.t==='rooms') send(ws,{t:'rooms',rooms:roomList()});
  });
  ws.on('close',()=>remove(ws));
  ws.on('error',()=>remove(ws));
});

const heartbeat=setInterval(()=>{
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive=false; ws.ping();
  }
},30000);
server.listen(PORT,'0.0.0.0',()=>console.log(`Toilet TD Multiplayer V1 listening on ${PORT}`));
process.on('SIGTERM',()=>{clearInterval(heartbeat);wss.close(()=>server.close());});
