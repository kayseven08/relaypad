// One outbound Mac connection and at most one controller per room.
// No admin HTTP requests, keyboard codes or inbound Mac ports are exposed.
export default {
  fetch(request,env){
    const url=new URL(request.url)
    const route=/^\/(host|join)\/([a-f0-9]{32})$/.exec(url.pathname)
    if(!route||request.method!=='GET'||request.headers.get('Upgrade')?.toLowerCase()!=='websocket')
      return new Response('Relaypad link',{status:404})
    if(route[1]==='host'){
      if(!env.HOST_KEY || env.HOST_KEY.length<32 || request.headers.get('Authorization')!=='Bearer '+env.HOST_KEY)
        return new Response('Invalid host key',{status:403})
    }else if(request.headers.get('Origin')!==env.PAGES_ORIGIN){
      return new Response('Invalid origin',{status:403})
    }
    const id=env.ROOMS.idFromName(route[2])
    return env.ROOMS.get(id).fetch(request)
  }
}

export class Room {
  constructor(ctx){this.ctx=ctx}
  find(role){return this.ctx.getWebSockets(role).find(ws=>ws.readyState===1)}
  fetch(request){
    const role=new URL(request.url).pathname.split('/')[1]
    if(this.find(role))return new Response('Slot busy',{status:409})
    if(role==='join'&&!this.find('host'))return new Response('Invite closed',{status:410})
    const [client,socket]=Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(socket,[role])
    socket.serializeAttachment({role,authenticated:false})
    if(role==='join')this.find('host').send('join')
    return new Response(null,{status:101,webSocket:client})
  }
  webSocketMessage(ws,data){
    const {role,authenticated}=ws.deserializeAttachment()
    if(this.find(role)!==ws)return
    const peer=this.find(role==='host'?'join':'host')
    if(role==='host'){
      if(!peer)return
      if(data==='drop'){peer.close(4003,'Invite closed');return}
      if(typeof data==='string' && /^ready:[0-4]$/.test(data)){
        peer.serializeAttachment({role:'join',authenticated:true})
        peer.send(data)
      }
      return
    }
    if(!peer)return ws.close(4003,'Manager unavailable')
    if(!authenticated && typeof data==='string' && /^[a-f0-9]{32}$/.test(data)){
      peer.send('token:'+data)
    }else if(authenticated && data instanceof ArrayBuffer && data.byteLength===56){
      peer.send(data)
    }else ws.close(4003,'Invalid controller message')
  }
  webSocketClose(ws){
    const {role}=ws.deserializeAttachment()
    const current=this.find(role)
    if(current && current!==ws)return
    if(role==='host')this.find('join')?.close(4003,'Manager stopped sharing')
    else this.find('host')?.send('leave')
  }
  webSocketError(ws){this.webSocketClose(ws)}
}
