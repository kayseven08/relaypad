import test from 'node:test'
import assert from 'node:assert/strict'
import {crc32} from 'node:zlib'
import {Bridge,packet} from './dsu.js'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const request=(n,...bytes)=>packet(0x100000+n,Buffer.from(bytes),'DSUC')
test('discovery, version and invalid requests',()=>{
  const bridge=new Bridge(), replies=[]
  const query=b=>bridge.request(b,42,b=>replies.push(b))
  query(request(0))
  assert.equal(replies.pop().readUInt16LE(20),1001)
  bridge.input(Buffer.alloc(56))
  const slots=request(1,4,0,0,0,0,1,2,3)
  query(slots)
  assert.deepEqual(replies.map(b=>b[21]),[2,0,0,0])
  slots[24]^=1
  query(slots)
  query(request(1,4,0,0,0,0))
  assert.equal(replies.length,4)
  assert.equal(bridge.input(Buffer.alloc(55)),false)
  assert.equal(bridge.input(Buffer.alloc(56,255)),false)
})
function openPad(hosted=false,safari=false){
  const bridge=new Bridge()
  let socket,flush,events={},sent
  function element(){
    return {addEventListener(k,v,options){events[k]={fn:v,options}},style:{},dataset:{},clientWidth:800,clientHeight:340,children:[],append(el){this.children.push(el);this.firstChild=el},
      classList:{toggle(){}},setPointerCapture(){},
      getBoundingClientRect(){return {left:0,top:0,width:100,height:100}}}
  }
  const elements={}
  const document={createElement:element,querySelector:s=>elements[s]??=element()}
  const pulses=[]
  const window={DeviceMotionEvent:{},navigator:{vibrate:ms=>pulses.push(ms)}}
  if(safari){
    window.navigator={maxTouchPoints:5}
    elements['#feedbackSwitch']={firstElementChild:{switch:true,cloneNode:()=>({...element(),setAttribute(){}})}}
  }
  if(hosted)window.relaypadManager=new URL('https://192.168.0.5:8080/#'+'a'.repeat(32))
  const storage={}
  runInNewContext(readFileSync('public/layout.js','utf8')+'\n'+readFileSync('public/app.js','utf8'),{
    matchMedia:()=>({matches:false,addEventListener(){}}),ResizeObserver:class{observe(){}},
    localStorage:{getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v},
    location:{hash:'#key',origin:'http://localhost'},window,document,
    screen:{orientation:{angle:0}},isSecureContext:true,DeviceMotionEvent:{},
    addEventListener:(k,v)=>events[k]=v,setInterval:f=>flush=f,
    WebSocket:class{
      constructor(url){this.url=url;socket=this;this.readyState=1;this.bufferedAmount=0}
      send(b){if(typeof b==='string')this.token=b;else assert.ok(bridge.input(Buffer.from(b)))}
    }
  })
  socket.onopen()
  socket.onmessage({data:'ready:2'})
  return {socket,bridge,events,flush,storage,elements,window,pulses,controls:elements['#surface'].children}
}

test('hosted controller uses the scanned WSS endpoint and first-message token',()=>{
  const {socket}=openPad(true)
  assert.equal(socket.url,'wss://192.168.0.5:8080/pad')
  assert.equal(socket.token,'a'.repeat(32))
})

test('holds remain down over 600 frames and fingers release independently',()=>{
  const {controls,bridge,events,flush,pulses,window}=openPad()
  const down=(index,id)=>controls[index].onpointerdown({preventDefault(){},pointerId:id})
  down(9,1)
  down(14,2)
  down(9,3)
  events.pointerup({pointerId:1})
  controls[9].onpointermove({pointerId:3,clientX:-50,clientY:999})
  for(let i=0;i<600;i++){
    flush()
    const frame=bridge.slots[0].state
    assert.equal(frame[1],66)
    assert.equal(frame[13],255)
    assert.equal(frame[18],255)
  }
  assert.deepEqual(pulses,[12,12])
  events.pointercancel({pointerId:2})
  assert.equal(bridge.slots[0].state[1],64)
  controls[9].onlostpointercapture({pointerId:3})
  assert.equal(bridge.slots[0].state[1],0)
  controls[8].setPointerCapture=()=>{throw Error()}
  down(8,4)
  events.pointerup({pointerId:4})
  assert.equal(bridge.slots[0].state[1],0)
  down(8,5)
  window.onblur()
  assert.equal(bridge.slots[0].state[1],0)
})

test('haptic levels persist, off and editing are silent',()=>{
  const {elements,storage,pulses,controls}=openPad()
  elements['#haptics'].onclick()
  assert.equal(storage['relaypad.feedback.v1'],'Firm')
  elements['#haptics'].onclick()
  assert.equal(storage['relaypad.feedback.v1'],'Off')
  controls[8].onpointerdown({preventDefault(){},pointerId:4})
  assert.deepEqual(pulses,[30])
  elements['#haptics'].onclick()
  elements['#edit'].onclick()
  controls[9].onpointerdown({preventDefault(){},pointerId:5,clientX:50,clientY:50})
  assert.deepEqual(pulses,[30,12])
})

test('browser multitouch to DSUS and timeout',()=>{
  const {elements,bridge,events,storage,window,flush}=openPad()
  let sent
  assert.equal(elements['#link'].textContent,'● P3')
  elements['#motion'].onclick()
  events.devicemotion({accelerationIncludingGravity:{x:0,y:0,z:9.80665},rotationRate:{beta:45}})
  const controls=elements['#surface'].children
  for(const [id,i] of [9,14,18,20,20].entries())
    controls[i].onpointerdown({preventDefault(){},pointerId:id,clientX:100,clientY:50})
  flush()
  const send=(b,port)=>{assert.equal(port,42);sent=b}
  bridge.request(request(2,1,1,0,0,0,0,0,0),99,send,0)
  bridge.request(request(2,1,0,0,0,0,0,0,0),42,send,0)
  bridge.tick(send,1)
  assert.equal(sent.length,100)
  assert.equal(sent.toString('ascii',0,4),'DSUS')
  assert.equal(sent.readUInt16LE(6),84)
  assert.equal(sent[37],66)
  assert.equal(sent[40],255)
  assert.equal(sent[49],255)
  assert.equal(sent[54],255)
  assert.equal(sent[56],1)
  assert.equal(sent[62],1)
  assert.equal(sent.readUInt16LE(58),1919)
  assert.equal(sent.readFloatLE(80),1)
  assert.equal(sent.readFloatLE(88),45)
  const stamp=sent.readBigUInt64LE(68)
  const expected=sent.readUInt32LE(8)
  sent.fill(0,8,12)
  assert.equal(crc32(sent),expected)
  window.onblur()
  bridge.tick(send,4999)
  assert.equal(sent[37],0)
  assert.equal(sent[40],128)
  assert.equal(sent.readBigUInt64LE(68),stamp)
  assert.equal(sent.readUInt32LE(32),1)
  sent=null
  bridge.tick(send,5000)
  assert.equal(sent,null)
  const centers=[[0,60],[60,120],[120,60],[60,0]]
  centers.forEach(([x,y],i)=>controls[i].getBoundingClientRect=()=>({left:x-30,top:y-30,width:60,height:60}))
  controls[0].onpointerdown({preventDefault(){},pointerId:7})
  controls[0].onpointermove({pointerId:7,clientX:30,clientY:30})
  assert.equal(bridge.slots[0].state[0],0x90)
  controls[0].onpointermove({pointerId:7,clientX:120,clientY:60})
  assert.equal(bridge.slots[0].state[0],0x20)
  controls[0].onpointerup({pointerId:7})
  assert.equal(bridge.slots[0].state[0],0)
  elements['#edit'].onclick()
  controls[9].onpointerdown({preventDefault(){},pointerId:8,clientX:50,clientY:50})
  controls[9].onpointermove({pointerId:8,clientX:60,clientY:35})
  controls[9].onpointerup({pointerId:8})
  elements['#size'].value='130'
  elements['#size'].oninput()
  elements['#save'].onclick()
  const a=JSON.parse(storage['relaypad.layouts.v1'])['landscape.0'][9]
  assert.deepEqual([a.x,a.y,a.scale],[.6,.35,130])
  assert.equal(bridge.slots[0].state[1],0)
  elements['#edit'].onclick()
  elements['#hide'].onclick()
  assert.equal(controls[9].hidden,true)
  elements['#cancel'].onclick()
  assert.equal(controls[9].hidden,false)
})

test('four players, independent slot and MAC subscriptions and renewals',()=>{
  const bridge=new Bridge()
  const macs=new Set(),received=[]
  const send=(b,port)=>received.push([port,b[20],b[37]])
  for(let i=0;i<4;i++){
    const frame=Buffer.alloc(56)
    frame[1]=1<<i
    bridge.input(frame,i)
    macs.add(bridge.metadata(i).subarray(4,10).toString('hex'))
  }
  assert.equal(macs.size,4)
  const sub=(port,time,...bytes)=>bridge.request(request(2,...bytes),port,send,time)
  sub(100,0,0,0,0,0,0,0,0,0)
  sub(101,0,1,1,0,0,0,0,0,0)
  sub(101,100,2,0,...bridge.metadata(3).subarray(4,10))
  bridge.tick(send,200)
  assert.deepEqual(received,[[100,0,1],[100,1,2],[101,1,2],[100,2,4],[100,3,8],[101,3,8]])
  received.length=0
  bridge.disconnect(1)
  assert.equal(bridge.metadata(1)[1],0)
  bridge.tick(send,5000)
  assert.deepEqual(received,[[101,3,8]])
  bridge.tick(send,5100)
  assert.equal(bridge.peers.size,0)
})

test('layout backups only accept the expected orientation and bounded controls',()=>{
  const read=runInNewContext(readFileSync('public/layout.js','utf8')+'\nreadLayoutFile')
  const item={x:0.5,y:0.4,hidden:false,scale:110}
  const file={format:'relaypad-1',orientation:'portrait',controls:Array(21).fill(item)}
  assert.equal(read(JSON.stringify(file),'portrait')[0].scale,110)
  assert.throws(()=>read(JSON.stringify(file),'landscape'))
  item.scale=500
  assert.throws(()=>read(JSON.stringify(file),'portrait'))
})

test('disconnect sends a neutral frame only to active subscribers for that player',()=>{
  const bridge=new Bridge()
  bridge.input(Buffer.alloc(56,1),2)
  bridge.request(request(2,1,2,0,0,0,0,0,0),41,()=>{},0)
  bridge.request(request(2,1,1,0,0,0,0,0,0),42,()=>{},0)
  const replies=[]
  bridge.disconnect(2,(b,p)=>replies.push([p,b[20],...b.subarray(36,44)]),100)
  assert.deepEqual(replies,[[41,2,0,0,0,0,128,128,128,128]])
  assert.equal(bridge.metadata(2)[1],0)
})

test('playfield suppresses zoom without swallowing rapid taps or a held shoulder',()=>{
  const {events,controls,bridge,pulses}=openPad()
  controls[14].onpointerdown({pointerId:3,preventDefault(){}})
  const bits=[]
  for(const id of [1,2]){
    for(const type of ['touchstart','touchend']){
      let prevented=false
      assert.equal(events[type].options.passive,false)
      events[type].fn({cancelable:true,preventDefault(){prevented=true}})
      assert.ok(prevented)
      if(type==='touchstart')controls[9].onpointerdown({pointerId:id,preventDefault(){}})
      else controls[9].onpointerup({pointerId:id})
      bits.push(bridge.slots[0].state[1])
    }
  }
  assert.deepEqual(bits,[66,2,66,2])
  assert.equal(pulses.length,3)
})

test('touch near a button uses the nearest visible target and respects edit mode',()=>{
  const {events,controls,elements,bridge}=openPad()
  const surface=elements['#surface']
  controls[9].getBoundingClientRect=()=>({left:200,top:200,width:60,height:60})
  const tap=(x,id)=>surface.onpointerdown({target:surface,pointerType:'touch',pointerId:id,
    clientX:x,clientY:230,preventDefault(){}})
  tap(265,1)
  assert.equal(bridge.slots[0].state[1],64)
  events.pointerup({pointerId:1})
  tap(280,2)
  assert.equal(bridge.slots[0].state[1],0)
  controls[9].hidden=true
  tap(265,3)
  assert.equal(bridge.slots[0].state[1],0)
  controls[9].hidden=false
  elements['#edit'].onclick()
  tap(265,4)
  assert.equal(bridge.slots[0].state[1],0)
})

test('each control clicks once on contact and again after release',()=>{
  const {controls,events,pulses}=openPad()
  for(const [i,el] of Array.from(controls).entries()){
    const e={preventDefault(){},pointerId:i,clientX:50,clientY:50}
    for(let n=0;n<2;n++){
      el.onpointerdown(e)
      el.onpointerdown(e)
      events.pointerup(e)
      assert.equal(pulses.length,2*i+n+1)
    }
  }
})

import {attachDSU} from './dsu-input.js'
import {createLobby} from './lobby.js'
import {EventEmitter} from 'node:events'

test('DSU phone subscription maps slot 2 to P2, checks packets and releases on timeout',t=>{
  const source=new Bridge(),output=new Bridge(),inputs=[]
  const keyboard={input:(frame,i)=>inputs.push([frame,i])}
  const lobby=createLobby('http://localhost',output,keyboard,()=>{})
  const active={address:'192.168.1.3',netmask:'255.255.255.0'}
  const socket=Object.assign(new EventEmitter(),{
    bind(port,addr,ready){assert.equal(addr,active.address);ready()},
    connect(port,host,ready){assert.equal(port,26760);assert.equal(host,'192.168.1.4');ready()},
    send(msg){source.request(msg,12345,()=>{})},close(){this.closed=true}
  })
  const attach=host=>attachDSU(lobby,keyboard,active,1,host,26760,2,()=>socket)
  assert.throws(()=>attach('192.168.2.1'))
  t.after(()=>lobby.reset(1))
  attach('192.168.1.4')
  assert.throws(()=>attach('192.168.1.4'))
  assert.ok(source.peers.get(12345)[2])
  const frame=Buffer.alloc(56)
  frame[1]=64
  frame[20]=1
  frame.writeFloatLE(1.25,48)
  source.input(frame,2)
  source.input(frame,1)
  const emit=msg=>socket.emit('message',msg)
  emit(source.report(1,source.slots[1]))
  const bad=source.report(2,source.slots[2])
  bad[36]^=1
  emit(bad)
  assert.equal(inputs.length,0)
  source.tick(msg=>{emit(msg);emit(msg)})
  assert.deepEqual(inputs,[[frame,1]])
  assert.deepEqual(output.slots[1].state,frame)
  lobby.expire(Date.now()+800)
  assert.equal(socket.closed,true)
  assert.equal(output.slots[1].state,null)
  assert.deepEqual(inputs.at(-1),[null,1])
})

test('Safari lets the native switch receive taps while tracking game input',()=>{
  const {controls,elements,events,bridge}=openPad(false,true)
  const target=controls[9].children[0]
  assert.equal(target.className,'tapSwitch')
  const e={target,pointerId:5,cancelable:true,preventDefault(){assert.fail('native tap blocked')}}
  events.touchstart.fn(e)
  controls[9].onpointerdown(e)
  assert.equal(bridge.slots[0].state[1],64)
  events.touchend.fn(e)
  events.pointerup(e)
  assert.equal(bridge.slots[0].state[1],0)
  elements['#haptics'].onclick()
  assert.ok(target.disabled)
})
