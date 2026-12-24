import {networkInterfaces} from 'node:os'
import {isIPv4} from 'node:net'

function localIP(ip){
  return isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip)
}

// Select physical LAN adapters first. Tunnel interfaces are manual choices.
export function interfaces(source=networkInterfaces()){
  const items=[]
  for(const [name,records] of Object.entries(source)){
    for(const {address,internal,netmask} of records??[]){
      if(internal || !isIPv4(address) || !isIPv4(netmask) || items.some(i=>i.address===address))continue
      const physical=/^(en\d+|eth\d+|wlan\d+)$/.test(name)
      const auto=localIP(address)&& !/^(utun|tun|tap|awdl|llw|docker|veth|vmnet|tailscale)/.test(name)
      const rank=(auto?8:0)+(physical?4:0)+(address.startsWith('169.254.')?0:2)+(address.startsWith('100.')?0:1)
      items.push({name,address,netmask,auto,rank})
    }
  }
  return items.sort((a,b)=>b.rank-a.rank)
}

export function createNetwork({scheme,port,pinned,hostedOrigin,read=interfaces}){
  let selection=pinned||'auto'
  let offline=!hostedOrigin && (!pinned || localIP(pinned))
  let choices=[],active=null
  function refresh(next=selection,localOnly=offline,manual=false){
    const found=read()
    const allowed=found.filter(item=>!localOnly||localIP(item.address))
    if(manual && next!=='auto' && !allowed.some(i=>i.address===next))return false
    choices=allowed
    selection=next
    offline=localOnly
    active=selection==='auto'?choices.find(i=>i.auto)??null:choices.find(i=>i.address===selection)??null
    return true
  }
  function permits(socket){
    if(!active || socket.localAddress!==active.address)return false
    if(!offline)return true
    if(!isIPv4(socket.remoteAddress))return false
    const peer=socket.remoteAddress.split('.'),ip=active.address.split('.')
    return active.netmask.split('.').every((mask,i)=>((ip[i]^peer[i])&mask)===0)
  }
  refresh()
  return {
    refresh,permits,
    get remote(){return active?scheme+'://'+active.address+':'+port:null},
    get offline(){return offline},
    get identity(){return JSON.stringify([active,offline])},
    describe(){return {selection,offline,active,choices,hosted:!!hostedOrigin}}
  }
}
