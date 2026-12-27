const $=s=>document.querySelector(s)
const controls=[
 ['←',64,117],['↓',108,159],['→',152,117],['↑',108,75],
 ['Start',324,60,49,30],['R3',310,262,50,32],['L3',170,262,50,32],['Select',156,60,49,30],
 ['X',327,117],['A',372,162],['B',417,117],['Y',372,72],
 ['R1',339,20,72,35],['L1',141,20,72,35],['R2',422,20,78,35],['L2',58,20,78,35],
 ['Home',213,149,49,32],['Click',267,149,49,32],
 ['',176,204,78,78],['',304,204,78,78],['',240,87,112,78]
]
function pressed(b,i){
  return i<16?b[i>>3]&(128>>(i%8)):b[i-14]
}
function manager(){
  $('#manager').hidden=false
  $('#parts').innerHTML=controls.map(([label,x,y,w=42,h=42],i)=>
    '<g><rect class="key" x="'+(x-w/2)+'" y="'+(y-h/2)+'" width="'+w+'" height="'+h+'" rx="'+(i>=8&&i<12||i===18||i===19?40:10)+'"/><text x="'+x+'" y="'+(y+4)+'">'+label+'</text>'+
    (i===18||i===19?'<circle cx="'+x+'" cy="'+y+'" r="23" fill="#575568"/>':'')+'</g>').join('')
  let token,pending=false,slot=0
  let shareBusy=false,shareError=''
  try{$('#worker').value=localStorage.getItem('relaypad.worker')||''}catch{}
  async function share(action){
    const selected=slot
    shareBusy=true
    shareError=''
    const url=$('#worker').value.trim().replace(/\/$/,'')
    try{
      const headers=action==='start'?{'X-Worker':url,'X-Host-Key':$('#hostKey').value.trim()}:{}
      const result=await fetch('/internet/'+selected+'/'+action,{method:'POST',headers})
      if(!result.ok)throw Error(await result.text())
      if(action==='start')try{localStorage.setItem('relaypad.worker',url)}catch{}
    }catch(error){if(selected===slot)shareError=error.message}
    finally{shareBusy=false}
  }
  $('#startShare').onclick=()=>share('start')
  $('#stopShare').onclick=()=>share('stop')
  async function configureRyu(action){
    const out=$('#ryuResult')
    try{
      const result=await fetch('/ryujinx/'+action+'/'+($('#mode').value==='ryujinx4'?4:5),{method:'POST'})
      out.textContent=await result.text()
    }catch{out.textContent='Could not reach the Mac manager.'}
  }
  $('#installRyu').onclick=()=>configureRyu('install')
  $('#checkRyu').onclick=()=>configureRyu('check')
  const interfaces=$('#interface'),offline=$('#offline'),apply=$('#applyNetwork')
  let networkKey='',edited=false,busy=false,lastMode
  function editNetwork(){
    edited=true
    apply.disabled=busy
    $('#networkResult').textContent='Applying a different network or mode will disconnect all players.'
  }
  interfaces.onchange=offline.onchange=editNetwork
  async function changeNetwork(refresh){
    if(busy)return
    busy=true
    apply.disabled=true
    const path=refresh?'refresh':(offline.checked?'offline/':'standard/')+interfaces.value
    try{
      const r=await fetch('/network/'+path,{method:'POST'})
      if(!r.ok)throw Error()
      $('#networkResult').textContent=refresh?'Network list refreshed.':'Network settings applied.'
    }catch{
      $('#networkResult').textContent='Network unavailable. Choose an available local address or Automatic.'
    }finally{
      busy=false
      edited=false
      networkKey=''
    }
  }
  $('#refresh').onclick=()=>changeNetwork(true)
  apply.onclick=()=>changeNetwork(false)
  function showNetwork(s){
    const n=s.network
    const key=JSON.stringify(n)
    if(key!==networkKey && !busy){
      const current=edited?interfaces.value:n.selection
      const choices=[new Option('Automatic','auto'),...n.choices.map(i=>new Option(i.name+' · '+i.address,i.address))]
      if(!choices.some(o=>o.value===current))choices.push(new Option(current+' (unavailable)',current))
      interfaces.replaceChildren(...choices)
      interfaces.value=current
      if(!edited)offline.checked=n.offline
      const title=n.offline?'Offline mode':'Standard mode'
      $('#lanTitle').textContent=title+' · '+(n.active?n.active.name+' · '+n.active.address:'No local network')
      $('#scanner').textContent=s.scanner
      $('#numericScanner').textContent=s.remote?s.remote+'/scan/':'no address yet'
      if(!s.remote)$('#lan').open=true
      if(lastMode!==undefined && lastMode!==n.offline)$('#networkResult').textContent='Mode changed. Scan the new pairing links.'
      lastMode=n.offline
      networkKey=key
    }
    $('#diagnostics').textContent=s.age==null?'Waiting for input':s.viaRelay?'Internet · input '+s.age+' ms ago':
      (s.rtt==null?'Measuring':s.rtt+' ms round trip')+' · input '+s.age+' ms ago'
  }
  const tabs=Array.from($('#players').children)
  let sourceError=''
  $('#dsuForm').onsubmit=async e=>{
    e.preventDefault()
    const target=slot
    sourceError=''
    try{
      const response=await fetch('/dsu-input/'+target+'/'+$('#dsuHost').value+'/'+Number($('#dsuPort').value)+'/'+$('#dsuIndex').value,{method:'POST'})
      const message=await response.text()
      if(target===slot&&!response.ok)sourceError=message
    }catch{if(target===slot)sourceError='Could not reach manager.'}
  }
  function choose(i){
    sourceError=''
    $('#dsuHost').value=''
    slot=i
    shareError=''
    $('#startShare').disabled=true
    $('#stopShare').hidden=true
    tabs.forEach((tab,j)=>tab.setAttribute('aria-pressed',String(i===j)))
    $('#pairTitle').textContent='Pair Player '+(i+1)
    $('#title').textContent='Player '+(i+1)
    $('#reset').textContent='Disconnect P'+(i+1)+' & renew link'
    $('canvas').style.visibility='hidden'
    $('#copy').disabled=true
    $('a').removeAttribute('href')
    $('#connected').textContent='Checking…'
    token=null
  }
  tabs.forEach((tab,i)=>tab.onclick=()=>choose(i))
  choose(0)
  async function selectMode(){
    pending=true
    try{
      const result=await fetch('/output/'+$('#mode').value,{method:'POST'})
      if(!result.ok)throw Error()
    }catch{alert('Could not change output mode')}
    finally{pending=false}
  }
  $('#mode').onchange=()=>{ $('#ryuResult').textContent=''; selectMode() }
  $('#retry').onclick=selectMode
  async function poll(){
    try{
      const r=await fetch('/status/'+slot)
      if(!r.ok)throw Error()
      const s=await r.json()
      if(s.slot!==slot){setTimeout(poll,0);return}
      showNetwork(s)
      const connected=s.online.filter(Boolean).length
      const online=s.seats.filter(state=>state==='Online').length
      $('#sessionCount').textContent=connected+' / '+tabs.length+' CONNECTED · '+online+' ONLINE'
      tabs.forEach((tab,i)=>{
        tab.classList.toggle('live',s.online[i])
        if(tab.dataset.state!==s.seats[i]){
          tab.dataset.state=s.seats[i]
          tab.setAttribute('aria-label','Player '+(i+1)+' · '+s.seats[i])
        }
      })
      $('#dsuConnect').disabled=!!(s.dsuSource||s.online[slot]||s.internet)
      $('#dsuStatus').textContent=s.dsuSource?(s.state?'Receiving ':'Waiting for ')+s.dsuSource:sourceError||s.dsuError||''
      if(s.dsuSource)$('#diagnostics').textContent='DSU · '+(s.state?'input '+s.age+' ms ago':'connecting…')
      const link=s.internet?.link
      $('#startShare').disabled=shareBusy||!!s.dsuSource||s.network.offline||!!s.online[slot]||!!link||s.internet?.status==='Contacting relay…'
      $('#stopShare').hidden=!s.internet
      $('#startShare').textContent='Create invite for P'+(slot+1)
      $('#stopShare').textContent='Stop sharing P'+(slot+1)
      $('#pairTitle').textContent=(link?'Invite Player ':'Pair Player ')+(slot+1)
      $('#shareResult').textContent=shareError||s.internet?.status||(s.network.offline?'Uncheck Offline mode in Network settings and click Apply.':'')
      const four=s.mode==='ryujinx4'
      $('#ryu').hidden=!four && s.mode!=='ryujinx'
      $('#ryuInfo').textContent=four?'4P · Separate D-pad and both sticks for every player.':'5P · D-pad mirrors left stick. P5 has no right-stick movement.'
      for(const selector of ['#copy','a','#share'])$(selector).hidden=!!s.dsuSource
      const identity=s.dsuSource||link?.invite||s.token
      if(token!==identity){
        $('canvas').style.visibility='visible'
        $('#copy').disabled=!s.remote&&!link
        $('canvas').hidden=!!s.dsuSource||(!s.remote&&!link)
        $('#noNetwork').hidden=!!s.remote||!!link
        const label=link?'Copy P'+(slot+1)+' internet invite':'Copy pairing link'
        $('#copy').textContent=label
        token=identity
        $('a').href=location.origin+'/#'+s.token
        $('#address').textContent=s.dsuSource?'DSU · '+s.dsuSource:link?'Internet invite · P'+(slot+1):s.remote||'Local testing only'
        const url=link?.invite||s.remote+'/#'+s.token
        $('#copy').onclick=async()=>{
          try{await navigator.clipboard.writeText(url);$('#copy').textContent='Copied'}
          catch{prompt('Pairing link',url)}
          setTimeout(()=>{if(token===identity)$('#copy').textContent=label},1600)
        }
        if(link||s.qr)drawQR(link?.qr||s.qr)
      }
      function drawQR(qr){
        const canvas=$('canvas'),ctx=canvas.getContext('2d')
        canvas.width=canvas.height=(qr.length+8)*8
        ctx.fillStyle='white'
        ctx.fillRect(0,0,canvas.width,canvas.height)
        ctx.fillStyle='black'
        qr.forEach((row,y)=>row.forEach((v,x)=>{if(v)ctx.fillRect(32+x*8,32+y*8,8,8)}))
      }
      $('#health').textContent='●  Server online'
      $('#health').className='online'
      $('#dsu').textContent='127.0.0.1:'+(slot===4?'26761 · slot 0':'26760 · slot '+slot)
      $('#clients').textContent=s.clients
      if(!pending && document.activeElement!==$('#mode'))$('#mode').value=s.mode
      const keys=['Arrows · Z X C V','WASD · F G H R','IJKL · U O P ;','8456 · 1 2 3 7']
      const hint=four&&slot===4?'P1–4 only':
        four||s.mode==='ryujinx'?'L1/R1 → L/R · L2/R2 → ZL/ZR · Start/Select → +/−':
        s.mode==='multi'&&slot===4?'P1–4 only':
        s.mode==='multi'?'P'+(slot+1)+' movement · A B X Y → '+keys[slot]:
        s.mode==='hollow'?'P1 only · A jump, X attack, R1 dash, B focus':
        s.mode==='generic'?'P1 only':''
      $('#output').textContent=s.output+(hint?' · '+hint:'')
      $('#retry').hidden=s.mode==='off'||/^(Keyboard ready|Gamepad ready|Starting)/.test(s.output)
      $('#connected').textContent=s.state?'●  Connected':'Waiting for device'
      $('#connected').className=s.state?'online':''
      const b=Uint8Array.from(atob(s.state||''),c=>c.charCodeAt(0))
      document.querySelectorAll('#parts g').forEach((g,i)=>{
        g.firstChild.classList.toggle('active',i<18?!!pressed(b,i):i===20&&!!(b[20]||b[26]))
        if(i===18||i===19){
          const j=4+(i-18)*2
          g.lastChild.setAttribute('transform','translate('+(((b[j]??128)-128)/8)+' '+((128-(b[j+1]??128))/8)+')')
        }
      })
    }catch{
      token=null
      $('canvas').hidden=true
      $('#copy').disabled=true
      $('#health').textContent='Manager disconnected'
      $('#health').className=''
    }
    setTimeout(poll,120)
  }
  $('#reset').onclick=()=>fetch('/reset/'+slot,{method:'POST'})
  poll()
}

function pressFeedback(){
  const button=$('#haptics'),toggle=$('#feedbackSwitch')
  const vibrates=typeof window.navigator?.vibrate==='function'
  const switchTap=!vibrates && toggle.firstElementChild?.switch===true && window.navigator?.maxTouchPoints>0
  const key='relaypad.feedback.v1'
  const levels=vibrates?['Off','Light','Firm']:['Off','On']
  let level=1
  try{
    const saved=levels.indexOf(localStorage.getItem(key))
    if(saved>=0)level=saved
  }catch{}
  if(!vibrates&&!switchTap){
    button.textContent='Visual only'
    button.disabled=true
    return ()=>{}
  }
  const switches=[]
  function tap(){
    if(!level)return
    try{
      if(vibrates){
        if(window.navigator.vibrate(level===1?12:30)===false)button.textContent='Vibration blocked'
        else label()
      }
    }catch{} // Denied feedback must never interrupt gameplay.
  }
  function label(){
    button.textContent=(switchTap?'Tap feedback ':'Haptics ')+levels[level]
    for(const input of switches)input.disabled=!level
  }
  // Safari needs the user's actual tap on a native switch.
  if(switchTap)tap.mount=(el,name)=>{
    const input=toggle.firstElementChild.cloneNode()
    input.className='tapSwitch'
    input.setAttribute('aria-label',name)
    input.disabled=!level
    switches.push(input)
    el.append(input)
  }
  label()
  button.onclick=()=>{
    level=(level+1)%levels.length
    label()
    try{localStorage.setItem(key,levels[level])}catch{}
    tap()
  }
  return tap
}

function controller(endpoint=location.origin,token=location.hash.slice(1).split(':')[0],hosted=false){
  const tap=pressFeedback()
  $('#pad').hidden=false
  const b=new Uint8Array(56),view=new DataView(b.buffer)
  b.fill(128,4,8)
  const pointers=new Map()
  let ws,ready=false,paused=false,exited=false,touchId=0,retries=0
  let screenLock
  async function keepAwake(){
    if(!window.navigator?.wakeLock || screenLock || !ready || paused || exited)return
    try{
      const lock=await window.navigator.wakeLock.request('screen')
      if(paused||exited||!ready){await lock.release();return}
      screenLock=lock
      lock.addEventListener('release',()=>{if(screenLock===lock)screenLock=null})
    }catch{} // Low power mode and browser policy may deny the request.
  }
  function releaseScreen(){
    screenLock?.release().catch(()=>{})
    screenLock=null
  }
  function send(){
    if(ready&&ws.readyState===1&&ws.bufferedAmount<4096)ws.send(b)
  }
  function connect(){
    if(paused||exited)return
    const socket=new WebSocket(endpoint.startsWith('wss://')?endpoint:endpoint.replace(/^http/,'ws')+'/pad')
    ws=socket
    socket.onopen=()=>socket.send(token)
    socket.onmessage=({data})=>{
      if(ws!==socket||exited)return
      if(!/^ready:[0-4]$/.test(data)){socket.close();return}
      ready=true
      retries=0
      keepAwake()
      $('#link').textContent='● P'+(Number(data.split(':')[1])+1)
      $('#link').className='online'
      send()
    }
    socket.onclose=e=>{
      if(ws!==socket||exited)return
      ready=false
      releaseScreen()
      window.onblur()
      $('#link').className=''
      $('#link').textContent=e.code===4003?'Scan a new QR code':e.code===4009?'Player busy':endpoint.startsWith('wss://')?'Invite unavailable':hosted?'Check TLS & origin':'Reconnecting…'
      if(e.code===4003||paused)return
      const internet=endpoint.startsWith('wss://')
      if(internet && ++retries>4){$('#link').textContent='Ask for a new invite';return}
      setTimeout(()=>{if(ws===socket)connect()},internet?1000*retries:1000)
    }
  }
  function button(i,on){
    $('#surface').children[i].classList.toggle('active',on)
    if(i>=16){b[i-14]=+on;return}
    const bit=128>>(i%8)
    if(on)b[i>>3]|=bit
    else b[i>>3]&=~bit
    if(i<4||i>=8)b[i<4?8+i:4+i]=on?255:0
  }
  function syncDirections(){
    const held=new Set()
    for(const p of pointers.values())for(const i of p.directions??[])held.add(i)
    for(let i=0;i<4;i++)button(i,held.has(i))
  }
  function slide(p,e){
    const distances=[]
    for(let i=0;i<4;i++){
      const el=$('#surface').children[i]
      if(el.hidden)continue
      const r=el.getBoundingClientRect()
      const distance=Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)/r.width
      if(distance<.86)distances.push({i,distance})
    }
    distances.sort((a,b)=>a.distance-b.distance)
    const [first,second]=distances
    p.directions=first?[first.i]:[]
    if(second && (first.i%2!==second.i%2) && second.distance-first.distance<.36)
      p.directions.push(second.i)
    const before=b[0]
    syncDirections()
    send()
    if(b[0]&~before&0xf0)tap()
  }
  function move(e){
    if(layout.move(e))return
    const p=pointers.get(e.pointerId)
    if(p?.i<4)return slide(p,e)
    if(!p||p.i<18)return
    const {i,el,j}=p,r=el.getBoundingClientRect()
    const clamp=n=>Math.min(1,Math.max(0,n))
    let x=clamp((e.clientX-r.left)/r.width),y=clamp((e.clientY-r.top)/r.height)
    if(i===20){
      view.setUint16(j+2,Math.round(x*1919),true)
      view.setUint16(j+4,Math.round(y*941),true)
    }else{
      x=2*x-1
      y=2*y-1
      const scale=Math.max(1,Math.hypot(x,y))
      x/=scale
      y/=scale
      b[j]=Math.round((1+x)*127.5)
      b[j+1]=Math.round((1-y)*127.5)
      el.firstChild.style.transform='translate('+x*60+'%,'+y*60+'%)'
    }
  }
  function release(id){
    layout.end(id)
    const p=pointers.get(id)
    if(!p)return
    pointers.delete(id)
    if(p.i<4)syncDirections()
    else if(p.i<18){
      if(!Array.from(pointers.values()).some(other=>other.i===p.i))button(p.i,false)
    }
    else if(p.i===20)b.fill(0,p.j,p.j+6)
    else{
      b[p.j]=b[p.j+1]=128
      p.el.firstChild.style.transform=''
    }
    send()
  }
  const surface=$('#surface')
  // Pointer events drive play. Cancel native gestures only on the playfield,
  // without suppressing the second press or clicks on the editor and toolbar.
  const directTap=e=>e.target?.className==='tapSwitch'&&!layout.editing
  const blockGesture=e=>{if(e.cancelable&&!directTap(e))e.preventDefault()}
  for(const type of ['touchstart','touchend','dblclick','gesturestart']){
    surface.addEventListener(type,blockGesture,{passive:false})
  }
  // Give near misses to the closest visible button. Normal hits, sticks,
  // the touchpad and layout editing keep their own geometry.
  surface.onpointerdown=e=>{
    if(e.target!==surface||layout.editing||e.pointerType!=='touch')return
    let nearest=null,best=10
    for(let i=0;i<18;i++){
      const el=surface.children[i]
      if(el.hidden)continue
      const r=el.getBoundingClientRect()
      const x=Math.abs(e.clientX-r.left-r.width/2),y=Math.abs(e.clientY-r.top-r.height/2)
      const gap=i>=8&&i<=11?Math.hypot(x,y)-r.width/2:
        Math.hypot(Math.max(0,x-r.width/2),Math.max(0,y-r.height/2))
      if(gap<best){best=gap;nearest=el}
    }
    if(nearest)nearest.onpointerdown(e)
  }
  controls.forEach(([label],i)=>{
    const el=document.createElement('div')
    surface.append(el)
    el.textContent=i===20?'TOUCHPAD':label
    el.dataset.control=i
    el.className=i===20?'touch':i>=18?'stick':i>=8&&i<12?'round':''
    if(el.className==='stick')el.append(document.createElement('div'))
    tap.mount?.(el,label||'Control '+i)
    el.onpointerdown=e=>{
      if(!directTap(e))e.preventDefault()
      if(layout.start(e,i,el))return
      if(pointers.has(e.pointerId))return
      const held=Array.from(pointers.values()).some(p=>p.i===i)
      if(held && (i===18||i===19))return
      let j=4+(i-18)*2
      if(i===20){
        j=b[20]?26:20
        if(b[j])return
        b[j]=1
        b[j+1]=++touchId
      }else if(i<18)button(i,true)
      try{(directTap(e)?e.target:el).setPointerCapture(e.pointerId)}catch{}
      pointers.set(e.pointerId,{i,j,el,directions:i<4?[i]:[]})
      if(i>=18)move(e)
      send()
      if(!held)tap()
    }
    el.onpointermove=move
    el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>release(e.pointerId)
  })
  const layout=createLayout($('#surface'),controls,()=>{
    window.onblur?.()
    b.fill(0,32)
    send()
  })
  window.oncontextmenu=e=>e.preventDefault()
  // Keep every finger held across frames, including when capture is unavailable.
  const endPointer=e=>release(e.pointerId)
  addEventListener('pointerup',endPointer)
  addEventListener('pointercancel',endPointer)
  window.onblur=()=>Array.from(pointers.keys()).forEach(release)
  addEventListener('pagehide',window.onblur)
  document.onvisibilitychange=()=>{
    if(exited)return
    paused=document.hidden
    if(paused){releaseScreen();window.onblur();ws.close()}
    else if(ws.readyState>=2)connect()
  }
  $('#leave').onclick=()=>{window.onblur();exited=true;ready=false;releaseScreen();ws.close();if(hosted)location.replace('./')
    else if(location.hash.endsWith(':scan') && history.length>1)history.back()
    else location.replace('/scan/')}
  $('#full').onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }
    catch{$('#full').textContent='Unavailable'}
  }
  document.onfullscreenchange=()=>{$('#full').textContent=document.fullscreenElement?'Shrink':'Expand'}
  function motion({accelerationIncludingGravity:a,rotationRate:r}){
    if(!a||exited||layout.editing)return
    const angle=(screen.orientation?.angle??window.orientation??0)*Math.PI/180
    const c=Math.cos(angle),s=Math.sin(angle)
    const x=r?.beta||0,y=r?.gamma||0
    ;[(a.x*c-a.y*s)/9.80665,a.z/9.80665,(a.x*s+a.y*c)/9.80665,
      x*c-y*s,r?.alpha||0,x*s+y*c].forEach((v,i)=>view.setFloat32(32+i*4,v||0,true))
    $('#motion').textContent='Motion on'
  }
  $('#motion').onclick=async()=>{
    const m=$('#motion')
    if(!isSecureContext){m.textContent='HTTPS required';return}
    try{
      if(!window.DeviceMotionEvent)throw Error()
      if(DeviceMotionEvent.requestPermission && await DeviceMotionEvent.requestPermission()!=='granted')throw Error()
      m.textContent='Awaiting sensor'
      addEventListener('devicemotion',motion)
    }catch{m.textContent='Motion unavailable'}
  }
  setInterval(send,16)
  connect()
}
if(window.relaypadInvite)controller(window.relaypadInvite.endpoint,window.relaypadInvite.token,true)
else if(window.relaypadManager)controller(window.relaypadManager.origin,window.relaypadManager.hash.slice(1),true)
else if(location.hash)controller()
else if(location.hostname==='127.0.0.1')manager()
else location.replace('/scan/')
