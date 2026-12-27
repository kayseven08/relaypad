import {randomBytes} from 'node:crypto'
import QR from 'qrcode-terminal/vendor/QRCode/index.js'

function pair(remote){
  const token=randomBytes(16).toString('hex')
  const code=new QR(-1,1)
  code.addData(remote+'/#'+token)
  code.make()
  return {token,qr:code.modules,phone:null,last:0}
}


export function createLobby(remote,bridge,keyboard,send,extra=[]){
  const routes=[{bridge,send},...extra].flatMap(({bridge,send})=>
    bridge.slots.map((pad,index)=>({bridge,send,index,pad})))
  const players=routes.map(()=>pair(remote))
  function reset(slot,renew=false){
    const player=players[slot]
    const old=player.phone
    player.phone=null
    player.rtt=null
    const route=routes[slot]
    route.bridge.disconnect(route.index,route.send)
    old?.close()
    keyboard.input(null,slot)
    if(renew)players[slot]=pair(remote)
  }
  function connect(ws){
    const timeout=setTimeout(()=>ws.terminate(),3000)
    ws.once('message',(msg,binary)=>{
      clearTimeout(timeout)
      const slot=players.findIndex(p=>p.token===msg.toString())
      if(binary||slot<0)return ws.close(4003)
      const player=players[slot]
      if(player.phone)return ws.close(4009)
      player.phone=ws
      ws.on('pong',data=>{
        if(player.phone===ws && player.probe && data.toString()===player.probe){
          player.rtt=Math.max(0,Math.round(performance.now()-Number(player.probe)))
          player.probe=null
        }
      })
      player.last=Date.now()
      ws.on('close',()=>{if(players[slot].phone===ws)reset(slot)})
      ws.on('message',(frame,isBinary)=>{
        if(players[slot].phone!==ws)return
        if(!isBinary||!routes[slot].bridge.input(frame,routes[slot].index))return ws.terminate()
        player.last=Date.now()
        keyboard.input(frame,slot)
      })
      ws.send('ready:'+slot)
    })
  }
  function expire(now){
    players.forEach((p,i)=>{if(!p.phone)return
      const source=p.phone.source
      if(now-p.last>(source&&!routes[i].pad.state?5000:750)){
        reset(i)
        if(source)p.dsuError='No DSU input. Check phone settings and reconnect.'
      }})
  }
  function measure(){
    for(const player of players){
      if(player.phone?.readyState!==1)continue
      if(player.probe)player.rtt=null
      player.probe=String(performance.now())
      player.phone.ping(player.probe)
    }
  }
  function changeAddress(address){
    remote=address
    players.forEach((_,i)=>reset(i,true))
  }
  return {players,routes,connect,reset,expire,measure,changeAddress}
}
