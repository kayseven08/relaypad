import {test} from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Bridge} from './dsu.js'
import {createLobby} from './lobby.js'
import {internet} from './internet.js'
import {internetTarget} from './scanner/target.js'
import worker,{Room} from './relay/worker.js'
import {check,install} from './ryujinx.js'

const origin='https://relaypad-82n.pages.dev',url='https://relaypad-link.example.workers.dev'
const key='f'.repeat(64)

test('relay accepts only the expected host key or exact Pages guest origin',async()=>{
  const env={PAGES_ORIGIN:origin,HOST_KEY:key,ROOMS:{idFromName:x=>x,get:()=>({fetch:()=>new Response('ok')})}}
  const request=(route,headers)=>worker.fetch(new Request(url+'/'+route+'/'+'1'.repeat(32),
    {headers:{Upgrade:'websocket',...headers}}),env)
  assert.equal((await request('host',{})).status,403)
  assert.equal((await request('host',{authorization:'Bearer '+key})).status,200)
  assert.equal((await request('join',{origin:origin+'.example.org'})).status,403)
  assert.equal((await request('join',{origin})).status,200)
  assert.equal((await request('admin',{origin})).status,404)
})

test('internet invite passes through the room to P5 only, then releases on revocation',()=>{
  const primary=new Bridge(),fifth=new Bridge(4,1),events=[]
  const lobby=createLobby('http://10.0.0.2:8080',primary,{input:(frame,slot)=>events.push([slot,frame?.[1]])},()=>{},[{bridge:fifth,send(){}}])
  let outbound
  const guestReplies=[]
  const client=(role,send)=>({state:{role},readyState:1,send,
    deserializeAttachment(){return this.state},
    serializeAttachment(s){this.state=s},
    close(code){this.closed=code;this.readyState=3}})
  const host=client('host',msg=>outbound.emit('message',Buffer.from(msg),msg instanceof ArrayBuffer))
  const guest=client('join',msg=>guestReplies.push(msg))
  const room=new Room({getWebSockets:role=>[role==='host'?host:guest]})
  class Fake extends EventEmitter{
    constructor(endpoint,options){super();outbound=this;this.readyState=1;this.options=options;this.endpoint=endpoint}
    send(msg){room.webSocketMessage(host,msg)}
    terminate(){this.readyState=3;room.webSocketClose(host)}
  }
  const relay=internet(lobby,Fake)
  assert.throws(()=>relay.open(4,'https://127.0.0.1',key))
  relay.open(4,url,key)
  outbound.emit('open')
  const {invite}=relay.status(4).link
  assert.ok(invite.startsWith(origin+'/#join='))
  assert.ok(!invite.includes(key))
  const parsed=internetTarget(invite)
  assert.equal(parsed.endpoint,outbound.endpoint.replace('/host/','/join/'))
  assert.equal(internetTarget(invite+'?bad'),null)
  assert.equal(internetTarget(invite.replace('workers.dev','evil.com')),null)
  host.send('join')
  room.webSocketMessage(guest,'b'.repeat(32))
  assert.equal(guest.closed,4003)
  assert.equal(lobby.players[4].phone,null)
  guest.readyState=1
  host.send('join')
  room.webSocketMessage(guest,parsed.token)
  assert.deepEqual(guestReplies,['ready:4'])
  const frame=new Uint8Array(56)
  frame[1]=64
  room.webSocketMessage(guest,frame.buffer)
  assert.equal(fifth.slots[0].state[1],64)
  assert.ok(primary.slots.every(p=>p.state===null))
  relay.stopAll()
  assert.equal(fifth.slots[0].state,null)
  assert.equal(relay.status(4),null)
  assert.deepEqual(events,[[4,64],[4,undefined]])
})

test('Ryujinx install repairs stale assignments and creates distinct, backed-up profiles',t=>{
  const dir=mkdtempSync(join(tmpdir(),'relaypad-ryu-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const path=join(dir,'Config.json')
  const original=JSON.stringify({other:123,hotkeys:{pause:"F5",exit:"Escape"},input_config:[{player_index:'Player1'},{player_index:'Handheld'}],
    player_input_assignments:[{player_index:'Player1',devices:[{type:'Keyboard',id:'0',profile_name:null}]}]})
  writeFileSync(path,original)
  assert.ok(check(5,path).length)
  const backup=install(5,path)
  assert.equal(readFileSync(backup,'utf8'),original)
  assert.deepEqual(check(5,path),[])
  const result=JSON.parse(readFileSync(path))
  assert.equal(result.other,123)
  assert.equal(result.input_config.length,5)
  assert.equal(new Set(result.player_input_assignments.map(p=>p.devices[0].profile_name)).size,5)
  assert.equal(new Set(result.input_config.map(p=>p.left_joycon_stick.stick_up)).size,5)
  assert.deepEqual(result.hotkeys,{pause:'Unbound',exit:'Escape'})
  install(4,path)
  assert.deepEqual(check(4,path),[])
  const four=JSON.parse(readFileSync(path))
  assert.equal(four.input_config.length,4)
  assert.equal(four.player_input_assignments.length,4)
  result.player_input_assignments.pop()
  writeFileSync(path,JSON.stringify(result))
  assert.deepEqual(check(5,path),['Player5 assignment'])
})

test('five simultaneous internet invites keep inputs and revocation independent',()=>{
  const primary=new Bridge(),fifth=new Bridge(4,1)
  const lobby=createLobby('http://10.0.0.2:8080',primary,{input(){}},()=>{},[{bridge:fifth,send(){}}])
  const sockets=[]
  class Fake extends EventEmitter{
    constructor(){super();this.readyState=1;sockets.push(this)}
    send(value){this.reply=value}
    terminate(){this.readyState=3}
    receive(value){this.emit('message',Buffer.from(value),typeof value!=='string')}
  }
  const relay=internet(lobby,Fake),invites=new Set()
  for(let i=0;i<5;i++){
    relay.open(i,url,key)
    const ws=sockets[i]
    ws.emit('open')
    const invite=internetTarget(relay.status(i).link.invite)
    invites.add(invite.endpoint)
    ws.receive('join')
    ws.receive('token:'+invite.token)
    assert.equal(ws.reply,'ready:'+i)
    const frame=Buffer.alloc(56)
    frame[1]=1<<i
    ws.receive(frame)
  }
  assert.equal(invites.size,5)
  const states=()=>lobby.routes.map(r=>r.pad.state?.[1])
  assert.deepEqual(states(),[1,2,4,8,16])
  relay.stop(2)
  assert.deepEqual(states(),[1,2,undefined,8,16])
  assert.equal(lobby.players.filter(p=>p.phone?.internet).length,4)
  relay.stopAll()
  assert.ok(lobby.players.every(p=>!p.phone))
})

import {partySeats} from './scanner/target.js'
import {backups,restoreInputs} from './ryujinx.js'
test('party credentials are restricted to known Worker links and distinct seats',()=>{
  const part=url.slice(8)+'/'+'a'.repeat(32)+'/'+'b'.repeat(32)
  const party=origin+'/#party=0'+part+',4'+part
  assert.deepEqual(partySeats(party).map(x=>x.player),[1,5])
  assert.throws(()=>partySeats(party.replace(',4',',0')))
  assert.throws(()=>partySeats(party.replace('workers.dev','example.net')))
})

test('Ryujinx rollback restores inputs while preserving newer non-input settings',t=>{
  const dir=mkdtempSync(join(tmpdir(),'relaypad-backups-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const path=join(dir,'Config.json')
  writeFileSync(path,JSON.stringify({input_config:[],hotkeys:{pause:'F5'}}))
  install(4,path)
  const id=backups(path)[0]
  writeFileSync(path,JSON.stringify({...JSON.parse(readFileSync(path)),volume:20}))
  assert.throws(()=>restoreInputs('../Config.json',path))
  restoreInputs(id,path)
  assert.deepEqual(JSON.parse(readFileSync(path)),{input_config:[],hotkeys:{pause:'F5'},volume:20})
})
