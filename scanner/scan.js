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
  video.srcObject=null
  video.hidden=true
  button.textContent='Scan manager QR'
}
const hosted=$('#hosted')
if(hosted){
  try{hosted.checked=localStorage.getItem('relaypad.hosted')==='true'}catch{}
  hosted.onchange=()=>{try{localStorage.setItem('relaypad.hosted',String(hosted.checked))}catch{}}
}
function pair(raw){
  stop()
  try{
    const seats=partySeats(raw)
    if(seats){
      if(location.origin!=='https://relaypad-82n.pages.dev'){location.assign(raw);return}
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
    const remote=internetTarget(raw)
    if(remote){
      if(location.origin!=='https://relaypad-82n.pages.dev'){location.assign(raw);return}
      if(!confirm('Join this internet game? Your inputs will go through '+new URL(remote.endpoint).host+'.'))return
      sessionStorage.setItem('relaypad.pending',raw)
      location.replace('./play.html')
      return
    }
    const url=target(raw)
    if(confirm('Connect to Relaypad at '+url.origin+'?')){
      if(hosted?.checked && url.protocol==='https:' && location.protocol==='https:'){
        try{
          sessionStorage.setItem('relaypad.pending',url.href)
          location.assign('./play.html')
          return
        }catch{message('Allow session storage or turn off Stay on this site.');return}
      }
      url.hash+=':scan'
      location.assign(url.href)
    }
  }catch{message('Check your pairing link and allow session storage.')}
}
async function read(source,w,h){
  const scale=Math.min(1,1200/Math.max(w,h))
  canvas.width=Math.round(w*scale)
  canvas.height=Math.round(h*scale)
  context.drawImage(source,0,0,canvas.width,canvas.height)
  if(!decoder && window.BarcodeDetector){
    try{decoder=new BarcodeDetector({formats:['qr_code']})}catch{}
  }
  if(decoder){
    try{return (await decoder.detect(canvas))[0]?.rawValue}
    catch{decoder=null}
  }
  if(!window.jsQR)throw Error('Missing QR decoder')
  const image=context.getImageData(0,0,canvas.width,canvas.height)
  return window.jsQR(image.data,image.width,image.height)?.data
}
button.onclick=async()=>{
  if(!video.hidden){stop();return}
  if(!navigator.mediaDevices?.getUserMedia){
    message('Live scanning needs HTTPS. Choose a QR photo or paste the pairing link.')
    return
  }
  const id=++run
  try{
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}})
    if(id!==run){stream.getTracks().forEach(t=>t.stop());return}
    video.srcObject=stream
    video.hidden=false
    button.textContent='Stop camera'
    await video.play()
    while(id===run){
      const raw=await read(video,video.videoWidth,video.videoHeight)
      if(id!==run)return
      if(raw)return pair(raw)
      await new Promise(resolve=>setTimeout(resolve,150))
    }
  }catch{
    if(id===run){stop();message('Camera or decoder unavailable. Try a photo or paste the pairing link.')}
  }
}
photo.onchange=async()=>{
  stop()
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

if(isSecureContext && 'serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready)
    .then(()=>{$('#cacheState').textContent='Scanner saved for offline use. Internet invites require a connection.'})
    .catch(()=>{$('#cacheState').textContent='Offline cache unavailable. Use the Mac’s QR code directly.'})
}else if(!isSecureContext){
  $('#cacheState').textContent='Local mode · use your phone camera or choose a QR photo.'
}

function openInvite(){
  if(!/^#(join|party)=/.test(location.hash))return
  const invite=location.href
  history.replaceState(null,'',location.pathname)
  pair(invite)
}
window.addEventListener('hashchange',openInvite)
openInvite()
