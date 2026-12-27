import {target,internetTarget,partySeats} from './target.js'
const $=s=>document.querySelector(s)
const video=$('video'),button=$('#scan'),photo=$('#photo')
const canvas=document.createElement('canvas')
const context=canvas.getContext('2d',{willReadFrequently:true})
let run=0,decoder
function message(text){$('#message').textContent=text}
function stop(){
  run++
  video.srcObject?.getTracks().forEach(t=>t.stop())
  video.pause()
  video.srcObject=null
  video.hidden=true
  button.textContent='Scan manager QR'
}
const hosted=$('#hosted')
if(hosted){
  try{hosted.checked=localStorage.getItem('relaypad.hosted')==='true'}catch{}
  hosted.onchange=()=>{try{localStorage.setItem('relaypad.hosted',String(hosted.checked))}catch{}}
}
const launch=$('#launch'),openPad=$('#openPad'),manual=$('#manualLink')
const installed=navigator.standalone===true||window.matchMedia('(display-mode: standalone)').matches
let playing=false
function clearLaunch(){
  launch.hidden=true
  manual.hidden=true
  manual.value=''
  openPad.removeAttribute('href')
  openPad.removeAttribute('target')
  openPad.onclick=null
  $('#party').hidden=true
  $('section').hidden=false
}
$('#cancelLaunch').onclick=()=>{
  clearLaunch()
  message('Ready to scan another code.')
}
function offer(raw,description,action){
  $('section').hidden=true
  launch.hidden=false
  message(description)
  openPad.href=raw
  if(action){
    openPad.href='#'
    openPad.onclick=e=>{e.preventDefault();action()}
  }else if(installed)openPad.target='_blank'
  $('#launchHelp').textContent=action?'Only connect to a manager you trust.':
    'Open the controller on the same Wi-Fi as the Mac. If it does not open, copy the link to Safari or Chrome.'
  $('#copyLink').textContent='Copy pairing link'
  $('#copyLink').onclick=async()=>{
    try{
      await navigator.clipboard.writeText(raw.replace(/:scan$/,''))
      $('#copyLink').textContent='Copied'
    }catch{
      manual.value=raw.replace(/:scan$/,'')
      manual.hidden=false
      manual.focus()
      manual.select()
    }
  }
  $('#message').scrollIntoView({block:'start'})
}
async function play(manager){
  if(playing)return
  playing=true
  const main=$('main'),style=$('#scannerStyle'),sheet=$('#controllerStyle')
  try{
    if(manager.endpoint)window.relaypadInvite=manager
    else window.relaypadManager=manager
    const panel=$('#controllerPanel').content.cloneNode(true)
    main.remove()
    style.media='not all'
    sheet.media='all'
    document.body.append(panel)
    await import('./app.js')
  }catch{
    $('#pad')?.remove()
    $('#tuning')?.remove()
    document.body.prepend(main)
    style.media='all'
    sheet.media='not all'
    message('Controller could not load. Reopen Relaypad online to update it, or copy the link to your browser.')
    openPad.textContent='Reload scanner'
    openPad.onclick=e=>{e.preventDefault();location.reload()}
  }
}
function pair(raw){
  stop()
  clearLaunch()
  raw=raw.trim()
  try{
    const seats=partySeats(raw)
    const remote=internetTarget(raw)
    if((seats||remote)&&location.origin!=='https://relaypad-82n.pages.dev'){
      offer(raw,'Internet invite · Open the Relaypad website to join.')
      return
    }
    if(seats){
      const party=$('#party')
      party.hidden=false
      party.textContent='Choose a player. If a seat is busy, reopen the link and choose another.'
      for(const {player,invite} of seats){
        const choice=document.createElement('button')
        choice.textContent='Join as Player '+player
        choice.onclick=()=>pair(invite)
        party.append(choice)
      }
      party.scrollIntoView()
      return
    }
    if(remote){
      offer(raw,'Join an internet game through '+new URL(remote.endpoint).host+'?',()=>play(remote))
      return
    }
    const url=target(raw)
    const stay=hosted?.checked&&url.protocol==='https:'&&location.protocol==='https:'
    if(!stay&&!installed)url.hash+=':scan'
    offer(stay?raw:url.href,'Controller found · '+url.origin,stay?()=>play(url):null)
  }catch{message('This is not a Relaypad pairing code. Scan the code on a player tab.')}
}
async function read(source,w,h){
  if(!w||!h||!context)return
  const scale=Math.min(1,1200/Math.max(w,h))
  const width=Math.round(w*scale),height=Math.round(h*scale)
  if(canvas.width!==width)canvas.width=width
  if(canvas.height!==height)canvas.height=height
  context.drawImage(source,0,0,width,height)
  if(decoder===undefined){
    decoder=null
    if(window.BarcodeDetector){
      try{decoder=new BarcodeDetector({formats:['qr_code']})}catch{}
    }
  }
  if(decoder){
    try{
      const result=await decoder.detect(canvas)
      if(result[0]?.rawValue)return result[0].rawValue
    }catch{decoder=null}
  }
  if(!window.jsQR)throw Error('Missing QR decoder')
  const image=context.getImageData(0,0,width,height)
  return window.jsQR(image.data,width,height)?.data
}
button.onclick=async()=>{
  if(!video.hidden){stop();message('Camera stopped.');return}
  clearLaunch()
  message('Allow camera access to scan the manager code.')
  if(!navigator.mediaDevices?.getUserMedia){
    message('Live scanning needs HTTPS. Choose a QR photo or paste the pairing link.')
    return
  }
  const id=++run
  try{
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}})
    if(id!==run){stream.getTracks().forEach(t=>t.stop());return}
    video.muted=true
    video.playsInline=true
    video.hidden=false
    video.srcObject=stream
    button.textContent='Stop camera'
    await video.play()
    if(id!==run)return
    message('Center the entire QR code in the camera view.')
    let waiting=0
    while(id===run){
      if(video.readyState<2||!video.videoWidth||!video.videoHeight){
        if(++waiting>80)throw Error('Camera did not deliver frames')
        await new Promise(resolve=>setTimeout(resolve,100))
        continue
      }
      waiting=0
      const raw=await read(video,video.videoWidth,video.videoHeight)
      if(id!==run)return
      if(raw)return pair(raw)
      await new Promise(resolve=>setTimeout(resolve,150))
    }
  }catch(error){
    if(id===run){
      stop()
      message(error.name==='NotAllowedError'?'Camera access was denied. Allow camera access for Relaypad or choose a QR photo.':
        'Camera unavailable. Close other camera apps and retry, or choose a QR photo.')
    }
  }
}
photo.onchange=async()=>{
  stop()
  clearLaunch()
  const file=photo.files[0]
  if(!file)return
  photo.value=''
  const id=run
  const img=new Image()
  img.src=URL.createObjectURL(file)
  try{
    await img.decode()
    const raw=await read(img,img.naturalWidth,img.naturalHeight)
    if(id===run && raw)return pair(raw)
  }catch{}finally{URL.revokeObjectURL(img.src)}
  if(id===run)message('Could not read that photo. Try a clearer image or paste the link.')
}
$('form').onsubmit=e=>{e.preventDefault();pair($('#link').value.trim())}
window.addEventListener('pagehide',stop)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&!playing&&!video.hidden){
    stop()
    message('Camera paused. Tap Scan manager QR to resume.')
  }
})

if(isSecureContext && 'serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready)
    .then(()=>{$('#cacheState').textContent='Scanner saved for offline use. Internet invites require a connection.'})
    .catch(()=>{$('#cacheState').textContent='Offline cache unavailable. Use the Mac’s QR code directly.'})
}else if(!isSecureContext){
  $('#cacheState').textContent='Local mode · use your phone camera or choose a QR photo.'
}

function openInvite(){
  if(playing||!/^#(join|party)=/.test(location.hash))return
  const invite=location.href
  history.replaceState(null,'',location.pathname)
  pair(invite)
}
window.addEventListener('hashchange',openInvite)
openInvite()
