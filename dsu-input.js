import {createSocket} from 'node:dgram'
import {isIPv4} from 'node:net'
import {crc32} from 'node:zlib'
import {packet} from './dsu.js'

export function decodePad(msg,index){
  if(msg.length!==100 || msg.toString('latin1',0,4)!=='DSUS' ||
    msg.readUInt16LE(4)!==1001 || msg.readUInt16LE(6)!==84 ||
    msg.readUInt32LE(16)!==0x100002 || msg[20]!==index || msg[21]!==2 || !msg[31])return
  const copy=Buffer.from(msg)
  copy.fill(0,8,12)
  if(crc32(copy)!==msg.readUInt32LE(8))return
  return Buffer.concat([msg.subarray(36,68),msg.subarray(76)])
}

export function attachDSU(lobby,keyboard,active,slot,host,port,index,socketFactory=createSocket,retry=false){
  const player=lobby.players[slot]
  if(!active || !isIPv4(host) || host===active.address || !Number.isInteger(port) ||
     port<1 || port>65535 || ![0,1,2,3].includes(index))throw Error('Check phone IP, port and slot.')
  const local=active.address.split('.'),peer=host.split('.')
  if(active.netmask.split('.').some((mask,i)=>((local[i]^peer[i])&mask)!==0))
    throw Error('Choose a phone on the selected local network.')
  const source=host+':'+port+' / slot '+index
  if(player.phone || lobby.players.some(p=>p.phone?.source===source))throw Error('Player or DSU source already in use.')
  const udp=socketFactory('udp4')
  const subscribe=packet(0x100002,Buffer.from([1,index,0,0,0,0,0,0]),'DSUC')
  let timer,sequence
  const phone={source,retry,restart(){sequence=undefined},close(){
    clearInterval(timer)
    udp.close()
  }}
  player.phone=phone
  player.last=Date.now()
  player.dsuError=null
  udp.on('error',err=>{
    if(player.phone!==phone)return
    lobby.reset(slot)
    player.dsuError='DSU connection failed: '+err.code
  })
  udp.on('message',msg=>{
    if(player.phone!==phone)return
    const frame=decodePad(msg,index)
    if(!frame)return
    const counter=msg.readUInt32LE(32)
    if(sequence!==undefined && ((counter-sequence)|0)<=0)return
    if(!lobby.routeInput(frame,slot))return
    if(sequence!==undefined)player.stats.missing+=((counter-sequence)>>>0)-1
    sequence=counter
  })
  udp.bind(0,active.address,()=>{
    if(player.phone!==phone)return
    udp.connect(port,host,()=>{
      if(player.phone!==phone)return
      udp.send(packet(0x100001,Buffer.from([1,0,0,0,index]),'DSUC'))
      udp.send(subscribe)
      timer=setInterval(()=>udp.send(subscribe),1500)
    })
  })
}
