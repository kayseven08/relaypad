import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import jsQR from 'jsqr'
import QR from 'qrcode-terminal/vendor/QRCode/index.js'
import {target,internetTarget,partySeats} from './scanner/target.js'

function scanner(raw,android=false){
  const code=new QR(-1,1)
  code.addData(raw)
  code.make()
  const n=(code.modules.length+8)*6
  const data=new Uint8ClampedArray(n*n*4).fill(255)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)
    if(code.modules[Math.floor(y/6)-4]?.[Math.floor(x/6)-4])data.fill(0,(y*n+x)*4,(y*n+x)*4+3)
  let stopped=false,draws=0,imports=0
  const nodes={}
  const querySelector=id=>nodes[id]??={hidden:true,removeAttribute(k){delete this[k]},scrollIntoView(){},remove(){}}
  const video=querySelector('video')
  Object.assign(video,{pause(){},play:async()=>{},readyState:0,videoWidth:0,videoHeight:0})
  const canvas={getContext:()=>({
    drawImage(){assert.equal(video.readyState,2);draws++},getImageData:()=>({data})
  })}
  querySelector('#controllerPanel').content={cloneNode:()=>({})}
  const window={addEventListener(){},matchMedia:()=>({matches:android}),jsQR}
  if(android)window.BarcodeDetector=class{async detect(){return []}}
  const navigator={standalone:!android,mediaDevices:{getUserMedia:async()=>({getTracks:()=>[{stop(){stopped=true}}]})}}
  const context={target,internetTarget,partySeats,window,navigator,URL,isSecureContext:true,
    document:{querySelector,createElement:()=>canvas,addEventListener(){},body:{append(){}}},
    BarcodeDetector:window.BarcodeDetector,location:{protocol:'https:',origin:'https://relaypad-82n.pages.dev',hash:''},
    setTimeout(resolve){
      if(video.readyState)throw Error('QR was not decoded')
      Object.assign(video,{readyState:2,videoWidth:n,videoHeight:n})
      resolve()
    },loadApp:async()=>{imports++}}
  const script=readFileSync('scanner/scan.js','utf8').replace(/^import .*$/m,'').replace("import('./app.js')",'loadApp()')
  runInNewContext(script,context)
  return {nodes,window,async scan(){
    await nodes['#scan'].onclick()
    assert.equal(draws,1)
    assert.equal(stopped,true)
    assert.equal(nodes['#launch'].hidden,false)
  },get imports(){return imports}}
}

for(const android of [false,true])test((android?'Android standalone':'iPhone Home Screen')+' waits for camera frames and offers the exact LAN link',async()=>{
  const raw='http://192.168.1.23:8080/#'+'a'.repeat(32)
  const s=scanner(raw,android)
  await s.scan()
  assert.equal(s.nodes['#openPad'].href,raw)
  assert.equal(s.nodes['#openPad'].target,'_blank')
  assert.equal(s.imports,0)
})

test('hosted internet QR loads in place with no storage or browser dialog',async()=>{
  const secret='f'.repeat(32)
  const s=scanner('https://relaypad-82n.pages.dev/#join=relaypad-link.test.workers.dev/'+'a'.repeat(32)+'/'+secret)
  await s.scan()
  assert.equal(s.imports,0)
  s.nodes['#openPad'].onclick({preventDefault(){}})
  assert.equal(s.imports,1)
  assert.equal(s.window.relaypadInvite.token,secret)
})

test('trusted HTTPS manager option launches the installed controller without navigation',async()=>{
  const url='https://192.168.1.23:8080/#'+'a'.repeat(32)
  const s=scanner(url,true)
  s.nodes['#hosted'].checked=true
  await s.scan()
  s.nodes['#openPad'].onclick({preventDefault(){}})
  assert.equal(s.imports,1)
  assert.equal(s.window.relaypadManager.href,url)
})
