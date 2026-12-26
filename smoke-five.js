// Run against a fresh Relaypad server with all five slots free.
import {createSocket} from 'node:dgram'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import WebSocket from 'ws'
import {packet} from './dsu.js'

const origin='http://127.0.0.1:'+(process.env.PORT||8080)
const signal=AbortSignal.timeout(4000)
const pads=[],udp=createSocket('udp4')
try{
  for(let i=0;i<5;i++){
    const {token,online}=await (await fetch(origin+'/status/'+i)).json()
    assert.ok(!online[i])
    const pad=new WebSocket(origin.replace('http','ws')+'/pad',{origin})
    pads.push(pad)
    await once(pad,'open',{signal})
    pad.send(token)
    const [ready]=await once(pad,'message',{signal})
    assert.equal(ready.toString(),'ready:'+i)
    const frame=Buffer.alloc(56)
    frame.fill(128,4,8)
    frame[1]=1<<i
    pad.send(frame)
  }
  for(const port of [26760,26761])udp.send(packet(0x100002,Buffer.alloc(8),'DSUC'),port,'127.0.0.1')
  const macs=new Set()
  while(macs.size<5){
    const [msg,remote]=await once(udp,'message',{signal})
    assert.equal(msg.length,100)
    assert.equal(msg.toString('ascii',0,4),'DSUS')
    if(remote.port===26761)assert.equal(msg[20],0)
    assert.equal(msg[37],1<<(remote.port===26761?4:msg[20]))
    macs.add(msg.subarray(24,30).toString('hex'))
  }
  console.log('Received five independent controllers on UDP 26760 and 26761')
}finally{
  for(const pad of pads)pad.terminate()
  udp.close()
}
