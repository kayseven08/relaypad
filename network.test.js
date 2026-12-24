import assert from 'node:assert/strict'
import test from 'node:test'
import {EventEmitter} from 'node:events'
import {createNetwork,interfaces} from './network.js'
import {Bridge} from './dsu.js'
import {createLobby} from './lobby.js'
import {target} from './scanner/target.js'

const adapter=address=>[{address,netmask:'255.255.255.0'}]
const sample={lo0:[{internal:true,address:'127.0.0.1',netmask:'255.0.0.0'}],
  utun0:adapter('10.0.0.9'),en0:adapter('192.168.42.6'),en1:adapter('169.254.1.2')}

test('offline mode picks LAN, avoids VPN and limits access to the chosen subnet',()=>{
  let source=sample
  const n=createNetwork({scheme:'http',port:8080,read:()=>interfaces(source)})
  assert.equal(n.offline,true)
  assert.equal(n.remote,'http://192.168.42.6:8080')
  const phone={localAddress:'192.168.42.6',remoteAddress:'192.168.42.12'}
  assert.ok(n.permits(phone))
  assert.ok(!n.permits({...phone,remoteAddress:'192.168.43.12'}))
  assert.ok(!n.permits({...phone,localAddress:'10.0.0.9'}))
  assert.ok(!n.refresh('10.3.4.5',true,true))
  assert.ok(n.permits(phone))
  n.refresh('169.254.1.2',true,true)
  assert.equal(target(n.remote+'/#'+'a'.repeat(32)).origin,n.remote)
  source={utun0:sample.utun0}
  n.refresh()
  assert.equal(n.remote,null)
  assert.ok(!n.permits(phone))
  n.refresh('auto',true,true)
  assert.equal(n.remote,null)
  source=sample
  n.refresh()
  assert.ok(n.permits(phone))
})

test('manual standard mode preserves routed LAN access and offline mode can be restored',()=>{
  const n=createNetwork({scheme:'https',port:8080,hostedOrigin:'https://pad.example.com',read:()=>interfaces(sample)})
  const routed={localAddress:'192.168.42.6',remoteAddress:'192.168.44.2'}
  assert.ok(n.permits(routed))
  n.refresh('auto',true,true)
  assert.ok(!n.permits(routed))
})

test('network change releases held input, revokes all links and resets latency',()=>{
  const bridge=new Bridge()
  const lobby=createLobby('http://192.168.42.6:8080',bridge,{input(){}})
  const tokens=lobby.players.map(p=>p.token)
  const ws=new EventEmitter()
  ws.readyState=1
  ws.send=()=>{}
  ws.close=()=>ws.emit('close')
  ws.ping=probe=>ws.emit('pong',Buffer.from(probe))
  lobby.connect(ws)
  ws.emit('message',Buffer.from(tokens[0]),false)
  ws.emit('message',Buffer.alloc(56,1),true)
  lobby.measure()
  assert.equal(typeof lobby.players[0].rtt,'number')
  lobby.changeAddress('http://10.0.0.2:8080')
  assert.equal(bridge.slots[0].state,null)
  lobby.players.forEach((p,i)=>{
    assert.notEqual(p.token,tokens[i])
    assert.equal(p.phone,null)
    assert.equal(p.rtt??null,null)
  })
})

import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {spawnSync} from 'node:child_process'

test('packaged HTTP routes keep network changes local to the manager',()=>{
  const check=spawnSync(process.execPath,['mac/check.mjs','.'],{encoding:'utf8'})
  assert.equal(check.status,0,check.stderr)
})

test('cached scanner works without the network and leaves private requests alone',async()=>{
  const listeners={},stored=new Map()
  const root='https://example.pages.dev/'
  const cache={put:(url,data)=>stored.set(url,data),match:url=>stored.get(url)}
  let online=true
  const context={
    self:{location:{href:root+'sw.js'},skipWaiting(){},addEventListener:(event,fn)=>listeners[event]=fn},
    URL,Response,caches:{open:async()=>cache},
    fetch:async url=>{
      assert.ok(online,'unexpected network request')
      return {ok:true,url,redirected:false}
    }
  }
  runInNewContext(readFileSync('scanner/sw.js','utf8'),context)
  let done
  listeners.install({waitUntil:value=>done=value})
  await done
  online=false
  for(const path of ['','index.html','scan.js','target.js','jsQR.js']){
    let reply
    listeners.fetch({request:{method:'GET',url:root+path},respondWith:result=>reply=result})
    assert.ok(await reply)
  }
  for(const path of ['status/0','pad','?token=secret']){
    listeners.fetch({request:{method:'GET',url:root+path},respondWith:()=>assert.fail('private request intercepted')})
  }
})
