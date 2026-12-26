import {crc32} from 'node:zlib'
import {randomBytes} from 'node:crypto'

const version=0x100000, info=version+1, data=version+2
const id=randomBytes(4)


export function packet(type, body, magic='DSUS'){
  const b=Buffer.alloc(20+body.length)
  b.write(magic)
  b.writeUInt16LE(1001,4)
  b.writeUInt16LE(b.length-16,6)
  id.copy(b,12)
  b.writeUInt32LE(type,16)
  body.copy(b,20)
  b.writeUInt32LE(crc32(b),8)
  return b
}

export class Bridge {
  peers=new Map()
  constructor(offset=0,count=4){
    this.macs=Array.from({length:count},(_,i)=>Buffer.from([2,82,69,76,65,89+offset+i]))
    this.slots=this.macs.map(()=>({state:null,stamp:0n,count:0}))
  }

  disconnect(slot,send,now=Date.now()){
    const pad=this.slots[slot]
    if(pad.state && send){
      pad.state=Buffer.alloc(56)
      pad.state.fill(128,4,8)
      const released=this.report(slot,pad)
      for(const [port,expiry] of this.peers)if(expiry[slot]>now)send(released,port)
    }
    pad.state=null
  }

  // Browser frame contains DSU payload offsets 16..47 and 56..79.
  input(frame,slot=0){
    const pad=this.slots[slot]
    if(!pad)return false
    if(frame.length!==56)return false
    for(let i=32;i<56;i+=4)
      if(!(Math.abs(frame.readFloatLE(i))<=100000))return false
    if(!pad.state || !frame.subarray(32).equals(pad.state.subarray(32)))
      pad.stamp=process.hrtime.bigint()/1000n
    pad.state=frame
    return true
  }
  metadata(slot){
    const b=Buffer.alloc(12)
    b[0]=slot
    if(this.slots[slot]?.state){
      b.set([2,2,1],1)
      this.macs[slot].copy(b,4)
      b[10]=0xef
    }
    return b
  }
  request(msg,port,send,now=Date.now()){
    if(msg.length<20 || msg.length>28 || msg.toString('latin1',0,4)!=='DSUC' ||
       msg.readUInt16LE(4)!==1001 || msg.readUInt16LE(6)!==msg.length-16)return
    const copy=Buffer.from(msg)
    copy.fill(0,8,12)
    if(crc32(copy)!==msg.readUInt32LE(8))return
    const type=msg.readUInt32LE(16)
    if(type===version)send(packet(version,Buffer.from([233,3])),port)
    if(type===info && msg.length>=24){
      const n=msg.readUInt32LE(20)
      if(n>4 || msg.length<24+n)return
      for(const slot of msg.subarray(24,24+n))
        if(slot<4)send(packet(info,this.metadata(slot)),port)
    }
    if(type===data && msg.length===28){
      const flags=msg[20]
      const expiry=this.peers.get(port)??[0,0,0,0]
      this.macs.forEach((mac,i)=>{
        if(flags===0 || (flags&1 && msg[21]===i) || (flags&2 && mac.equals(msg.subarray(22))))
          expiry[i]=now+5000
      })
      if(expiry.some(end=>end>now))this.peers.set(port,expiry)
    }
  }
  tick(send,now=Date.now()){
    for(const [port,expiry] of this.peers)
      if(expiry.every(end=>end<=now))this.peers.delete(port)
    if(!this.peers.size)return
    this.slots.forEach((pad,i)=>{
      if(!pad.state)return
      let out
      for(const [port,expiry] of this.peers){
        if(expiry[i]<=now)continue
        out??=this.report(i,pad)
        send(out,port)
      }
    })
  }
  report(i,pad){
    const b=Buffer.alloc(80)
    this.metadata(i).copy(b)
    b[11]=1
    b.writeUInt32LE(pad.count++>>>0,12)
    pad.state.copy(b,16,0,32)
    b.writeBigUInt64LE(pad.stamp,48)
    pad.state.copy(b,56,32)
    return packet(data,b)
  }
}
