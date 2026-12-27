// Load the packaged server without opening any sockets or requesting accessibility.
import http from 'node:http'
import os from 'node:os'
import dgram from 'node:dgram'
import {syncBuiltinESMExports} from 'node:module'
import {EventEmitter} from 'node:events'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'

process.chdir(process.argv[2]||'dist/Relaypad.app/Contents/Resources/bridge')
Object.assign(process.env,{LAN_IP:'192.168.1.5',PORT:'8080',KEYBOARD:'',CONTROLLER_ORIGIN:'',KEY:'',CERT:'',RELAYPAD_DESKTOP:''})
let serve
http.createServer=handler=>{
  serve=handler
  return Object.assign(new EventEmitter(),{listen(port,host,ready){ready()}})
}
dgram.createSocket=()=>Object.assign(new EventEmitter(),{bind(port,host,ready){ready()}})
os.networkInterfaces=()=>({en0:[{address:'192.168.1.5',netmask:'255.255.255.0'}],
  en1:[{address:'10.0.0.3',netmask:'255.255.255.0'}]})
syncBuiltinESMExports()
const timer=globalThis.setInterval
globalThis.setInterval=(...args)=>timer(...args).unref()
await import(pathToFileURL(resolve('server.js')))
function request(url,remote=false,method='GET'){
  const host=(remote?'192.168.1.5':'127.0.0.1')+':8080'
  const req={url,method,headers:{host,origin:'http://'+host},socket:{localAddress:remote?'192.168.1.5':'127.0.0.1',remoteAddress:remote?'192.168.1.6':'127.0.0.1'}}
  const res={code:200,setHeader(){},writeHead(code){this.code=code;return this},end(data){this.data=data}}
  serve(req,res)
  return res
}
for(const route of ['/','/layout.js','/app.js','/style.css','/scan/','/scan/index.html','/scan/scan.js',
  '/scan/jsQR.js','/scan/sw.js','/scan/target.js','/scan/manifest.webmanifest','/scan/icon-192.png','/scan/icon-512.png']){
  assert.ok(request(route,true).data?.length,route)
}
assert.equal(request('/status/0',true).code,404)
assert.equal(request('/output/multi',true,'POST').code,404)
const status=i=>JSON.parse(request('/status/'+i).data)
const tokens=[0,1,2,3].map(i=>status(i).token)
assert.equal(new Set(tokens).size,4)
assert.equal(request('/reset/2',true,'POST').code,404)
assert.equal(status(2).token,tokens[2])
request('/reset/2',false,'POST')
assert.notEqual(status(2).token,tokens[2])
assert.equal(status(3).token,tokens[3])
console.log('Packaged scanner and controller assets, manager isolation and pairing checked.')

assert.equal(request('/network/offline/10.0.0.3',true,'POST').code,404)
assert.equal(request('/network/offline/10.0.0.4',false,'POST').code,409)
assert.equal(request('/network/offline/10.0.0.3',false,'POST').code,200)
assert.equal(status(0).remote,'http://10.0.0.3:8080')
assert.notEqual(status(0).token,tokens[0])
assert.equal(request('/',true).code,404)
assert.equal(request('/network/offline/auto',false,'POST').code,200)
assert.equal(request('/',true).code,200)
assert.match(request('/scan/',true).data.toString(),/id="cacheState"/)

assert.equal(request('/internet/0/start',true,'POST').code,404)
assert.equal(request('/internet/0/start',false,'POST').code,409)
assert.equal(request('/ryujinx/install/5',true,'POST').code,404)

for(const url of ['/worker/read','/worker/save','/worker/forget','/swap/0/1','/ryujinx/backups'])
  assert.equal(request(url,true,'POST').code,404)
assert.equal(request('/worker/save',false,'POST').code,400)
assert.equal(request('/swap/0/4',false,'POST').code,200)
assert.deepEqual(status(0).outputs,[4,1,2,3,0])
