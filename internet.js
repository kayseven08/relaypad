import {EventEmitter} from 'node:events'
import {randomBytes} from 'node:crypto'
import {WebSocket} from 'ws'
import QR from 'qrcode-terminal/vendor/QRCode/index.js'

const site='https://relaypad-82n.pages.dev'
const random=()=>randomBytes(16).toString('hex')

export function validateWorker(origin,key){
    if(!/^https:\/\/relaypad-link\.[a-z0-9-]+\.workers\.dev$/.test(origin) ||
      !/^[a-zA-Z0-9_-]{32,128}$/.test(key))throw Error('Invalid Worker URL or host key')
}

export function internet(lobby,Socket=WebSocket){
  const sessions=new Map()
  function stop(slot){
    const session=sessions.get(slot)
    if(!session)return
    sessions.delete(slot)
    clearInterval(session.timer)
    session.release?.()
    session.ws?.terminate()
  }
  function stopAll(){for(const slot of sessions.keys())stop(slot)}
  function open(slot,origin,key){
    validateWorker(origin,key)
    if(lobby.players[slot].phone)throw Error('Disconnect this player first')
    stop(slot)
    const room=random(),secret=random()
    const invite=site+'/#join='+new URL(origin).hostname+'/'+room+'/'+secret
    const qr=new QR(-1,1)
    qr.addData(invite)
    qr.make()
    const session={status:'Contacting relay…',started:Date.now()}
    sessions.set(slot,session)
    const ws=new Socket(origin.replace('https:','wss:')+'/host/'+room,{
      headers:{Authorization:'Bearer '+key},handshakeTimeout:10000,maxPayload:128,perMessageDeflate:false
    })
    session.ws=ws
    let guest,lastPong=Date.now()
    function release(){
      const previous=guest
      guest=null
      if(previous)previous.emit('close')
    }
    session.release=release
    function fail(reason){
      if(sessions.get(slot)!==session || session.failed)return
      session.failed=true
      session.status=reason
      session.link=null
      clearInterval(session.timer)
      release()
      ws.terminate()
    }
    ws.on('error',error=>fail(error.message.includes('403')?'Host key rejected':'Relay unavailable. Check Worker URL and internet.'))
    ws.on('close',()=>fail('Relay disconnected. Start a new invite.'))
    ws.on('open',()=>{
      if(sessions.get(slot)!==session)return ws.terminate()
      session.status='Sharing over the internet'
      session.link={invite,qr:qr.modules}
    })
    ws.on('pong',()=>{lastPong=Date.now()})
    session.timer=setInterval(()=>{
      if(Date.now()-session.started>7200000)return fail('Two-hour invite expired')
      if(Date.now()-lastPong>45000)return fail('Relay timed out')
      if(ws.readyState===1)ws.ping()
    },15000)
    session.timer.unref()
    ws.on('message',(data,binary)=>{
      if(sessions.get(slot)!==session||session.failed||ws.readyState!==1)return
      if(binary){
        if(guest?.authenticated)guest.emit('message',data,true)
        return
      }
      const msg=data.toString()
      if(msg==='leave'){release();return}
      if(msg==='join'){
        release()
        const peer=new EventEmitter()
        guest=peer
        peer.internet=true
        peer.send=value=>{
          if(guest!==peer)return
          peer.authenticated=true
          ws.send(value)
        }
        peer.close=peer.terminate=()=>{
          if(guest!==peer)return
          if(ws.readyState===1)ws.send('drop')
          release()
        }
        return
      }
      if(!guest || guest.authenticated || msg!=='token:'+secret){
        guest?.close()
        return
      }
      // Translate the room credential into the local slot only after validation.
      lobby.connect(guest)
      guest.emit('message',Buffer.from(lobby.players[slot].token),false)
    })
  }
  function status(slot){
    const s=sessions.get(slot)
    return s?{status:s.status,link:s.link??null}:null
  }
  return {open,stop,stopAll,status}
}
