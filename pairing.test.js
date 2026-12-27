import test from 'node:test'
import assert from 'node:assert/strict'
import {target} from './scanner/target.js'
import {spawnSync} from 'node:child_process'
import {Keyboard} from './keyboard.js'

test('QR selects a specific manager and preserves its secret',()=>{
  const secret='ab'.repeat(16)
  for(const manager of ['http://192.168.0.5:8080','https://10.1.2.3:9443']){
    const url=target(manager+'/#'+secret)
    assert.equal(url.origin,manager)
    assert.equal(url.hash,'#'+secret)
  }
  for(const bad of ['https://192.168.0.1.example.org','http://localhost','http://evil@10.0.0.1',
    'javascript:alert(1)','https://example.org','http://10.0.0.1/path'])
    assert.throws(()=>target(bad+'/#'+secret))
  assert.throws(()=>target('http://10.1.2.3/#bad'))
})

test('Hollow Knight button frames and disconnect release', {skip:process.platform!=='darwin'},()=>{
  const keyboard=new Keyboard()
  let input=''
  keyboard.child={stdin:{write:line=>input+=line}}
  keyboard.status='Keyboard ready'
  for(const bits of [64,128,8,32,192])
    keyboard.input([0,bits,0,0,128,128])
  keyboard.input([0,64,0,0,0,128])
  keyboard.input(null)
  const result=spawnSync('swift',['keys.swift','--dry-run','hollow'],{input,encoding:'utf8'})
  assert.equal(result.status,0,result.stderr)
  assert.deepEqual(result.stdout.trim().split('\n'),['[6]','[7]','[8]','[0]','[6, 7]','[6, 123]','[]'])
})

import {gamepadReport} from './report.js'
test('virtual gamepad reports both sticks, triggers, diagonals and neutral release',()=>{
  const b=Buffer.alloc(56)
  b.set([0x30,0x43,1,0,0,255,255,0])
  b[18]=203
  b[19]=42
  assert.deepEqual([...gamepadReport(b)],[1,52,1,0,0,255,255,42,203])
  assert.deepEqual([...gamepadReport(null)],[0,0,8,128,128,128,128,0,0])
})

test('shared keyboard keeps the other three players held on disconnect',{skip:process.platform!=='darwin'},()=>{
  const keyboard=new Keyboard()
  let input=''
  keyboard.mode='multi'
  keyboard.child={stdin:{write:line=>input+=line}}
  keyboard.status='Keyboard ready'
  for(let i=0;i<4;i++)keyboard.input([0,64,0,0,128,128],i)
  keyboard.input(null,1)
  const result=spawnSync('swift',['keys.swift','--dry-run','multi'],{input,encoding:'utf8'})
  assert.equal(result.status,0,result.stderr)
  assert.deepEqual(result.stdout.trim().split('\n').slice(-2),['[3, 6, 18, 32]','[6, 18, 32]'])
})

import {createLobby} from './lobby.js'
import {Bridge} from './dsu.js'
import {EventEmitter} from 'node:events'
import jsQR from 'jsqr'

test('scan all five QR codes, reject duplicate and revoked links, isolate timeouts',()=>{
  const bridge=new Bridge()
  const remote='http://192.168.1.9:8080'
  const lobby=createLobby(remote,bridge,{input(){}},undefined,[{bridge:new Bridge(4,1)}])
  function join(token){
    const ws=new EventEmitter()
    ws.send=message=>ws.reply=message
    ws.close=code=>{ws.code=code;ws.emit('close')}
    lobby.connect(ws)
    ws.emit('message',Buffer.from(token),false)
    return ws
  }
  const phones=lobby.players.map(({qr,token},slot)=>{
    const n=(qr.length+8)*6,pixels=new Uint8ClampedArray(n*n*4).fill(255)
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      if(qr[Math.floor(y/6)-4]?.[Math.floor(x/6)-4])
        pixels.fill(0,(y*n+x)*4,(y*n+x)*4+3)
    }
    const url=target(jsQR(pixels,n,n).data)
    assert.equal(url.origin,remote)
    const ws=join(url.hash.slice(1))
    assert.equal(ws.reply,'ready:'+slot)
    assert.equal(join(token).code,4009)
    const frame=Buffer.alloc(56)
    frame[0]=slot+1
    ws.emit('message',frame,true)
    return ws
  })
  assert.equal(lobby.routes[4].pad.state[0],5)
  const old=lobby.players[2].token
  lobby.reset(2,true)
  phones[2].emit('message',Buffer.alloc(56),true)
  assert.equal(join(old).code,4003)
  lobby.players[0].last=0
  lobby.expire(Date.now())
  assert.deepEqual(bridge.slots.map(p=>p.state?.[0]),[undefined,2,undefined,4])
})

import {bindings,bindingsFor,controllers} from './bindings.js'

test('Ryujinx uses distinct names and key codes for five players',()=>{
  for(const index of [0,1])assert.equal(new Set(bindings.flat().map(pair=>pair[index])).size,96)
  assert.equal(controllers(4).length,4)
  assert.equal(controllers(5)[4].player_index,'Player5')
})

test('Ryujinx keeps four players held when P5 disconnects',{skip:process.platform!=='darwin'},()=>{
  const keyboard=new Keyboard()
  keyboard.mode='ryujinx'
  keyboard.status='Keyboard ready'
  let input=''
  keyboard.child={stdin:{write:line=>input+=line}}
  for(let i=0;i<5;i++)keyboard.input([8,76,0,0,255,128],i)
  keyboard.input(null,4)
  const args=bindings.map(row=>row.map(([,code])=>code).join(','))
  const result=spawnSync('swift',['keys.swift','--dry-run',...args,'ryujinx'],{input,encoding:'utf8'})
  assert.equal(result.status,0,result.stderr)
  const states=result.stdout.trim().split('\n').map(line=>JSON.parse(line))
  assert.equal(states[4].length,25)
  assert.deepEqual(states[5],states[3])
  assert.deepEqual(states[4].filter(k=>!states[5].includes(k)),[76,83,88,92,82].sort((a,b)=>a-b))
})

for(const count of [4,5])test('Ryujinx '+count+'P routes each button and axis to the installed profile',{skip:process.platform!=='darwin'},()=>{
  const keyboard=new Keyboard()
  keyboard.mode=count===4?'ryujinx4':'ryujinx'
  keyboard.status='Keyboard ready'
  let input=''
  keyboard.child={stdin:{write:line=>input+=line}}
  const rows=bindingsFor(count)
  const codes=new Map(rows.flat().map(([name,code])=>[name,Number(code)]))
  const expected=[]
  for(const [slot,pad] of controllers(count).entries()){
    const {left_joycon:l,right_joycon:r,left_joycon_stick:a,right_joycon_stick:b}=pad
    const dirs=['left','down','right','up']
    const names=[...dirs.map(d=>count===4?l['dpad_'+d]:a['stick_'+d]),
      r.button_plus,b.stick_button,a.stick_button,l.button_minus,
      r.button_x,r.button_a,r.button_b,r.button_y,r.button_r,l.button_l,r.button_zr,l.button_zl,
      ...[a,b].flatMap(stick=>dirs.map(d=>stick['stick_'+d]))]
    names.forEach((name,i)=>{
      const frame=[0,0,0,0,128,128,128,128]
      if(i<16)frame[i>>3]=128>>(i%8)
      else frame[(i<20?4:6)+i%2]=i%4<2?0:255
      keyboard.input(frame,slot)
      expected.push(slot===4&&i>=20?[]:[codes.get(name)])
    })
    keyboard.input(null,slot)
    expected.push([])
  }
  if(count===4)keyboard.input([255,255,0,0,0,0],4)
  const args=rows.map(row=>row.map(([,code])=>code).join(','))
  const result=spawnSync('swift',['keys.swift','--dry-run',...args,keyboard.mode],{input,encoding:'utf8'})
  assert.equal(result.status,0,result.stderr)
  assert.deepEqual(result.stdout.trim().split('\n').map(line=>JSON.parse(line)),expected)
})

test('Ryujinx function keys go only to the focused emulator and release on focus loss',{skip:process.platform!=='darwin'},()=>{
  const rows=bindingsFor(4).map(row=>row.map(([,code])=>code).join(','))
  const frame='2 0 128 128 0 128 128'
  const input=[frame,'focus 123',frame,frame,'focus none',frame,'focus 456',frame].join('\n')+'\n'
  const result=spawnSync('swift',['keys.swift','--dry-run','--trace-focus',...rows,'ryujinx4'],{input,encoding:'utf8'})
  assert.equal(result.status,0,result.stderr)
  assert.deepEqual(result.stdout.trim().split('\n'),['123 122 down','123 122 up','456 122 down','456 122 up'])
})
