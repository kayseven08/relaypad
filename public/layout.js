// Centers and sizes in a reference viewport. Positions scale independently
// along each axis. Uniform button scaling preserves circles on wide phones.
const padGeometry={
  landscape:{width:800,height:340,items:[
    [41,246,54],[98,303,54],[155,246,54],[98,189,54],
    [445,194,80,40],[548,313,70,40],[255,302,70,40],[347,194,90,40],
    [626,176,68],[693,243,68],[760,176,68],[693,109,68],
    [594,32,115,50],[206,32,115,50],[727,32,125,50],[73,32,125,50],
    [355,253,80,40],[445,253,80,40],
    [225,139,140],[548,228,116],[400,89,210,144]
  ]},
  portrait:{width:380,height:680,items:[
    [35,520,56],[94,579,56],[153,520,56],[94,461,56],
    [239,215,90,42],[286,643,78,42],[94,643,78,42],[141,215,90,42],
    [225,520,60],[286,581,60],[347,520,60],[286,459,60],
    [316,108,108,54],[64,108,108,54],[316,42,108,54],[64,42,108,54],
    [141,265,90,42],[239,265,90,42],
    [92,361,134],[288,361,134],[190,101,126,154]
  ]}
}

function readLayoutFile(text,orientation){
  const data=JSON.parse(text)
  if(data?.format!=='relaypad-1' || data.orientation!==orientation ||
     !Array.isArray(data.controls) || data.controls.length!==padGeometry[orientation].items.length)
    throw Error('Choose a Relaypad layout for '+orientation+' orientation.')
  return data.controls.map(value=>{
    const {x,y,scale,hidden}=value??{}
    if(![x,y,scale].every(Number.isFinite) || x<0 || x>1 || y<0 || y>1 ||
       scale<60 || scale>170 || typeof hidden!=='boolean')
      throw Error('This layout has invalid controls.')
    return {x,y,scale,hidden}
  })
}

// Keep the original slot arrays readable by older builds. Optional metadata
// and recovery copies live alongside them, never inside the control list.
const layoutKey='relaypad.layouts.v1'
function savedLayouts(){
  try{
    const data=JSON.parse(localStorage.getItem(layoutKey))
    if(data&&typeof data==='object'&&!Array.isArray(data))return data
  }catch{}
  return {}
}

function createLayout(surface,controls,releaseAll){
  const find=id=>document.querySelector('#'+id)
  const bar=find('bar'), editor=find('editor'),part=find('part'),size=find('size')
  const profile=find('profile'),hide=find('hide')
  const names=controls.map(([label],i)=>label||['Left stick','Right stick','Touchpad'][i-18])
  part.innerHTML=names.map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('')
  const media=matchMedia('(orientation: portrait)')
  const lock=find('landscapeLock')
  let rotated=false
  // In a portrait viewport the pad is turned clockwise. Use the same
  // inverse transform for button hits, analog input and editor dragging.
  function point(e){
    return rotated?{x:e.clientY,y:-e.clientX}:{x:e.clientX,y:e.clientY}
  }
  function rect(el){
    const r=el.getBoundingClientRect()
    return rotated?{left:r.top,top:-r.left-r.width,width:r.height,height:r.width}:r
  }
  async function requestLandscape(){
    try{
      if(lock.checked)await screen.orientation?.lock?.('landscape')
      else screen.orientation?.unlock?.()
    }catch{} // Fullscreen may be required. CSS handles the remaining cases.
  }
  let saved=savedLayouts()
  let editing=false,selected=9,drag=null,layout,geometry,orientation,active
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n))
  let template=''
  function labels(value){
    template=value
    const labels=names.slice()
    if(['switch','smash','party','kart'].includes(value)){
      labels.splice(8,8,'X','A','B','Y','R','L','ZR','ZL')
      labels[4]='+'
      labels[7]='−'
    }
    if(value==='ps')labels.splice(8,4,'□','×','○','△')
    if(value==='xbox')labels.splice(12,4,'RB','LB','RT','LT')
    for(let i=0;i<18;i++){
      const node=surface.children[i].firstChild
      if(node?.nodeType===3)node.nodeValue=labels[i]
    }
    part.innerHTML=labels.map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('')
  }
  function load(index,data=saved[orientation+'.'+index],name=saved[orientation+'.template.'+index]){
    active=index
    labels(name||'')
    profile.value=String(index)
    find('previousLayout').disabled=!saved[orientation+'.previous.'+index]
    layout=geometry.items.map(([x,y,w,h=w],i)=>{
      const v=data?.[i]
      const item={x:x/geometry.width,y:y/geometry.height,w,h,scale:100,hidden:false}
      if(v && [v.x,v.y,v.scale].every(Number.isFinite)){
        item.x=clamp(v.x,0,1)
        item.y=clamp(v.y,0,1)
        item.scale=clamp(v.scale,60,170)
        item.hidden=v.hidden===true
      }
      return item
    })
    render()
  }
  function render(){
    const width=surface.clientWidth,height=surface.clientHeight
    if(!width||!height)return
    const unit=Math.min(width/geometry.width,height/geometry.height)
    layout.forEach(({x,y,w,h,scale,hidden},i)=>{
      const el=surface.children[i]
      el.hidden=hidden
      const factor=unit*scale/100
      const a=w*factor,b=h*factor
      const cx=clamp(x*width,a/2,width-a/2)
      const cy=clamp(y*height,b/2,height-b/2)
      el.classList.toggle('chosen',editing&&selected===i)
      Object.assign(el.style,{left:cx+'px',top:cy+'px',width:a+'px',height:b+'px',
        fontSize:clamp(Math.min(a,b)*(i<4||i>=8&&i<=11 ? .43 : .32),10,32)+'px'})
    })
    part.value=String(selected)
    size.value=layout[selected].scale
    hide.textContent=layout[selected].hidden?'Show':'Hide'
  }
  function resetView(){
    drag=null
    releaseAll()
    editing=false
    bar.hidden=false
    editor.hidden=true
    surface.classList.toggle('editing',false)
    orientation=media.matches&&!lock.checked?'portrait':'landscape'
    geometry=padGeometry[orientation]
    const index=saved[orientation]
    load([0,1,2].includes(index)?index:0)
  }
  function start(e,i,el){
    if(!editing)return false
    if(drag)return true
    selected=i
    const r=rect(el),{x,y}=point(e)
    drag={id:e.pointerId,x:x-r.left-r.width/2,y:y-r.top-r.height/2}
    el.setPointerCapture(e.pointerId)
    render()
    return true
  }
  function move(e){
    if(!editing)return false
    if(drag?.id===e.pointerId){
      const r=rect(surface),{x,y}=point(e)
      layout[selected].x=clamp((x-r.left-drag.x)/r.width,0,1)
      layout[selected].y=clamp((y-r.top-drag.y)/r.height,0,1)
      render()
    }
    return true
  }
  function end(id){if(drag?.id===id)drag=null}
  find('edit').onclick=()=>{
    releaseAll()
    editing=true
    bar.hidden=true
    editor.hidden=false
    surface.classList.toggle('editing',true)
    render()
  }
  const preset=find('preset')
  function defaults(){load(active,null,'')}
  preset.onchange=()=>{
    const value=preset.value
    if(!value)return
    preset.value=''
    defaults()
    labels(value)
    function swap(a,b){
      const left=layout[a],right=layout[b]
      ;[left.x,right.x]=[right.x,left.x]
      ;[left.y,right.y]=[right.y,left.y]
    }
    if(['switch','smash','party','kart'].includes(value)){swap(8,11);swap(9,10)}
    if(value==='ps'){
      // Put both sticks on the same horizontal axis in landscape.
      if(orientation==='landscape')layout[18].y=layout[19].y
      layout[18].scale=82
    }
    if(value==='slides'){
      const keep=[0,2,4,7,9,10,12,13]
      layout.forEach((item,i)=>{
        const pos=keep.indexOf(i)
        item.hidden=pos<0
        if(!item.hidden){
          item.x=pos%2?.73:.27
          item.y=.14+Math.floor(pos/2)*.24
          item.scale=i===9||i===10?115:135
        }
      })
    }
    if(['smash','party','kart','platform','arcade'].includes(value)){
      for(const i of [16,17,20])layout[i].hidden=true
      if(value!=='smash')layout[19].hidden=true
      if(value==='platform'||value==='arcade'){
        layout[18].hidden=true
        for(let i=0;i<4;i++)layout[i].y-=orientation==='portrait'?.12:.18
      }
      if(value==='party'){
        for(let i=0;i<4;i++)layout[i].hidden=true
        layout[18].x=.22
        layout[18].y=.60
        layout[18].scale=135
      }
      if(value==='kart'){
        for(const i of [5,6])layout[i].hidden=true
        layout[18].scale=110
      }
      if(value==='arcade'){
        for(const i of [5,6,12,13,14,15])layout[i].hidden=true
        for(let i=8;i<12;i++){
          layout[i].x=.63+(i%2)*.22
          layout[i].y=(orientation==='portrait'?.52:.4)+Math.floor((i-8)/2)*.32
          layout[i].scale=120
        }
      }
    }
    render()
  }
  const upload=find('upload')
  profile.onchange=()=>{
    drag=null
    const action=profile.value
    profile.value=String(active)
    if(action==='previous'){
      const previous=saved[orientation+'.previous.'+active]
      if(previous)load(active,previous.controls,previous.template||'')
      return
    }
    if(action==='import'){upload.click();return}
    if(action==='export'){
      const data={format:'relaypad-1',orientation,template,controls:layout.map(({x,y,scale,hidden})=>({x,y,scale,hidden}))}
      const link=document.createElement('a')
      link.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
      link.download='relaypad-'+orientation+'-'+(active+1)+'.json'
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
      return
    }
    load(Number(action))
  }
  upload.onchange=async()=>{
    const file=upload.files[0]
    upload.value=''
    if(!file)return
    try{
      if(file.size>32768)throw Error('Layout too large.')
      const text=await file.text()
      if(!editing)return
      const values=readLayoutFile(text,orientation)
      labels(String(JSON.parse(text).template||''))
      layout.forEach((item,i)=>Object.assign(item,values[i]))
      render()
    }catch(error){alert(error instanceof SyntaxError?'Choose a JSON layout file.':error.message)}
  }
  part.onchange=()=>{drag=null;selected=Number(part.value);render()}
  size.oninput=()=>{layout[selected].scale=Number(size.value);render()}
  hide.onclick=()=>{layout[selected].hidden=!layout[selected].hidden;render()}
  find('restore').onclick=defaults
  find('cancel').onclick=resetView
  find('save').onclick=()=>{
    const slot=orientation+'.'+active
    const name=orientation+'.template.'+active
    const old=saved[slot]
    const changed=layout.some((item,i)=>['x','y','hidden','scale'].some(k=>old?.[i]?.[k]!==item[k]))
    if(Array.isArray(old)&&(changed||(saved[name]||'')!==template)){
      saved[orientation+'.previous.'+active]={controls:old,template:saved[name]||''}
    }
    saved[slot]=layout
    saved[orientation]=active
    saved[name]=template
    try{localStorage.setItem(layoutKey,JSON.stringify(saved))}
    catch{alert('Storage unavailable. Changes will last for this session only.')}
    resetView()
  }
  function align(){
    rotated=media.matches&&lock.checked
    for(const id of ['pad','tuning'])find(id).classList.toggle('turned',rotated)
    if(!orientation||orientation!==(media.matches&&!lock.checked?'portrait':'landscape'))resetView()
    else{drag=null;releaseAll();render()}
  }
  const saveChoice=lock.onchange
  lock.onchange=()=>{saveChoice();align();requestLandscape()}
  const reset=find('resetTune').onclick
  find('resetTune').onclick=()=>{reset();align();requestLandscape()}
  media.addEventListener('change',align)
  new ResizeObserver(render).observe(surface)
  align()
  requestLandscape()
  return {start,move,end,rect,point,requestLandscape,get rotated(){return rotated},get editing(){return editing}}
}

function tuneStick(x,y,dead,gain){
  const radius=Math.hypot(x,y)
  if(radius<=dead/100)return [0,0]
  const speed=Math.min(1,(radius-dead/100)/(1-dead/100)*gain/100)
  return [x/radius*speed,y/radius*speed]
}

function setupTuning(controls){
  const $=selector=>document.querySelector(selector)
  const key='relaypad.tuning.v1'
  const ranges=[
    ['leftGain','Left sensitivity',25,250,100],['leftDead','Left deadzone',0,50,8],
    ['rightGain','Right sensitivity',25,250,100],['rightDead','Right deadzone',0,50,8],
    ['gyroGain','Gyro / steering sensitivity',10,300,100]
  ]
  const flags=['landscapeLock','slideFace','floating','invert','sounds']
  const choices={theme:['night','ocean','plum','contrast'],gyroMode:['dsu','aim','steer']}
  const prefs={}
  const from=$('#fromKey'),to=$('#toKey')
  from.innerHTML=to.innerHTML=controls.slice(0,18).map(([name],i)=>'<option value="'+i+'">'+name+'</option>').join('')
  from.value='9'
  from.onchange=()=>{to.value=String(prefs.map[Number(from.value)])}
  to.onchange=()=>{
    prefs.map[Number(from.value)]=Number(to.value)
    save()
  }
  function save(){
    $('#pad').dataset.theme=prefs.theme
    try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}
  }
  function load(data){
    prefs.map=Array.from({length:18},(_,i)=>{
      const n=data?.map?.[i]
      return Number.isInteger(n)&&n>=0&&n<18?n:i
    })
    from.onchange()
    for(const [id,,min,max,initial] of ranges){
      const input=$('#'+id)
      prefs[id]=Number.isFinite(data?.[id])?Math.min(max,Math.max(min,data[id])):initial
      input.value=prefs[id]
      $('#'+id+'Value').textContent=input.value+'%'
      input.oninput=()=>{
        prefs[id]=Number(input.value)
        $('#'+id+'Value').textContent=input.value+'%'
        save()
      }
    }
    for(const id of flags){
      const input=$('#'+id)
      prefs[id]=input.checked=typeof data?.[id]==='boolean'?data[id]:id==='slideFace'||id==='landscapeLock'
      input.onchange=()=>{prefs[id]=input.checked;save()}
    }
    for(const [id,values] of Object.entries(choices)){
      const input=$('#'+id)
      prefs[id]=input.value=values.includes(data?.[id])?data[id]:values[0]
      input.onchange=()=>{prefs[id]=input.value;save()}
    }
    $('#pad').dataset.theme=prefs.theme
  }
  $('#ranges').innerHTML=ranges.map(([id,label,min,max])=>
    '<label for="'+id+'">'+label+'<output id="'+id+'Value"></output></label><input id="'+id+'" type="range" min="'+min+'" max="'+max+'">').join('')
  let saved
  try{saved=JSON.parse(localStorage.getItem(key))}catch{}
  const localTuning=!!saved
  // Before tuning existed, the sticks had no deadzone and touches stayed
  // on the original button. Keep that feel until the player opts in.
  if(!saved&&Object.entries(savedLayouts()).some(([k,v])=>/^(portrait|landscape)\.[012]$/.test(k)&&Array.isArray(v))){
    saved={leftDead:0,rightDead:0,slideFace:false}
  }
  load(saved)
  if(!localTuning)save()
  $('#resetTune').onclick=()=>{load();save()}
  $('#tune').onclick=()=>{window.onblur();$('#tuning').hidden=false}
  $('#doneTune').onclick=()=>{$('#tuning').hidden=true}
  return prefs
}

function mappedFrame(raw,prefs,tilt,aim,pressed){
  const frame=raw.slice()
  frame.fill(0,0,4)
  frame.fill(0,8,20)
  for(let i=0;i<18;i++){
    if(!pressed(raw,i))continue
    const target=prefs.map[i]
    if(target>=16)frame[target-14]=1
    else{
      frame[target>>3]|=128>>(target%8)
      if(target<4||target>=8)frame[target<4?8+target:4+target]=255
    }
  }
  const adjust=(i,v)=>{
    if(Math.abs(v)>.035)frame[i]=Math.round(Math.max(0,Math.min(255,frame[i]+127*v*prefs.gyroGain/100)))
  }
  if(prefs.gyroMode==='steer')adjust(4,tilt*2)
  if(prefs.gyroMode==='aim'){
    adjust(6,aim[0]/120)
    adjust(7,aim[1]/120)
  }
  return frame
}
