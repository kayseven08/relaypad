import {attachDSU} from './dsu-input.js'
import {vault} from './vault.js'
import {internet,validateWorker} from './internet.js'
import {install,check,backups,restoreInputs} from './ryujinx.js'
import {icon} from './icons.js'
import http from 'node:http'
import https from 'node:https'
import {readFileSync as read} from 'node:fs'
import {createNetwork} from './network.js'
import {createLobby} from './lobby.js'
import {createSocket} from 'node:dgram'
import {Keyboard} from './keyboard.js'
import {existsSync} from 'node:fs'
import {hostname} from 'node:os'
import {spawnSync} from 'node:child_process'
import {WebSocketServer} from 'ws'
import {Bridge} from './dsu.js'

const {CERT,KEY,LAN_IP,PORT=8080,KEYBOARD}=process.env
const loop='127.0.0.1'
function endpoint(port,bridge){
  const udp=createSocket('udp4')
  const send=(b,p)=>udp.send(b,p,loop)
  udp.on('message',(b,r)=>bridge.request(b,r.port,send))
  return {port,bridge,send,udp}
}
const primary=endpoint(26760,new Bridge())
const fifth=endpoint(26761,new Bridge(4,1))

const scheme=CERT||KEY?'https':'http'
const local=scheme+'://'+loop+':'+PORT

const hostedOrigin=process.env.CONTROLLER_ORIGIN
if(hostedOrigin && (scheme!=='https'||new URL(hostedOrigin).protocol!=='https:'||new URL(hostedOrigin).origin!==hostedOrigin))
  throw Error('CONTROLLER_ORIGIN requires TLS and an exact HTTPS origin without a path or trailing slash.')
const keyboard=new Keyboard()
const localName=process.platform==='darwin' && spawnSync('/usr/sbin/scutil',['--get','LocalHostName'],{encoding:'utf8'}).stdout?.trim()
const alias=scheme+'://'+(localName||hostname().split('.')[0]).toLowerCase()+'.local:'+PORT
if(KEYBOARD==='1')keyboard.select('generic')
if(KEYBOARD==='hollow')keyboard.select('hollow')
const network=createNetwork({scheme,port:PORT,pinned:LAN_IP,hostedOrigin})
const lobby=createLobby(network.remote||local,primary.bridge,keyboard,primary.send,[fifth])
const relay=internet(lobby)
function updateNetwork(selection,offline,manual=false){
  const before=network.identity
  if(!network.refresh(selection,offline,manual))return false
  if(before!==network.identity){
    relay.stopAll()
    lobby.changeAddress(network.remote||local)
  }
  return true
}
setInterval(()=>updateNetwork(),3000).unref()
setInterval(()=>lobby.measure(),1500).unref()
const {players}=lobby
const scannerAssets=new Map([
  ['','index.html'],['index.html','index.html'],['target.js','target.js'],
  ['scan.js','scan.js'],['sw.js','sw.js'],['manifest.webmanifest','manifest.webmanifest']
])
const scannerIcons=new Map([192,512].map(n=>['icon-'+n+'.png',icon(n)]))
function serve(req,res){
  const origin=scheme+'://'+req.headers.host
  const admin=req.socket.remoteAddress===loop && origin===local
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' "+origin.replace(/^http/,'ws'))
  const remote=network.remote
  if(admin || ((origin===remote||origin===alias) && network.permits(req.socket))){
    if(admin && req.method==='POST' && req.headers.origin===local){
      const swap=/^\/swap\/([0-4])\/([0-4])$/.exec(req.url)
      if(swap){
        lobby.swap(Number(swap[1]),Number(swap[2]))
        return res.end('ok')
      }
      const action=/^\/worker\/(read|save|forget)$/.exec(req.url)?.[1]
      if(action){
        const url=req.headers['x-worker'],key=req.headers['x-host-key']
        if(action==='save'){
          try{validateWorker(url,key)}catch(error){return res.writeHead(400).end(error.message)}
        }
        vault(action,action==='save'?{url,key}:null).then(record=>res.end(record?.url||''))
          .catch(error=>res.writeHead(400).end(error.message))
        return
      }
      const source=/^\/dsu-input\/([0-4])\/([\d.]{7,15})\/(\d{1,5})\/([0-3])$/.exec(req.url)
      if(source){
        try{
          const slot=Number(source[1])
          if(relay.status(slot))throw Error('Stop sharing this player first.')
          attachDSU(lobby,keyboard,network.describe().active,slot,source[2],Number(source[3]),Number(source[4]),createSocket,req.headers['x-retry']==='1')
          return res.end('ok')
        }catch(error){return res.writeHead(400).end(error.message)}
      }
      const share=/^\/internet\/([0-4])\/(start|stop)$/.exec(req.url)
      if(share){
        const slot=Number(share[1])
        if(share[2]==='stop'){relay.stop(slot);return res.end('ok')}
        if(network.offline)return res.writeHead(409).end('Turn off Offline mode and click Apply first.')
        try{
          const url=req.headers['x-worker']??'',key=req.headers['x-host-key']??''
          if(!key){
            vault('read').then(record=>{
              if(!record || record.url!==url)throw Error('Enter a host key or load the matching saved Worker.')
              if(network.offline)throw Error('Offline mode enabled.')
              relay.open(slot,url,record.key)
              res.end('ok')
            }).catch(error=>res.writeHead(400).end(error.message))
            return
          }
          relay.open(slot,url,key)
          return res.end('ok')
        }catch(error){return res.writeHead(400).end(error.message)}
      }
      const restore=/^\/ryujinx\/backups(?:\/(\d{13}))?$/.exec(req.url)
      if(restore){
        try{
          if(!restore[1])return res.end(JSON.stringify(backups()))
          return res.end('Restored input settings. Previous settings saved at '+restoreInputs(restore[1]))
        }catch(error){return res.writeHead(400).end(error.message)}
      }
      const ryujinx=/^\/ryujinx\/(check|install)\/([45])$/.exec(req.url)
      if(ryujinx){
        const count=Number(ryujinx[2])
        try{
          const backup=ryujinx[1]==='install'?install(count):null
          const problems=check(count)
          return res.end(problems.length?'Mismatches: '+problems.join(', '):
            'Verified '+count+' keyboard profiles and assignments on disk.'+(backup?' Backup: '+backup:''))
        }catch(error){return res.writeHead(400).end(error.message)}
      }
      if(req.url==='/network/refresh'){
        updateNetwork()
        return res.end('ok')
      }
      const choice=/^\/network\/(offline|standard)\/(auto|[0-9.]{7,15})$/.exec(req.url)
      if(choice){
        if(!updateNetwork(choice[2],choice[1]==='offline',true))return res.writeHead(409).end()
        return res.end('ok')
      }
    }
    if(req.url==='/scan'||(req.url==='/' && origin===alias))
      return res.writeHead(302,{Location:'/scan/'}).end()
    if(req.url.startsWith('/scan/')){
      const asset=req.url.slice(6)
      if(scannerIcons.has(asset)){
        res.setHeader('Content-Type','image/png')
        return res.end(scannerIcons.get(asset))
      }
      const name=scannerAssets.get(asset)
      const filename=asset==='jsQR.js'?'node_modules/jsqr/dist/jsQR.js':name && 'scanner/'+name
      if(filename && existsSync(filename)){
        const type=filename.endsWith('.js')?'text/javascript':filename.endsWith('.webmanifest')?'application/manifest+json':'text/html'
        res.setHeader('Content-Type',type+'; charset=utf-8')
        return res.end(read(filename))
      }
    }
    if(admin && req.method==='POST' && req.headers.origin===local && /^\/output\/(off|generic|wasd|slides|arcade|hollow|multi|ryujinx4?|hid)$/.test(req.url)){
      keyboard.select(req.url.split('/').pop())
      return res.end('ok')
    }
    const file={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/layout.js':['layout.js','text/javascript'],'/style.css':['style.css','text/css']}[req.url]
    if(Array.isArray(file)){
      res.setHeader('Content-Type',file[1]+'; charset=utf-8')
      return res.end(read('public/'+file[0]))
    }
    const match=/^\/(status|reset)(?:\/([0-4]))?$/.exec(req.url)
    const slot=Number(match?.[2]??0)
    if(admin && match?.[1]==='status'){
      const {token,qr}=players[slot]
      const online=players.map((p,i)=>p.phone?.source?!!lobby.routes[i].pad.state:!!p.phone)
      const seats=players.map((player,i)=>{
        if(player.phone?.source)return 'DSU'
        if(player.phone)return player.phone.internet?'Online':'Local'
        const session=relay.status(i)
        if(session?.link)return 'Invited'
        return session?'Check invite':'Free'
      })
      res.setHeader('Content-Type','application/json')
      return res.end(JSON.stringify({remote,slot,online,seats,outputs:lobby.routes.map(r=>r.output),stats:players[slot].stats,invites:players.map((_,i)=>relay.status(i)?.link?.invite),token,qr:remote?qr:null,scanner:alias+'/scan/',
        dsuSource:players[slot].phone?.source,dsuError:players[slot].phone?null:players[slot].dsuError,internet:relay.status(slot),viaRelay:!!players[slot].phone?.internet,network:network.describe(),rtt:players[slot].rtt??null,
        age:online[slot]?Math.max(0,Date.now()-players[slot].last):null,mode:keyboard.mode,output:keyboard.status,clients:lobby.routes[slot].bridge.peers.size,state:lobby.routes[slot].pad.state?.toString('base64')}))
    }
    if(admin && match?.[1]==='reset' && req.method==='POST' && req.headers.origin===local){
      relay.stop(slot)
      lobby.reset(slot,true)
      return res.end('ok')
    }
  }
  res.writeHead(404).end()
}
const server=scheme==='https'?https.createServer({cert:read(CERT),key:read(KEY)},serve):http.createServer(serve)
const sockets=new WebSocketServer({server,maxPayload:128})
sockets.on('connection',(ws,req)=>{
  ws.on('error',()=>ws.terminate())
  const host=scheme+'://'+req.headers.host
  const remote=network.remote
  const hostAllowed=(host===local && req.socket.remoteAddress===loop) ||
    (host===remote && network.permits(req.socket))
  const direct=req.headers.origin===host
  const hosted=!network.offline && hostedOrigin && host===remote && req.headers.origin===hostedOrigin
  if(!hostAllowed||(!direct&&!hosted)||req.url!=='/pad')return ws.close(4003)
  lobby.connect(ws)
})
setInterval(()=>{
  const now=Date.now()
  lobby.expire(now)
  for(const {bridge,send} of [primary,fifth])bridge.tick(send)
},8)
function stop(){
  relay.stopAll()
  for(let i=0;i<players.length;i++)lobby.reset(i)
  keyboard.select('off')
  process.exit(0)
}
process.once('SIGINT',stop)
process.once('SIGTERM',stop)
if(process.env.RELAYPAD_DESKTOP==='1'){
  process.stdin.once('end',stop)
  process.stdin.resume()
}
function startupError(err){
  console.error('Relaypad:',err.message)
  process.exit(1)
}
primary.udp.on('error',startupError)
fifth.udp.on('error',startupError)
server.on('error',startupError)
primary.udp.bind(primary.port,loop,()=>fifth.udp.bind(fifth.port,loop,()=>{
  server.listen(Number(PORT),'0.0.0.0',()=>console.log('Manager',local,'\nController network',network.remote||'waiting for LAN'))
}))
