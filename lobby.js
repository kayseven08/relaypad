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
  routes.forEach((route,index)=>route.output=index)
  function routeInput(frame,slot){
    const route=routes[slot]
    if(!route.bridge.input(frame,route.index))return false
    const p=players[slot],now=Date.now()
    if(!p.stats)p.stats={start:now,n:0,hz:0,jitter:0,missing:0}
    const stats=p.stats
    if(stats.n && stats.gap!=null)stats.jitter+=(Math.abs(now-p.last-stats.gap)-stats.jitter)/16
    if(stats.n)stats.gap=now-p.last
    stats.n++
    if(now-stats.start>=1000){
      stats.hz=Math.round(1000*stats.n/(now-stats.start))
      stats.start=now
      stats.n=0
    }
    p.last=now
    keyboard.input(frame,route.output)
    return true
  }
  function swap(a,b){
    if(a===b)return
    const frames=[routes[a].pad.state,routes[b].pad.state]
    for(const i of [a,b]){
      const r=routes[i]
      r.bridge.disconnect(r.index,r.send)
      keyboard.input(null,r.output)
    }
    ;[routes[a],routes[b]]=[routes[b],routes[a]]
    for(const [idx,i] of [a,b].entries()){
      if(!frames[idx])continue
      const r=routes[i]
      r.bridge.input(frames[idx],r.index)
      keyboard.input(frames[idx],r.output)
    }
  }
  const players=routes.map(()=>pair(remote))
  function reset(slot,renew=false){
    const player=players[slot]
    const old=player.phone
    player.phone=null
    player.rtt=null
    player.stats=null
    const route=routes[slot]
    route.bridge.disconnect(route.index,route.send)
    old?.close()
    keyboard.input(null,route.output)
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
        if(!isBinary||!routeInput(frame,slot))return ws.terminate()

      })
      ws.send('ready:'+slot)
    })
  }
  function expire(now){
    players.forEach((p,i)=>{
      if(!p.phone)return
      const source=p.phone.source,r=routes[i],age=now-p.last
      if(source&&p.phone.retry&&age>750&&age<30000){
        if(r.pad.state){
          r.bridge.disconnect(r.index,r.send)
          keyboard.input(null,r.output)
          p.stats=null
          p.phone.restart()
        }
        return
      }
      if(age>(source&&!r.pad.state?5000:750)){
        reset(i)
        if(source)p.dsuError='No DSU input. Check phone settings and reconnect.'
      }
    })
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
  return {players,routes,routeInput,swap,connect,reset,expire,measure,changeAddress}
}
