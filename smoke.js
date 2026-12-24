// Run with the default server running and Player 1 free.
import {createSocket} from 'node:dgram'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import WebSocket from 'ws'
import {packet} from './dsu.js'

const origin='http://127.0.0.1:8080'
const {token,state}=await (await fetch(origin+'/status')).json()
assert.ok(!state,'Disconnect Player 1 first')
const udp=createSocket('udp4')
const pad=new WebSocket('ws://127.0.0.1:8080/pad',{origin})
const signal=AbortSignal.timeout(3000)
try{
  await once(pad,'open',{signal})
  pad.send(token)
  const [ready]=await once(pad,'message',{signal})
  assert.equal(ready.toString(),'ready:0')
  const frame=Buffer.alloc(56)
  frame.fill(128,4,8)
  pad.send(frame)
  udp.send(packet(0x100002,Buffer.alloc(8),'DSUC'),26760,'127.0.0.1')
  const [msg]=await once(udp,'message',{signal})
  assert.equal(msg.length,100)
  assert.equal(msg.toString('ascii',0,4),'DSUS')
  assert.equal(msg[40],128)
  console.log('Received Player 1 over UDP')
}finally{
  pad.terminate()
  udp.close()
}
